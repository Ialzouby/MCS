import Link from 'next/link';
import { Heart, Mail, Newspaper } from 'lucide-react';
import { newsletterUrl } from '@/content/site';

export function Involvement() {
  return <section className="section container" aria-labelledby="involved-title">
    <div className="section-heading">
      <p className="eyebrow">Get involved</p>
      <h2 id="involved-title">Be part of the support</h2>
    </div>
    <div className="involve-grid">
      <article className="card involve-feature">
        <p className="eyebrow">Current initiative</p>
        <h3>Save lives: join the bone marrow registry</h3>
        <blockquote>“Whoever saves a life, it will be as if they saved all of humanity.”<cite>Qur’an 5:32</cite></blockquote>
        <p>Many patients from our Muslim communities cannot find a bone marrow match. Signing up takes only a cheek swab, which you can do from home.</p>
        <div className="actions">
          <Link className="button button-outline" href="/get-involved">See current initiatives</Link>
        </div>
      </article>
      <div className="involve-stack">
        <article className="involve-donate">
          <span className="crescent" aria-hidden="true" />
          <h3>Support our work</h3>
          <p>Your contribution helps Muslim individuals and families affected by cancer find care, community, and practical resources.</p>
          <Link className="button button-gold" href="/donate"><Heart size={18} aria-hidden="true" /> Donate</Link>
        </article>
        <article className="card feature-card">
          <h3>Stay in touch</h3>
          <p>Read stories from our community or sign up for news and updates.</p>
          <div className="actions">
            <Link className="text-link" href="/blog"><Newspaper size={17} aria-hidden="true" /> Read the blog</Link>
            <a className="text-link" href={newsletterUrl}><Mail size={17} aria-hidden="true" /> Newsletter signup</a>
          </div>
        </article>
      </div>
    </div>
  </section>;
}
