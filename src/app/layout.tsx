import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/site-shell';
import { RegisterWorker } from '@/components/register-worker';
import { organization, origin } from '@/content/site';
import './styles.css';

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: { default: organization, template: `%s | ${organization}` },
  description: 'Culturally sensitive support and resources for Muslim individuals and families affected by cancer.',
  icons: { icon: '/brand/favicon.ico', apple: '/brand/app-192.png' },
  robots: process.env.MCS_PUBLIC_LAUNCH === '1' ? undefined : { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en">
    <body>
      <SiteHeader />
      <main id="main-content" tabIndex={-1}>{children}</main>
      <SiteFooter />
      <RegisterWorker />
    </body>
  </html>;
}
