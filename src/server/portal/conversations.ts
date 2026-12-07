import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { accountById, hasMemberAccess, PortalError, rate, value, type Account } from './accounts.ts';
import { queueAnalysis } from './analysis.ts';
import { transaction } from './database.ts';

type Input = Record<string, unknown>;
type Kind = 'adult_dm' | 'adult_group' | 'teen_group' | 'teen_support';
type RequestState = 'pending' | 'accepted' | 'declined' | 'blocked';
type RequestRow = { id: string; conversation: string; sender: string; recipient: string; status: RequestState };
type Membership = { id: string; kind: Kind; title: string; joined: number; muted: number; seen: number };
const minute = 60_000;

function blocked(db: DatabaseSync, left: string, right: string) {
  return Boolean(db.prepare('SELECT 1 FROM blocks WHERE (actor=? AND target=?) OR (actor=? AND target=?)').get(left, right, right, left));
}

function relationship(db: DatabaseSync, conversation: string) {
  return db.prepare('SELECT * FROM requests WHERE conversation=?').get(conversation) as RequestRow | undefined;
}

function canAccessKind(account: Account, kind: Kind) {
  if (!hasMemberAccess(account)) return false;
  if (kind === 'teen_support') return account.cohort === 'teen' || account.role === 'staff';
  if (kind === 'teen_group') return account.cohort === 'teen' && account.role === 'member';
  return account.cohort === 'adult' && account.role === 'member';
}

export function requireMembership(db: DatabaseSync, account: Account, id: string) {
  const row = db.prepare(`SELECT c.id,c.kind,c.title,m.joined,m.muted,m.seen FROM conversations c
    JOIN memberships m ON m.conversation=c.id WHERE c.id=? AND m.account=? AND m.ended IS NULL`)
    .get(id, account.id) as Membership | undefined;
  if (!row || !canAccessKind(account, row.kind)) throw new PortalError(404, 'Conversation was not found.');
  const request = row.kind === 'adult_dm' ? relationship(db, row.id) : undefined;
  if (row.kind === 'adult_dm' && (!request || (request.status !== 'pending' && request.status !== 'accepted'))) {
    throw new PortalError(404, 'Conversation was not found.');
  }
  if (request?.status === 'pending' && request.recipient === account.id &&
    !db.prepare("SELECT 1 FROM messages WHERE conversation=? AND sender=? AND status='released'").get(id, request.sender)) {
    throw new PortalError(404, 'Conversation was not found.');
  }
  return { ...row, request };
}

