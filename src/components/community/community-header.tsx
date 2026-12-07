import Link from 'next/link';
import { signOut } from '@/app/community/actions';
import type { Viewer } from '@/server/community/viewer';

export function CommunityHeader({ viewer, title, description }: { viewer: Viewer | null; title: string; description?: string }) {
  const reviewer = viewer && viewer.status === 'active' && (viewer.role === 'admin' || viewer.role === 'moderator');
  return <div className="portal-heading">
    <div className="container portal-heading-inner">
      <div>
        <p className="eyebrow">Member community</p>
        <h1 className="text-balance">{title}</h1>
        {description && <p className="text-pretty">{description}</p>}
      </div>
      {viewer && <div className="cm-account">
        <span>{viewer.displayName || viewer.email}</span>
        {reviewer && <Link className="text-link" href="/community/admin">Review queue</Link>}
        <form action={signOut}><button className="button button-outline" type="submit">Sign out</button></form>
      </div>}
    </div>
  </div>;
}
