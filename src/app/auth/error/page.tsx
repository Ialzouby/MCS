import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Link not valid' };

export default function AuthErrorPage() {
  return (
    <div className="card portal-form-card">
      <h1>This link is not valid</h1>
      <p className="lead">Verification links work once and expire after 60 minutes.</p>
      <div className="actions">
        <Link className="button button-primary" href="/auth/login">
          Request a new link
        </Link>
      </div>
    </div>
  );
}
