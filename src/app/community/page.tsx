import Link from 'next/link';
import { respondToRequest } from './actions';
import { ApplicationForm } from '@/components/community/application-form';
import { AutoRefresh } from '@/components/community/auto-refresh';
import { CommunityHeader } from '@/components/community/community-header';
import { getApplication, listConversations } from '@/server/community/queries';
import { getViewer, isActiveMember, type Viewer } from '@/server/community/viewer';

export default async function CommunityPage() {
  const viewer = await getViewer();

  if (!viewer) return <>
    <CommunityHeader viewer={null} title="Peer support community" description="A private, moderated space to connect with other Muslims affected by cancer." />
    <section className="container section narrow cm-stack">
      <p className="lead">Create an account and verify your email, then tell us a little about yourself. Our team reviews every application before you can join the conversation.</p>
      <div className="actions">
        <Link className="button button-primary" href="/auth/sign-up">Create an account</Link>
        <Link className="button button-outline" href="/auth/login">Sign in</Link>
      </div>
      <p className="cm-hint">Please read the <Link className="text-link" href="/community-guidelines">community guidelines</Link> before applying.</p>
    </section>
  </>;

  if (!viewer.verified) return <Status viewer={viewer} title="Confirm your email" body="Open the link we sent to your inbox to verify your address, then return here." />;
  if (viewer.status === 'suspended' || viewer.status === 'removed') {
    return <Status viewer={viewer} title="Your access is paused" body="Your community access is currently paused. Contact us if you believe this is a mistake." contact />;
  }
  if (isActiveMember(viewer)) return <MemberHome viewer={viewer} />;

  const application = await getApplication(viewer.id);
  if (application?.status === 'pending') {
    return <Status viewer={viewer} title="Application received" body="Thank you for applying. Our team will review your application and you will see the community here once you are approved." />;
  }
  if (application?.status === 'declined') {
    return <Status viewer={viewer} title="Application not approved" body="We were not able to approve your application at this time. Please get in touch if you would like to talk it through." contact />;
  }

  return <>
    <CommunityHeader viewer={viewer} title="Apply to join" description="Tell us a little about yourself. Only the review team sees your answers." />
    <section className="container section narrow cm-stack">
      {application?.status === 'needs_information' && <div className="portal-notice" role="status">
        <strong>The review team asked for more information:</strong>
        <p>{application.info_request_note}</p>
      </div>}
      <ApplicationForm displayName={viewer.displayName ?? ''} reason={application?.reason ?? ''} referral={application?.referral ?? ''} choices={application?.connection_choices ?? []} />
    </section>
  </>;
}

function Status({ viewer, title, body, contact }: { viewer: Viewer; title: string; body: string; contact?: boolean }) {
  return <>
    <CommunityHeader viewer={viewer} title={title} />
    <section className="container section narrow cm-stack">
      <p className="lead">{body}</p>
      {contact && <div className="actions"><Link className="button button-outline" href="/contact-us">Contact us</Link></div>}
    </section>
  </>;
}

async function MemberHome({ viewer }: { viewer: Viewer }) {
  const conversations = await listConversations(viewer.id);
  const group = conversations.filter(item => item.kind === 'adult_group');
  const incoming = conversations.filter(item => item.request?.status === 'pending' && item.request.incoming);
  const direct = conversations.filter(item => item.kind === 'adult_dm' && !(item.request?.status === 'pending' && item.request.incoming));

  return <>
    <CommunityHeader viewer={viewer} title={`Assalamu alaikum, ${viewer.displayName ?? 'friend'}`} description="Your conversations with the community." />
    <AutoRefresh seconds={20} />
    <section className="container section cm-home">
      <ConversationList heading="Community circle" items={group} empty="The community circle will appear here." />

      {incoming.length > 0 && <div className="cm-card cm-stack">
        <h2>Message requests</h2>
        <ul className="cm-list">
          {incoming.map(item => <li key={item.id} className="cm-request">
            <Link className="cm-request-name" href={`/community/c/${item.id}`}>{item.title} wants to connect</Link>
            <form action={respondToRequest} className="actions">
              <input type="hidden" name="request" value={item.request!.id} />
              <input type="hidden" name="conversation" value={item.id} />
              <button className="button button-primary" name="action" value="accept">Accept</button>
              <button className="button button-outline" name="action" value="decline">Decline</button>
            </form>
          </li>)}
        </ul>
      </div>}

      <ConversationList heading="Private conversations" items={direct}
        empty="To message someone privately, open the community circle and choose Message privately under one of their messages." />
    </section>
  </>;
}

function ConversationList({ heading, items, empty }: { heading: string; items: Awaited<ReturnType<typeof listConversations>>; empty: string }) {
  return <div className="cm-card cm-stack">
    <h2>{heading}</h2>
    {items.length ? <ul className="cm-list">
      {items.map(item => <li key={item.id}>
        <Link className="cm-conversation" href={`/community/c/${item.id}`}>
          <span>{item.title}</span>
          {item.request?.status === 'pending' && !item.request.incoming && <span className="cm-hint">Waiting for a reply</span>}
          {item.unread > 0 && <span className="cm-badge">{item.unread > 99 ? '99+' : item.unread}<span className="sr-only"> unread</span></span>}
        </Link>
      </li>)}
    </ul> : <p className="cm-hint">{empty}</p>}
  </div>;
}
