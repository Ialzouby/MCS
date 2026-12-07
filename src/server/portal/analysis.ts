import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { accountById, audit, hasMemberAccess, PortalError } from './accounts.ts';
import { type AnalysisProviders, type Screening, syntheticAnalysisProviders } from './analysis-providers.ts';
import { transaction } from './database.ts';

type Pipeline = 'screening' | 'sentiment';
type Job = { message: string; pipeline: Pipeline; attempts: number; lease: string };
type JobMessage = { id: string; conversation: string; sender: string; body: string; seq: number; status: string };
type JobResult = { pipeline: 'screening'; value: Screening } | { pipeline: 'sentiment'; value: string };
const delays = [60_000, 300_000];
const leaseMs = 30_000;

export function queueAnalysis(db: DatabaseSync, message: string, now: number) {
  const insert = db.prepare("INSERT INTO analysis_jobs(message,pipeline,status,due_at) VALUES (?,?,'pending',?)");
  insert.run(message, 'screening', now);
  insert.run(message, 'sentiment', now);
}

function retrieveMessage(db: DatabaseSync, id: string) {
  return db.prepare('SELECT id,conversation,sender,body,seq,status FROM messages WHERE id=?').get(id) as JobMessage | undefined;
}

function releaseMessage(db: DatabaseSync, message: JobMessage, now: number) {
  const sender = accountById(db, message.sender);
  const membership = db.prepare(`SELECT 1 FROM memberships WHERE conversation=? AND account=? AND ended IS NULL`).get(message.conversation, message.sender);
  const request = db.prepare('SELECT sender,recipient,status FROM requests WHERE conversation=?').get(message.conversation);
  const counterpart = request ? accountById(db, String(request.sender === message.sender ? request.recipient : request.sender)) : undefined;
  const directAllowed = !request || (counterpart && hasMemberAccess(counterpart) && (request.status === 'accepted' ||
    (request.status === 'pending' && message.sender === request.sender)) && !db.prepare(`SELECT 1 FROM blocks
      WHERE (actor=? AND target=?) OR (actor=? AND target=?)`).get(message.sender, counterpart.id, counterpart.id, message.sender));
  if (!sender || !hasMemberAccess(sender) || sender.posting_disabled || !membership || !directAllowed) {
    db.prepare("UPDATE messages SET status='withheld' WHERE id=? AND status IN ('pending','held')").run(message.id);
    return false;
  }
  db.prepare(`UPDATE messages SET status='released',released_at=?,delivery_seq=(
    SELECT COALESCE(MAX(delivery_seq),0)+1 FROM messages WHERE conversation=?
  ) WHERE id=? AND status IN ('pending','held')`).run(now, message.conversation, message.id);
  return true;
}

function flagCase(db: DatabaseSync, message: JobMessage, category: string, severity: string, now: number) {
  const urgent = severity === 'high' || category === 'threat' || category === 'child_safety' || category === 'screening_unavailable';
  db.prepare(`INSERT INTO report_cases(id,conversation,message,source,category,status,explanation,created,severity)
    VALUES(?,?,?,'screening',?,'received',?,?,?) ON CONFLICT DO NOTHING`)
    .run(randomUUID(), message.conversation, message.id, category, `Screening disposition: ${severity}.`, now, urgent ? 'urgent' : 'review');
}

function claim(db: DatabaseSync, pipeline: Pipeline, now: number): Job | undefined {
  return transaction(db, () => {
    const row = db.prepare(`SELECT message,attempts FROM analysis_jobs WHERE pipeline=? AND (
      (status='pending' AND due_at<=?) OR (status='running' AND lease_until<=?)
    ) ORDER BY due_at,message LIMIT 1`).get(pipeline, now, now);
    if (!row) return;
    const job = { message: String(row.message), pipeline, attempts: Number(row.attempts) + 1, lease: randomUUID() };
    db.prepare("UPDATE analysis_jobs SET status='running',attempts=?,lease=?,lease_until=? WHERE message=? AND pipeline=?")
      .run(job.attempts, job.lease, now + leaseMs, job.message, pipeline);
    return job;
  });
}

function saveResult(db: DatabaseSync, job: Job, result: JobResult | undefined, now: number) {
  transaction(db, () => {
    const current = db.prepare("SELECT 1 FROM analysis_jobs WHERE message=? AND pipeline=? AND lease=? AND status='running'")
      .get(job.message, job.pipeline, job.lease);
    if (!current) return;
    const message = retrieveMessage(db, job.message);
    if (!message) return;

    if (!result) {
      const delay = delays[job.attempts - 1];
      if (delay !== undefined) {
        db.prepare("UPDATE analysis_jobs SET status='pending',due_at=?,lease=NULL,lease_until=NULL WHERE message=? AND pipeline=?")
          .run(now + delay, job.message, job.pipeline);
      } else {
        db.prepare("UPDATE analysis_jobs SET status='unavailable',lease=NULL,lease_until=NULL WHERE message=? AND pipeline=?")
          .run(job.message, job.pipeline);
        if (job.pipeline === 'screening' && message.status === 'pending') {
          db.prepare("UPDATE messages SET status='held' WHERE id=?").run(message.id);
          flagCase(db, message, 'screening_unavailable', 'manual review required', now);
        }
      }
      return;
    }

    db.prepare("UPDATE analysis_jobs SET status='complete',result=?,lease=NULL,lease_until=NULL WHERE message=? AND pipeline=?")
      .run(JSON.stringify(result.value), job.message, job.pipeline);
    if (result.pipeline !== 'screening' || message.status !== 'pending') return;

    const { category, severity } = result.value;
    if (category !== 'clear') flagCase(db, message, category, category === 'distress' ? 'support review' : severity, now);
    const hold = severity === 'high' || category === 'threat' || category === 'child_safety';
    if (hold) db.prepare("UPDATE messages SET status='held' WHERE id=?").run(message.id);
    else releaseMessage(db, message, now);
  });
}

