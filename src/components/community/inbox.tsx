'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BellOff, ChevronLeft, LockKeyhole, MessageCircle, Plus, Send, Users } from 'lucide-react';
import { api, ApiError, messageFor, type MemberView } from './api';
import { ReportForm } from './report-form';

type Conversation = {
  id: string; kind: 'adult_dm' | 'adult_group' | 'teen_group' | 'teen_support'; title: string;
  muted: boolean; unread: number; canSend: boolean; request: { id: string; incoming: boolean } | null;
  canBlock: boolean; blocked: boolean;
};
type Message = { id: string; seq: number; sender: string; own: boolean; body: string; created: number; status: string };
type Thread = { conversation: Conversation; messages: Message[]; queued: Message[]; more: boolean; withdrawn: string[] };

const labels = {
  adult_dm: 'Direct message', adult_group: 'Private adult group', teen_group: 'Private teen group', teen_support: 'Supervised support thread',
};
const deliveryLabels: Record<string, string> = { pending: 'Awaiting screening', held: 'Held for review', withheld: 'Not delivered' };

function timeLabel(value: number) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

function InviteRequest({ onOpen }: { onOpen: (id: string) => void }) {
  const formDetails = useRef<HTMLDetailsElement>(null);
  const submission = useRef<string>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (!submission.current) submission.current = crypto.randomUUID();
    setError('');
    setBusy(true);
    try {
      const result = await api<{ conversation: string }>('message-requests', { method: 'POST', body: {
        handle: fields.get('handle'), body: fields.get('body'), submission: submission.current,
      } });
      form.reset();
      submission.current = '';
      if (formDetails.current) formDetails.current.open = false;
      onOpen(result.conversation);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }

  return <details className="inbox-new" ref={formDetails}>
    <summary><Plus size={17} aria-hidden="true" /> New message request</summary>
    <form className="portal-form" onChange={() => { submission.current = ''; }} onSubmit={send}>
      <label>Member’s request handle<input name="handle" maxLength={60} required autoComplete="off" placeholder="samir-demo" /></label>
      <label>Introduction<textarea name="body" maxLength={300} required rows={3} placeholder="Say hello and explain why you’re reaching out." /></label>
      {error && <p className="portal-alert" role="alert">{error}</p>}
      <button className="button button-primary" disabled={busy} type="submit">Send request</button>
    </form>
  </details>;
}

