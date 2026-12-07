import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { accountById, adminGrant, audit, PortalError, textField, value, type Account } from './accounts.ts';
import { analysisAvailability, decideHeldMessage } from './analysis.ts';
import { transaction } from './database.ts';

const dayMs = 86_400_000;
const minimumSentimentCount = 10;
const labels = ['positive', 'negative', 'neutral', 'mixed'] as const;
const states = new Set(['received', 'triaged', 'assigned', 'in_review', 'resolved', 'appealed']);
type Input = Record<string, unknown>;
type CaseRow = {
  id: string; message: string | null; status: string; assigned_to: string | null; kind: string;
  category: string; severity: string; source: string; created: number; first_reviewed: number | null; resolved_at: number | null;
};

export function dashboardOverview(db: DatabaseSync, days: 7 | 30) {
  const now = Date.now();
  const today = Math.floor(now / dayMs);
  const start = (today - days + 1) * dayMs;
  const counts = db.prepare(`SELECT
    (SELECT COUNT(*) FROM applications WHERE status='pending') AS pendingApplications,
    (SELECT COUNT(*) FROM applications WHERE status='needs_information') AS followUps,
    (SELECT COUNT(*) FROM accounts WHERE role='member' AND status='active' AND removed_at IS NULL
      AND (transition_at IS NULL OR transition_at>?)) AS activeMembers,
    (SELECT COUNT(*) FROM messages WHERE created>=?) AS messages,
    (SELECT COUNT(DISTINCT m.conversation) FROM messages m JOIN conversations c ON c.id=m.conversation
      WHERE m.created>=? AND c.kind IN ('adult_group','teen_group')) AS activeGroups,
    (SELECT COUNT(*) FROM report_cases WHERE status<>'resolved') AS openCases,
    (SELECT COUNT(*) FROM report_cases WHERE status<>'resolved' AND severity='urgent') AS urgentCases,
    (SELECT COUNT(*) FROM report_cases WHERE source='member' AND created>=?) AS memberReports,
    (SELECT COUNT(*) FROM report_cases WHERE source='screening' AND created>=?) AS screeningFlags,
    (SELECT ROUND(AVG(first_reviewed-created)/60000) FROM report_cases WHERE created>=? AND first_reviewed IS NOT NULL) AS reviewMinutes`
  ).get(now, start, start, start, start, start);

  const trendRows = db.prepare(`SELECT CAST(created/86400000 AS INTEGER) AS bucket,COUNT(*) AS total
    FROM messages WHERE created>=? GROUP BY bucket`).all(start);
  const totals = new Map(trendRows.map(row => [Number(row.bucket), Number(row.total)]));
  const activity = Array.from({ length: days }, (_, index) => {
    const bucket = today - days + 1 + index;
    return { date: new Date(bucket * dayMs).toISOString().slice(0, 10), total: totals.get(bucket) ?? 0 };
  });

  const coverage = db.prepare(`SELECT
      COUNT(*) FILTER(WHERE j.status='complete') AS analyzed,
      COUNT(*) FILTER(WHERE j.status IN ('pending','running')) AS pending,
      COUNT(*) FILTER(WHERE j.status='unavailable') AS unavailable
    FROM analysis_jobs j JOIN messages m ON m.id=j.message WHERE j.pipeline='sentiment' AND m.created>=?`).get(start);
  const analyzed = Number(coverage?.analyzed ?? 0);
  const breakdown = analyzed >= minimumSentimentCount ? labels.map(label => ({ label, count: Number(db.prepare(`SELECT COUNT(*) AS count
    FROM analysis_jobs j JOIN messages m ON m.id=j.message WHERE j.pipeline='sentiment'
    AND j.status='complete' AND j.result=? AND m.created>=?`).get(JSON.stringify(label), start)?.count ?? 0) })) : null;
  const screeningPending = Number(db.prepare("SELECT COUNT(*) AS count FROM analysis_jobs WHERE pipeline='screening' AND status IN ('pending','running')").get()?.count ?? 0);

  return { days, counts, activity, sentiment: { analyzed, pending: Number(coverage?.pending ?? 0), unavailable: Number(coverage?.unavailable ?? 0),
    minimum: minimumSentimentCount, breakdown }, services: { ...analysisAvailability(db), screeningPending } };
}

export function applicationsForReview(db: DatabaseSync, filter: string) {
  if (!['pending', 'needs_information', 'approved', 'declined', 'all'].includes(filter)) throw new PortalError(422, 'Choose an application status.');
  return db.prepare(`SELECT p.account AS id,a.name,a.cohort,p.status,p.submitted,p.decided FROM applications p
    JOIN accounts a ON a.id=p.account WHERE (?='all' OR p.status=?) ORDER BY p.submitted DESC LIMIT 100`).all(filter, filter);
}

export function applicationForReview(db: DatabaseSync, id: string, owner: Account) {
  const row = db.prepare(`SELECT p.account AS id,a.name,a.email,a.cohort,a.verified,a.transition_at AS reviewDate,
    p.status,p.connections,p.reason,p.referral,p.rules,p.submitted,p.decided,p.follow_up AS followUp
    FROM applications p JOIN accounts a ON a.id=p.account WHERE p.account=?`).get(id);
  if (!row) throw new PortalError(404, 'Application not found.');
  audit(db, owner.id, 'application-viewed', id);
  return { ...row, connections: JSON.parse(String(row.connections)) as string[] };
}

