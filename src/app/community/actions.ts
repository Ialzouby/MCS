'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { guidelineVersion } from '@/content/community';
import { createClient } from '@/lib/supabase/server';
import { adminClient } from '@/server/community/supabase-admin';
import { getViewer, isActiveMember, isReviewer, isUuid } from '@/server/community/viewer';

export type FormState = { error?: string; ok?: boolean; at?: number };

const CONNECTION_CHOICES = ['group', 'private'] as const;
const LINK_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|org|net|io|co|me|ly|app)\b)/i;

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};

function friendly(code: string | undefined) {
  switch (code) {
    case 'P0001': return 'This conversation is not open.';
    case 'P0002': return 'That conversation or request could not be found.';
    case 'P0003': return 'This account is not able to send messages right now.';
    case 'P0004': return 'That message was already sent. Please refresh the page.';
    case 'P0005': return 'You already have a conversation request with this member.';
    case '23514': return 'Please shorten the message and remove any links.';
    default: return 'Something went wrong. Please try again.';
  }
}

export async function submitApplication(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!viewer?.verified || viewer.status !== 'applicant') return { error: 'Please sign in with a verified email first.' };

  const displayName = text(form, 'displayName');
  const reason = text(form, 'reason');
  const referral = text(form, 'referral');
  const choices = CONNECTION_CHOICES.filter(choice => form.get(`choice-${choice}`) === 'on');
  if (displayName.length < 2 || displayName.length > 60) return { error: 'Choose a display name between 2 and 60 characters.' };
  if (!reason || reason.length > 500) return { error: 'Tell us briefly why you would like to join (up to 500 characters).' };
  if (referral.length > 200) return { error: 'Keep "how you heard about us" under 200 characters.' };
  if (!choices.length) return { error: 'Choose at least one way you would like to connect.' };
  if (form.get('adult') !== 'on') return { error: 'The community is open to adults (18 and over) at this time.' };
  if (form.get('guidelines') !== 'on') return { error: 'Please read and accept the community guidelines.' };

  const db = adminClient();
  const { data: existing } = await db.from('applications').select('status').eq('account_id', viewer.id).maybeSingle();
  if (existing && !['draft', 'needs_information'].includes(existing.status)) return { error: 'Your application has already been submitted.' };

  const now = new Date().toISOString();
  const { error } = await db.from('applications').upsert({
    account_id: viewer.id, status: 'pending', connection_choices: choices, reason, referral: referral || null,
    age_gate_passed: true, age_gate_checked_at: now, guideline_version: guidelineVersion, guidelines_accepted_at: now, submitted_at: now,
  }, { onConflict: 'account_id' });
  if (error) return { error: friendly(error.code) };
  await db.from('accounts').update({ display_name: displayName }).eq('id', viewer.id);
  await db.from('audit_events').insert({ actor_id: viewer.id, action: 'application_submitted', subject_type: 'account', subject_id: viewer.id });
  revalidatePath('/community');
  return { ok: true };
}

export async function sendMessage(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) return { error: 'Please sign in as an approved member.' };
  const conversation = text(form, 'conversation');
  const body = text(form, 'body');
  const submission = text(form, 'submission');
  if (!isUuid(conversation) || !isUuid(submission)) return { error: 'Please refresh the page and try again.' };
  if (!body) return { error: 'Write a message first.' };
  if ([...body].length > 1000) return { error: 'Messages can be up to 1,000 characters.' };

  const { error } = await adminClient().rpc('send_message', { p_sender: viewer.id, p_conversation: conversation, p_body: body, p_submission: submission });
  if (error) return { error: friendly(error.code) };
  revalidatePath(`/community/c/${conversation}`);
  return { ok: true, at: Date.now() };
}

export async function openMessageRequest(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) return { error: 'Please sign in as an approved member.' };
  const recipient = text(form, 'recipient');
  const body = text(form, 'body');
  const submission = text(form, 'submission');
  if (!isUuid(recipient) || !isUuid(submission)) return { error: 'Please refresh the page and try again.' };
  if (!body) return { error: 'Write a short introduction first.' };
  if ([...body].length > 300) return { error: 'Introductions can be up to 300 characters.' };
  if (LINK_PATTERN.test(body)) return { error: 'Introductions cannot include links.' };

  const { data, error } = await adminClient().rpc('open_message_request', { p_sender: viewer.id, p_recipient: recipient, p_body: body, p_submission: submission });
  if (error) return { error: friendly(error.code) };
  revalidatePath('/community');
  redirect(`/community/c/${data}`);
}