async function classify(db: DatabaseSync, job: Job, providers: AnalysisProviders): Promise<JobResult | undefined> {
  const message = retrieveMessage(db, job.message);
  if (!message || job.attempts > delays.length + 1) return;
  if (job.pipeline === 'sentiment') return { pipeline: 'sentiment', value: await providers.sentiment(message.body) };
  const preceding = db.prepare(`SELECT m.sender,m.body FROM messages m JOIN memberships own ON own.conversation=m.conversation
    WHERE m.conversation=? AND own.account=? AND m.seq<? AND m.status='released' AND m.released_at>=own.joined
    ORDER BY m.seq DESC LIMIT 3`).all(message.conversation, message.sender, message.seq)
    .reverse().map(row => ({ text: String(row.body), sameSender: row.sender === message.sender }));
  return { pipeline: 'screening', value: await providers.screen({ text: message.body, preceding }) };
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Analysis timed out')), 8000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export async function drainAnalysis(db: DatabaseSync, providers: AnalysisProviders, clock = Date.now) {
  const pipeline = async (kind: Pipeline) => {
    for (let i = 0; i < 12; i++) {
      const job = claim(db, kind, clock());
      if (!job) return;
      let result: JobResult | undefined;
      try { result = await withTimeout(classify(db, job, providers)); } catch { /* Retry without recording provider payloads or errors. */ }
      saveResult(db, job, result, clock());
    }
  };
  await Promise.all([pipeline('screening'), pipeline('sentiment')]);
}

const previewDrains = new WeakMap<DatabaseSync, Promise<void>>();

export function drainPreviewAnalysis(db: DatabaseSync) {
  const existing = previewDrains.get(db);
  if (existing) return existing;
  const providers = syntheticAnalysisProviders(pipeline => !db.prepare('SELECT 1 FROM settings WHERE key=?').get(`analysis-outage-${pipeline}`));
  const running = drainAnalysis(db, providers).finally(() => previewDrains.delete(db));
  previewDrains.set(db, running);
  return running;
}

export function analysisAvailability(db: DatabaseSync) {
  return { screening: !db.prepare("SELECT 1 FROM settings WHERE key='analysis-outage-screening'").get(),
    sentiment: !db.prepare("SELECT 1 FROM settings WHERE key='analysis-outage-sentiment'").get() };
}

export function setAnalysisAvailability(db: DatabaseSync, pipeline: unknown, available: unknown) {
  if ((pipeline !== 'screening' && pipeline !== 'sentiment') || typeof available !== 'boolean') throw new PortalError(422, 'Choose a preview service and availability.');
  const key = `analysis-outage-${pipeline}`;
  if (available) db.prepare('DELETE FROM settings WHERE key=?').run(key);
  else db.prepare('INSERT OR IGNORE INTO settings VALUES (?,?)').run(key, 'simulated');
}

export function analysisEvidence(db: DatabaseSync, id: string) {
  const message = retrieveMessage(db, id);
  if (!message) throw new PortalError(404, 'This test message was not found.');
  const jobs = db.prepare('SELECT pipeline,status,attempts,due_at,result FROM analysis_jobs WHERE message=?').all(id);
  const caseRow = db.prepare("SELECT id,category,status FROM report_cases WHERE message=? AND source='screening'").get(id);
  return {
    id, delivery: message.status,
    jobs: Object.fromEntries(jobs.map(row => [String(row.pipeline), { status: row.status, attempts: row.attempts,
      nextRetry: row.status === 'pending' && Number(row.attempts) > 0 ? row.due_at : null,
      result: row.result ? JSON.parse(String(row.result)) : null }])),
    case: caseRow ?? null,
  };
}

export function retryPreviewAnalysis(db: DatabaseSync, id: string) {
  const update = db.prepare("UPDATE analysis_jobs SET due_at=? WHERE message=? AND status='pending' AND attempts>0").run(Date.now(), id);
  if (!update.changes) throw new PortalError(409, 'There is no scheduled retry for this message.');
}

export function decideHeldMessage(db: DatabaseSync, id: string, action: unknown, now: number) {
  if (action !== 'release' && action !== 'withhold') throw new PortalError(422, 'Choose release or withhold.');
  const message = retrieveMessage(db, id);
  if (!message || message.status !== 'held') throw new PortalError(409, 'This message is not held.');
  const delivered = action === 'release' && releaseMessage(db, message, now);
  if (action === 'withhold') db.prepare("UPDATE messages SET status='withheld' WHERE id=?").run(id);
  return delivered ? 'released' : 'withheld';
}

export function decidePreviewHold(db: DatabaseSync, id: string, action: unknown) {
  transaction(db, () => {
    if (db.prepare("SELECT 1 FROM report_cases WHERE message=? AND assigned_to IS NOT NULL AND status<>'resolved'").get(id)) {
      throw new PortalError(409, 'Review this assigned hold from the admin dashboard.');
    }
    const now = Date.now();
    const result = decideHeldMessage(db, id, action, now);
    db.prepare("UPDATE report_cases SET status='resolved',resolved_at=? WHERE message=? AND source='screening' AND assigned_to IS NULL").run(now, id);
    audit(db, 'local-preview-operator', `message-${result}`, id);
  });
}
