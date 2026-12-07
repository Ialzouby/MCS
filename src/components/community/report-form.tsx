'use client';

import { useActionState, useRef } from 'react';
import { reportMessage, type FormState } from '@/app/community/actions';

export function ReportForm({ message }: { message: string }) {
  const submission = useRef<string | null>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(async (previous, data) => {
    submission.current ??= crypto.randomUUID();
    data.set('submission', submission.current);
    return reportMessage(previous, data);
  }, {});

  if (state.ok) return <p className="cm-hint" role="status">Thank you. The review team will look at this message.</p>;
  return <details className="cm-report">
    <summary>Report</summary>
    <form className="portal-form" action={action}>
      <input type="hidden" name="message" value={message} />
      <label>What concerns you about this message?
        <textarea name="details" rows={3} maxLength={500} required onChange={() => { submission.current = null; }} />
      </label>
      {state.error && <p className="portal-alert" role="alert">{state.error}</p>}
      <button className="button button-outline" type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send report'}</button>
    </form>
  </details>;
}
