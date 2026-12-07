'use client';

import { Activity, ClipboardCheck, Flag, MessagesSquare, Users } from 'lucide-react';
import { phrase, type Overview } from './data';

export function QueueSummary({ data, open }: { data: Overview; open: (tab: 'applications' | 'cases') => void }) {
  return <div className="admin-metrics" aria-label="Dashboard totals">
    <button className="admin-metric" onClick={() => open('applications')}><ClipboardCheck size={20} aria-hidden="true" /><span>Pending applications</span><strong>{data.counts.pendingApplications}</strong><small>{data.counts.followUps} awaiting follow-up</small></button>
    <button className="admin-metric" onClick={() => open('cases')}><Flag size={20} aria-hidden="true" /><span>Open cases</span><strong>{data.counts.openCases}</strong><small>{data.counts.urgentCases} urgent</small></button>
    <div className="admin-metric"><Users size={20} aria-hidden="true" /><span>Active members</span><strong>{data.counts.activeMembers}</strong><small>Current approved membership</small></div>
    <div className="admin-metric"><MessagesSquare size={20} aria-hidden="true" /><span>Messages</span><strong>{data.counts.messages}</strong><small>{data.counts.activeGroups} active peer groups</small></div>
  </div>;
}

const formatDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function OverviewPanels({ data }: { data: Overview }) {
  const max = Math.max(1, ...data.activity.map(entry => entry.total));
  const first = data.activity[0];
  const last = data.activity.at(-1);
  return <>
    <div className="admin-panels">
      <section className="card admin-panel" aria-labelledby="activity-title">
        <h2 id="activity-title">Message activity</h2><p>Messages submitted per day, including held messages.</p>
        <ol className="admin-activity" aria-label="Daily message totals">
          {data.activity.map(entry => <li key={entry.date} title={`${formatDay.format(new Date(entry.date))}: ${entry.total} messages`}>
            <span aria-hidden="true" style={{ height: entry.total ? `${Math.max(5, entry.total / max * 100)}%` : '3px' }} />
            <span className="sr-only">{formatDay.format(new Date(entry.date))}: {entry.total} messages</span></li>)}
        </ol>
        {first && last && <div className="admin-chart-dates"><span>{formatDay.format(new Date(first.date))}</span><span>{formatDay.format(new Date(last.date))}</span></div>}
      </section>
      <section className="card admin-panel" aria-labelledby="sentiment-title">
        <h2 id="sentiment-title">Message sentiment</h2><p>Community-wide results for the selected period.</p>
        <dl className="admin-coverage">
          <div><dt>Analyzed</dt><dd>{data.sentiment.analyzed}</dd></div>
          <div><dt>Pending</dt><dd>{data.sentiment.pending}</dd></div>
          <div><dt>Unavailable</dt><dd>{data.sentiment.unavailable}</dd></div>
        </dl>
        {data.sentiment.breakdown ? <ul className="admin-sentiment">{data.sentiment.breakdown.map(result => <li key={result.label}>
          <span>{phrase(result.label)}</span><meter min={0} max={data.sentiment.analyzed} value={result.count} aria-label={phrase(result.label)} /><strong>{result.count}</strong>
        </li>)}</ul> : <p className="admin-quiet">The breakdown appears after {data.sentiment.minimum} messages have been analyzed in this period.</p>}
      </section>
    </div>
    <div className="admin-panels admin-panels-small">
      <section className="card admin-panel" aria-labelledby="workload-title"><h2 id="workload-title">Review workload</h2>
        <dl className="admin-key-values"><div><dt>Member reports</dt><dd>{data.counts.memberReports}</dd></div>
          <div><dt>Screening flags</dt><dd>{data.counts.screeningFlags}</dd></div>
          <div><dt>Average time to first review</dt><dd>{data.counts.reviewMinutes === null ? 'No reviews yet' : `${data.counts.reviewMinutes} min`}</dd></div></dl>
      </section>
      <section className="card admin-panel" aria-labelledby="health-title"><h2 id="health-title"><Activity size={20} aria-hidden="true" /> Preview service status</h2>
        <dl className="admin-key-values"><div><dt>Contextual screening</dt><dd>{data.services.screening ? 'Available' : 'Simulated outage'}</dd></div>
          <div><dt>Sentiment analysis</dt><dd>{data.services.sentiment ? 'Available' : 'Simulated outage'}</dd></div>
          <div><dt>Messages awaiting screening</dt><dd>{data.services.screeningPending}</dd></div></dl>
      </section>
    </div>
  </>;
}
