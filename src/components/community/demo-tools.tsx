'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardCheck, KeyRound, Mail, Users } from 'lucide-react';
import { api, messageFor } from './api';
import { AnalysisReview } from './analysis-review';

type Demo = {
  operator: string; password: string; staffCode: string;
  accounts: { name: string; email: string; handle: string; cohort: string; role: string; status: string; admin: boolean }[];
  mail: { code: string; email: string; purpose: 'verify' | 'recover' }[];
  applications: { id: string; name: string; email: string; cohort: string }[];
  availability: { screening: boolean; sentiment: boolean };
};

export function DemoTools() {
  const [fixtures, setFixtures] = useState<Demo | null>(null);
  const [invite, setInvite] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback((signal?: AbortSignal) => api<Demo>('demo', { signal })
    .then(result => {
      if (signal?.aborted) return;
      setFixtures(result);
      setError('');
    }).catch(failure => {
      if (!signal?.aborted) setError(messageFor(failure));
    }), []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function generateInvite() {
    if (!fixtures) return;
    setError('');
    try {
      const result = await api<{ invite: string }>('demo/invite', { method: 'POST', body: { operator: fixtures.operator } });
      setInvite(result.invite);
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  async function review(id: string, decision: 'approved' | 'declined') {
    if (!fixtures) return;
    try {
      await api('demo/review', { method: 'POST', body: { operator: fixtures.operator, id, decision } });
      setNotice(`Test application ${decision}.`);
      await refresh();
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  async function loadDashboardSample() {
    if (!fixtures) return;
    setError('');
    try {
      const result = await api<{ created: boolean }>('demo/admin-sample', { method: 'POST', body: { operator: fixtures.operator } });
      setNotice(result.created ? 'Dashboard practice data is ready.' : 'Dashboard practice data is already present.');
    } catch (failure) { setError(messageFor(failure)); }
  }

  return <>
    <section className="portal-heading"><div className="container portal-heading-inner"><div>
      <p className="eyebrow">Phase 4 review</p><h1>Preview tools</h1><p>Test the community with fictional accounts, messages, and reports.</p>
    </div><div className="actions"><Link className="button button-outline" href="/community">Open community</Link><Link className="button button-primary" href="/admin">Open admin dashboard</Link></div></div></section>
    <div className="container portal-body">
      {error && <p role="alert" className="portal-alert">{error}</p>}
      {notice && <p role="status" className="portal-notice">{notice}</p>}
      {!fixtures ? <p>Loading test accounts…</p> : <div className="demo-grid">
        <Suspense fallback={<div className="card safety-review">Loading safety review…</div>}>
          <AnalysisReview operator={fixtures.operator} availability={fixtures.availability} />
        </Suspense>
        <section className="card demo-accounts"><span className="icon-tile"><Users aria-hidden="true" /></span><h2>Test accounts</h2>
          <p>All accounts below use the same local password <code>{fixtures.password}</code>. Staff accounts also need code <code>{fixtures.staffCode}</code>.</p>
          <p>Use <strong>admin-demo@example.test</strong> for the dashboard. Load fictional activity and review cases if you want to try a populated dashboard.</p>
          <button className="button button-outline" onClick={() => void loadDashboardSample()}>Load dashboard practice data</button>
          <ul>{fixtures.accounts.map(account => <li key={account.email}><strong>{account.name}</strong><span>{account.email}</span>
            <small>{account.admin ? 'Administrator / moderation reviewer' : account.status === 'applicant' ? 'Pending application' : account.role === 'staff' ? 'Assigned safeguarding reviewer' : `${account.cohort === 'adult' ? 'Adult' : 'Teen'} member`}</small></li>)}</ul>
        </section>
        <section className="card"><span className="icon-tile"><KeyRound aria-hidden="true" /></span><h2>Try signup</h2>
          <p>Generate an invitation, then create a new account with a fictional address ending in <strong>@example.test</strong>.</p>
          <div className="actions"><button className="button button-primary" onClick={() => void generateInvite()}>{invite ? 'Generate another invite' : 'Generate invitation'}</button><Link className="text-link" href="/community?mode=signup">Create account</Link></div>
          {invite && <label className="portal-form demo-invite"><span>Invitation code</span><input value={invite} readOnly onFocus={event => event.target.select()} /></label>}
        </section>
        <section className="card" id="mailbox"><span className="icon-tile"><Mail aria-hidden="true" /></span><h2>Preview mailbox</h2>
          <p>Verification and password-reset links appear here during the review.</p>
          <button className="text-link" onClick={() => void refresh()}>Refresh mailbox</button>
          {fixtures.mail.length > 0 ? <ul className="demo-items">{fixtures.mail.map(mail => <li key={mail.code}>
            <strong>{mail.email}</strong><Link className="text-link" href={`/community?mode=${mail.purpose === 'verify' ? 'verify' : 'reset'}&code=${mail.code}`}>{mail.purpose === 'verify' ? 'Verify email' : 'Reset password'}</Link>
          </li>)}</ul> : <p>No current preview email.</p>}
        </section>
        <section className="card"><span className="icon-tile"><ClipboardCheck aria-hidden="true" /></span><h2>Review test applications</h2>
          <p>Approve or decline a synthetic application to verify the member access changes.</p>
          <button className="text-link" onClick={() => void refresh()}>Refresh applications</button>
          {fixtures.applications.length > 0 ? <ul className="demo-items">{fixtures.applications.map(application => <li key={application.id}>
            <strong>{application.name}</strong><span>{application.email} · {application.cohort}</span><div className="actions">
              <button className="button button-primary" onClick={() => void review(application.id, 'approved')}>Approve</button>
              <button className="button button-outline" onClick={() => void review(application.id, 'declined')}>Decline</button>
            </div>
          </li>)}</ul> : <p>No pending test applications.</p>}
        </section>
      </div>}
    </div>
  </>;
}
