import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CommunityHeader } from '@/components/community/community-header';
import { Composer } from '@/components/community/composer';
import { getMessageTarget } from '@/server/community/queries';
import { getViewer, isActiveMember } from '@/server/community/viewer';

export default async function MessageRequestPage({ params }: { params: Promise<{ accountId: string }> }) {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) redirect('/community');
  const target = await getMessageTarget(viewer.id, (await params).accountId);
  if (!target) notFound();
  if (target.existing && ['pending', 'accepted'].includes(target.existing.status)) redirect(`/community/c/${target.existing.conversation_id}`);

  return <>
    <CommunityHeader viewer={viewer} title={`Message ${target.name}`} description="Send a short introduction. They can accept, decline or block the request." />
    <section className="container section narrow cm-stack">
      <Link className="text-link" href="/community">All conversations</Link>
      {target.existing
        ? <p className="portal-notice" role="status">You cannot send another request to this member.</p>
        : <div className="cm-card"><Composer kind="intro" recipient={target.id} /></div>}
    </section>
  </>;
}
