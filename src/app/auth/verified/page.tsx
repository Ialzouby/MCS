import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Account status' };

const statusCopy: Record<string, string> = {
  applicant: 'Your email is verified. Your community application is the next step, and an admin reviews it before portal access opens.',
  active: 'Your email is verified and your membership is active.',
  suspended: 'Your membership is currently suspended. Contact the team if you think this is a mistake.',
  removed: 'This account no longer has community access.',
};

export default async function VerifiedPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth/login');

  const { data: account } = await supabase.from('accounts').select('status, display_name').eq('id', user.id).maybeSingle();
  const verified = Boolean(user.email_confirmed_at);

  return (
    <div className="card portal-form-card">
      <h1>{verified ? `Welcome${account?.display_name ? `, ${account.display_name}` : ''}` : 'Verify your email'}</h1>
      <p className="lead">{verified ? statusCopy[account?.status ?? 'applicant'] : 'Open the link we emailed you to finish verifying this account.'}</p>
      <div className="actions">
        <Link className="button button-outline" href="/">
          Back to home
        </Link>
      </div>
    </div>
  );
}
