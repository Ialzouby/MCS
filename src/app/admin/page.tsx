import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Dashboard } from '@/components/admin/dashboard';

export const metadata: Metadata = { title: 'Admin dashboard', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function AdminPage() {
  if (process.env.MCS_DEMO_MODE !== '1' || process.env.VERCEL) notFound();
  return <Dashboard />;
}
