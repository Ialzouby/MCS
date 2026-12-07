'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';

function signUpMessage(code?: string) {
  if (code === 'weak_password') return 'Choose a stronger password of at least 10 characters.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Too many attempts. Please wait a few minutes and try again.';
  if (code === 'email_address_invalid') return 'Enter a valid email address.';
  return 'We could not create the account right now. Please try again.';
}

export function SignUpForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const displayName = String(form.get('displayName') ?? '').trim().slice(0, 60);
    if (password.length < 10) return setError('Choose a password of at least 10 characters.');

    setPending(true);
    setError(null);
    const { error: signUpError } = await createClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback`,
        data: { display_name: displayName },
      },
    });
    setPending(false);
    if (signUpError) return setError(signUpMessage(signUpError.code));
    router.push('/auth/check-email');
  }

  return (
    <form className="portal-form" onSubmit={onSubmit} noValidate={false}>
      <label>
        Display name
        <input name="displayName" autoComplete="nickname" maxLength={60} required />
      </label>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      <button className="button button-primary" type="submit" disabled={pending}>
        {pending ? 'Creating account…' : 'Create account'}
      </button>
      <p>
        Already have an account? <Link href="/auth/login">Sign in</Link>
      </p>
    </form>
  );
}
