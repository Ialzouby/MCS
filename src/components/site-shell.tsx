import Image from 'next/image';
import Link from 'next/link';
import { Heart, Phone } from 'lucide-react';
import { MobileNavigation } from '@/components/mobile-navigation';
import { communityUrl, contactEmail, newsletterUrl, organization } from '@/content/site';

const navigation = [
  { href: '/#support', label: 'Our support' },
  { href: '/resource-library', label: 'Resources' },
  ...(process.env.MCS_DEMO_MODE === '1' && !process.env.VERCEL ? [{ href: '/community', label: 'Community' }] : []),
  { href: '/about-us', label: 'About' },
  { href: '/blog', label: 'Blog' },
  { href: '/contact-us', label: 'Contact' },
];

export function SiteHeader() {
  return <header className="topbar">
    <a className="skip" href="#main-content">Skip to main content</a>
    <div className="container header-inner">
      <Link className="brand" href="/" aria-label={`${organization} home`}>
        <Image src="/brand/wordmark.webp" width={192} height={59} alt={organization} preload />
      </Link>
      <nav className="desktop-nav" aria-label="Main navigation">
        {navigation.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}
      </nav>
      <Link className="button button-gold header-donate" href="/donate"><Heart size={17} aria-hidden="true" /> Donate</Link>
      <MobileNavigation links={navigation} />
    </div>
  </header>;
}

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="container">
      <div className="footer-grid">
        <div className="footer-brand">
          <Link href="/" aria-label={`${organization} home`}>
            <Image src="/brand/wordmark.webp" width={192} height={59} alt={organization} />
          </Link>
          <p>Supporting Muslim individuals and families affected by cancer.</p>
        </div>
        <nav aria-label="Support links">
          <h2>Support</h2>
          <Link href="/resource-library">Resource library</Link>
          <Link href="/cancer-specific-resources">Cancer resources</Link>
          <Link href="/community-resources-and-experts">Community experts</Link>
          <Link href="/ramadan">Ramadan and cancer</Link>
        </nav>
        <nav aria-label="Organization links">
          <h2>Get involved</h2>
          <Link href="/about-us">About us</Link>
          <Link href="/get-involved">Current initiatives</Link>
          <Link href="/donate">Donate</Link>
          <a href="https://www.bonfire.com/store/muslim-cancer-support-store/">Shop</a>
          <a href={communityUrl}>Peer-support group</a>
        </nav>
        <div className="footer-connect">
          <h2>Stay connected</h2>
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
          <a href={newsletterUrl}>Newsletter signup</a>
        </div>
      </div>
      <p className="footer-urgent"><Phone size={17} aria-hidden="true" /><span>For a medical emergency in the United States, call <a href="tel:911">911</a>. For a mental-health crisis, contact the 988 Suicide &amp; Crisis Lifeline at <a href="tel:988">988</a>.</span></p>
      <div className="footer-end">
        <span>© {new Date().getFullYear()} Muslim Cancer Support</span>
        <span>Founded in North Carolina, USA</span>
      </div>
    </div>
  </footer>;
}
