'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { AccountForms, ApplicationForm } from './account-forms';
import { api, messageFor, type MemberView } from './api';
import { Inbox } from './inbox';

export function CommunityPreview() {
  const search = useSearchParams();
  const [member, setMember] = useState<MemberView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback((signal?: AbortSignal) => api<{ account: MemberView | null }>('account', { signal })
    .then(result => {
      if (signal?.aborted) return;
      setMember(result.account);
      setError('');
      setLoading(false);
    }).catch(failure => {
      if (signal?.aborted) return;
      setMember(null);
      setError(messageFor(failure));
      setLoading(false);
    }), []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const accessLost = useCallback(() => {
    setMember(null);
    void refresh();
  }, [refresh]);

  async function signOut() {
    try {
      await api('auth/logout', { method: 'POST' });
      setMember(null);
      window.history.replaceState(null, '', '/community');
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  return <>
    <section className="portal-heading">
      <div className="container portal-heading-inner">
        <div><p className="eyebrow">Phase 4 review</p><h1>Community</h1><p>Faith-centered peer support for people affected by cancer.</p></div>
        <div className="actions">
          <Link className="button button-outline" href="/demo">Preview tools</Link>
          {member?.admin && <Link className="button button-primary" href="/admin">Admin dashboard</Link>}
          {member && !member.admin && <Link className="button button-outline" href="/community/updates">Account updates</Link>}
          {member && <button className="button button-outline" onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" /> Sign out</button>}
        </div>
      </div>
    </section>
    <section className="container portal-body">
      {error && <p className="portal-alert" role="alert">{error} <button className="text-link" onClick={() => void refresh()}>Try again</button></p>}
      {loading ? <p role="status">Checking your session…</p> : member?.canMessage ?
        <Inbox key={member.id} member={member} onAccessLost={accessLost} onMemberUpdate={refresh} /> : member ?
          <ApplicationForm member={member} onSubmitted={refresh} /> :
          <AccountForms startingMode={search.get('mode')} code={search.get('code') ?? ''} onLogin={refresh} />}
    </section>
  </>;
}
