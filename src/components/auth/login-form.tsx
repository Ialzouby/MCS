'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setPending(true);
    setError(null);
    setNotice(null);
    setUnconfirmedEmail(null);
    const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });
    setPending(false);
    if (!signInError) {
      router.refresh();
      return router.push('/community');
    }
    if (signInError.code === 'email_not_confirmed') {
      setUnconfirmedEmail(email);
      return setError('Please verify your email address before signing in.');
    }
    if (signInError.status === 429) return setError('Too many attempts. Please wait a few minutes and try again.');
    if (signInError.code === 'invalid_credentials') return setError('Invalid email or password.');
    setError('We could not sign you in right now. Please try again.');
  }

  async function resend() {
    if (!unconfirmedEmail) return;
    await createClient().auth.resend({
      type: 'signup',
      email: unconfirmedEmail,
      options: { emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback` },
    });
    setNotice('If that account needs verification, a new link is on its way.');
  }

  return (
    <form className="portal-form" onSubmit={onSubmit}>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}
      <button className="button button-primary" type="submit" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      {unconfirmedEmail ? (
        <button className="button button-outline" type="button" onClick={resend}>
          Resend verification email
        </button>
      ) : null}
      <p>
        New here? <Link href="/auth/sign-up">Create an account</Link>
      </p>
    </form>
  );
}
