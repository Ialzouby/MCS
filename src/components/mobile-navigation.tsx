'use client';

import { Menu } from 'lucide-react';

type NavigationLink = { href: string; label: string };

export function MobileNavigation({ links }: { links: NavigationLink[] }) {
  return <details className="mobile-menu" onKeyDown={event => {
    const menu = event.currentTarget;
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  }}>
    <summary><Menu size={24} aria-hidden="true" /><span className="sr-only">Menu</span></summary>
    <nav aria-label="Mobile navigation">
      {links.map(({ href, label }) => <a key={href} href={href} onClick={event => {
        event.currentTarget.closest('details')?.removeAttribute('open');
      }}>{label}</a>)}
    </nav>
  </details>;
}
