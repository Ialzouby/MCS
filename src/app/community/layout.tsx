import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Community',
  description: 'A private peer-support community for Muslims affected by cancer.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function CommunityLayout({ children }: { children: React.ReactNode }) {
  return <div className="cm-root">{children}</div>;
}
