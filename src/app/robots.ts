import type { MetadataRoute } from 'next';
import { origin } from '@/content/site';
export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return process.env.MCS_PUBLIC_LAUNCH === '1'
    ? { rules: { userAgent: '*', allow: '/' }, sitemap: `${origin}/sitemap.xml` }
    : { rules: { userAgent: '*', disallow: '/' } };
}