export async function respondToRequest(form: FormData) {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) redirect('/community');
  const request = text(form, 'request');
  const action = text(form, 'action');
  const conversation = text(form, 'conversation');
  if (!isUuid(request) || !['accept', 'decline', 'block'].includes(action)) redirect('/community');
  await adminClient().rpc('respond_message_request', { p_request: request, p_actor: viewer.id, p_action: action });
  revalidatePath('/community');
  redirect(action === 'accept' && isUuid(conversation) ? `/community/c/${conversation}` : '/community');
}

export async function blockMember(form: FormData) {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) redirect('/community');
  const target = text(form, 'target');
  if (isUuid(target) && target !== viewer.id) {
    await adminClient().rpc('block_member', { p_actor: viewer.id, p_target: target });
  }
  revalidatePath('/community');
  redirect('/community');
}

export async function reportMessage(_prev: FormState, form: FormData): Promise<FormState> {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) return { error: 'Please sign in as an approved member.' };
  const message = text(form, 'message');
  const submission = text(form, 'submission');
  const details = text(form, 'details');
  if (!isUuid(message) || !isUuid(submission)) return { error: 'Please refresh the page and try again.' };
  if (!details || details.length > 500) return { error: 'Describe your concern in up to 500 characters.' };

  const db = adminClient();
  const { data: target } = await db.from('messages').select('id, conversation_id, sender_id').eq('id', message).eq('state', 'released').maybeSingle();
  if (!target) return { error: 'That message could not be found.' };
  const { count } = await db.from('conversation_memberships').select('id', { count: 'exact', head: true })
    .eq('conversation_id', target.conversation_id).eq('account_id', viewer.id).is('ended_at', null);
  if (!count) return { error: 'That message could not be found.' };

  const { data: created, error } = await db.from('report_cases').insert({
    source: 'member_report', reporter_id: viewer.id, client_submission_id: submission, category: 'member_report', details,
    target_message_id: target.id, target_conversation_id: target.conversation_id, target_account_id: target.sender_id,
  }).select('id').maybeSingle();
  if (error && error.code !== '23505') return { error: friendly(error.code) };
  if (created) {
    await db.from('audit_events').insert({ actor_id: viewer.id, action: 'report_submitted', subject_type: 'report_case', subject_id: created.id });
  }
  return { ok: true };
}

export async function decideApplication(form: FormData) {
  const viewer = await getViewer();
  if (!isReviewer(viewer)) redirect('/community');
  const application = text(form, 'application');
  const decision = text(form, 'decision');
  const note = text(form, 'note').slice(0, 1000);
  if (isUuid(application) && ['approve', 'decline', 'needs_information'].includes(decision) && (decision !== 'needs_information' || note)) {
    await adminClient().rpc('decide_application', { p_application: application, p_reviewer: viewer.id, p_decision: decision, p_note: note || null });
  }
  revalidatePath('/community/admin');
}

export async function resolveReport(form: FormData) {
  const viewer = await getViewer();
  if (!isReviewer(viewer)) redirect('/community');
  const reportId = text(form, 'report');
  const outcome = text(form, 'outcome');
  if (!isUuid(reportId) || !['dismiss', 'hide', 'suspend'].includes(outcome)) return;

  const db = adminClient();
  const { data: report } = await db.from('report_cases').select('id, status, target_message_id, target_account_id').eq('id', reportId).maybeSingle();
  if (!report || report.status === 'resolved') return;
  const now = new Date().toISOString();
  if ((outcome === 'hide' || outcome === 'suspend') && report.target_message_id) {
    await db.from('messages').update({ hidden_at: now, hidden_by: viewer.id }).eq('id', report.target_message_id).is('hidden_at', null);
  }
  if (outcome === 'suspend' && report.target_account_id && report.target_account_id !== viewer.id) {
    await db.from('accounts').update({ status: 'suspended', status_changed_at: now }).eq('id', report.target_account_id).eq('role', 'member');
  }
  await db.from('report_cases').update({ status: 'resolved', resolved_at: now, assigned_to: viewer.id, updated_at: now }).eq('id', report.id);
  await db.from('case_actions').insert({ case_id: report.id, actor_id: viewer.id, action: outcome, from_status: report.status, to_status: 'resolved' });
  await db.from('audit_events').insert({ actor_id: viewer.id, action: `report_${outcome}`, subject_type: 'report_case', subject_id: report.id });
  revalidatePath('/community/admin');
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
