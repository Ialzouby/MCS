import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { type Account, PortalError, rate, textField, value } from './accounts.ts';
import { requireMembership } from './conversations.ts';
import { transaction } from './database.ts';

export function createReport(db: DatabaseSync, account: Account, input: Record<string, unknown>) {
  const conversation = value(input, 'conversation');
  const message = value(input, 'message') || null;
  const explanation = textField(input, 'explanation', 500);
  const submission = value(input, 'submission');
  if (!/^[\w-]{8,100}$/.test(submission)) throw new PortalError(422, 'Invalid report submission ID.');

  return transaction(db, () => {
    const membership = requireMembership(db, account, conversation);
    if (message && !db.prepare(`SELECT 1 FROM messages WHERE id=? AND conversation=? AND (
      (status='released' AND released_at>=?) OR (sender=? AND created>=?)
    )`).get(message, conversation, membership.joined, account.id, membership.joined)) {
      throw new PortalError(404, 'Message was not found.');
    }
    const existing = db.prepare('SELECT id,conversation,message,explanation,status FROM report_cases WHERE reporter=? AND submission=?')
      .get(account.id, submission);
    if (existing) {
      if (existing.conversation !== conversation || existing.message !== message || existing.explanation !== explanation) {
        throw new PortalError(409, 'This report submission ID is already in use.');
      }
      return { id: existing.id, status: existing.status };
    }
    rate(db, 'report-minute', account.id, 10, 60_000);
    const id = randomUUID();
    db.prepare(`INSERT INTO report_cases(id,conversation,message,reporter,source,category,status,explanation,created,submission)
      VALUES (?,?,?,?,'member','member_report','received',?,?,?)`)
      .run(id, conversation, message, account.id, explanation, Date.now(), submission);
    return { id, status: 'received' };
  });
}

export function reportEvidence(db: DatabaseSync, id: string) {
  const report = db.prepare("SELECT id,source,category,status,created FROM report_cases WHERE id=? AND source='member'").get(id);
  if (!report) throw new PortalError(404, 'This test report was not found.');
  return report;
}
