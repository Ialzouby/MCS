import { adminClient } from './supabase-admin';
import { isUuid } from './viewer';

type RequestStatus = 'pending' | 'accepted' | 'declined' | 'blocked' | 'closed';

export type Application = {
  status: 'draft' | 'pending' | 'needs_information' | 'approved' | 'declined';
  reason: string | null;
  referral: string | null;
  connection_choices: string[] | null;
  info_request_note: string | null;
};

export type ConversationSummary = {
  id: string;
  kind: 'adult_group' | 'adult_dm';
  title: string;
  unread: number;
  request: { id: string; status: RequestStatus; incoming: boolean } | null;
};

export type ThreadMessage = {
  id: string;
  senderId: string | null;
  senderName: string;
  body: string | null;
  sentAt: string;
  own: boolean;
  intro: boolean;
};

export type Thread = {
  id: string;
  kind: 'adult_group' | 'adult_dm';
  title: string;
  active: boolean;
  other: { id: string; name: string } | null;
  request: { id: string; status: RequestStatus; incoming: boolean } | null;
  blocked: boolean;
  messages: ThreadMessage[];
};

const nameOf = (account: { display_name: string | null } | null | undefined) => account?.display_name || 'Member';

export async function getApplication(accountId: string): Promise<Application | null> {
  const { data } = await adminClient().from('applications')
    .select('status, reason, referral, connection_choices, info_request_note')
    .eq('account_id', accountId).maybeSingle();
  return data as Application | null;
}

export async function listConversations(viewerId: string): Promise<ConversationSummary[]> {
  const db = adminClient();
  const { data: memberships } = await db.from('conversation_memberships')
    .select('conversation_id, last_read_sequence, conversations!inner(id, kind, title, active, created_at)')
    .eq('account_id', viewerId).is('ended_at', null);
  const rows = (memberships ?? []) as unknown as {
    conversation_id: string; last_read_sequence: number;
    conversations: { id: string; kind: 'adult_group' | 'adult_dm'; title: string | null; created_at: string };
  }[];
  if (!rows.length) return [];

  const ids = rows.map(row => row.conversation_id);
  const dmIds = rows.filter(row => row.conversations.kind === 'adult_dm').map(row => row.conversation_id);
  const minRead = Math.min(...rows.map(row => row.last_read_sequence ?? 0));
  const [others, requests, unreadRows] = await Promise.all([
    dmIds.length ? db.from('conversation_memberships').select('conversation_id, accounts(display_name)')
      .in('conversation_id', dmIds).neq('account_id', viewerId).is('ended_at', null) : { data: [] },
    dmIds.length ? db.from('message_requests').select('id, conversation_id, status, recipient_id').in('conversation_id', dmIds) : { data: [] },
    db.from('messages').select('conversation_id, delivery_sequence').in('conversation_id', ids)
      .eq('state', 'released').neq('sender_id', viewerId).gt('delivery_sequence', minRead).limit(2000),
  ]);

  const otherRows = (others.data ?? []) as unknown as { conversation_id: string; accounts: { display_name: string | null } | null }[];
  const otherNames = new Map(otherRows.map(row =>
    [row.conversation_id, nameOf(row.accounts)]));
  const requestFor = new Map((requests.data ?? []).map((row: { id: string; conversation_id: string; status: RequestStatus; recipient_id: string }) =>
    [row.conversation_id, { id: row.id, status: row.status, incoming: row.recipient_id === viewerId }]));
  const lastRead = new Map(rows.map(row => [row.conversation_id, row.last_read_sequence ?? 0]));
  const unread = new Map<string, number>();
  for (const message of (unreadRows.data ?? []) as { conversation_id: string; delivery_sequence: number }[]) {
    if (message.delivery_sequence > (lastRead.get(message.conversation_id) ?? 0)) {
      unread.set(message.conversation_id, (unread.get(message.conversation_id) ?? 0) + 1);
    }
  }

  return rows
    .map(row => ({
      id: row.conversation_id,
      kind: row.conversations.kind,
      title: row.conversations.kind === 'adult_dm' ? otherNames.get(row.conversation_id) ?? 'Member' : row.conversations.title ?? 'Community circle',
      unread: unread.get(row.conversation_id) ?? 0,
      request: requestFor.get(row.conversation_id) ?? null,
      createdAt: row.conversations.created_at,
    }))
    .filter(row => row.kind === 'adult_group' || (row.request && ['pending', 'accepted'].includes(row.request.status)))
  .sort((a, b) => (a.kind === b.kind ? b.createdAt.localeCompare(a.createdAt) : a.kind === 'adult_group' ? -1 : 1));
}

