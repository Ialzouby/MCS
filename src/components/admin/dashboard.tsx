'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ClipboardCheck, Flag, LayoutDashboard, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { api, messageFor, type MemberView } from '@/components/community/api';
import { ApplicationsPanel } from './applications';
import { CasesPanel } from './cases';
import { useAdminResource, type Overview } from './data';
import { OverviewPanels, QueueSummary } from './overview';

const sections = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'applications', label: 'Applications', icon: ClipboardCheck },
  { id: 'cases', label: 'Moderation queue', icon: Flag },
] as const;
type Section = typeof sections[number]['id'];

export function Dashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<Section>('overview');
  const [days, setDays] = useState<7 | 30>(7);
  const [revision, setRevision] = useState(0);
  const [signOutError, setSignOutError] = useState('');
  const account = useAdminResource<{ account: MemberView | null }>('account', revision);
  const member = account.data?.account;
  const overview = useAdminResource<Overview>(member?.admin ? `admin/overview?days=${days}` : null, revision);
  const refresh = () => setRevision(previous => previous + 1);

  useEffect(() => {
    if (!member?.admin) return;
    const check = () => { if (!document.hidden) setRevision(previous => previous + 1); };
    window.addEventListener('focus', check);
    const timer = window.setInterval(check, 15_000);
    return () => { window.removeEventListener('focus', check); window.clearInterval(timer); };
  }, [member?.admin]);

  async function signOut() {
    try {
      await api('auth/logout', { method: 'POST' });
      router.replace('/community');
    } catch (error) { setSignOutError(messageFor(error)); }
  }

  return <>
    <section className="portal-heading"><div className="container portal-heading-inner">
      <div><p className="eyebrow">Phase 4 review</p><h1>Admin dashboard</h1><p>Review membership, moderation cases, and community activity.</p></div>
      <div className="actions"><Link className="button button-outline" href="/demo">Preview tools</Link>{member && <button className="button button-outline" onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" /> Sign out</button>}</div>
    </div></section>
    <section className="container portal-body">
      {(account.error || signOutError) && <p role="alert" className="portal-alert">{account.error || signOutError}</p>}
      {!account.data ? <p role="status">Checking your session…</p> : !member?.admin ? <div className="card admin-access-card">
        <span className="icon-tile"><ShieldCheck aria-hidden="true" /></span><h2>Administrator access</h2>
        <p>{member ? 'Sign out to switch to the preview administrator account.' : 'Sign in as the preview administrator with the second-factor code from Preview tools.'}</p>
        <div className="actions">{member ? <button className="button button-primary" onClick={() => void signOut()}>Switch account</button> : <Link href="/community?mode=login" className="button button-primary">Sign in to review</Link>}
          <Link href="/demo" className="text-link">Find test credentials</Link></div>
      </div> : <>
        <div className="admin-toolbar">
          <nav className="admin-tabs" aria-label="Dashboard sections">{sections.map(({ id, label, icon: Icon }) => <button key={id}
            aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={17} aria-hidden="true" /> {label}</button>)}</nav>
          <div className="admin-toolbar-actions">
            {tab === 'overview' && <label className="admin-filter">Period <select value={days} onChange={event => setDays(event.target.value === '30' ? 30 : 7)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>}
            <button className="button button-outline" onClick={refresh}><RefreshCw size={16} aria-hidden="true" /> Refresh results</button>
          </div>
        </div>
        {tab === 'overview' && (overview.error ? <p role="alert" className="portal-alert">{overview.error}</p> : overview.data ? <>
          <QueueSummary data={overview.data} open={setTab} /><OverviewPanels data={overview.data} />
        </> : <p role="status">Loading activity and sentiment…</p>)}
        {tab === 'applications' && <ApplicationsPanel revision={revision} onChange={refresh} />}
        {tab === 'cases' && <CasesPanel revision={revision} onChange={refresh} />}
      </>}
    </section>
  </>;
}
