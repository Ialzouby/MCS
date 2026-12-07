import type { Metadata } from 'next';
import '../portal.css';

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <section className="container section narrow">{children}</section>;
}
