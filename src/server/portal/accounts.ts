import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { connections, guidelineVersion } from '../../content/community.ts';
import { demoAccounts, hash, ids, passwordHash, token, transaction, verifyPassword } from './database.ts';

export class PortalError extends Error {
  readonly status: number;
  readonly retry?: number;

  constructor(status: number, message: string, retry?: number) {
    super(message);
    this.status = status;
    this.retry = retry;
  }
}

export type Account = {
  id: string; email: string; name: string; handle: string; cohort: 'adult' | 'teen'; role: 'member' | 'staff';
  status: 'applicant' | 'active' | 'suspended'; requests: number; verified: number; password_hash: string; transition_at: number | null;
  posting_disabled: number; removed_at: number | null;
};

type Input = Record<string, unknown>;
const minute = 60_000;
const hour = 60 * minute;
export const sessionSeconds = 8 * 60 * 60;

export function setting(db: DatabaseSync, key: string) {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key);
  if (!row) throw new Error('Preview fixture is missing');
  return String(row.value);
}

export function value(input: Input, key: string) {
  return typeof input[key] === 'string' ? input[key] : '';
}

export function textField(input: Input, key: string, maximum: number, required = true) {
  const result = value(input, key).trim();
  if ((required && !result) || Array.from(result).length > maximum) {
    throw new PortalError(422, `Check the ${key} field and try again.`);
  }
  return result;
}

export function accountById(db: DatabaseSync, id: string) {
  return db.prepare('SELECT * FROM accounts WHERE id=?').get(id) as Account | undefined;
}

function emailField(input: Input) {
  const email = value(input, 'email').trim().toLowerCase();
  if (!/^[a-z0-9._+-]{1,64}@example\.test$/.test(email)) {
    throw new PortalError(422, 'Use a fictional email address ending in @example.test.');
  }
  return email;
}

function passwordField(input: Input) {
  const password = value(input, 'password');
  if (password.length < 12 || password.length > 128) throw new PortalError(422, 'Use a password with 12–128 characters.');
  return password;
}

export function audit(db: DatabaseSync, actor: string, action: string, subject: string) {
  db.prepare('INSERT INTO audit VALUES (?,?,?,?,?)').run(randomUUID(), actor, action, subject, Date.now());
}

export function rate(db: DatabaseSync, action: string, subject: string, maximum: number, window: number) {
  const now = Date.now();
  const key = `${action}:${createHmac('sha256', setting(db, 'fixture-operator')).update(subject).digest('hex')}`;
  const count = db.prepare('SELECT COUNT(*) AS count FROM attempts WHERE key=? AND time>?').get(key, now - window);
  if (Number(count?.count) >= maximum) throw new PortalError(429, 'Too many attempts. Try again later.', Math.ceil(window / 1000));
  db.prepare('DELETE FROM attempts WHERE time<=?').run(now - 24 * hour);
  db.prepare('INSERT INTO attempts VALUES (?,?)').run(key, now);
}

function rateAuth(db: DatabaseSync, action: 'signup' | 'login' | 'email', email: string) {
  const limits = action === 'signup' ? [5, 3, hour, 24 * hour] : action === 'login' ? [50, 10, 15 * minute, 15 * minute] : [20, 3, hour, hour];
  transaction(db, () => {
    rate(db, `${action}-ip`, 'loopback', limits[0], limits[2]);
    rate(db, `${action}-email`, email, limits[1], limits[3]);
  });
}

function addMail(db: DatabaseSync, account: string, purpose: 'verify' | 'recover') {
  const code = token();
  const now = Date.now();
  db.prepare('UPDATE demo_mail SET used=1 WHERE account=? AND purpose=? AND used=0').run(account, purpose);
  db.prepare('INSERT INTO demo_mail VALUES (?,?,?,?,?,0,?)').run(hash(code), code, account, purpose, now + hour, now);
}

export function issueInvite(db: DatabaseSync) {
  const invite = `MCS-${token()}`;
  db.prepare('INSERT INTO invites(digest,expires) VALUES (?,?)').run(hash(invite), Date.now() + hour);
  return invite;
}

function teenReviewDate(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new PortalError(422, 'Enter the month and year you turn 18.');
  const [year, monthNumber] = month.split('-').map(Number);
  const date = Date.UTC(year, monthNumber, 1);
  const now = new Date();
  if (date <= now.getTime() || date > Date.UTC(now.getUTCFullYear() + 5, now.getUTCMonth() + 1, 1)) {
    throw new PortalError(422, 'Check the month and year you turn 18.');
  }
  return date;
}

