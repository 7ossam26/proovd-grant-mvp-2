import { useId, useState, type FormEvent } from 'react';
import { AdminRequestError } from '../../features/admin/api.js';
import { sendCreatorRequest, type CreatorRequest } from '../creator/api.js';
import type { Invite } from './invite.js';
import { canHandInPosts, type Pitch } from './pitches.js';

/*
 * The foot of a campaign's own page (2026-11-29, the owner: "make sure the
 * affiliate can request to send a message to the founder at the bottom of the
 * manage campaign page and make the UI inspired by the founder dash review
 * UI"). The Founder's Review cards, from the other side: the same pale blue
 * sheet, its white message box, its blue buttons. Ask for a change to the
 * brand tone, a meeting, or say something; the Founder answers in Review on
 * their dashboard (accept, decline, or a reply), and each card here says how.
 *
 * An account's go to Proovd; the sample's (and a practice run's) are kept on
 * this page for the visit, so the form can be tried.
 */

type Kind = CreatorRequest['kind'];
const KINDS: readonly { kind: Kind; label: string; short: string }[] = [
  { kind: 'tone', label: 'Change the brand tone', short: 'Brand tone' },
  { kind: 'meeting', label: 'Request a meeting', short: 'Meeting' },
  { kind: 'message', label: 'Send a message', short: 'Message' },
];

/** What the card says it is, as the Founder's says it from their side. */
function titleOf(request: Pick<CreatorRequest, 'kind' | 'detail'>, founder: string): string {
  if (request.kind === 'tone') return `You asked to change the brand tone to ${request.detail ?? 'something new'}`;
  if (request.kind === 'meeting') return `You asked ${founder} for a meeting`;
  return `You sent ${founder} a message`;
}

function statusOf(request: CreatorRequest, founder: string): string {
  if (request.status === 'accepted') return 'Accepted';
  if (request.status === 'declined') return 'Declined';
  if (request.status === 'replied') return `${founder} replied`;
  return `Waiting for ${founder}`;
}

export function AskFounder({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const founder = pitch.founder ?? 'the founder';
  const real = Boolean(invite.account) && !invite.practice;
  const [sent, setSent] = useState<readonly CreatorRequest[]>(() => pitch.requests ?? []);
  const [kind, setKind] = useState<Kind>('message');
  const [tone, setTone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const id = useId();
  const partnered = !real || canHandInPosts(invite, pitch);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const words = message.trim();
    const detail = tone.trim();
    if (kind === 'tone' && !detail) { setProblem('Say the tone you have in mind, in a word or two.'); return; }
    if (!words) { setProblem(`Write what you want to say to ${founder}.`); return; }
    setSending(true);
    setProblem(null);
    try {
      const body = { kind, message: words, ...(kind === 'tone' ? { detail } : {}) };
      const request: CreatorRequest = real
        ? (await sendCreatorRequest(pitch.id, body)).request
        : { id: `sample-${Date.now()}`, kind, detail: kind === 'tone' ? detail : null, message: words, status: 'open', reply: null, createdAt: new Date().toISOString(), answeredAt: null };
      setSent(current => [request, ...current]);
      setOpen(current => new Set([...current, request.id]));
      setMessage('');
      setTone('');
    } catch (caught: unknown) {
      setProblem(caught instanceof AdminRequestError
        ? [caught.detail.whatHappened ?? caught.detail.title, caught.detail.next].filter(Boolean).join(' ')
        : 'Your request was not sent. Try again.');
    } finally {
      setSending(false);
    }
  };
  const toggle = (key: string) => setOpen(current => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  return <section className="ci-ask" aria-labelledby={`${id}-title`}>
    <h2 className="ci-manage__title" id={`${id}-title`}>Ask {founder}</h2>
    <p className="ci-manage__line">{partnered
      ? `Ask for a change to the brand tone, a meeting, or just say something. ${founder} answers on their dashboard, and you’ll see it here.`
      : `You can write to ${founder} once they accept too.`}</p>

    {partnered && <form className="ci-ask__card" onSubmit={event => void send(event)} noValidate aria-label={`Ask ${founder}`}>
      <div className="ci-ask__kinds" role="radiogroup" aria-label="What it’s about">
        {KINDS.map(option => <button
          key={option.kind}
          type="button"
          role="radio"
          aria-checked={kind === option.kind}
          className="ci-ask__kind"
          onClick={() => { setKind(option.kind); setProblem(null); }}
         aria-label={option.label}><span className="ci-ask__long">{option.label}</span><span className="ci-ask__short" aria-hidden="true">{option.short}</span></button>)}
      </div>
      {kind === 'tone' && <label className="ci-ask__tone">
        <span>Change the brand tone to</span>
        <input value={tone} maxLength={40} placeholder="witty" onChange={event => setTone(event.target.value)} aria-label="The tone you have in mind" />
      </label>}
      <label className="ci-ask__message">
        <span className="sr-only">Your message to {founder}</span>
        <textarea
          value={message}
          maxLength={1000}
          placeholder={kind === 'tone' ? 'Why it would work better, from what you’ve seen…' : kind === 'meeting' ? 'What you’d like to go over, and when suits you…' : `Write to ${founder}…`}
          onChange={event => setMessage(event.target.value)}
        />
      </label>
      <div className="ci-ask__actions">
        <button type="submit" className="ci-ask__send" disabled={sending}>{sending ? 'Sending…' : `Send to ${founder}`}</button>
      </div>
      {problem && <p className="ci-ask__problem" role="alert">{problem}</p>}
    </form>}

    {sent.length > 0 && <ul className="ci-ask__sent" aria-label={`What you asked ${founder}`}>
      {sent.map(request => {
        const isOpen = open.has(request.id);
        return <li key={request.id} className={`ci-ask__item${isOpen ? ' is-open' : ''}`} data-status={request.status}>
          <button type="button" className="ci-ask__toggle" aria-expanded={isOpen} onClick={() => toggle(request.id)}>
            <span className="ci-ask__title">{titleOf(request, founder)}</span>
            <span className="ci-ask__chip">{statusOf(request, founder)}</span>
            <svg className="ci-ask__chevron" viewBox="0 0 24 15" aria-hidden="true"><path d="M1.75 1.75 12 13.25 22.25 1.75" /></svg>
          </button>
          {isOpen && <div className="ci-ask__body">
            <p className="ci-ask__said">{request.message}</p>
            {request.status === 'replied' && request.reply && <p className="ci-ask__reply"><b>{founder}:</b> {request.reply}</p>}
          </div>}
        </li>;
      })}
    </ul>}
  </section>;
}