function isSafeguarded(kind: string, category: string) {
  return kind === 'teen_group' || kind === 'teen_support' || category === 'child_safety';
}

export function caseQueue(db: DatabaseSync, owner: Account, filter: string) {
  if (!states.has(filter) && filter !== 'open' && filter !== 'all') throw new PortalError(422, 'Choose a case status.');
  const safeguarding = Number(adminGrant(db, owner)?.safeguarding ?? 0);
  return db.prepare(`SELECT r.id,r.source,r.category,r.status,r.severity,r.created,r.assigned_to AS assignedTo,c.kind
    FROM report_cases r JOIN conversations c ON c.id=r.conversation
    WHERE (?=1 OR (c.kind NOT IN ('teen_group','teen_support') AND r.category<>'child_safety'))
    AND (?='all' OR (?='open' AND r.status<>'resolved') OR r.status=?)
    ORDER BY (r.status='resolved'),(r.severity<>'urgent'),r.created LIMIT 100`).all(safeguarding, filter, filter, filter);
}

function caseRow(db: DatabaseSync, id: string, owner: Account) {
  const row = db.prepare(`SELECT r.id,r.message,r.status,r.assigned_to,r.category,r.severity,r.source,r.created,r.first_reviewed,r.resolved_at,c.kind
    FROM report_cases r JOIN conversations c ON c.id=r.conversation WHERE r.id=?`).get(id) as CaseRow | undefined;
  if (!row || (isSafeguarded(row.kind, row.category) && !adminGrant(db, owner)?.safeguarding)) throw new PortalError(404, 'Case not found.');
  return row;
}

function selectedMessage(db: DatabaseSync, id: string | null) {
  return id ? db.prepare(`SELECT m.id,m.sender,m.status,m.body,m.created,a.name AS sender_name,a.role,a.status AS account_status,
    a.posting_disabled,a.removed_at FROM messages m JOIN accounts a ON a.id=m.sender WHERE m.id=?`).get(id) : undefined;
}

export function caseForReview(db: DatabaseSync, id: string, owner: Account) {
  const row = caseRow(db, id, owner);
  const summary = { id: row.id, status: row.status, severity: row.severity, assignedTo: row.assigned_to, kind: row.kind,
    category: row.category, source: row.source, created: row.created, scoped: row.assigned_to === owner.id };
  if (!summary.scoped) return { ...summary, evidence: null, timeline: [] };
  const notes = db.prepare('SELECT explanation,resolution FROM report_cases WHERE id=?').get(id);
  const message = selectedMessage(db, row.message);
  const jobs = row.message ? db.prepare('SELECT pipeline,status,result FROM analysis_jobs WHERE message=?').all(row.message) : [];
  const timeline = db.prepare(`SELECT e.action,e.note,e.created,a.name FROM case_events e JOIN accounts a ON a.id=e.actor
    WHERE e.case_id=? ORDER BY e.created,e.rowid`).all(id);
  audit(db, owner.id, 'case-evidence-viewed', id);
  return { ...summary, evidence: { ...notes, message: message ? {
    id: message.id, body: message.body, status: message.status, sender: message.sender_name, time: message.created,
    canActOnAccount: message.role === 'member' && message.sender !== owner.id && message.removed_at === null,
    postingDisabled: Boolean(message.posting_disabled), accountStatus: message.account_status,
    analysis: Object.fromEntries(jobs.map(job => [String(job.pipeline), { status: job.status, result: job.result ? JSON.parse(String(job.result)) : null }])),
  } : null }, timeline };
}

function caseEvent(db: DatabaseSync, id: string, actor: string, action: string, note: string, now: number) {
  db.prepare('INSERT INTO case_events VALUES (?,?,?,?,?,?)').run(randomUUID(), id, actor, action, note, now);
  audit(db, actor, `case-${action}`, id);
}

function notice(db: DatabaseSync, account: string, id: string, action: string, message: string, now: number) {
  db.prepare('INSERT INTO account_notices VALUES (?,?,?,?,?,?)').run(randomUUID(), account, id, action, message, now);
}

const memberActions = new Map([
  ['warn', 'A reviewer issued a warning for a message linked to this case.'],
  ['restrict', 'A reviewer restricted sending new messages and requests.'],
  ['restore_posting', 'A reviewer restored your ability to send messages and requests.'],
  ['suspend', 'A reviewer suspended access to the community.'],
  ['reinstate', 'A reviewer restored access to the community. Sign in again to continue.'],
  ['remove_account', 'A reviewer removed your access to the community.'],
]);

