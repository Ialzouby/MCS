import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen, Download, Heart, Mail, Users } from 'lucide-react';
import { ResourceFinder } from '@/components/resource-finder';
import { communityUrl, contactEmail, directoryUrl, donationUrl, downloadCards, newsletterUrl, pages } from '@/content/site';

type Props = { params: Promise<{ slug: string[] }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(pages).filter(path => path !== '/').map(path => ({ slug: path.slice(1).split('/') }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const path = `/${(await params).slug.join('/')}`;
  return pages[path] ? { title: pages[path].title, alternates: { canonical: path } } : {};
}

function PageIntro({ title, subtitle, resource, children }: { title: string; subtitle?: string; resource?: boolean; children?: React.ReactNode }) {
  return <section className="page-intro">
    <span className="crescent" aria-hidden="true" />
    <div className="container">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>{resource && <><span aria-hidden="true">/</span><Link href="/resource-library">Resource library</Link></>}
      </nav>
      <h1>{title}</h1>
      {subtitle && <p className="lead">{subtitle}</p>}
      {children}
    </div>
  </section>;
}

function Library() {
  return <>
    <PageIntro title="Resource library" subtitle="Find emotional, spiritual, practical, and medical resources for Muslim cancer patients, survivors, caregivers, and families.">
      <div className="actions"><a className="button button-primary" href="#resource-categories">Browse categories</a><a className="button button-outline" href={directoryUrl}>Open full directory</a></div>
    </PageIntro>
    <ResourceFinder />
    <section className="soft-section">
      <div className="container section library-help">
        <div><h2>Not sure where to begin?</h2><p>Start with what feels most urgent. A hospital social worker, patient navigator, or chaplain may help you find the right services.</p><Link className="text-link" href="/community-resources-and-experts">Explore community experts</Link></div>
        <div className="card"><h3>Urgent support</h3><p>For a medical emergency or immediate danger in the United States, call <a href="tel:911">911</a>.</p><p>For a mental-health crisis in the United States, contact the 988 Suicide &amp; Crisis Lifeline at <a href="tel:988?oai_link_source=model_response_hotline">988</a>.</p></div>
      </div>
    </section>
  </>;
}

function Contact() {
  return <>
    <PageIntro title="Contact us" subtitle="Get in touch with Muslim Cancer Support, find peer support, or sign up for updates." />
    <div className="section container card-grid">
      <article className="card feature-card"><span className="icon-tile"><Mail aria-hidden="true" /></span><h2>Email the team</h2><p>Ask about individualized support, volunteering, or finding resources. Share only what you feel comfortable putting in an email.</p><a className="text-link" href={`mailto:${contactEmail}`}>{contactEmail}</a></article>
      <article className="card feature-card"><span className="icon-tile"><Users aria-hidden="true" /></span><h2>Join the community</h2><p>Request to join the existing private Facebook peer-support group.</p><a className="text-link" href={communityUrl}>Open Facebook group</a></article>
      <article className="card feature-card" id="newsletter"><span className="icon-tile"><BookOpen aria-hidden="true" /></span><h2>Newsletter</h2><p>Sign up for news and updates from Muslim Cancer Support.</p><a className="text-link" href={newsletterUrl}>Open newsletter signup</a></article>
    </div>
  </>;
}

function Donate() {
  return <>
    <PageIntro title="Support Muslim Cancer Support" subtitle="Your contribution helps Muslim individuals and families affected by cancer find care, community, and practical resources." />
    <section className="container section narrow">
      <div className="card feature-card"><span className="icon-tile"><Heart aria-hidden="true" /></span><h2>Make a donation</h2><p>Use the Muslim Cancer Support campaign on Givebutter to view giving options and complete your donation.</p><div className="actions"><a className="button button-primary" href={donationUrl}>Donate through Givebutter</a></div></div>
    </section>
  </>;
}

function CancerResources() {
  return <>
    <PageIntro resource title="Cancer-specific resources" subtitle="Educational materials about cancer prevention, screening, diagnosis, and care." />
    <section className="container section" aria-label="Cancer resource downloads">
      <div className="card-grid">
        {downloadCards.map(({ title, file, format }) => <a className="card category-card" key={file} href={`/downloads/${file}`}>
          <Download size={23} aria-hidden="true" /><h2>{title}</h2><span className="text-link">Open {format}</span>
        </a>)}
      </div>
      <p className="resource-note">Use these educational materials to prepare questions for your healthcare team.</p>
    </section>
  </>;
}

function BlogIndex() {
  return <>
    <PageIntro title="Blog" subtitle="Stories and updates from the Muslim Cancer Support community." />
    <section className="container section narrow" aria-label="Latest posts">
      <article className="card feature-card"><p className="eyebrow">February 4, 2026</p><h2>World Cancer Day 2026 “Job’s Not Finished”</h2><p>Ihsan Yüksel reflects on his cancer experience and the support that inspired him to help others.</p><Link href="/blog/jobs-not-finished" className="text-link">Read the story</Link></article>
    </section>
  </>;
}

export default async function ContentPage({ params }: Props) {
  const route = `/${(await params).slug.join('/')}`;
  const page = pages[route];
  if (!page) notFound();
  if (route === '/resource-library') return <Library />;
  if (route === '/contact-us') return <Contact />;
  if (route === '/donate') return <Donate />;
  if (route === '/cancer-specific-resources') return <CancerResources />;
  if (route === '/blog') return <BlogIndex />;

  const resource = route.startsWith('/resources/') || route === '/ramadan' || route === '/community-resources-and-experts';
  return <>
    <PageIntro title={page.title} resource={resource} />
    <article className="container section narrow">
      {/* The offline importer emits allowlisted markup from the public snapshot. */}
      <div className="prose" dangerouslySetInnerHTML={{ __html: page.html }} />
      <div className="actions article-actions">
        {resource ? <Link className="button button-outline" href="/resource-library">Back to resources</Link> : <Link className="button button-outline" href="/contact-us">Contact us</Link>}
      </div>
    </article>
  </>;
}
