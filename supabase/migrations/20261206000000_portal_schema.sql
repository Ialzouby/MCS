-- Muslim Cancer Support portal schema (build plan §4, requirements ACC, COM, SAF, SEN, PRV).
-- Every table is server-only: RLS is enabled and browser roles get no grants except
-- an account holder's read of their own account and application status.

begin;

create extension if not exists pgcrypto;

-- Enumerated states ---------------------------------------------------------

create type public.account_role as enum ('member', 'staff', 'moderator', 'admin');
create type public.account_status as enum ('applicant', 'active', 'suspended', 'removed');
create type public.cohort as enum ('adult', 'teen');
create type public.application_status as enum ('draft', 'pending', 'needs_information', 'approved', 'declined');
create type public.conversation_kind as enum ('adult_dm', 'adult_group', 'teen_group', 'teen_support');
create type public.staff_purpose as enum ('teen_safeguarding', 'moderation', 'case_review', 'disclosed_reviewer');
create type public.request_status as enum ('pending', 'accepted', 'declined', 'blocked', 'closed');
create type public.message_state as enum ('pending', 'released', 'held', 'withheld');
create type public.case_source as enum ('member_report', 'staff_flag', 'contextual_flag');
create type public.case_status as enum ('received', 'triaged', 'assigned', 'in_review', 'resolved', 'appealed');
create type public.case_severity as enum ('low', 'medium', 'high', 'critical');
create type public.sentiment_status as enum ('pending', 'complete', 'unavailable');
create type public.sentiment_label as enum ('positive', 'neutral', 'negative', 'mixed');
create type public.outbox_state as enum ('queued', 'processing', 'done', 'failed', 'dead');

-- Shared trigger functions --------------------------------------------------

create function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function public.reject_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end;
$$;

-- Accounts and sessions -----------------------------------------------------

create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.account_role not null default 'member',
  status public.account_status not null default 'applicant',
  cohort public.cohort,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  adult_review_date date,
  email_verified_at timestamptz,
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger accounts_touch before update on public.accounts
  for each row execute function public.touch_updated_at();

create table public.app_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  provider_session_id uuid not null unique,
  aal text not null default 'aal1' check (aal in ('aal1', 'aal2')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text check (revoke_reason is null or char_length(revoke_reason) <= 120)
);
create index app_sessions_account_idx on public.app_sessions (account_id) where revoked_at is null;

-- Invites and applications --------------------------------------------------

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  created_by uuid references public.accounts (id) on delete set null,
  bound_account_id uuid references public.accounts (id) on delete set null,
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references public.accounts (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check ((redeemed_at is null) = (redeemed_by is null))
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.accounts (id) on delete cascade,
  invite_id uuid unique references public.invites (id) on delete set null,
  status public.application_status not null default 'draft',
  connection_choices text[] not null default '{}',
  reason text check (reason is null or (char_length(reason) <= 500 and btrim(reason) <> '')),
  referral text check (referral is null or char_length(referral) <= 200),
  age_gate_passed boolean,
  age_gate_checked_at timestamptz,
  guideline_version text,
  guidelines_accepted_at timestamptz,
  submitted_at timestamptz,
  info_request_note text check (info_request_note is null or char_length(info_request_note) <= 1000),
  reviewer_id uuid references public.accounts (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'draft' or (
    submitted_at is not null and reason is not null and age_gate_passed
    and guideline_version is not null and guidelines_accepted_at is not null
  )),
  check (status not in ('approved', 'declined') or (reviewer_id is not null and decided_at is not null))
);
create index applications_review_queue_idx on public.applications (status, submitted_at);
create trigger applications_touch before update on public.applications
  for each row execute function public.touch_updated_at();

-- Conversations, memberships, staff assignments ----------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind public.conversation_kind not null,
  title text check (title is null or char_length(title) <= 120),
  active boolean not null default false,
  next_sequence bigint not null default 0,
  created_by uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.conversation_memberships (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  admitted_at timestamptz not null default now(),
  ended_at timestamptz,
  muted boolean not null default false,
  last_read_sequence bigint not null default 0
);
create unique index conversation_memberships_current_idx
  on public.conversation_memberships (conversation_id, account_id) where ended_at is null;
