import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { BookOpen, HandHeart, HeartHandshake, Mail, Moon, Stethoscope, Users } from 'lucide-react';
import { communityUrl, newsletterUrl } from '@/content/site';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const support = [
  { title: 'Individualized support', text: 'Connect with the team for a listening ear, practical guidance, and help finding support that fits your needs.', href: '/contact-us', action: 'Get in touch', icon: HandHeart },
  { title: 'Community connection', text: 'Find companionship and peer support among people who understand the experience of cancer.', href: communityUrl, action: 'Find your community', icon: Users },
  { title: 'Practical resources', text: 'Explore culturally sensitive resources for care, finances, spiritual wellbeing, and everyday needs.', href: '/resource-library', action: 'Browse the library', icon: BookOpen },
];

const featured = [
  { title: 'Cancer-specific resources', text: 'Educational downloads to help you navigate cancer information.', href: '/cancer-specific-resources', icon: Stethoscope },
  { title: 'Community resources & experts', text: 'Find people and organizations offering specialized community support.', href: '/community-resources-and-experts', icon: HeartHandshake },
  { title: 'Navigating Ramadan with cancer', text: 'Approach conversations about fasting, health, and spiritual wellbeing.', href: '/ramadan', icon: Moon },
];

export default function Home() {
  return <>
    <section className="hero" aria-labelledby="home-title">
      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="eyebrow">Faith-centered cancer support</p>
          <h1 id="home-title">Bringing care to<br className="hero-break" /> Muslim cancer <em>patients.</em></h1>
          <p className="lead">Find compassionate support, culturally sensitive resources, and community for Muslim individuals and families affected by cancer.</p>
          <div className="actions">
            <Link className="button button-primary" href="/resource-library">Find resources</Link>
            <Link className="button button-outline" href="/contact-us">Get support</Link>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-ring" aria-hidden="true" />
          <div className="hero-photo">
            <Image src="/brand/community-support.webp" alt="Two people in a supportive conversation" fill sizes="(max-width: 760px) 90vw, (max-width: 1200px) 45vw, 480px" preload />
          </div>
          <div className="hero-accent" aria-hidden="true"><HeartHandshake size={29} strokeWidth={1.65} /></div>
        </div>
      </div>
    </section>
    <section className="section container" id="support" aria-labelledby="support-title">
      <div className="section-heading section-heading-split">
        <div><p className="eyebrow">Our services</p><h2 id="support-title">How we can help</h2></div>
        <p>Support for patients, survivors, caregivers, and the people who love them.</p>
      </div>
      <div className="card-grid">
        {support.map(({ title, text, href, action, icon: Icon }) => <article className="card feature-card" key={title}>
          <span className="icon-tile"><Icon size={24} strokeWidth={1.7} aria-hidden="true" /></span>
          <h3>{title}</h3><p>{text}</p>
          <Link className="text-link" href={href}>{action}</Link>
        </article>)}
      </div>
    </section>
    <section className="soft-section" aria-labelledby="featured-title">
      <div className="section container">
        <div className="section-heading section-heading-split">
          <h2 id="featured-title">Explore our resources</h2>
          <Link className="button button-outline" href="/resource-library">View resource library</Link>
        </div>
        <div className="card-grid">
          {featured.map(({ title, text, href, icon: Icon }) => <Link className="card category-card" key={href} href={href}>
            <Icon aria-hidden="true" size={24} strokeWidth={1.7} /><h3>{title}</h3><p>{text}</p><span className="text-link">Explore</span>
          </Link>)}
        </div>
      </div>
    </section>
    <section className="section container" aria-labelledby="involved-title">
      <div className="involvement">
        <div><h2 id="involved-title">Be part of the support</h2><p>Volunteer, follow our updates, or help Muslim Cancer Support reach more families.</p></div>
        <div className="actions">
          <Link className="button button-gold" href="/get-involved">Get involved</Link>
          <a className="button button-light-outline" href={newsletterUrl}><Mail size={18} aria-hidden="true" /> Newsletter</a>
        </div>
      </div>
    </section>
  </>;
}
