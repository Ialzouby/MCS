import Link from 'next/link';
import { HeartHandshake, Moon, Stethoscope } from 'lucide-react';
import { categories } from '@/content/site';

const featured = [
  { title: 'Cancer-specific resources', text: 'Educational downloads to help you navigate cancer information.', href: '/cancer-specific-resources', icon: Stethoscope },
  { title: 'Community resources & experts', text: 'People and organizations offering specialized community support.', href: '/community-resources-and-experts', icon: HeartHandshake },
  { title: 'Navigating Ramadan with cancer', text: 'Approach conversations about fasting, health, and spiritual wellbeing.', href: '/ramadan', icon: Moon },
];

export function ResourcesPreview() {
  return <section className="soft-section" aria-labelledby="featured-title">
    <div className="section container">
      <div className="resource-layout">
        <div className="resource-intro">
          <p className="eyebrow">Resource library</p>
          <h2 id="featured-title">Explore our resources</h2>
          <p>Emotional, spiritual, practical, and medical resources for Muslim cancer patients, survivors, caregivers, and families.</p>
          <Link className="button button-primary" href="/resource-library">View resource library</Link>
        </div>
        <div className="resource-featured">
          {featured.map(({ title, text, href, icon: Icon }) => <Link className="card category-card" key={href} href={href}>
            <Icon aria-hidden="true" size={24} strokeWidth={1.7} /><h3>{title}</h3><p>{text}</p><span className="text-link">Explore</span>
          </Link>)}
        </div>
      </div>
      <div className="category-index">
        <h3>Browse by category</h3>
        <ul className="category-chips">
          {categories.map(category => <li key={category.slug}><Link href={`/resources/${category.slug}`}>{category.title}</Link></li>)}
        </ul>
      </div>
    </div>
  </section>;
}