export function Inbox({ member, onAccessLost, onMemberUpdate }: { member: MemberView; onAccessLost: () => void; onMemberUpdate: () => Promise<void> }) {
  const [list, setList] = useState<Conversation[]>([]);
  const [selection, setSelection] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [version, setVersion] = useState(0);
  const [mobileThread, setMobileThread] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [report, setReport] = useState<{ message: string | null } | null>(null);
  const [reportId, setReportId] = useState('');
  const retry = useRef<{ body: string; key: string; id: string } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const id = selection ?? list[0]?.id;
  const active = thread?.conversation.id === id ? thread : null;

  useEffect(() => {
    const abort = new AbortController();
    let running = false;
    async function poll() {
      if (abort.signal.aborted || document.hidden || running) return;
      running = true;
      try {
        const data = await api<{ conversations: Conversation[] }>('conversations', { signal: abort.signal });
        if (!abort.signal.aborted) setList(data.conversations);
      } catch (failure) {
        if (abort.signal.aborted) return;
        if (failure instanceof ApiError && [401, 403].includes(failure.status)) onAccessLost();
        else setError(messageFor(failure));
      } finally {
        running = false;
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void poll();
    const interval = window.setInterval(poll, 1000);
    window.addEventListener('focus', poll);
    return () => { abort.abort(); window.clearInterval(interval); window.removeEventListener('focus', poll); };
  }, [onAccessLost, version]);

  useEffect(() => {
    if (!id) return;
    const abort = new AbortController();
    let cursor: number | undefined;
    let marked = 0;
    let running = false;
    async function poll() {
      if (abort.signal.aborted || document.hidden || running) return;
      running = true;
      try {
        const first = cursor === undefined;
        const data = await api<Thread>(`conversations/${id}/messages${first ? '' : `?after=${cursor}`}`, { signal: abort.signal });
        if (abort.signal.aborted) return;
        cursor = data.messages.at(-1)?.seq ?? cursor ?? 0;
        setThread(current => {
          if (first || current?.conversation.id !== id) return data;
          const retained = current.messages.filter(message => !data.withdrawn.includes(message.id));
          return { ...data, more: current.more, messages: [...retained, ...data.messages.filter(message => !retained.some(existing => existing.id === message.id))] };
        });
        const newest = data.messages.findLast(message => message.status === 'released')?.seq ?? 0;
        if (newest > marked) {
          await api(`conversations/${id}`, { method: 'PATCH', body: { action: 'seen', sequence: newest }, signal: abort.signal });
          marked = newest;
        }
      } catch (failure) {
        if (abort.signal.aborted) return;
        if (failure instanceof ApiError && [401, 403].includes(failure.status)) onAccessLost();
        else if (failure instanceof ApiError && failure.status === 404) {
          setThread(null);
          setSelection(null);
          setMobileThread(false);
          setReport(null);
          setVersion(current => current + 1);
        } else setError(messageFor(failure));
      } finally {
        running = false;
      }
    }
    void poll();
    const interval = window.setInterval(poll, 1000);
    window.addEventListener('focus', poll);
    return () => { abort.abort(); window.clearInterval(interval); window.removeEventListener('focus', poll); };
  }, [id, onAccessLost, version]);

  const messageCount = (active?.messages.length ?? 0) + (active?.queued.length ?? 0);
  useEffect(() => {
    if (follow.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
  }, [id, messageCount, mobileThread]);

  function select(next: string) {
    setSelection(next);
    setMobileThread(true);
    setDraft('');
    setError('');
    setNotice('');
    setReport(null);
    setReportId('');
    follow.current = true;
  }

  async function act(path: string, body: object, message: string, close = false) {
    setError('');
    setBusyAction(true);
    try {
      await api(path, { method: 'PATCH', body });
      if (close) { setSelection(null); setThread(null); setMobileThread(false); setReport(null); setReportId(''); }
      setNotice(message);
      setVersion(current => current + 1);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusyAction(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !draft.trim()) return;
    const id = active.conversation.id;
    if (retry.current?.body !== draft || retry.current.id !== id) retry.current = { body: draft, id, key: crypto.randomUUID() };
    setSending(true);
    setError('');
    try {
      await api(`conversations/${id}/messages`, { method: 'POST', body: { body: draft, submission: retry.current.key } });
      retry.current = null;
      follow.current = true;
      setDraft('');
      setVersion(current => current + 1);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setSending(false);
    }
  }

  async function earlier() {
    if (!active?.messages.length) return;
    const selectedId = active.conversation.id;
    const first = active.messages[0].seq;
    follow.current = false;
    try {
      const data = await api<Thread>(`conversations/${selectedId}/messages?before=${first}`);
      setThread(current => current?.conversation.id === selectedId ? { ...current, more: data.more,
        messages: [...data.messages.filter(message => !current.messages.some(existing => existing.id === message.id)), ...current.messages] } : current);
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  async function changeRequests(allowed: boolean) {
    try {
      await api('account', { method: 'PATCH', body: { requests: allowed } });
      await onMemberUpdate();
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  const conversation = active?.conversation;
  const request = conversation?.request;

  return <div className={`inbox${mobileThread ? ' inbox-thread-open' : ''}`}>
    <aside className="inbox-sidebar" aria-label="Your conversations">
      <div className="inbox-sidebar-head"><h2>Messages</h2><p>{member.name} · {member.admin ? 'Administrator' : member.role === 'staff' ? 'Assigned reviewer' : member.cohort === 'adult' ? 'Adult member' : 'Teen member'}</p></div>
      {member.cohort === 'adult' && member.role === 'member' && <>
        {member.canPost && <InviteRequest onOpen={next => { select(next); setVersion(current => current + 1); }} />}
        <details className="inbox-preferences"><summary>Message preferences</summary><p>Your request handle is <strong>{member.handle}</strong>.</p>
          <label><input type="checkbox" checked={member.requests} onChange={event => void changeRequests(event.target.checked)} /> Accept new requests</label>
        </details>
      </>}
      <div className="inbox-conversations">
        {loading && <p className="inbox-placeholder">Loading conversations…</p>}
        {!loading && !list.length && <p className="inbox-placeholder">Your group and direct conversations will appear here.</p>}
        {list.map(item => <button key={item.id} className="inbox-item" aria-pressed={item.id === id} onClick={() => select(item.id)}>
          <span className="inbox-avatar">{item.kind === 'adult_dm' ? <MessageCircle size={19} aria-hidden="true" /> : <Users size={19} aria-hidden="true" />}</span>
          <span><strong>{item.title}</strong><small>{item.request ? (item.request.incoming ? 'New message request' : 'Request sent') : labels[item.kind]}</small></span>
          {item.muted ? <BellOff size={15} aria-label="Muted" /> : item.unread > 0 ? <span className="inbox-count" aria-label={`${item.unread} unread`}>{item.unread}</span> : null}
        </button>)}
      </div>
    </aside>
    <section className="inbox-thread" aria-label="Open conversation">
      {error && <p className="portal-alert inbox-feedback" role="alert">{error}</p>}
      {notice && <p className="portal-notice inbox-feedback" role="status">{notice}</p>}
      {reportId && <p className="portal-notice inbox-feedback" role="status">Report received. <a href={`/demo?report=${reportId}#safety-review`}>View test receipt</a></p>}
      {active && conversation ? <>
        <header className="inbox-thread-head">
          <button className="inbox-back" aria-label="Back to messages" onClick={() => setMobileThread(false)}><ChevronLeft size={22} aria-hidden="true" /></button>
          <div><p>{labels[conversation.kind]}</p><h2>{conversation.title}</h2></div>
          <details className="inbox-options"><summary>Options</summary><div>
            <button onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); setReport({ message: null }); }}>Report conversation</button>
            {!request && <>
              <button disabled={busyAction} onClick={() => void act(`conversations/${id}`, { action: 'mute', muted: !conversation.muted }, conversation.muted ? 'Conversation unmuted.' : 'Conversation muted.')}>{conversation.muted ? 'Unmute' : 'Mute'}</button>
              {conversation.canBlock && <button disabled={busyAction} onClick={() => { if (window.confirm('Block direct contact with this member?')) void act(`conversations/${id}`, { action: 'block' }, 'Direct contact blocked.'); }}>Block contact</button>}
              {(conversation.kind === 'adult_group' || conversation.kind === 'teen_group') && <button disabled={busyAction} onClick={() => { if (window.confirm('Leave this group?')) void act(`conversations/${id}`, { action: 'leave' }, 'You left the group.', true); }}>Leave group</button>}
            </>}
          </div></details>
        </header>
        {conversation.kind === 'teen_support' && <p className="inbox-support-note"><LockKeyhole size={16} aria-hidden="true" /> This thread is visible to the teen and assigned safeguarding staff.</p>}
        <div className="inbox-message-list" ref={viewport} onScroll={event => {
          const area = event.currentTarget;
          follow.current = area.scrollHeight - area.scrollTop - area.clientHeight < 32;
        }}>
          {active.more && <button className="inbox-earlier text-link" onClick={() => void earlier()}>Load earlier messages</button>}
          {messageCount === 0 && <p className="inbox-placeholder">No messages yet.</p>}
          <ol aria-label="Messages" aria-live="polite" aria-relevant="additions">
            {[...active.messages, ...active.queued].map(message => <li key={message.id} className={`inbox-message${message.own ? ' inbox-message-own' : ''}`}>
              <div className="inbox-message-meta"><strong>{message.own ? 'You' : message.sender}</strong><time>{timeLabel(message.created)}</time></div>
              <p>{message.body}</p>
              {message.status !== 'released' && <small>{deliveryLabels[message.status] ?? 'Awaiting screening'}</small>}
              {message.own ? <a className="inbox-message-action" href={`/demo?message=${message.id}#safety-review`}>Test result</a> :
                <button className="inbox-message-action" onClick={() => setReport({ message: message.id })} type="button">Report message</button>}
            </li>)}
          </ol>
        </div>
        {report ? <ReportForm key={report.message ?? conversation.id} conversation={conversation.id} message={report.message} onCancel={() => setReport(null)}
          onComplete={id => { setReport(null); setReportId(id); }} /> : request ? <div className="inbox-request-actions"><p>{request.incoming ? 'Accept this introduction to start a private conversation.' : 'You can send another message after your request is accepted.'}</p>
          {request.incoming && <div className="actions">
            {['accept', 'decline', 'block'].map(action => <button key={action} disabled={busyAction} className={`button ${action === 'accept' ? 'button-primary' : 'button-outline'}`}
              onClick={() => void act(`message-requests/${request.id}`, { action }, action === 'accept' ? 'Message request accepted.' : action === 'decline' ? 'Message request declined.' : 'Direct contact blocked.', action !== 'accept')}>{action[0].toUpperCase() + action.slice(1)}</button>)}
          </div>}
        </div> : conversation.canSend ? <form className="inbox-composer" onSubmit={send}>
          <label className="sr-only" htmlFor="message-draft">Write a message</label>
          <textarea id="message-draft" placeholder="Write a message…" rows={2} maxLength={1000} value={draft} onChange={event => setDraft(event.target.value)} />
          <button type="submit" className="button button-primary" disabled={sending || !draft.trim()}><Send size={17} aria-hidden="true" /> {sending ? 'Sending…' : 'Send'}</button>
        </form> : <p className="inbox-request-actions">This conversation is closed to new messages.</p>}
      </> : <div className="inbox-empty"><MessageCircle size={36} strokeWidth={1.6} aria-hidden="true" /><h2>{id ? 'Opening conversation…' : 'Your conversations'}</h2><p>{id ? 'Messages will appear here shortly.' : 'Select a conversation to see its messages.'}</p></div>}
    </section>
  </div>;
}
