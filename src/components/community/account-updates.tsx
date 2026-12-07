'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, messageFor } from './api';

type Updates = {
  notices: { id: string; caseId: string; action: string; message: string; status: string; created: number }[];
  reports: { id: string; status: string; created: number }[];
};

const format = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function AccountUpdates() {
  const [updates, setUpdates] = useState<Updates | null>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void api<Updates>('account/updates', { signal: controller.signal }).then(setUpdates).catch(failure => {
      if (!controller.signal.aborted) setError(messageFor(failure));
    });
    return () => controller.abort();
  }, [revision]);

  async function appeal(event: FormEvent<HTMLFormElement>, caseId: string) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api(`account/appeals/${caseId}`, { method: 'POST', body: { appeal: fields.get('appeal') } });
      setNotice('Your appeal was received.');
      setSelected(null);
      setRevision(previous => previous + 1);
    } catch (failure) { setError(messageFor(failure)); }
    finally { setBusy(false); }
  }

  return <><section className="portal-heading"><div className="container portal-heading-inner"><div>
    <p className="eyebrow">Community</p><h1>Account updates</h1><p>Review your reports and moderation decisions that affect your account.</p>
  </div><Link className="button button-outline" href="/community">Back to messages</Link></div></section>
    <div className="container portal-body">
      {error && <p role="alert" className="portal-alert">{error}</p>}
      {notice && <p role="status" className="portal-notice">{notice}</p>}
      {!updates ? <p role="status">{error ? 'Sign in to see your own updates.' : 'Loading updates…'}</p> : <div className="demo-grid">
        <section className="card admin-panel"><h2>Account notices</h2>
          {!updates.notices.length && <p className="admin-quiet">You have no account notices.</p>}
          <ul className="demo-items">{updates.notices.map(item => <li key={item.id}>
            <strong>{item.message}</strong><span>{format.format(item.created)} · {item.status.replaceAll('_', ' ')}</span>
            {item.status === 'resolved' && <button className="text-link" onClick={() => setSelected(item.id)}>Appeal decision</button>}
            {selected === item.id && <form className="portal-form" onSubmit={event => void appeal(event, item.caseId)}>
              <label>Why should this decision be reconsidered?<textarea name="appeal" rows={3} maxLength={600} required /></label>
              <div className="actions"><button type="submit" className="button button-primary" disabled={busy}>Submit appeal</button><button type="button" className="button button-outline" onClick={() => setSelected(null)}>Cancel</button></div>
            </form>}
          </li>)}</ul>
        </section>
        <section className="card admin-panel"><h2>Your reports</h2>{!updates.reports.length && <p className="admin-quiet">You have not submitted a report.</p>}
          <ul className="demo-items">{updates.reports.map(item => <li key={item.id}><strong>{item.status.replaceAll('_', ' ')}</strong><span>{format.format(item.created)}</span></li>)}</ul>
        </section>
      </div>}
    </div>
  </>;
}
