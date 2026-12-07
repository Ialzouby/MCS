'use client';

import { useActionState, useRef, useState, type KeyboardEvent } from 'react';
import { openMessageRequest, sendMessage, type FormState } from '@/app/community/actions';

type Mode = { kind: 'message'; conversation: string } | { kind: 'intro'; recipient: string };

export function Composer(mode: Mode) {
  const [body, setBody] = useState('');
  const submission = useRef<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const limit = mode.kind === 'intro' ? 300 : 1000;

  const [state, action, pending] = useActionState<FormState, FormData>(async (previous, data) => {
    submission.current ??= crypto.randomUUID();
    data.set('submission', submission.current);
    const result = await (mode.kind === 'intro' ? openMessageRequest : sendMessage)(previous, data);
    if (result.ok) {
      submission.current = null;
      setBody('');
    }
    return result;
  }, {});

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (mode.kind === 'intro') return;
    event.preventDefault();
    if (body.trim()) form.current?.requestSubmit();
  }

  return <form ref={form} className="cm-composer" action={action}>
    {mode.kind === 'message' ? <input type="hidden" name="conversation" value={mode.conversation} /> : <input type="hidden" name="recipient" value={mode.recipient} />}
    <label className="sr-only" htmlFor="composer-body">{mode.kind === 'intro' ? 'Introduction' : 'Message'}</label>
    <textarea id="composer-body" name="body" value={body} rows={mode.kind === 'intro' ? 4 : 2} maxLength={limit} required
      placeholder={mode.kind === 'intro' ? 'Say hello and share why you would like to connect. No links.' : 'Write a message'}
      onChange={event => { setBody(event.target.value); submission.current = null; }} onKeyDown={onKeyDown} />
    <div className="cm-composer-row">
      <span className="cm-hint" aria-live="polite">{state.error ? <span className="cm-error" role="alert">{state.error}</span> : `${[...body].length}/${limit}`}</span>
      <button className="button button-primary" type="submit" disabled={pending || !body.trim()}>
        {pending ? 'Sending…' : mode.kind === 'intro' ? 'Send request' : 'Send'}
      </button>
    </div>
  </form>;
}
