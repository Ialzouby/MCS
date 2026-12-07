alter table public.conversations add column is_default boolean not null default false;
create unique index conversations_single_default_idx on public.conversations (is_default) where is_default;

insert into public.conversations (kind, title, active, is_default)
select 'adult_group', 'Community circle', true, true
where not exists (select 1 from public.conversations where is_default);

create function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.member_blocks
    where (actor_id = p_a and target_id = p_b) or (actor_id = p_b and target_id = p_a)
  );
$$;

create function public.require_active_adult(p_account uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.accounts where id = p_account and status = 'active' and cohort = 'adult') then
    raise exception 'account is not an active member' using errcode = 'P0003';
  end if;
end;
$$;

create function public.decide_application(p_application uuid, p_reviewer uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_account uuid;
  v_group uuid;
begin
  if p_decision not in ('approve', 'decline', 'needs_information') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;

  select account_id into v_account from public.applications
  where id = p_application and status in ('pending', 'needs_information')
  for update;
  if v_account is null then
    raise exception 'application is not awaiting a decision' using errcode = 'P0001';
  end if;

  if p_decision = 'approve' then
    update public.applications
    set status = 'approved', reviewer_id = p_reviewer, decided_at = now(), decision_note = p_note
    where id = p_application;
    update public.accounts
    set status = 'active', cohort = 'adult', status_changed_at = now()
    where id = v_account and status = 'applicant';
    select id into v_group from public.conversations where is_default;
    if v_group is not null and not exists (
      select 1 from public.conversation_memberships
      where conversation_id = v_group and account_id = v_account and ended_at is null
    ) then
      insert into public.conversation_memberships (conversation_id, account_id, last_read_sequence)
      select v_group, v_account, next_sequence from public.conversations where id = v_group;
    end if;
  elsif p_decision = 'decline' then
    update public.applications
    set status = 'declined', reviewer_id = p_reviewer, decided_at = now(), decision_note = p_note
    where id = p_application;
  else
    update public.applications
    set status = 'needs_information', reviewer_id = p_reviewer, info_request_note = p_note
    where id = p_application;
  end if;

  insert into public.audit_events (actor_id, action, subject_type, subject_id, metadata)
  values (p_reviewer, 'application_' || p_decision, 'application', p_application, jsonb_build_object('account', v_account));
end;
$$;

create function public.send_message(p_sender uuid, p_conversation uuid, p_body text, p_submission text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.conversation_kind;
  v_active boolean;
  v_existing record;
  v_id uuid;
  v_other uuid;
begin
  perform public.require_active_adult(p_sender);

  select kind, active into v_kind, v_active from public.conversations where id = p_conversation for update;
  if v_kind is null or not exists (
    select 1 from public.conversation_memberships
    where conversation_id = p_conversation and account_id = p_sender and ended_at is null
  ) then
    raise exception 'conversation not found' using errcode = 'P0002';
  end if;

  select id, body into v_existing from public.messages
  where sender_id = p_sender and client_submission_id = p_submission;
  if found then
    if v_existing.body <> p_body then
      raise exception 'submission conflict' using errcode = 'P0004';
    end if;
    return v_existing.id;
  end if;

  if not v_active then
    raise exception 'conversation is not open' using errcode = 'P0001';
  end if;

  if v_kind = 'adult_dm' then
    select account_id into v_other from public.conversation_memberships
    where conversation_id = p_conversation and account_id <> p_sender and ended_at is null
    limit 1;
    if v_other is null or public.is_blocked_pair(p_sender, v_other) then
      raise exception 'conversation is not open' using errcode = 'P0001';
    end if;
    perform public.require_active_adult(v_other);
  end if;

  insert into public.messages (conversation_id, sender_id, body, client_submission_id)
  values (p_conversation, p_sender, p_body, p_submission)
  returning id into v_id;
  perform public.release_message(v_id);

  update public.conversation_memberships
  set last_read_sequence = (select next_sequence from public.conversations where id = p_conversation)
  where conversation_id = p_conversation and account_id = p_sender and ended_at is null;

  return v_id;
end;
$$;

create function public.open_message_request(p_sender uuid, p_recipient uuid, p_body text, p_submission text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_conversation uuid;
  v_message uuid;
begin
  if p_sender = p_recipient then
    raise exception 'invalid recipient' using errcode = '22023';
  end if;
  perform public.require_active_adult(p_sender);
  perform public.require_active_adult(p_recipient);
  if public.is_blocked_pair(p_sender, p_recipient) then
    raise exception 'request not allowed' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.message_requests
    where pair_low = least(p_sender, p_recipient) and pair_high = greatest(p_sender, p_recipient)
  ) then
    raise exception 'request already exists' using errcode = 'P0005';
  end if;

  insert into public.conversations (kind, active, created_by) values ('adult_dm', false, p_sender)
  returning id into v_conversation;
  insert into public.conversation_memberships (conversation_id, account_id)
  values (v_conversation, p_sender), (v_conversation, p_recipient);
  insert into public.messages (conversation_id, sender_id, body, client_submission_id, is_intro)
  values (v_conversation, p_sender, p_body, p_submission, true)
  returning id into v_message;
  perform public.release_message(v_message);
  update public.conversation_memberships set last_read_sequence = 1
  where conversation_id = v_conversation and account_id = p_sender;
  insert into public.message_requests (sender_id, recipient_id, conversation_id, intro_message_id)
  values (p_sender, p_recipient, v_conversation, v_message);

  insert into public.audit_events (actor_id, action, subject_type, subject_id)
  values (p_sender, 'request_opened', 'conversation', v_conversation);
  return v_conversation;
end;
$$;

create function public.respond_message_request(p_request uuid, p_actor uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_request record;
begin
  if p_action not in ('accept', 'decline', 'block') then
    raise exception 'invalid action' using errcode = '22023';
  end if;
  select * into v_request from public.message_requests
  where id = p_request and recipient_id = p_actor and status = 'pending'
  for update;
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;

  if p_action = 'accept' then
    perform public.require_active_adult(p_actor);
    perform public.require_active_adult(v_request.sender_id);
    if public.is_blocked_pair(p_actor, v_request.sender_id) then
      raise exception 'request not allowed' using errcode = 'P0001';
    end if;
    update public.message_requests set status = 'accepted', decided_at = now() where id = p_request;
    update public.conversations set active = true where id = v_request.conversation_id;
  elsif p_action = 'decline' then
    update public.message_requests set status = 'declined', decided_at = now() where id = p_request;
  else
    update public.message_requests set status = 'blocked', decided_at = now() where id = p_request;
    insert into public.member_blocks (actor_id, target_id) values (p_actor, v_request.sender_id)
    on conflict do nothing;
  end if;

  insert into public.audit_events (actor_id, action, subject_type, subject_id)
  values (p_actor, 'request_' || p_action, 'message_request', p_request);
end;
$$;

create function public.block_member(p_actor uuid, p_target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_actor = p_target then
    raise exception 'invalid target' using errcode = '22023';
  end if;
  insert into public.member_blocks (actor_id, target_id) values (p_actor, p_target) on conflict do nothing;
  update public.message_requests set status = 'blocked', decided_at = now()
  where pair_low = least(p_actor, p_target) and pair_high = greatest(p_actor, p_target) and status = 'pending';
  update public.conversations c set active = false
  where c.kind = 'adult_dm'
    and exists (select 1 from public.conversation_memberships m where m.conversation_id = c.id and m.account_id = p_actor)
    and exists (select 1 from public.conversation_memberships m where m.conversation_id = c.id and m.account_id = p_target);
  insert into public.audit_events (actor_id, action, subject_type, subject_id)
  values (p_actor, 'member_blocked', 'account', p_target);
end;
$$;

revoke execute on function
  public.is_blocked_pair(uuid, uuid),
  public.require_active_adult(uuid),
  public.decide_application(uuid, uuid, text, text),
  public.send_message(uuid, uuid, text, text),
  public.open_message_request(uuid, uuid, text, text),
  public.respond_message_request(uuid, uuid, text),
  public.block_member(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.decide_application(uuid, uuid, text, text),
  public.send_message(uuid, uuid, text, text),
  public.open_message_request(uuid, uuid, text, text),
  public.respond_message_request(uuid, uuid, text),
  public.block_member(uuid, uuid)
to service_role;
