'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Flag, FlaskConical, RefreshCw } from 'lucide-react';
import { api, messageFor } from './api';

type Availability = { screening: boolean; sentiment: boolean };
type Job<T> = { status: 'pending' | 'running' | 'complete' | 'unavailable'; attempts: number; nextRetry: number | null; result: T | null };
type Evidence = {
  id: string; delivery: string;
  jobs: { screening?: Job<{ category: string; severity: string }>; sentiment?: Job<string> };
  case: { id: string; category: string; status: string } | null;
};
type Receipt = { id: string; source: string; status: string };

function descriptor(value: string) {
  const words = value.replaceAll('_', ' ');
  return words[0].toUpperCase() + words.slice(1);
}

export function AnalysisReview({ operator, availability: initial }: { operator: string; availability: Availability }) {
  const search = useSearchParams();
  const linkedMessage = search.get('message');
  const linkedReport = search.get('report');
  const [availability, setAvailability] = useState(initial);
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    function failed(failure: unknown) {
      if (!controller.signal.aborted) setError(messageFor(failure));
    }
    if (linkedMessage) void api<Evidence>('demo/message-evidence', { method: 'POST', body: { operator, id: linkedMessage }, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setEvidence(result); }).catch(failed);
    if (linkedReport) void api<Receipt>('demo/report-evidence', { method: 'POST', body: { operator, id: linkedReport }, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setReceipt(result); }).catch(failed);
    return () => controller.abort();
  }, [linkedMessage, linkedReport, operator]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); } catch (failure) { setError(messageFor(failure)); }
    finally { setBusy(false); }
  }

  function lookup(event: FormEvent<HTMLFormElement>, kind: 'message' | 'report') {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get('reference')).trim();
    void run(async () => {
      if (kind === 'message') {
        setEvidence(null);
        setEvidence(await api<Evidence>('demo/message-evidence', { method: 'POST', body: { operator, id } }));
      } else {
        setReceipt(null);
        setReceipt(await api<Receipt>('demo/report-evidence', { method: 'POST', body: { operator, id } }));
      }
    });
  }

  function updateEvidence(path: string, fields: object = {}) {
    if (!evidence) return;
    void run(async () => setEvidence(await api<Evidence>(path, { method: 'POST', body: { operator, id: evidence.id, ...fields } })));
  }

  const screening = evidence?.jobs.screening;
  const sentiment = evidence?.jobs.sentiment;
  const screeningLabel = screening?.result ? descriptor(screening.result.category) : screening ? descriptor(screening.status) : 'No result';
  const sentimentLabel = sentiment?.result ? descriptor(sentiment.result) : sentiment ? descriptor(sentiment.status) : 'No result';

  return <section id="safety-review" className="card safety-review" aria-labelledby="safety-review-title">
    <div className="safety-heading"><span className="icon-tile"><FlaskConical aria-hidden="true" /></span><div>
      <h2 id="safety-review-title">Message safety review</h2>
      <p>Use fictional messages. The rules below produce simulated screening and sentiment results for this checkpoint.</p>
    </div></div>
    <div className="safety-services" aria-label="Simulated service availability">
      {(['screening', 'sentiment'] as const).map(pipeline => <label key={pipeline}><input type="checkbox" role="switch" checked={availability[pipeline]}
        disabled={busy} onChange={event => {
          const enabled = event.target.checked;
          void run(async () => setAvailability(await api<Availability>('demo/analysis-availability', { method: 'POST', body: { operator, pipeline, available: enabled } })));
        }} /> <span>{pipeline === 'screening' ? 'Contextual screening' : 'Sentiment analysis'}</span>
        <small>{availability[pipeline] ? 'Available' : 'Simulated outage'}</small></label>)}
    </div>
    {error && <p role="alert" className="portal-alert">{error}</p>}
    <div className="safety-columns">
      <section aria-labelledby="test-message-title">
        <h3 id="test-message-title">Test message</h3>
        <form className="portal-form safety-lookup" onSubmit={event => lookup(event, 'message')}>
          <label>Message reference<input name="reference" defaultValue={linkedMessage ?? ''} required maxLength={36} /></label>
          <button className="button button-outline" disabled={busy} type="submit"><RefreshCw size={16} aria-hidden="true" /> Check result</button>
        </form>
        {evidence && <div aria-live="polite" className="safety-result">
          <dl>
            <div><dt>Delivery</dt><dd className={evidence.delivery === 'held' ? 'safety-held' : ''}>{descriptor(evidence.delivery)}</dd></div>
            <div><dt>Contextual screening</dt><dd>{screeningLabel}{screening?.result && <small>{screening.result.category === 'distress' ? 'Support review' : screening.result.severity === 'none' ? 'No flag' : descriptor(screening.result.severity)}</small>}</dd></div>
            <div><dt>Sentiment</dt><dd>{sentimentLabel}</dd></div>
          </dl>
          {evidence.case && <p><Flag size={16} aria-hidden="true" /> Screening case <code>{evidence.case.id}</code> · {descriptor(evidence.case.status)}</p>}
          {evidence.delivery === 'held' && <div className="actions">
            <button className="button button-primary" disabled={busy} onClick={() => updateEvidence('demo/hold-decision', { action: 'release' })}>Release test message</button>
            <button className="button button-outline" disabled={busy} onClick={() => updateEvidence('demo/hold-decision', { action: 'withhold' })}>Withhold test message</button>
          </div>}
          {(screening?.nextRetry || sentiment?.nextRetry) && <div className="safety-retry">
            <p>Screening attempts: {screening?.attempts ?? 0} · Sentiment attempts: {sentiment?.attempts ?? 0}</p>
            <button className="text-link" disabled={busy} onClick={() => updateEvidence('demo/analysis-retry')}>Run scheduled test retry now</button>
          </div>}
        </div>}
      </section>
      <section aria-labelledby="test-report-title">
        <h3 id="test-report-title">Member report</h3>
        <form className="portal-form safety-lookup" onSubmit={event => lookup(event, 'report')}>
          <label>Report reference<input name="reference" defaultValue={linkedReport ?? ''} required maxLength={36} /></label>
          <button className="button button-outline" disabled={busy} type="submit">Check receipt</button>
        </form>
        {receipt && <div aria-live="polite" className="safety-result">
          <dl><div><dt>Source</dt><dd>Member report</dd></div><div><dt>Status</dt><dd>{descriptor(receipt.status)}</dd></div></dl>
          <p>Case reference <code>{receipt.id}</code></p>
        </div>}
      </section>
    </div>
  </section>;
}