export function signup(db: DatabaseSync, input: Input) {
  const email = emailField(input);
  const password = passwordField(input);
  const name = textField(input, 'display name', 60);
  const cohort = value(input, 'cohort');
  if (cohort !== 'adult' && cohort !== 'teen') throw new PortalError(422, 'The community is for people age 13 and over.');
  const transition = cohort === 'teen' ? teenReviewDate(value(input, 'eighteenth month')) : null;
  rateAuth(db, 'signup', email);
  return transaction(db, () => {
    const invite = db.prepare('SELECT * FROM invites WHERE digest=? AND used=0 AND expires>?').get(hash(value(input, 'invite').trim()), Date.now());
    if (!invite) throw new PortalError(422, 'Use a current test invitation.');
    const existing = db.prepare('SELECT id,verified FROM accounts WHERE email=?').get(email);
    if (existing) {
      if (!existing.verified) addMail(db, String(existing.id), 'verify');
      return;
    }
    const id = randomUUID();
    db.prepare(`INSERT INTO accounts (id,email,password_hash,name,handle,cohort,role,status,transition_at)
      VALUES (?,?,?,?,?,?,'member','applicant',?)`).run(id, email, passwordHash(password), name, `mcs-${token().slice(0, 9).toLowerCase()}`, cohort, transition);
    db.prepare('UPDATE invites SET used=1 WHERE digest=?').run(String(invite.digest));
    addMail(db, id, 'verify');
  });
}

export function requestMail(db: DatabaseSync, input: Input, purpose: 'verify' | 'recover') {
  const email = emailField(input);
  rateAuth(db, 'email', email);
  transaction(db, () => {
    const account = db.prepare('SELECT id,verified,status FROM accounts WHERE email=?').get(email);
    if (account && account.status !== 'suspended' && Boolean(account.verified) === (purpose === 'recover')) {
      addMail(db, String(account.id), purpose);
    }
  });
}

export function redeemMail(db: DatabaseSync, input: Input, purpose: 'verify' | 'recover') {
  transaction(db, () => {
    const code = hash(value(input, 'code'));
    const ticket = db.prepare('SELECT account FROM demo_mail WHERE digest=? AND purpose=? AND used=0 AND expires>?').get(code, purpose, Date.now());
    if (!ticket) throw new PortalError(422, 'This link has expired or has already been used.');
    const id = String(ticket.account);
    if (purpose === 'verify') db.prepare('UPDATE accounts SET verified=1 WHERE id=?').run(id);
    else {
      db.prepare('UPDATE accounts SET password_hash=? WHERE id=?').run(passwordHash(passwordField(input)), id);
      db.prepare('DELETE FROM sessions WHERE account=?').run(id);
    }
    db.prepare("UPDATE demo_mail SET used=1,value='' WHERE digest=?").run(code);
  });
}

export function login(db: DatabaseSync, input: Input) {
  const email = emailField(input);
  const supplied = value(input, 'password');
  rateAuth(db, 'login', email);
  const account = db.prepare('SELECT * FROM accounts WHERE email=?').get(email) as Account | undefined;
  if (!account || supplied.length > 128 || !verifyPassword(supplied, account.password_hash) || account.status === 'suspended') {
    throw new PortalError(401, 'The email or password did not match an active test account.');
  }
  if (!account.verified) throw new PortalError(403, 'Verify your email in the preview mailbox before signing in.');
  if (account.role === 'staff' && value(input, 'staff code') !== setting(db, 'fixture-staff-code')) {
    throw new PortalError(403, 'Enter the second-factor code for this synthetic reviewer account.');
  }
  const session = token();
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(hash(session), account.id, Date.now() + sessionSeconds * 1000, Number(account.role === 'staff'));
  return session;
}

export function currentAccount(db: DatabaseSync, session: string) {
  if (!session) return undefined;
  return db.prepare(`SELECT a.* FROM accounts a JOIN sessions s ON s.account=a.id
    WHERE s.digest=? AND s.expires>? AND a.verified=1 AND a.status<>'suspended' AND (a.role<>'staff' OR s.mfa=1)`)
    .get(hash(session), Date.now()) as Account | undefined;
}

export function requireAccount(db: DatabaseSync, session: string) {
  const account = currentAccount(db, session);
  if (!account) throw new PortalError(401, 'Sign in to continue.');
  return account;
}

export function hasMemberAccess(account: Account) {
  return account.status === 'active' && account.removed_at === null &&
    !(account.cohort === 'teen' && account.transition_at !== null && account.transition_at <= Date.now());
}

export function adminGrant(db: DatabaseSync, account: Account) {
  return account.role === 'staff' && hasMemberAccess(account)
    ? db.prepare('SELECT safeguarding FROM admin_grants WHERE account=?').get(account.id) : undefined;
}

export function requireAdmin(db: DatabaseSync, session: string) {
  const account = requireAccount(db, session);
  if (!adminGrant(db, account)) throw new PortalError(403, 'The dashboard is limited to authorized administrators.');
  return account;
}

