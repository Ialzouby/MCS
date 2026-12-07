import type { DatabaseSync } from 'node:sqlite';

const applicationSchema = `CREATE TABLE applications (
  account TEXT PRIMARY KEY REFERENCES accounts(id),
  status TEXT NOT NULL CHECK(status IN ('pending','approved','declined','needs_information')),
  connections TEXT NOT NULL, reason TEXT NOT NULL, referral TEXT NOT NULL, rules TEXT NOT NULL,
  submitted INTEGER NOT NULL, decided INTEGER, follow_up TEXT
)`;

const caseSchema = `CREATE TABLE report_cases (
  id TEXT PRIMARY KEY, conversation TEXT NOT NULL REFERENCES conversations(id),
  message TEXT REFERENCES messages(id) ON DELETE SET NULL, reporter TEXT REFERENCES accounts(id),
  source TEXT NOT NULL CHECK(source IN ('member','screening')), category TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('received','triaged','assigned','in_review','resolved','appealed')),
  explanation TEXT NOT NULL, created INTEGER NOT NULL, submission TEXT,
  severity TEXT NOT NULL DEFAULT 'review' CHECK(severity IN ('review','urgent')),
  assigned_to TEXT REFERENCES accounts(id), first_reviewed INTEGER, resolved_at INTEGER, resolution TEXT,
  UNIQUE(reporter,submission)
)`;

export function migrateAdminSchema(db: DatabaseSync) {
  const accounts = db.prepare('PRAGMA table_info(accounts)').all();
  if (!accounts.some(column => column.name === 'posting_disabled')) db.exec('ALTER TABLE accounts ADD COLUMN posting_disabled INTEGER NOT NULL DEFAULT 0');
  if (!accounts.some(column => column.name === 'removed_at')) db.exec('ALTER TABLE accounts ADD COLUMN removed_at INTEGER');

  if (!db.prepare('PRAGMA table_info(applications)').all().some(column => column.name === 'follow_up')) {
    db.exec(`ALTER TABLE applications RENAME TO applications_phase3;
      ${applicationSchema};
      INSERT INTO applications(account,status,connections,reason,referral,rules,submitted,decided)
        SELECT account,status,connections,reason,referral,rules,submitted,decided FROM applications_phase3;
      DROP TABLE applications_phase3;`);
  }
  if (!db.prepare('PRAGMA table_info(report_cases)').all().some(column => column.name === 'assigned_to')) {
    db.exec(`ALTER TABLE report_cases RENAME TO report_cases_phase3;
      ${caseSchema};
      INSERT INTO report_cases(id,conversation,message,reporter,source,category,status,explanation,created,submission,severity)
        SELECT id,conversation,message,reporter,source,category,status,explanation,created,submission,
          CASE WHEN category IN ('threat','child_safety','screening_unavailable') OR explanation='Screening disposition: high.'
          THEN 'urgent' ELSE 'review' END FROM report_cases_phase3;
      DROP TABLE report_cases_phase3;
      CREATE UNIQUE INDEX report_one_screening_case ON report_cases(message) WHERE source='screening' AND message IS NOT NULL;`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS admin_grants (
      account TEXT PRIMARY KEY REFERENCES accounts(id), safeguarding INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS case_events (
      id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES report_cases(id), actor TEXT NOT NULL REFERENCES accounts(id),
      action TEXT NOT NULL, note TEXT NOT NULL, created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS case_events_by_case ON case_events(case_id,created);
    CREATE TABLE IF NOT EXISTS account_notices (
      id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), case_id TEXT NOT NULL REFERENCES report_cases(id),
      action TEXT NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS account_notices_by_account ON account_notices(account,created);`);
}