export async function getThread(viewerId: string, conversationId: string): Promise<Thread | null> {
  if (!isUuid(conversationId)) return null;
  const db = adminClient();
  const { data: membership } = await db.from('conversation_memberships')
    .select('id, last_read_sequence, conversations!inner(id, kind, title, active)')
    .eq('conversation_id', conversationId).eq('account_id', viewerId).is('ended_at', null).maybeSingle();
  if (!membership) return null;
  const conversation = (membership as unknown as {
    conversations: { id: string; kind: 'adult_group' | 'adult_dm'; title: string | null; active: boolean };
  }).conversations;

  const [{ data: messageRows }, requestResult, otherResult] = await Promise.all([
    db.from('messages')
      .select('id, body, sender_id, delivery_sequence, released_at, hidden_at, removed_at, is_intro, accounts!messages_sender_id_fkey(display_name)')
      .eq('conversation_id', conversationId).eq('state', 'released')
      .order('delivery_sequence', { ascending: false }).limit(100),
    conversation.kind === 'adult_dm'
      ? db.from('message_requests').select('id, status, recipient_id').eq('conversation_id', conversationId).maybeSingle()
      : Promise.resolve({ data: null }),
    conversation.kind === 'adult_dm'
      ? db.from('conversation_memberships').select('account_id, accounts(display_name)')
        .eq('conversation_id', conversationId).neq('account_id', viewerId).is('ended_at', null).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const rows = ((messageRows ?? []) as unknown as {
    id: string; body: string; sender_id: string | null; delivery_sequence: number; released_at: string;
    hidden_at: string | null; removed_at: string | null; is_intro: boolean; accounts: { display_name: string | null } | null;
  }[]).reverse();

  const latest = rows.at(-1)?.delivery_sequence ?? 0;
  if (latest > (membership.last_read_sequence ?? 0)) {
    await db.from('conversation_memberships').update({ last_read_sequence: latest }).eq('id', membership.id);
  }

  const otherRow = otherResult.data as { account_id: string; accounts: { display_name: string | null } | null } | null;
  const other = otherRow ? { id: otherRow.account_id, name: nameOf(otherRow.accounts) } : null;
  let blocked = false;
  if (other) {
    const { count } = await db.from('member_blocks').select('actor_id', { count: 'exact', head: true })
      .or(`and(actor_id.eq.${viewerId},target_id.eq.${other.id}),and(actor_id.eq.${other.id},target_id.eq.${viewerId})`);
    blocked = Boolean(count);
  }
  const requestRow = requestResult.data as { id: string; status: RequestStatus; recipient_id: string } | null;

  return {
    id: conversation.id,
    kind: conversation.kind,
    title: conversation.kind === 'adult_dm' ? other?.name ?? 'Member' : conversation.title ?? 'Community circle',
    active: conversation.active,
    other,
    request: requestRow ? { id: requestRow.id, status: requestRow.status, incoming: requestRow.recipient_id === viewerId } : null,
    blocked,
    messages: rows.map(row => ({
      id: row.id,
      senderId: row.sender_id,
      senderName: nameOf(row.accounts),
      body: row.hidden_at || row.removed_at ? null : row.body,
      sentAt: row.released_at,
      own: row.sender_id === viewerId,
      intro: row.is_intro,
    })),
  };
}

export async function getMessageTarget(viewerId: string, accountId: string) {
  if (!isUuid(accountId) || accountId === viewerId) return null;
  const db = adminClient();
  const { data: account } = await db.from('accounts').select('id, display_name, status, cohort').eq('id', accountId).maybeSingle();
  if (!account || account.status !== 'active' || account.cohort !== 'adult') return null;
  const [low, high] = [viewerId, accountId].sort();
  const { data: existing } = await db.from('message_requests').select('conversation_id, status')
    .eq('pair_low', low).eq('pair_high', high).maybeSingle();
  return { id: account.id as string, name: nameOf(account), existing: existing as { conversation_id: string; status: RequestStatus } | null };
}

export type PendingApplication = {
  id: string;
  status: 'pending' | 'needs_information';
  name: string;
  email: string;
  reason: string | null;
  referral: string | null;
  choices: string[];
  submittedAt: string | null;
  note: string | null;
};

export async function listPendingApplications(): Promise<PendingApplication[]> {
  const db = adminClient();
  const { data } = await db.from('applications')
    .select('id, account_id, status, reason, referral, connection_choices, submitted_at, info_request_note, accounts!applications_account_id_fkey(display_name)')
    .in('status', ['pending', 'needs_information']).order('submitted_at', { ascending: true }).limit(50);
  const rows = (data ?? []) as unknown as {
    id: string; account_id: string; status: 'pending' | 'needs_information'; reason: string | null; referral: string | null;
    connection_choices: string[] | null; submitted_at: string | null; info_request_note: string | null; accounts: { display_name: string | null } | null;
  }[];
  const emails = await Promise.all(rows.map(row => db.auth.admin.getUserById(row.account_id).then(({ data: user }) => user.user?.email ?? '')));
  return rows.map((row, index) => ({
    id: row.id, status: row.status, name: nameOf(row.accounts), email: emails[index], reason: row.reason, referral: row.referral,
    choices: row.connection_choices ?? [], submittedAt: row.submitted_at, note: row.info_request_note,
  }));
}

export type OpenReport = {
  id: string;
  createdAt: string;
  details: string | null;
  reporterName: string;
  targetName: string;
  targetStatus: string | null;
  messageBody: string | null;
  messageHidden: boolean;
  hasMessage: boolean;
};

export async function listOpenReports(): Promise<OpenReport[]> {
  const { data } = await adminClient().from('report_cases')
    .select(`id, created_at, details, target_message_id,
      reporter:accounts!report_cases_reporter_id_fkey(display_name),
      target:accounts!report_cases_target_account_id_fkey(display_name, status),
      message:messages!report_cases_target_message_id_fkey(body, hidden_at)`)
    .neq('status', 'resolved').order('created_at', { ascending: true }).limit(50);
  return ((data ?? []) as unknown as {
    id: string; created_at: string; details: string | null; target_message_id: string | null;
    reporter: { display_name: string | null } | null; target: { display_name: string | null; status: string } | null;
    message: { body: string; hidden_at: string | null } | null;
  }[]).map(row => ({
    id: row.id, createdAt: row.created_at, details: row.details, reporterName: nameOf(row.reporter), targetName: nameOf(row.target),
    targetStatus: row.target?.status ?? null, messageBody: row.message?.body ?? null, messageHidden: Boolean(row.message?.hidden_at),
    hasMessage: Boolean(row.target_message_id),
  }));
}
