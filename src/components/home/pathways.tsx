import Link from 'next/link';
import { ArrowRight, BookOpen, HandHeart, Heart, Mail, Stethoscope, Users } from 'lucide-react';
import { communityUrl } from '@/content/site';

const pathways = [
  { label: 'Get support', detail: 'Reach the team for personal help', href: '/contact-us', icon: HandHeart },
  { label: 'Browse the library', detail: 'Resources by category and need', href: '/resource-library', icon: BookOpen },
  { label: 'Cancer resources', detail: 'Screening and education downloads', href: '/cancer-specific-resources', icon: Stethoscope },
  { label: 'Join the community', detail: 'Private peer-support group', href: communityUrl, icon: Users },
  { label: 'Get involved', detail: 'Volunteer and current initiatives', href: '/get-involved', icon: Mail },
  { label: 'Donate', detail: 'Help reach more families', href: '/donate', icon: Heart },
];

export function Pathways() {
  return <nav className="pathways" aria-labelledby="pathways-title">
    <div className="container pathways-inner">
      <h2 id="pathways-title">Where would you like to start?</h2>
      <ul className="pathway-grid">
        {pathways.map(({ label, detail, href, icon: Icon }) => <li key={label}>
          <Link className="pathway" href={href}>
            <span className="pathway-icon"><Icon size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span className="pathway-text"><strong>{label}</strong><span>{detail}</span></span>
            <ArrowRight className="pathway-arrow" size={18} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
    </div>
  </nav>;
}
