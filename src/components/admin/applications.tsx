'use client';

import { useState, type FormEvent } from 'react';
import { api, messageFor } from '@/components/community/api';
import { dateTime, phrase, useAdminResource, type Application, type ApplicationDetail } from './data';

export function ApplicationsPanel({ revision, onChange }: { revision: number; onChange: () => void }) {
  const [filter, setFilter] = useState('pending');
  const [selected, setSelected] = useState<string | null>(null);
  const list = useAdminResource<{ applications: Application[] }>(`admin/applications?status=${filter}`, revision);
  const detail = useAdminResource<ApplicationDetail>(selected ? `admin/applications/${selected}` : null, revision);

  return <div className="admin-workspace">
    <section className="card admin-queue" aria-labelledby="application-queue-title">
      <h2 id="application-queue-title">Applications</h2>
      <label className="admin-filter">Status <select value={filter} onChange={event => { setFilter(event.target.value); setSelected(null); }}>
        <option value="pending">Pending</option><option value="needs_information">Awaiting follow-up</option>
        <option value="approved">Approved</option><option value="declined">Declined</option><option value="all">All applications</option>
      </select></label>
      {list.error ? <p className="portal-alert" role="alert">{list.error}</p> : !list.data ? <p role="status">Loading applications…</p> : list.data.applications.length ?
        <ul className="admin-queue-list">{list.data.applications.map(item => <li key={item.id}>
          <button className="admin-queue-item" aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
            <strong>{item.name}</strong><span>{phrase(item.cohort)} applicant</span><small>{phrase(item.status)} · {dateTime(item.submitted)}</small>
          </button>
        </li>)}</ul> : <p className="admin-quiet">No applications in this queue.</p>}
    </section>
    <section className="card admin-detail" aria-label="Application evidence">
      {detail.error ? <p className="portal-alert" role="alert">{detail.error}</p> : detail.data ?
        <ApplicationReview key={detail.data.id} application={detail.data} onChange={onChange} /> :
        <div className="admin-empty"><h2>Application details</h2><p>{selected ? 'Loading application…' : 'Select an application to review the submitted answers.'}</p></div>}
    </section>
  </div>;
}

function ApplicationReview({ application, onChange }: { application: ApplicationDetail; onChange: () => void }) {
  const [decision, setDecision] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`admin/applications/${application.id}`, { method: 'POST', body: Object.fromEntries(fields) });
      setNotice('Application decision saved.');
      setDecision('');
      onChange();
    } catch (failure) { setError(messageFor(failure)); }
    finally { setBusy(false); }
  }

  return <>
    <div className="admin-detail-heading"><h2>{application.name}</h2><span className="admin-badge">{phrase(application.status)}</span></div>
    <dl className="admin-key-values admin-answers">
      <div><dt>Email</dt><dd>{application.email}{application.verified ? ' · Verified' : ' · Unverified'}</dd></div>
      <div><dt>Cohort</dt><dd>{application.cohort === 'teen' ? 'Teen, ages 13–17' : 'Adult, age 18+'}</dd></div>
      {application.reviewDate !== null && <div><dt>Age review due</dt><dd>{dateTime(application.reviewDate)}</dd></div>}
      <div><dt>Connection to cancer</dt><dd>{application.connections.join(', ')}</dd></div>
      <div><dt>Reason for joining</dt><dd>{application.reason}</dd></div>
      {application.referral && <div><dt>Referral</dt><dd>{application.referral}</dd></div>}
      <div><dt>Guidelines accepted</dt><dd>{application.rules}</dd></div>
      {application.followUp && <div><dt>Message to applicant</dt><dd>{application.followUp}</dd></div>}
    </dl>
    {notice && <p className="portal-notice" role="status">{notice}</p>}
    {application.status === 'pending' && <form className="portal-form admin-review-form" onSubmit={submit}>
      <label>Decision<select name="decision" value={decision} onChange={event => setDecision(event.target.value)} required>
        <option value="">Choose a decision</option><option value="approved">Approve membership</option>
        <option value="needs_information">Request more information</option><option value="declined">Decline application</option>
      </select></label>
      <label>Message to applicant<textarea name="follow-up" rows={3} maxLength={400} required={decision === 'needs_information'} /></label>
      {error && <p className="portal-alert" role="alert">{error}</p>}
      <button className="button button-primary" disabled={busy} type="submit">Save decision</button>
    </form>}
  </>;
}
