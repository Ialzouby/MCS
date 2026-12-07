import Link from 'next/link';
import { redirect } from 'next/navigation';
import { decideApplication, resolveReport } from '../actions';
import { CommunityHeader } from '@/components/community/community-header';
import { formatTime } from '@/components/community/format';
import { listOpenReports, listPendingApplications } from '@/server/community/queries';
import { getViewer, isReviewer } from '@/server/community/viewer';

const choiceLabels: Record<string, string> = { group: 'Community circle', private: 'Private messages' };

export default async function AdminPage() {
  const viewer = await getViewer();
  if (!isReviewer(viewer)) redirect('/community');
  const [applications, reports] = await Promise.all([listPendingApplications(), listOpenReports()]);

  return <>
    <CommunityHeader viewer={viewer} title="Review queue" description="Approve new members and respond to reports." />
    <section className="container section cm-home">
      <Link className="text-link" href="/community">Back to the community</Link>

      <div className="cm-card cm-stack">
        <h2>Applications <span className="cm-badge">{applications.length}</span></h2>
        {applications.length === 0 && <p className="cm-hint">No applications are waiting.</p>}
        <ul className="cm-list">
          {applications.map(item => <li key={item.id} className="cm-review">
            <div className="cm-review-head">
              <strong>{item.name}</strong>
              <span className="cm-hint">{item.email} · {formatTime(item.submittedAt)}{item.status === 'needs_information' && ' · waiting on applicant'}</span>
            </div>
            <dl className="cm-answers">
              <dt>Why they want to join</dt><dd>{item.reason}</dd>
              {item.referral && <><dt>How they heard about us</dt><dd>{item.referral}</dd></>}
              <dt>Connection</dt><dd>{item.choices.map(choice => choiceLabels[choice] ?? choice).join(', ') || 'Not specified'}</dd>
              {item.note && <><dt>Information requested</dt><dd>{item.note}</dd></>}
            </dl>
            <form action={decideApplication} className="portal-form cm-stack">
              <input type="hidden" name="application" value={item.id} />
              <label>Note <span className="cm-optional">(required when asking for more information; shown to the applicant)</span>
                <textarea name="note" rows={2} maxLength={1000} />
              </label>
              <div className="actions">
                <button className="button button-primary" name="decision" value="approve">Approve</button>
                <button className="button button-outline" name="decision" value="needs_information">Ask for more information</button>
                <button className="button button-outline" name="decision" value="decline">Decline</button>
              </div>
            </form>
          </li>)}
        </ul>
      </div>

      <div className="cm-card cm-stack">
        <h2>Reports <span className="cm-badge">{reports.length}</span></h2>
        {reports.length === 0 && <p className="cm-hint">No open reports.</p>}
        <ul className="cm-list">
          {reports.map(item => <li key={item.id} className="cm-review">
            <div className="cm-review-head">
              <strong>Message from {item.targetName}{item.targetStatus === 'suspended' && ' (suspended)'}</strong>
              <span className="cm-hint">Reported by {item.reporterName} · {formatTime(item.createdAt)}</span>
            </div>
            <dl className="cm-answers">
              <dt>Message</dt><dd>{item.messageBody ?? 'Not available'}{item.messageHidden && ' (hidden)'}</dd>
              <dt>Concern</dt><dd>{item.details}</dd>
            </dl>
            <form action={resolveReport} className="actions">
              <input type="hidden" name="report" value={item.id} />
              {item.hasMessage && !item.messageHidden && <button className="button button-primary" name="outcome" value="hide">Hide message</button>}
              {item.targetStatus === 'active' && <button className="button button-outline" name="outcome" value="suspend">Hide and suspend member</button>}
              <button className="button button-outline" name="outcome" value="dismiss">No action needed</button>
            </form>
          </li>)}
        </ul>
      </div>
    </section>
  </>;
}
