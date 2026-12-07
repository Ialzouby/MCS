import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { blockMember, respondToRequest } from '../../actions';
import { AutoRefresh } from '@/components/community/auto-refresh';
import { CommunityHeader } from '@/components/community/community-header';
import { Composer } from '@/components/community/composer';
import { formatTime } from '@/components/community/format';
import { ReportForm } from '@/components/community/report-form';
import { getThread } from '@/server/community/queries';
import { getViewer, isActiveMember } from '@/server/community/viewer';

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!isActiveMember(viewer)) redirect('/community');
  const thread = await getThread(viewer.id, (await params).id);
  if (!thread) notFound();

  const pendingIncoming = thread.request?.status === 'pending' && thread.request.incoming;
  const pendingOutgoing = thread.request?.status === 'pending' && !thread.request.incoming;
  const open = thread.active && !thread.blocked;

  return <>
    <CommunityHeader viewer={viewer} title={thread.title} description={thread.kind === 'adult_group' ? 'Be kind, keep personal details private, and look out for one another.' : 'Private conversation'} />
    <AutoRefresh />
    <section className="container section cm-thread">
      <div className="cm-thread-bar">
        <Link className="text-link" href="/community">All conversations</Link>
        {thread.kind === 'adult_dm' && thread.other && !thread.blocked && <details className="cm-report">
          <summary>Block {thread.other.name}</summary>
          <form action={blockMember} className="cm-stack">
            <input type="hidden" name="target" value={thread.other.id} />
            <p className="cm-hint">They will not be able to message you and this conversation will close.</p>
            <button className="button button-outline" type="submit">Block member</button>
          </form>
        </details>}
      </div>

      <ol className="cm-messages" aria-label="Messages">
        {thread.messages.length === 0 && <li className="cm-hint">No messages yet. Say salaam to start the conversation.</li>}
        {thread.messages.map(message => <li key={message.id} className={message.own ? 'cm-message cm-message-own' : 'cm-message'}>
          <div className="cm-message-meta">
            <strong>{message.own ? 'You' : message.senderName}</strong>
            <time dateTime={message.sentAt}>{formatTime(message.sentAt)}</time>
          </div>
          {message.body === null ? <p className="cm-hint">This message was hidden by a moderator.</p> : <p className="cm-message-body">{message.body}</p>}
          {!message.own && message.body !== null && <div className="cm-message-actions">
            {thread.kind === 'adult_group' && message.senderId && <Link className="text-link" href={`/community/message/${message.senderId}`}>Message privately</Link>}
            <ReportForm message={message.id} />
          </div>}
        </li>)}
      </ol>

      {pendingIncoming && <form action={respondToRequest} className="cm-card cm-stack">
        <p>{thread.title} would like to talk with you privately. Accepting lets you both send messages.</p>
        <input type="hidden" name="request" value={thread.request!.id} />
        <input type="hidden" name="conversation" value={thread.id} />
        <div className="actions">
          <button className="button button-primary" name="action" value="accept">Accept</button>
          <button className="button button-outline" name="action" value="decline">Decline</button>
          <button className="button button-outline" name="action" value="block">Block</button>
        </div>
      </form>}
      {pendingOutgoing && <p className="portal-notice" role="status">Your request has been sent. You can keep talking once {thread.title} accepts.</p>}
      {!open && !thread.request?.status.startsWith('pending') && <p className="portal-notice" role="status">This conversation is closed.</p>}
      {open && <Composer kind="message" conversation={thread.id} />}
    </section>
  </>;
}
