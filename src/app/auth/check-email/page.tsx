import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Check your email' };

export default function CheckEmailPage() {
  return (
    <div className="card portal-form-card">
      <h1>Check your email</h1>
      <p className="lead">
        If the address can receive mail, we have sent a verification link. Open it on this device to confirm your account. The link expires after 60 minutes.
      </p>
      <p>
        Did not get it? <Link href="/auth/login">Sign in</Link> to request a new link.
      </p>
    </div>
  );
}
