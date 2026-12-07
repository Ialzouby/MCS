'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, messageFor } from './api';

export function ReportForm({ conversation, message, onCancel, onComplete }: {
  conversation: string; message: string | null; onCancel: () => void; onComplete: (id: string) => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const submission = useRef('');
  useEffect(() => { field.current?.focus(); }, []);

  async function sendReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (!submission.current) submission.current = crypto.randomUUID();
      const result = await api<{ id: string }>('reports', { method: 'POST', body: {
        conversation, message, explanation: field.current?.value ?? '', submission: submission.current,
      } });
      onComplete(result.id);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }

  return <form className="portal-form inbox-report" onSubmit={sendReport} aria-label={message ? 'Report message' : 'Report conversation'}>
    <label>Why are you reporting {message ? 'this message' : 'this conversation'}?<textarea ref={field} rows={3} maxLength={500} required
      placeholder="Describe your concern using fictional details." onChange={() => { submission.current = ''; }} /></label>
    {error && <p className="portal-alert" role="alert">{error}</p>}
    <div className="actions"><button className="button button-primary" type="submit" disabled={busy}>Submit report</button><button className="button button-outline" type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}
