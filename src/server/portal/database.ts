import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrateAdminSchema } from './admin-schema.ts';

export const ids = {
  adult: '10000000-0000-4000-8000-000000000001',
  peer: '10000000-0000-4000-8000-000000000002',
  teen: '10000000-0000-4000-8000-000000000003',
  staff: '10000000-0000-4000-8000-000000000004',
  pending: '10000000-0000-4000-8000-000000000005',
  unrelated: '10000000-0000-4000-8000-000000000006',
  administrator: '10000000-0000-4000-8000-000000000007',
  adultGroup: '10000000-0000-4000-8000-000000000011',
  teenGroup: '10000000-0000-4000-8000-000000000012',
  support: '10000000-0000-4000-8000-000000000013',
};

export const demoAccounts = [
  { id: ids.adult, name: 'Mariam', handle: 'mariam-demo', cohort: 'adult', role: 'member', status: 'active' },
  { id: ids.peer, name: 'Samir', handle: 'samir-demo', cohort: 'adult', role: 'member', status: 'active' },
  { id: ids.teen, name: 'Noor', handle: 'noor-demo', cohort: 'teen', role: 'member', status: 'active' },
  { id: ids.staff, name: 'Safeguarding reviewer', handle: 'reviewer-demo', cohort: 'adult', role: 'staff', status: 'active' },
  { id: ids.pending, name: 'Pending applicant', handle: 'pending-demo', cohort: 'adult', role: 'member', status: 'applicant' },
  { id: ids.unrelated, name: 'Layla', handle: 'layla-demo', cohort: 'adult', role: 'member', status: 'active' },
  { id: ids.administrator, name: 'Preview administrator', handle: 'admin-demo', cohort: 'adult', role: 'staff', status: 'active' },
] as const;

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const token = () => randomBytes(24).toString('base64url');
export function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}
export function verifyPassword(password: string, stored: string) {
  const [salt, derived] = stored.split(':');
  return timingSafeEqual(Buffer.from(derived, 'hex'), scryptSync(password, salt, 32));
}

