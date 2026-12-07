import Image from 'next/image';
import Link from 'next/link';
import { BookOpen, HandHeart, Users } from 'lucide-react';
import { communityUrl } from '@/content/site';

const services = [
  { title: 'Individualized support', text: 'Our team is dedicated to providing personalized support to each person we serve. Whether it’s helping connect individuals with counselors and mentors, or simply lending a listening ear, we are here to help.', href: '/contact-us', action: 'Get in touch', icon: HandHeart },
  { title: 'Community engagement', text: 'We believe in the power of community support. Through events, workshops, and online forums, we foster connections among those impacted by cancer, creating a network of understanding and solidarity.', href: communityUrl, action: 'Request to join our group', icon: Users },
  { title: 'Comprehensive resources', text: 'We offer a wide range of resources, from educational materials on cancer types and treatments to information on support groups and financial assistance programs.', href: '/resource-library', action: 'Browse the library', icon: BookOpen },
];

export function Services() {
  return <section className="section container" id="support" aria-labelledby="support-title">
    <div className="section-heading section-heading-split">
      <div><p className="eyebrow">Our services</p><h2 id="support-title">How we can help</h2></div>
      <p>Support for patients, survivors, caregivers, and the people who love them.</p>
    </div>
    <div className="service-list">
      {services.map(({ title, text, href, action, icon: Icon }) => <article className="service" key={title}>
        <span className="icon-tile"><Icon size={24} strokeWidth={1.7} aria-hidden="true" /></span>
        <h3>{title}</h3><p>{text}</p>
        <Link className="text-link" href={href}>{action}</Link>
      </article>)}
    </div>
  </section>;
}

export function MissionQuote() {
  return <section className="quote-band" aria-label="Our commitment">
    <figure className="container quote-inner">
      <Image src="/brand/quran-55-60.webp" width={935} height={228} alt="Arabic calligraphy of Qur’an 55:60" />
      <blockquote><p>“We understand that facing a cancer diagnosis can be an overwhelming journey, and our goal is to provide a warm and supportive environment where individuals and families can find the resources and assistance they need.”</p></blockquote>
      <figcaption>Muslim Cancer Support</figcaption>
    </figure>
  </section>;
}
