import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountUpdates } from '@/components/community/account-updates';

export const metadata: Metadata = { title: 'Account updates', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function AccountUpdatesPage() {
  if (process.env.MCS_DEMO_MODE !== '1' || process.env.VERCEL) notFound();
  return <AccountUpdates />;
}
