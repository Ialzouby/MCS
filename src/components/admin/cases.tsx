'use client';

import { useState, type FormEvent } from 'react';
import { api, messageFor } from '@/components/community/api';
import { dateTime, phrase, useAdminResource, type CaseDetail, type CaseSummary } from './data';

export function CasesPanel({ revision, onChange }: { revision: number; onChange: () => void }) {
  const [filter, setFilter] = useState('open');
  const [selected, setSelected] = useState<string | null>(null);
  const list = useAdminResource<{ cases: CaseSummary[] }>(`admin/cases?status=${filter}`, revision);
  const detail = useAdminResource<CaseDetail>(selected ? `admin/cases/${selected}` : null, revision);
  return <div className="admin-workspace">
    <section className="card admin-queue" aria-labelledby="case-queue-title">
      <h2 id="case-queue-title">Moderation queue</h2>
      <label className="admin-filter">Status <select value={filter} onChange={event => { setFilter(event.target.value); setSelected(null); }}>
        <option value="open">Open cases</option><option value="received">Received</option><option value="assigned">Assigned</option>
        <option value="in_review">In review</option><option value="appealed">Appealed</option><option value="resolved">Resolved</option><option value="all">All cases</option>
      </select></label>
      {list.error ? <p role="alert" className="portal-alert">{list.error}</p> : !list.data ? <p role="status">Loading cases…</p> : list.data.cases.length ?
        <ul className="admin-queue-list">{list.data.cases.map(item => <li key={item.id}>
          <button className="admin-queue-item" aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
            <strong>{phrase(item.category)} {item.severity === 'urgent' && <span className="admin-badge admin-urgent">Urgent</span>}</strong>
            <span>{item.source === 'member' ? 'Member report' : 'Contextual screening'}</span><small>{phrase(item.status)} · {dateTime(item.created)}</small>
          </button>
        </li>)}</ul> : <p className="admin-quiet">No cases in this queue.</p>}
    </section>
    <section className="card admin-detail" aria-label="Case review">
      {detail.error ? <p className="portal-alert" role="alert">{detail.error}</p> : detail.data ?
        <CaseReview key={detail.data.id} data={detail.data} onChange={onChange} /> :
        <div className="admin-empty"><h2>Case details</h2><p>{selected ? 'Loading case…' : 'Select a case to see its status and review options.'}</p></div>}
    </section>
  </div>;
}

function CaseReview({ data, onChange }: { data: CaseDetail; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const message = data.evidence?.message;

  async function act(input: object) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api(`admin/cases/${data.id}`, { method: 'POST', body: input });
      setNotice('Case action recorded.');
      onChange();
      return true;
    } catch (failure) {
      setError(messageFor(failure));
      return false;
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form));
    if (input.action === 'remove_account' && !window.confirm('Remove this test member’s access and revoke their sessions?')) return;
    if (await act(input)) form.reset();
  }

  return <>
    <div className="admin-detail-heading"><h2>{phrase(data.category)}</h2><span className="admin-badge">{phrase(data.status)}</span></div>
    <p className="admin-case-meta">{data.source === 'member' ? 'Member report' : 'Contextual screening'} · {dateTime(data.created)}</p>
    {notice && <p role="status" className="portal-notice">{notice}</p>}
    {error && <p role="alert" className="portal-alert">{error}</p>}
    {!data.scoped ? <div className="admin-empty admin-scope">
      <p>Assign the case to yourself to access its linked evidence.</p>
      {(['received','triaged'].includes(data.status) && !data.assignedTo) && <button className="button button-primary" disabled={busy} onClick={() => void act({ action: 'claim' })}>Assign to me</button>}
    </div> : <>
      <div className="admin-evidence">
        <h3>Case evidence</h3><p>{data.evidence?.explanation}</p>
        {message ? <>
          <blockquote><strong>{message.sender}</strong><span> · {phrase(message.status)}</span><p>{message.body}</p></blockquote>
          <dl className="admin-key-values">
            <div><dt>Contextual screening</dt><dd>{phrase(message.analysis.screening?.result?.category ?? message.analysis.screening?.status ?? 'no result')}</dd></div>
            <div><dt>Message sentiment</dt><dd>{phrase(message.analysis.sentiment?.result ?? message.analysis.sentiment?.status ?? 'no result')}</dd></div>
          </dl>
        </> : <p className="admin-quiet">This report has no linked message.</p>}
      </div>
      {(data.status === 'assigned' || data.status === 'appealed') && <button className="button button-primary admin-start-review" disabled={busy}
        onClick={() => void act({ action: 'start' })}>Start review</button>}
      {(data.status === 'in_review' || data.status === 'resolved') && <form className="portal-form admin-review-form" onSubmit={submit} key={data.status}>
        {data.status === 'in_review' ? <label>Review action<select name="action" defaultValue="" required>
          <option value="">Choose an action</option><option value="resolve">Resolve case</option>
          {data.severity !== 'urgent' && <option value="mark_urgent">Mark urgent</option>}
          {message?.status === 'held' && <><option value="release">Release held message</option><option value="withhold">Withhold held message</option></>}
          {message?.status === 'released' && <option value="remove_message">Remove delivered message</option>}
          {message?.canActOnAccount && <>
            <option value="warn">Warn member</option>
            {message.postingDisabled ? <option value="restore_posting">Restore posting</option> : <option value="restrict">Restrict posting</option>}
            {message.accountStatus === 'suspended' ? <option value="reinstate">Restore account access</option> : <option value="suspend">Suspend account</option>}
            <option value="remove_account">Remove account access</option>
          </>}
        </select></label> : <input type="hidden" name="action" value="record_appeal" />}
        <label>{data.status === 'resolved' ? 'Appeal received outside the portal' : 'Review note'}<textarea name="review note" required rows={3} maxLength={1000} /></label>
        <button className="button button-primary" disabled={busy} type="submit">{data.status === 'resolved' ? 'Record appeal' : 'Save review action'}</button>
      </form>}
      {data.timeline.length > 0 && <section className="admin-timeline" aria-label="Review history"><h3>Review history</h3><ol>
        {data.timeline.map((event, index) => <li key={`${event.created}-${index}`}><strong>{phrase(event.action)}</strong><small>{event.name} · {dateTime(event.created)}</small><p>{event.note}</p></li>)}
      </ol></section>}
    </>}
  </>;
}
