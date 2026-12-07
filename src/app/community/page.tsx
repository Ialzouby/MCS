import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CommunityPreview } from '@/components/community/community-preview';
import { communityUrl } from '@/content/site';

export const metadata: Metadata = { title: 'Community', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function CommunityPage() {
  if (process.env.MCS_DEMO_MODE !== '1' || process.env.VERCEL) return <section className="container section narrow">
    <h1>Peer support</h1><p className="lead">Find support through the existing Muslim Cancer Support community.</p>
    <div className="actions"><a className="button button-primary" href={communityUrl}>Open Facebook community</a><Link className="button button-outline" href="/contact-us">Get in touch</Link></div>
  </section>;
  return <Suspense fallback={<section className="container section"><h1>Community</h1><p>Opening the local preview…</p></section>}><CommunityPreview /></Suspense>;
}
