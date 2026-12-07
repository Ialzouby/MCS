'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { submitApplication, type FormState } from '@/app/community/actions';

export function ApplicationForm({ displayName, reason, referral, choices }: {
  displayName: string; reason: string; referral: string; choices: string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitApplication, {});
  const defaults = choices.length ? choices : ['group'];

  return <form className="portal-form cm-card" action={action}>
    <label>Display name
      <input name="displayName" defaultValue={displayName} minLength={2} maxLength={60} required autoComplete="nickname" />
      <span className="cm-hint">Shown to other members. A first name or nickname is fine.</span>
    </label>
    <label>Why would you like to join?
      <textarea name="reason" defaultValue={reason} rows={4} maxLength={500} required />
      <span className="cm-hint">A sentence or two is enough. Only the review team sees this.</span>
    </label>
    <label>How did you hear about us? <span className="cm-optional">(optional)</span>
      <input name="referral" defaultValue={referral} maxLength={200} />
    </label>
    <fieldset className="cm-fieldset">
      <legend>How would you like to connect?</legend>
      <label className="cm-check"><input type="checkbox" name="choice-group" defaultChecked={defaults.includes('group')} /> Join the community circle</label>
      <label className="cm-check"><input type="checkbox" name="choice-private" defaultChecked={defaults.includes('private')} /> Receive private message requests from members</label>
    </fieldset>
    <label className="cm-check"><input type="checkbox" name="adult" required /> I am 18 or older</label>
    <label className="cm-check"><input type="checkbox" name="guidelines" required /> I have read and agree to the <Link className="text-link" href="/community-guidelines" target="_blank">community guidelines</Link></label>
    {state.error && <p className="portal-alert" role="alert">{state.error}</p>}
    <div className="actions"><button className="button button-primary" type="submit" disabled={pending}>{pending ? 'Submitting…' : 'Submit application'}</button></div>
  </form>;
}