export function reviewCase(db: DatabaseSync, id: string, owner: Account, input: Input) {
  const action = value(input, 'action');
  const note = textField(input, 'review note', 1000, !['claim', 'start'].includes(action));
  const now = Date.now();
  transaction(db, () => {
    const row = caseRow(db, id, owner);
    if (action === 'claim') {
      if (!['received','triaged'].includes(row.status) || row.assigned_to) throw new PortalError(409, 'This case is already assigned or closed.');
      db.prepare("UPDATE report_cases SET status='assigned',assigned_to=?,first_reviewed=COALESCE(first_reviewed,?) WHERE id=?").run(owner.id, now, id);
      if (row.status === 'received') caseEvent(db, id, owner.id, 'triaged', 'Priority verified before assignment.', now);
      caseEvent(db, id, owner.id, 'assigned', 'Assigned to the current reviewer.', now);
      return;
    }
    if (row.assigned_to !== owner.id) throw new PortalError(404, 'This case is outside your evidence scope.');
    if (action === 'start') {
      if (row.status !== 'assigned' && row.status !== 'appealed') throw new PortalError(409, 'This case is not ready to open for review.');
      db.prepare("UPDATE report_cases SET status='in_review' WHERE id=?").run(id);
    } else if (action === 'record_appeal') {
      if (row.status !== 'resolved') throw new PortalError(409, 'An appeal requires a resolved case.');
      db.prepare("UPDATE report_cases SET status='appealed' WHERE id=?").run(id);
    } else {
      if (row.status !== 'in_review') throw new PortalError(409, 'Open this case for review before applying a decision.');
      const message = selectedMessage(db, row.message);
      if (action === 'resolve') {
        if (message?.status === 'held') throw new PortalError(409, 'Decide whether to release or withhold the held message first.');
        db.prepare("UPDATE report_cases SET status='resolved',resolved_at=?,resolution=? WHERE id=?").run(now, note, id);
      } else if (action === 'mark_urgent') {
        db.prepare("UPDATE report_cases SET severity='urgent' WHERE id=?").run(id);
      } else if (action === 'release' || action === 'withhold') {
        if (!message) throw new PortalError(422, 'This case has no held message.');
        const outcome = decideHeldMessage(db, String(message.id), action, now);
        caseEvent(db, id, owner.id, outcome, note, now);
        return;
      } else if (action === 'remove_message') {
        if (!message || message.status !== 'released') throw new PortalError(409, 'This case has no delivered message to remove.');
        db.prepare("UPDATE messages SET status='withheld' WHERE id=?").run(String(message.id));
        notice(db, String(message.sender), id, action, 'A reviewer removed a delivered message linked to this case.', now);
      } else if (memberActions.has(action)) {
        const subject = message && accountById(db, String(message.sender));
        if (!subject || subject.id === owner.id || subject.role !== 'member' || subject.removed_at !== null) throw new PortalError(422, 'This case does not target an eligible member account.');
        if (action === 'restrict' || action === 'restore_posting') {
          db.prepare('UPDATE accounts SET posting_disabled=? WHERE id=?').run(Number(action === 'restrict'), subject.id);
        } else if (action === 'reinstate') {
          const latest = db.prepare(`SELECT case_id FROM account_notices WHERE account=? AND action='suspend' ORDER BY created DESC,rowid DESC LIMIT 1`).get(subject.id);
          if (subject.status !== 'suspended' || latest?.case_id !== id) throw new PortalError(409, 'Review the case that most recently suspended this account.');
          db.prepare("UPDATE accounts SET status='active' WHERE id=?").run(subject.id);
        } else if (action === 'suspend' || action === 'remove_account') {
          db.prepare("UPDATE accounts SET status='suspended',removed_at=? WHERE id=?").run(action === 'remove_account' ? now : null, subject.id);
          db.prepare('DELETE FROM sessions WHERE account=?').run(subject.id);
          if (action === 'remove_account') db.prepare('UPDATE memberships SET ended=? WHERE account=? AND ended IS NULL').run(now, subject.id);
        }
        notice(db, subject.id, id, action, memberActions.get(action)!, now);
      } else throw new PortalError(422, 'Choose a review action.');
    }
    caseEvent(db, id, owner.id, action, note, now);
  });
}

export function accountUpdates(db: DatabaseSync, account: Account) {
  const notices = db.prepare(`SELECT n.id,n.case_id AS caseId,n.action,n.message,n.created,r.status FROM account_notices n
    JOIN report_cases r ON r.id=n.case_id WHERE n.account=? ORDER BY n.created DESC LIMIT 30`).all(account.id);
  const reports = db.prepare(`SELECT id,status,created FROM report_cases WHERE reporter=? AND source='member' ORDER BY created DESC LIMIT 30`).all(account.id);
  return { notices, reports };
}

export function submitAppeal(db: DatabaseSync, account: Account, id: string, input: Input) {
  const note = textField(input, 'appeal', 600);
  transaction(db, () => {
    if (!db.prepare('SELECT 1 FROM account_notices WHERE account=? AND case_id=?').get(account.id, id)) throw new PortalError(404, 'No account decision was found for this case.');
    const result = db.prepare("UPDATE report_cases SET status='appealed' WHERE id=? AND status='resolved' AND assigned_to IS NOT NULL").run(id);
    if (!result.changes) throw new PortalError(409, 'This case is not eligible for an appeal right now.');
    caseEvent(db, id, account.id, 'appealed', note, Date.now());
  });
}
