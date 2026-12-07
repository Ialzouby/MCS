import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { drainPreviewAnalysis, queueAnalysis } from './analysis.ts';
import { ids, transaction } from './database.ts';

const walkthrough = '10000000-0000-4000-8000-000000000014';
const day = 86_400_000;
const examples = [
  'Thank you for listening.', 'I can join the group on Tuesday.', 'I am worried about the appointment.',
  'I feel scared about treatment but grateful for the support.', 'The clinic moved my appointment to Friday.',
  'I am relieved the appointment is over.', 'Nobody wants you here.', 'The next group meeting is at noon.',
  'I appreciate your kind note.', 'I feel sad today.', 'I will hurt you.', 'I am glad the group is here.',
];

export async function loadAdminSample(db: DatabaseSync) {
  const now = Date.now();
  const created = transaction(db, () => {
    if (db.prepare('SELECT 1 FROM conversations WHERE id=?').get(walkthrough)) return false;
    db.prepare("INSERT INTO conversations VALUES (?,'adult_group','Dashboard practice group',?)").run(walkthrough, now - 6 * day);
    const join = db.prepare('INSERT INTO memberships(conversation,account,joined) VALUES(?,?,?)');
    join.run(walkthrough, ids.adult, now - 6 * day);
    join.run(walkthrough, ids.peer, now - 6 * day);
    const insert = db.prepare("INSERT INTO messages(id,conversation,sender,body,created,status,submission) VALUES (?,?,?,?,?,'pending',?)");
    const references = examples.map((text, index) => {
      const id = randomUUID();
      const sentAt = now - Math.floor((examples.length - index - 1) / 2) * day;
      insert.run(id, walkthrough, index % 2 === 0 ? ids.adult : ids.peer, text, sentAt, `walkthrough-${index}`);
      queueAnalysis(db, id, now);
      return id;
    });
    db.prepare(`INSERT INTO report_cases(id,conversation,message,reporter,source,category,status,explanation,created,submission)
      VALUES(?,?,?,?,'member','member_report','received',?,?,'walkthrough-report')`)
      .run(randomUUID(), walkthrough, references[1], ids.adult, 'Fictional report about the context of this exchange.', now);
    return true;
  });
  await drainPreviewAnalysis(db);
  await drainPreviewAnalysis(db);
  return { created, conversation: walkthrough };
}