create index conversation_memberships_account_idx
  on public.conversation_memberships (account_id) where ended_at is null;

create table public.staff_assignments (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.accounts (id) on delete cascade,
  purpose public.staff_purpose not null,
  conversation_id uuid references public.conversations (id) on delete cascade,
  scope text check (scope is null or char_length(scope) <= 200),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  revoked_at timestamptz,
  granted_by uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_until > valid_from)
);
create index staff_assignments_staff_idx on public.staff_assignments (staff_id) where revoked_at is null;

-- Requests and blocks --------------------------------------------------------

create table public.member_blocks (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.accounts (id) on delete cascade,
  target_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (actor_id, target_id),
  check (actor_id <> target_id)
);
create index member_blocks_target_idx on public.member_blocks (target_id);

-- Messages -------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.accounts (id) on delete set null,
  body text not null check (btrim(body) <> '' and char_length(body) <= 1000 and octet_length(body) <= 4000),
  is_intro boolean not null default false,
  client_submission_id text not null check (char_length(client_submission_id) between 8 and 80),
  state public.message_state not null default 'pending',
  delivery_sequence bigint,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  hidden_at timestamptz,
  hidden_by uuid references public.accounts (id) on delete set null,
  removed_at timestamptz,
  removal_reason text check (removal_reason is null or char_length(removal_reason) <= 200),
  unique (sender_id, client_submission_id),
  unique (conversation_id, delivery_sequence),
  check (not is_intro or (char_length(body) <= 300 and octet_length(body) <= 1200 and body !~* '(https?://|www\.)')),
  check ((state = 'released') = (delivery_sequence is not null and released_at is not null))
);
create index messages_conversation_poll_idx on public.messages (conversation_id, delivery_sequence) where state = 'released';
create index messages_screening_idx on public.messages (state, created_at) where state in ('pending', 'held');

create table public.message_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.accounts (id) on delete cascade,
  recipient_id uuid not null references public.accounts (id) on delete cascade,
  pair_low uuid generated always as (least(sender_id, recipient_id)) stored,
  pair_high uuid generated always as (greatest(sender_id, recipient_id)) stored,
  conversation_id uuid not null unique references public.conversations (id) on delete cascade,
  intro_message_id uuid unique references public.messages (id) on delete set null,
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (pair_low, pair_high),
  check (sender_id <> recipient_id),
  check ((status = 'pending') = (decided_at is null))
);
create index message_requests_recipient_idx on public.message_requests (recipient_id, status);

-- Reports and moderation -----------------------------------------------------

create table public.report_cases (
  id uuid primary key default gen_random_uuid(),
  source public.case_source not null,
  reporter_id uuid references public.accounts (id) on delete set null,
  client_submission_id text check (client_submission_id is null or char_length(client_submission_id) between 8 and 80),
  target_account_id uuid references public.accounts (id) on delete set null,
  target_conversation_id uuid references public.conversations (id) on delete set null,
  target_message_id uuid references public.messages (id) on delete set null,
  category text not null check (char_length(category) between 1 and 60),
  details text check (details is null or char_length(details) <= 1000),
  severity public.case_severity not null default 'medium',
  status public.case_status not null default 'received',
  assigned_to uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, client_submission_id),
  check (source <> 'member_report' or (reporter_id is not null and client_submission_id is not null))
);
create index report_cases_queue_idx on public.report_cases (status, severity, created_at);
create trigger report_cases_touch before update on public.report_cases
  for each row execute function public.touch_updated_at();

