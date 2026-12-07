import type { Metadata } from 'next';
import Link from 'next/link';
import { guidelines } from '@/content/community';

export const metadata: Metadata = { title: 'Community guidelines' };

export default function GuidelinePage() {
  return <>
    <section className="page-intro"><div className="container"><h1>Community guidelines</h1><p className="lead">A shared agreement for a respectful peer-support community.</p></div></section>
    <article className="container section narrow prose">
      <ol>{guidelines.map(rule => <li key={rule}>{rule}</li>)}</ol>
      <div className="actions"><Link className="button button-outline" href="/community">Back to community</Link></div>
    </article>
  </>;
}
