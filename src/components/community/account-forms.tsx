'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, LockKeyhole, Mail } from 'lucide-react';
import { connections } from '@/content/community';
import { api, messageFor, type MemberView } from './api';

type Mode = 'login' | 'signup' | 'verify' | 'resend' | 'recover' | 'reset';

const headings: Record<Mode, string> = {
  login: 'Sign in', signup: 'Create your test account', verify: 'Verify your email', resend: 'Resend verification',
  recover: 'Recover your account', reset: 'Choose a new password',
};

export function AccountForms({ startingMode, code, onLogin }: { startingMode: string | null; code: string; onLogin: () => Promise<void> }) {
  const initial = startingMode && Object.hasOwn(headings, startingMode) ? startingMode as Mode : 'login';
  const [choice, setChoice] = useState<Mode | null>(null);
  const mode = choice ?? initial;
  const [cohort, setCohort] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mailNeeded, setMailNeeded] = useState(false);

  function show(next: Mode) {
    setChoice(next);
    setError('');
    setNotice('');
    setMailNeeded(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api(`auth/${mode}`, { method: 'POST', body });
      if (mode === 'login') await onLogin();
      else if (mode === 'verify' || mode === 'reset') {
        show('login');
        setNotice(mode === 'verify' ? 'Email verified. Sign in to complete your application.' : 'Password updated. Sign in with your new password.');
      } else {
        const messages = { signup: 'Check the preview mailbox for your verification link.',
          resend: 'If the address has an unverified account, a link is in the preview mailbox.',
          recover: 'If the address has a verified account, a reset link is in the preview mailbox.' };
        setNotice(messages[mode]);
        setMailNeeded(true);
      }
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }

  return <div className="portal-auth-grid">
    <aside className="portal-welcome">
      <div className="portal-welcome-icon"><LockKeyhole size={24} aria-hidden="true" /></div>
      <h2>Find people who understand.</h2>
      <p>Connect with the Muslim Cancer Support community through approved peer groups and private conversations.</p>
      <div className="portal-welcome-note"><Mail size={20} aria-hidden="true" /><p>For this review, use fictional <strong>@example.test</strong> addresses. Messages and emails stay in the local preview.</p></div>
      <Link href="/demo" className="portal-welcome-link">Open test accounts and preview mailbox</Link>
    </aside>
    <section className="card portal-form-card" aria-labelledby="account-form-title">
      <h2 id="account-form-title">{headings[mode]}</h2>
      {mode === 'login' && <p>Use your test account to return to the community.</p>}
      {mode === 'signup' && <p>Use a test invitation from the preview tools.</p>}
      <form key={mode} className="portal-form" onSubmit={submit}>
        {mode === 'signup' && <><label>Display name<input name="display name" required maxLength={60} autoComplete="nickname" /></label>
          <label>Invitation code<input name="invite" required autoComplete="off" /></label>
          <label>Age group<select name="cohort" required value={cohort} onChange={event => setCohort(event.target.value)}>
            <option value="">Choose age group</option><option value="under-13">Under 13</option><option value="teen">13–17</option><option value="adult">18 or older</option>
          </select></label>
          {cohort === 'teen' && <label>Month and year you turn 18<input name="eighteenth month" type="month" required /></label>}</>}
        {mode !== 'verify' && mode !== 'reset' && <label>Email address<input name="email" type="email" placeholder="you@example.test" autoComplete="username" required /></label>}
        {(mode === 'login' || mode === 'signup' || mode === 'reset') && <label>{mode === 'reset' ? 'New password' : 'Password'}<input name="password" type="password" required minLength={mode !== 'login' ? 12 : undefined} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
        {mode === 'login' && <details className="portal-staff"><summary>Reviewer account?</summary><label>Test second-factor code<input name="staff code" inputMode="numeric" autoComplete="one-time-code" /></label></details>}
        {(mode === 'verify' || mode === 'reset') && <input type="hidden" name="code" value={code} />}
        {error && <p role="alert" className="portal-alert">{error}</p>}
        {notice && <p role="status" className="portal-notice">{notice} {mailNeeded && <Link href="/demo#mailbox">Open mailbox</Link>}</p>}
        <button className="button button-primary" type="submit" disabled={busy || ((mode === 'verify' || mode === 'reset') && !code)}>{busy ? 'Please wait…' : headings[mode]}</button>
      </form>
      <div className="portal-account-links">
        {mode === 'login' ? <><button onClick={() => show('signup')}>Create account</button><button onClick={() => show('recover')}>Forgot password?</button><button onClick={() => show('resend')}>Resend verification</button></> : <button onClick={() => show('login')}>Back to sign in</button>}
      </div>
    </section>
  </div>;
}

export function ApplicationForm({ member, onSubmitted }: { member: MemberView; onSubmitted: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('application', { method: 'POST', body: { connections: form.getAll('connections'), reason: form.get('reason'), referral: form.get('referral'), agreement: form.get('agreement') === 'yes' } });
      await onSubmitted();
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }

  if (member.application !== 'draft' && member.application !== 'needs_information') {
    const title = member.application === 'pending' ? 'Your application is awaiting review.'
      : member.application === 'declined' ? 'Your application was declined.' : 'Your access is awaiting review.';
    return <section className="card portal-form-card portal-application">
      <span className="icon-tile"><CheckCircle2 size={22} aria-hidden="true" /></span>
      <h2>{title}</h2><p>Messaging opens after a membership decision. Authorized reviewers can see your application.</p>
      {member.followUp && <p className="portal-notice">{member.followUp}</p>}
      <div className="actions"><button className="button button-outline" onClick={() => void onSubmitted()}>Refresh status</button><Link className="text-link" href="/demo">Preview tools</Link></div>
    </section>;
  }

  return <section className="card portal-form-card portal-application">
    <h2>{member.application === 'needs_information' ? 'Update your application' : 'Apply to join the community'}</h2>
    <p>Share only what you’re comfortable sharing. Use fictional details for this review.</p>
    {member.followUp && <p className="portal-notice">Reviewer request: {member.followUp}</p>}
    <form className="portal-form" onSubmit={submit}>
      <fieldset className="portal-checks"><legend>Which best describes your connection to cancer?</legend>
        <p>Choose all that apply.</p><div>{connections.map(connection => <label key={connection}><input type="checkbox" name="connections" value={connection} />{connection}</label>)}</div>
      </fieldset>
      <label>What brings you to Muslim Cancer Support?<textarea name="reason" rows={4} required maxLength={500} /></label>
      <label>How did you hear about us? <span className="portal-optional">Optional</span><input name="referral" maxLength={200} /></label>
      <label className="portal-agreement"><input type="checkbox" name="agreement" value="yes" required /><span>I understand that this is a peer-support community and agree to the <Link href="/community-guidelines" className="text-link">community guidelines</Link>.</span></label>
      {error && <p role="alert" className="portal-alert">{error}</p>}
      <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Submitting…' : member.application === 'needs_information' ? 'Submit updated application' : 'Submit application'}</button>
    </form>
  </section>;
}