create table public.case_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.report_cases (id) on delete cascade,
  message_id uuid references public.messages (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  added_by uuid references public.accounts (id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  added_at timestamptz not null default now(),
  unique (case_id, message_id)
);

create table public.case_actions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.report_cases (id) on delete cascade,
  actor_id uuid references public.accounts (id) on delete set null,
  action text not null check (char_length(action) between 1 and 60),
  from_status public.case_status,
  to_status public.case_status,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index case_actions_case_idx on public.case_actions (case_id, created_at);
create trigger case_actions_append_only before update or delete on public.case_actions
  for each row execute function public.reject_mutation();

-- Sentiment, push, outbox, audit --------------------------------------------

create table public.sentiment_results (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  message_version integer not null default 1 check (message_version > 0),
  status public.sentiment_status not null default 'pending',
  label public.sentiment_label,
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (message_id, message_version),
  check ((status = 'complete') = (label is not null))
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  session_id uuid not null references public.app_sessions (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth_secret text not null,
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);
create index push_subscriptions_account_idx on public.push_subscriptions (account_id) where disabled_at is null;

create table public.outbox_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (char_length(kind) between 1 and 60),
  subject_table text not null check (char_length(subject_table) between 1 and 60),
  subject_id uuid not null,
  dedupe_key text not null unique check (char_length(dedupe_key) <= 200),
  state public.outbox_state not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  run_after timestamptz not null default now(),
  last_error text check (last_error is null or char_length(last_error) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index outbox_jobs_ready_idx on public.outbox_jobs (run_after) where state in ('queued', 'failed');
create trigger outbox_jobs_touch before update on public.outbox_jobs
  for each row execute function public.touch_updated_at();

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.accounts (id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  subject_type text not null check (char_length(subject_type) between 1 and 60),
  subject_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_events_subject_idx on public.audit_events (subject_type, subject_id, created_at);
create trigger audit_events_append_only before update or delete on public.audit_events
  for each row execute function public.reject_mutation();

create table public.rate_limit_counters (
  bucket text not null check (char_length(bucket) between 1 and 60),
  key_hash text not null check (char_length(key_hash) between 16 and 128),
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (bucket, key_hash, window_start)
);

-- Server-only operations ------------------------------------------------------

create function public.consume_rate_limit(p_bucket text, p_key_hash text, p_window_seconds integer, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.rate_limit_counters as c (bucket, key_hash, window_start, count)
  values (p_bucket, p_key_hash, v_window, 1)
  on conflict (bucket, key_hash, window_start) do update set count = c.count + 1
  returning c.count into v_count;
  return v_count <= p_max;
end;
$$;

create function public.release_message(p_message_id uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_conversation uuid;
  v_sequence bigint;
begin
  select conversation_id into v_conversation
  from public.messages
  where id = p_message_id and state in ('pending', 'held')
  for update;
  if v_conversation is null then
    raise exception 'message is not releasable' using errcode = 'P0001';
  end if;
  update public.conversations set next_sequence = next_sequence + 1
  where id = v_conversation
  returning next_sequence into v_sequence;
  update public.messages
  set state = 'released', delivery_sequence = v_sequence, released_at = now()
  where id = p_message_id;
  return v_sequence;
end;
$$;

-- Auth hooks: create the local account and record email verification ------

create function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (id, display_name, email_verified_at)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60), ''),
    new.email_confirmed_at
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create function public.handle_auth_email_confirmed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.accounts set email_verified_at = new.email_confirmed_at where id = new.id;
  insert into public.audit_events (actor_id, action, subject_type, subject_id)
  values (new.id, 'email_verified', 'account', new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create trigger on_auth_user_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_auth_email_confirmed();

-- Access: RLS everywhere, server role only, minimal self-read ---------------

do $$
declare t text;
begin
  foreach t in array array[
    'accounts', 'app_sessions', 'invites', 'applications', 'conversations',
    'conversation_memberships', 'staff_assignments', 'member_blocks', 'messages',
    'message_requests', 'report_cases', 'case_evidence', 'case_actions',
    'sentiment_results', 'push_subscriptions', 'outbox_jobs', 'audit_events',
    'rate_limit_counters'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end;
$$;

grant select (id, role, status, cohort, display_name, email_verified_at, created_at)
  on public.accounts to authenticated;
create policy accounts_read_own on public.accounts
  for select to authenticated using ((select auth.uid()) = id);

grant select (id, account_id, status, submitted_at, decided_at, created_at)
  on public.applications to authenticated;
create policy applications_read_own on public.applications
  for select to authenticated using ((select auth.uid()) = account_id);

revoke execute on function
  public.consume_rate_limit(text, text, integer, integer),
  public.release_message(uuid),
  public.handle_new_auth_user(),
  public.handle_auth_email_confirmed(),
  public.touch_updated_at(),
  public.reject_mutation()
from public, anon, authenticated;
grant execute on function
  public.consume_rate_limit(text, text, integer, integer),
  public.release_message(uuid)
to service_role;

commit;