function describe(db: DatabaseSync, member: ReturnType<typeof requireMembership>, account: Account) {
  const request = member.request;
  const partnerId = request ? (account.id === request.sender ? request.recipient : request.sender) : undefined;
  const partner = partnerId ? accountById(db, partnerId) : undefined;
  const stopped = partnerId ? blocked(db, account.id, partnerId) : false;
  const canSend = !account.posting_disabled && (request ? request.status === 'accepted' && !stopped && Boolean(partner && hasMemberAccess(partner)) : true);
  const unread = db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE conversation=? AND delivery_seq>? AND released_at>=?
    AND sender<>? AND status='released'`).get(member.id, member.seen, member.joined, account.id);
  return {
    id: member.id, kind: member.kind, title: partner?.name ?? member.title, muted: Boolean(member.muted), unread: Number(unread?.count ?? 0), canSend,
    request: request?.status === 'pending' ? { id: request.id, incoming: request.recipient === account.id } : null,
    canBlock: Boolean(partner && !stopped), blocked: stopped,
  };
}

export function listConversations(db: DatabaseSync, account: Account) {
  const rows = db.prepare(`SELECT c.id FROM conversations c JOIN memberships m ON m.conversation=c.id
    LEFT JOIN requests r ON r.conversation=c.id WHERE m.account=? AND m.ended IS NULL
    AND (c.kind<>'adult_dm' OR r.status IN ('pending','accepted'))
    ORDER BY COALESCE((SELECT MAX(created) FROM messages WHERE conversation=c.id AND status='released'),c.created) DESC,c.title`)
    .all(account.id);
  const list = [];
  for (const row of rows) {
    try {
      list.push(describe(db, requireMembership(db, account, String(row.id)), account));
    } catch (error) {
      if (!(error instanceof PortalError) || error.status !== 404) throw error;
    }
  }
  return list;
}

export function messages(db: DatabaseSync, account: Account, id: string, params: URLSearchParams) {
  const member = requireMembership(db, account, id);
  const after = params.get('after');
  const before = params.get('before');
  if ((after && before) || [after, before].some(cursor => cursor !== null && (!/^\d{1,15}$/.test(cursor)))) {
    throw new PortalError(422, 'Invalid message cursor.');
  }
  const condition = after ? 'm.delivery_seq>?' : 'm.delivery_seq<?';
  const order = after ? 'ASC' : 'DESC';
  const rows = db.prepare(`SELECT m.id,m.delivery_seq AS seq,m.sender,m.body,m.created,m.status,a.name AS sender_name
    FROM messages m JOIN accounts a ON a.id=m.sender WHERE m.conversation=? AND m.released_at>=?
    AND m.status='released' AND ${condition}
    ORDER BY m.delivery_seq ${order} LIMIT 51`).all(id, member.joined, Number(after ?? before ?? Number.MAX_SAFE_INTEGER));
  const queue = db.prepare(`SELECT id,0 AS seq,sender,body,created,status FROM messages WHERE conversation=? AND sender=?
    AND status IN ('pending','held','withheld') AND created>=? ORDER BY seq DESC LIMIT 20`)
    .all(id, account.id, member.joined).reverse();
  const more = rows.length > 50;
  const selected = rows.slice(0, 50);
  if (!after) selected.reverse();
  const toView = (row: (typeof rows)[number]) => ({
    id: String(row.id), seq: Number(row.seq), sender: row.sender === account.id ? account.name : String(row.sender_name), own: row.sender === account.id,
    body: String(row.body), created: Number(row.created), status: String(row.status),
  });
  const withdrawn = db.prepare("SELECT id FROM messages WHERE conversation=? AND released_at>=? AND status='withheld'")
    .all(id, member.joined).map(row => String(row.id));
  return { conversation: describe(db, member, account), more, messages: selected.map(toView), queued: queue.map(toView), withdrawn };
}

function messageText(input: Input, introduction: boolean) {
  const body = value(input, 'body').trim();
  if (!body || [...body].length > (introduction ? 300 : 1000) || Buffer.byteLength(body) > (introduction ? 1200 : 4000)) {
    throw new PortalError(422, `Write a message of 1–${introduction ? 300 : 1000} characters.`);
  }
  if (introduction && /\b(?:https?:\/\/|www\.)|\b[\w-]+\.(?:com|org|net|io)\b/i.test(body)) {
    throw new PortalError(422, 'Leave links out of introductory requests.');
  }
  return body;
}

function submissionId(input: Input) {
  const submission = value(input, 'submission');
  if (!/^[\w-]{8,100}$/.test(submission)) throw new PortalError(422, 'Invalid message submission ID.');
  return submission;
}

function insertMessage(db: DatabaseSync, account: Account, id: string, body: string, submission: string, now: number) {
  const messageId = randomUUID();
  db.prepare(`INSERT INTO messages(id,conversation,sender,body,created,status,submission) VALUES(?,?,?,?,?,'pending',?)`)
    .run(messageId, id, account.id, body, now, submission);
  queueAnalysis(db, messageId, now);
  return { id: messageId };
}

export function sendMessage(db: DatabaseSync, account: Account, id: string, input: Input) {
  const body = messageText(input, false);
  const submission = submissionId(input);
  return transaction(db, () => {
    const member = requireMembership(db, account, id);
    const duplicate = db.prepare('SELECT id,conversation,body FROM messages WHERE sender=? AND submission=?').get(account.id, submission);
    if (duplicate) {
      if (duplicate.conversation !== id || duplicate.body !== body) throw new PortalError(409, 'This submission ID is already in use.');
      return { id: duplicate.id };
    }
    if (!describe(db, member, account).canSend) throw new PortalError(409, 'This conversation cannot receive new messages.');
    rate(db, 'send-minute', account.id, 15, minute);
    rate(db, 'send-hour', account.id, 100, 60 * minute);
    return insertMessage(db, account, id, body, submission, Date.now());
  });
}

export function openRequest(db: DatabaseSync, account: Account, input: Input) {
  const body = messageText(input, true);
  const submission = submissionId(input);
  const handle = value(input, 'handle').trim().toLowerCase();
  if (account.cohort !== 'adult' || account.role !== 'member') throw new PortalError(403, 'Direct requests are available to adult members.');
  if (account.posting_disabled) throw new PortalError(403, 'Your account cannot start new conversations at this time.');
  return transaction(db, () => {
    const other = db.prepare("SELECT * FROM accounts WHERE handle=? AND cohort='adult' AND role='member' AND status='active' AND requests=1")
      .get(handle) as Account | undefined;
    if (!other || other.id === account.id || blocked(db, account.id, other.id)) throw new PortalError(404, 'This member is unavailable for message requests.');
    const pair = [account.id, other.id].sort().join(':');
    const existing = db.prepare('SELECT conversation FROM requests WHERE pair=?').get(pair);
    if (existing) {
      const same = db.prepare('SELECT 1 FROM messages WHERE conversation=? AND sender=? AND submission=? AND body=?')
        .get(String(existing.conversation), account.id, submission, body);
      if (same) return { conversation: existing.conversation };
      throw new PortalError(409, 'A request for this member is already on file.');
    }
    if (db.prepare('SELECT 1 FROM messages WHERE sender=? AND submission=?').get(account.id, submission)) {
      throw new PortalError(409, 'This submission ID is already in use.');
    }
    rate(db, 'request-day', account.id, 3, 24 * 60 * minute);
    const now = Date.now();
    const id = randomUUID();
    db.prepare("INSERT INTO conversations VALUES (?,'adult_dm','Direct message',?)").run(id, now);
    db.prepare("INSERT INTO requests VALUES (?,?,?,?,?,'pending',?)").run(randomUUID(), pair, id, account.id, other.id, now);
    const join = db.prepare('INSERT INTO memberships(conversation,account,joined) VALUES(?,?,?)');
    join.run(id, account.id, now);
    join.run(id, other.id, now);
    insertMessage(db, account, id, body, submission, now);
    return { conversation: id };
  });
}

export function respondToRequest(db: DatabaseSync, account: Account, id: string, input: Input) {
  const action = value(input, 'action');
  if (!['accept', 'decline', 'block'].includes(action)) throw new PortalError(422, 'Choose a request action.');
  return transaction(db, () => {
    const request = db.prepare('SELECT * FROM requests WHERE id=? AND recipient=?').get(id, account.id) as RequestRow | undefined;
    if (!request) throw new PortalError(404, 'Request was not found.');
    requireMembership(db, account, request.conversation);
    if (request.status !== 'pending') throw new PortalError(409, 'This request has already been decided.');
    if (action === 'accept') {
      const sender = accountById(db, request.sender);
      if (!sender || !canAccessKind(sender, 'adult_dm') || blocked(db, account.id, sender.id)) throw new PortalError(409, 'This request is no longer available.');
    }
    if (action === 'block') db.prepare('INSERT OR IGNORE INTO blocks VALUES (?,?)').run(account.id, request.sender);
    db.prepare('UPDATE requests SET status=? WHERE id=?').run({ accept: 'accepted', decline: 'declined', block: 'blocked' }[action]!, id);
    return { conversation: request.conversation };
  });
}

export function updateConversation(db: DatabaseSync, account: Account, id: string, input: Input) {
  transaction(db, () => {
    const member = requireMembership(db, account, id);
    switch (value(input, 'action')) {
      case 'seen': {
        const sequence = input.sequence;
        if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1) throw new PortalError(422, 'Invalid read position.');
        const visible = db.prepare("SELECT 1 FROM messages WHERE conversation=? AND delivery_seq=? AND released_at>=? AND status='released'").get(id, sequence, member.joined);
        if (visible) db.prepare('UPDATE memberships SET seen=MAX(seen,?) WHERE account=? AND conversation=?').run(sequence, account.id, id);
        break;
      }
      case 'mute':
        if (typeof input.muted !== 'boolean') throw new PortalError(422, 'Choose a mute setting.');
        db.prepare('UPDATE memberships SET muted=? WHERE account=? AND conversation=?').run(Number(input.muted), account.id, id);
        break;
      case 'leave':
        if (member.kind !== 'adult_group' && member.kind !== 'teen_group') throw new PortalError(422, 'This is not a peer group.');
        db.prepare('UPDATE memberships SET ended=? WHERE account=? AND conversation=?').run(Date.now(), account.id, id);
        break;
      case 'block': {
        const request = member.request;
        if (!request || request.status !== 'accepted') throw new PortalError(422, 'Open an accepted direct conversation to block contact.');
        const other = request.sender === account.id ? request.recipient : request.sender;
        db.prepare('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(account.id, other);
        break;
      }
      default: throw new PortalError(422, 'Choose a conversation action.');
    }
  });
}
