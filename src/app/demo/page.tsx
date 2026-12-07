import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DemoTools } from '@/components/community/demo-tools';

export const metadata: Metadata = { title: 'Preview tools', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function DemoPage() {
  if (process.env.MCS_DEMO_MODE !== '1' || process.env.VERCEL) notFound();
  return <DemoTools />;
}
