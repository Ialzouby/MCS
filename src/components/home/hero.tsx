import Image from 'next/image';
import Link from 'next/link';
import { HeartHandshake } from 'lucide-react';

export function Hero() {
  return <section className="hero" aria-labelledby="home-title">
    <div className="container hero-inner">
      <div>
        <p className="eyebrow">Faith-centered cancer support</p>
        <h1 id="home-title">Bringing care to<br className="hero-break" /> Muslim cancer <em>patients.</em></h1>
        <p className="lead">Empowering Muslim individuals and families affected by cancer through compassionate support, culturally sensitive resources, and community solidarity.</p>
        <div className="actions">
          <Link className="button button-primary" href="/contact-us">Get support</Link>
          <Link className="button button-outline" href="/resource-library">Browse resources</Link>
        </div>
      </div>
      <div className="hero-visual">
        <span className="crescent" aria-hidden="true" />
        <div className="hero-arch-frame" aria-hidden="true" />
        <div className="hero-arch">
          <Image src="/brand/community-support.webp" alt="Two women in hijab sharing a supportive conversation over tea" fill sizes="(max-width: 760px) 90vw, 460px" preload />
        </div>
        <p className="hero-note"><HeartHandshake size={22} strokeWidth={1.7} aria-hidden="true" />No Muslim should have to face cancer alone.</p>
      </div>
    </div>
  </section>;
}