export function requireMember(db: DatabaseSync, session: string) {
  const account = requireAccount(db, session);
  if (!hasMemberAccess(account)) throw new PortalError(403, 'Your membership is awaiting review.');
  return account;
}

export function accountView(db: DatabaseSync, account: Account) {
  const application = db.prepare('SELECT status,submitted,follow_up FROM applications WHERE account=?').get(account.id);
  return { id: account.id, name: account.name, handle: account.handle, role: account.role, cohort: account.cohort,
    requests: Boolean(account.requests), canMessage: hasMemberAccess(account), application: application?.status ?? 'draft',
    followUp: application?.follow_up ?? null, canPost: !account.posting_disabled, admin: Boolean(adminGrant(db, account)) };
}

export function apply(db: DatabaseSync, account: Account, input: Input) {
  const choices = input.connections;
  if (!Array.isArray(choices) || !choices.length || choices.length > connections.length ||
      new Set(choices).size !== choices.length || !choices.every(choice => connections.includes(choice))) {
    throw new PortalError(422, 'Choose the options that describe your connection to cancer.');
  }
  if (input.agreement !== true) throw new PortalError(422, 'Accept the community guidelines before submitting.');
  const reason = textField(input, 'reason', 500);
  const referral = textField(input, 'referral', 200, false);
  transaction(db, () => {
    const current = accountById(db, account.id);
    const existing = db.prepare('SELECT status FROM applications WHERE account=?').get(account.id);
    if (current?.status !== 'applicant' || (existing && existing.status !== 'needs_information')) {
      throw new PortalError(409, 'An application is already on file.');
    }
    db.prepare(`INSERT INTO applications(account,status,connections,reason,referral,rules,submitted) VALUES (?,'pending',?,?,?,?,?)
      ON CONFLICT(account) DO UPDATE SET status='pending',connections=excluded.connections,reason=excluded.reason,
      referral=excluded.referral,rules=excluded.rules,submitted=excluded.submitted,decided=NULL,follow_up=NULL`)
      .run(account.id, JSON.stringify(choices), reason, referral, guidelineVersion, Date.now());
  });
}

export function requireOperator(db: DatabaseSync, input: Input) {
  const given = Buffer.from(hash(value(input, 'operator')));
  const expected = Buffer.from(hash(setting(db, 'fixture-operator')));
  if (!timingSafeEqual(given, expected)) throw new PortalError(403, 'Use the local review controls.');
}

export function reviewApplication(db: DatabaseSync, input: Input) {
  requireOperator(db, input);
  decideApplication(db, value(input, 'id'), 'local-preview-operator', input);
}

export function decideApplication(db: DatabaseSync, id: string, actor: string, input: Input) {
  const decision = value(input, 'decision');
  if (decision !== 'approved' && decision !== 'declined' && decision !== 'needs_information') {
    throw new PortalError(422, 'Choose an application decision.');
  }
  const followUp = textField(input, 'follow-up', 400, decision === 'needs_information');
  transaction(db, () => {
    const result = db.prepare("UPDATE applications SET status=?,decided=?,follow_up=? WHERE account=? AND status='pending'")
      .run(decision, Date.now(), followUp || null, id);
    if (!result.changes) throw new PortalError(409, 'This application has already been reviewed.');
    if (decision === 'approved') {
      const account = accountById(db, id);
      if (!account?.verified || account.status !== 'applicant') throw new PortalError(409, 'This test account is not eligible for approval.');
      db.prepare("UPDATE accounts SET status='active' WHERE id=?").run(id);
      db.prepare('INSERT INTO memberships(conversation,account,joined) VALUES(?,?,?)').run(account.cohort === 'teen' ? ids.teenGroup : ids.adultGroup, id, Date.now());
    }
    audit(db, actor, `application-${decision}`, id);
  });
}

export function demoView(db: DatabaseSync) {
  const mail = db.prepare(`SELECT m.value AS code,m.purpose,a.email FROM demo_mail m JOIN accounts a ON a.id=m.account
    WHERE m.used=0 AND m.expires>? ORDER BY m.created DESC LIMIT 15`).all(Date.now());
  const applications = db.prepare(`SELECT a.id,a.name,a.email,a.cohort FROM applications p JOIN accounts a ON a.id=p.account
    WHERE p.status='pending' ORDER BY p.submitted`).all();
  return { operator: setting(db, 'fixture-operator'), password: setting(db, 'fixture-password'), staffCode: setting(db, 'fixture-staff-code'),
    accounts: demoAccounts.map(({ id, name, cohort, role, status, handle }) => ({ name, cohort, role, status, handle,
      admin: Boolean(db.prepare('SELECT 1 FROM admin_grants WHERE account=?').get(id)), email: `${handle}@example.test` })), mail, applications };
}