export function transaction<T>(db: DatabaseSync, operate: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operate();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function initialize(db: DatabaseSync) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      name TEXT NOT NULL, handle TEXT UNIQUE NOT NULL, cohort TEXT NOT NULL CHECK(cohort IN ('adult','teen')),
      role TEXT NOT NULL CHECK(role IN ('member','staff')), status TEXT NOT NULL CHECK(status IN ('applicant','active','suspended')),
      verified INTEGER NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 1, transition_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL, mfa INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS invites (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS applications (
      account TEXT PRIMARY KEY REFERENCES accounts(id), status TEXT NOT NULL CHECK(status IN ('pending','approved','declined')),
      connections TEXT NOT NULL, reason TEXT NOT NULL, referral TEXT NOT NULL, rules TEXT NOT NULL, submitted INTEGER NOT NULL,
      decided INTEGER
    );
    CREATE TABLE IF NOT EXISTS demo_mail (
      digest TEXT PRIMARY KEY, value TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts(id),
      purpose TEXT NOT NULL CHECK(purpose IN ('verify','recover')), expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('adult_dm','adult_group','teen_group','teen_support')),
      title TEXT NOT NULL, created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS memberships (
      conversation TEXT NOT NULL REFERENCES conversations(id), account TEXT NOT NULL REFERENCES accounts(id),
      joined INTEGER NOT NULL, ended INTEGER, muted INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(conversation,account)
    );
    CREATE TABLE IF NOT EXISTS messages (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, conversation TEXT NOT NULL REFERENCES conversations(id),
      sender TEXT NOT NULL REFERENCES accounts(id), body TEXT NOT NULL, created INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','released','held','withheld')),
      submission TEXT NOT NULL, delivery_seq INTEGER, released_at INTEGER, UNIQUE(sender,submission)
    );
    CREATE INDEX IF NOT EXISTS messages_for_conversation ON messages(conversation,seq);
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY, pair TEXT UNIQUE NOT NULL, conversation TEXT UNIQUE NOT NULL REFERENCES conversations(id),
      sender TEXT NOT NULL REFERENCES accounts(id), recipient TEXT NOT NULL REFERENCES accounts(id),
      status TEXT NOT NULL CHECK(status IN ('pending','accepted','declined','blocked')),
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS blocks (
      actor TEXT NOT NULL REFERENCES accounts(id), target TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY(actor,target)
    );
    CREATE TABLE IF NOT EXISTS attempts (key TEXT NOT NULL, time INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS attempts_by_key ON attempts(key,time);
    CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, subject TEXT NOT NULL, time INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS analysis_jobs (
      message TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      pipeline TEXT NOT NULL CHECK(pipeline IN ('screening','sentiment')),
      status TEXT NOT NULL CHECK(status IN ('pending','running','complete','unavailable')),
      attempts INTEGER NOT NULL DEFAULT 0, due_at INTEGER NOT NULL, lease TEXT, lease_until INTEGER,
      result TEXT, PRIMARY KEY(message,pipeline)
    );
    CREATE INDEX IF NOT EXISTS analysis_job_schedule ON analysis_jobs(pipeline,status,due_at);
    CREATE TABLE IF NOT EXISTS report_cases (
      id TEXT PRIMARY KEY, conversation TEXT NOT NULL REFERENCES conversations(id),
      message TEXT REFERENCES messages(id) ON DELETE SET NULL, reporter TEXT REFERENCES accounts(id),
      source TEXT NOT NULL CHECK(source IN ('member','screening')), category TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('received','resolved')), explanation TEXT NOT NULL,
      created INTEGER NOT NULL, submission TEXT, UNIQUE(reporter,submission)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS report_one_screening_case ON report_cases(message) WHERE source='screening' AND message IS NOT NULL;
  `);
  transaction(db, () => {
    const columns = db.prepare('PRAGMA table_info(messages)').all();
    if (!columns.some(column => column.name === 'delivery_seq')) db.exec('ALTER TABLE messages ADD COLUMN delivery_seq INTEGER');
    if (!columns.some(column => column.name === 'released_at')) db.exec('ALTER TABLE messages ADD COLUMN released_at INTEGER');
    db.exec(`UPDATE messages SET delivery_seq=seq,released_at=created WHERE status='released' AND delivery_seq IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS messages_delivery_order ON messages(conversation,delivery_seq) WHERE delivery_seq IS NOT NULL;`);
    migrateAdminSchema(db);
    const addAccount = db.prepare('INSERT INTO accounts (id,email,password_hash,name,handle,cohort,role,status,verified) VALUES (?,?,?,?,?,?,?,?,1)');
    const existing = db.prepare("SELECT value FROM settings WHERE key='fixture-password'").get();
    if (existing) {
      if (!db.prepare('SELECT id FROM accounts WHERE id=?').get(ids.administrator)) {
        const admin = demoAccounts.find(account => account.id === ids.administrator)!;
        addAccount.run(admin.id, `${admin.handle}@example.test`, passwordHash(String(existing.value)), admin.name, admin.handle, admin.cohort, admin.role, admin.status);
        db.prepare('INSERT INTO admin_grants VALUES (?,1)').run(admin.id);
      }
      return;
    }
    const password = `Demo-${token().slice(0, 12)}`;
    const store = db.prepare('INSERT INTO settings VALUES (?,?)');
    store.run('fixture-password', password);
    store.run('fixture-staff-code', String(randomBytes(3).readUIntBE(0, 3) % 1000000).padStart(6, '0'));
    store.run('fixture-operator', token());
    const now = Date.now();
    const credential = passwordHash(password);
    for (const account of demoAccounts) addAccount.run(account.id, `${account.handle}@example.test`, credential, account.name, account.handle, account.cohort, account.role, account.status);
    db.prepare('INSERT INTO admin_grants VALUES (?,1)').run(ids.administrator);
    db.prepare('INSERT INTO applications(account,status,connections,reason,referral,rules,submitted) VALUES (?,?,?,?,?,?,?)')
      .run(ids.pending, 'pending', '["Caregiver"]', 'I would like to find peer support.', '', '2026-12-v1', now);
    const addConversation = db.prepare('INSERT INTO conversations VALUES (?,?,?,?)');
    const assign = db.prepare('INSERT INTO memberships(conversation,account,joined) VALUES (?,?,?)');
    const message = db.prepare('INSERT INTO messages(id,conversation,sender,body,created,status,submission) VALUES (?,?,?,?,?,\'released\',?)');
    addConversation.run(ids.adultGroup, 'adult_group', 'Adult peer support', now);
    assign.run(ids.adultGroup, ids.adult, now);
    assign.run(ids.adultGroup, ids.peer, now);
    message.run(randomUUID(), ids.adultGroup, ids.peer, 'Welcome, Mariam. I’m glad we have a place to check in with one another.', now, randomUUID());
    addConversation.run(ids.teenGroup, 'teen_group', 'Teen peer support', now);
    assign.run(ids.teenGroup, ids.teen, now);
    addConversation.run(ids.support, 'teen_support', 'Your support team', now);
    assign.run(ids.support, ids.teen, now);
    assign.run(ids.support, ids.staff, now);
    message.run(randomUUID(), ids.support, ids.staff, 'Hi Noor. This practice conversation is here if you want to get familiar with the support space.', now, randomUUID());
    db.exec("UPDATE messages SET delivery_seq=seq,released_at=created WHERE status='released' AND delivery_seq IS NULL");
  });
  return db;
}

let database: DatabaseSync | undefined;
export function previewEnabled() {
  return process.env.MCS_DEMO_MODE === '1' && !process.env.VERCEL;
}

export function previewDatabase() {
  if (!previewEnabled()) throw new Error('Synthetic preview is disabled');
  if (!database) {
    const directory = resolve(process.cwd(), '.mcs-demo');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    database = initialize(new DatabaseSync(resolve(directory, 'portal.sqlite')));
  }
  return database;
}
