import { useId, useState } from 'react';
import type { CreatorRequestView } from './api.js';
import { useHomeKit } from './home-kit.js';

/*
 * The Review tab: what the creator (or the Proovd team with them) has asked
 * for, one folding card per request. The design draws Charles's two; on the
 * sample and in a demo, other creators get the same two under their own name.
 *
 * A real campaign's (2026-11-29, the owner: "make these actually work") are
 * what the affiliate sent from the foot of their campaign's page: a change to
 * the brand tone, a meeting, or a message. Accept and Decline answer it, Reply
 * opens a box to write back in; each is answered once, and the card then says
 * how. The affiliate sees the answer on their own page.
 */

export interface ReviewRequest {
  id: string;
  title: string;
  message: string;
  /** A real one's answer, once given. */
  status?: CreatorRequestView['status'];
  reply?: string | null;
}

export function reviewRequests(name: string): ReviewRequest[] {
  return [
    {
      id: 'tone',
      title: `${name} wants to change the brand tone to witty`,
      message: 'I’ve been looking at what the viewers like and I think every time I sneak in a lil wit or a fun element to the brand tone they convert more, lmk I’m definitely down to lean into it more',
    },
    {
      id: 'meeting',
      title: `The Proovd team and ${name} would like to request a meeting with you`,
      message: `We’d love to get on a short call with you and ${name} to go over how the campaign is doing and plan the next few posts together.`,
    },
  ];
}

/** A real request as its card says it, in the design's words. */
export function requestTitle(name: string, request: Pick<CreatorRequestView, 'kind' | 'detail'>): string {
  if (request.kind === 'tone') return `${name} wants to change the brand tone to ${request.detail ?? 'something new'}`;
  if (request.kind === 'meeting') return `${name} would like to request a meeting with you`;
  return `${name} sent you a message`;
}

const ANSWERED: Record<Exclude<CreatorRequestView['status'], 'open'>, string> = {
  accepted: 'You accepted this.',
  declined: 'You declined this.',
  replied: 'You replied:',
};

/** The first request starts open, as the design shows it; each folds on its own. */
export function ReviewRequests({ name, creatorId }: { name: string; creatorId?: string }) {
  const talk = useHomeKit().talk;
  const real = talk && creatorId !== undefined ? talk.requests[creatorId] ?? [] : null;
  // Answers given on this visit, over what the page was read with.
  const [answered, setAnswered] = useState<Record<string, CreatorRequestView>>({});
  const requests: ReviewRequest[] = real
    ? real.map(each => answered[each.id] ?? each).map(each => ({ id: each.id, title: requestTitle(name, each), message: each.message, status: each.status, reply: each.reply }))
    : reviewRequests(name);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(requests[0] ? [requests[0].id] : []));
  const [writing, setWriting] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  const idBase = useId();
  const toggle = (id: string) => setOpen(current => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const send = async (id: string, answer: 'accept' | 'decline' | 'reply', reply?: string) => {
    if (!talk || creatorId === undefined || busy) return;
    setBusy(id);
    setProblem(null);
    try {
      const done = await talk.answer(creatorId, id, answer, reply);
      setAnswered(current => ({ ...current, [id]: done }));
      setWriting(null);
      setDraft('');
    } catch {
      setProblem({ id, text: 'Your answer was not sent. Try again.' });
    } finally {
      setBusy(null);
    }
  };

  if (real && requests.length === 0) {
    return <div className="home-review home-manage__swap">
      <p className="home-review__none">{name} hasn’t asked you anything yet. What they send from their campaign’s page shows up here.</p>
    </div>;
  }

  return <div className="home-review home-manage__swap">
    {requests.map(request => {
      const isOpen = open.has(request.id);
      const bodyId = `${idBase}-${request.id}`;
      const live = real !== null;
      const waiting = !live || request.status === 'open';
      return <section key={request.id} className={`home-review__card${isOpen ? ' is-open' : ''}`} aria-label={request.title} data-status={request.status}>
        <h3 className="home-review__heading">
          <button type="button" className="home-review__toggle" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => toggle(request.id)}>
            <span className="home-review__title">{request.title}</span>
            {live && !waiting && <span className="home-review__chip">{request.status === 'replied' ? 'Replied' : request.status === 'accepted' ? 'Accepted' : 'Declined'}</span>}
            <svg className="home-review__chevron" viewBox="0 0 24 15" aria-hidden="true"><path d="M1.75 1.75 12 13.25 22.25 1.75" /></svg>
          </button>
        </h3>
        {/* Kept in the page while folded so it can slide shut; inert keeps it out of reach until it's open. */}
        <div className="home-review__body" id={bodyId} inert={!isOpen}>
          <div className="home-review__inner">
            <p className="home-review__message">{request.message}</p>
            {live && writing === request.id && <label className="home-review__write">
              <span className="sr-only">Your reply to {name}</span>
              <textarea value={draft} maxLength={1000} placeholder={`Write back to ${name}…`} autoFocus onChange={event => setDraft(event.target.value)} />
            </label>}
            {!waiting
              ? <p className="home-review__answered">{ANSWERED[request.status as Exclude<CreatorRequestView['status'], 'open'>]}{request.status === 'replied' && request.reply ? <span> {request.reply}</span> : null}</p>
              : live && writing === request.id
                ? <div className="home-review__actions">
                    <button type="button" className="home-review__accept" disabled={busy === request.id || !draft.trim()} onClick={() => void send(request.id, 'reply', draft.trim())}>{busy === request.id ? 'Sending…' : 'Send reply'}</button>
                    <button type="button" className="home-review__reply" disabled={busy === request.id} onClick={() => { setWriting(null); setDraft(''); }}>Cancel</button>
                  </div>
                : <div className="home-review__actions">
                    <button type="button" className="home-review__accept" aria-disabled={live ? undefined : 'true'} disabled={busy === request.id} onClick={live ? () => void send(request.id, 'accept') : undefined}>Accept</button>
                    <button type="button" className="home-review__reply" aria-disabled={live ? undefined : 'true'} disabled={busy === request.id} onClick={live ? () => { setWriting(request.id); setDraft(''); } : undefined}>Reply</button>
                    <button type="button" className="home-review__decline" aria-disabled={live ? undefined : 'true'} disabled={busy === request.id} onClick={live ? () => void send(request.id, 'decline') : undefined}>Decline</button>
                  </div>}
            {problem?.id === request.id && <p className="home-review__problem" role="alert">{problem.text}</p>}
          </div>
        </div>
      </section>;
    })}
  </div>;
}
