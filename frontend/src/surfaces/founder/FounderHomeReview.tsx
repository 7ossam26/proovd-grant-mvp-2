import { useId, useState } from 'react';

/*
 * The Review tab: what the creator (or the Proovd team with them) has asked
 * for, one folding card per request. The design draws Charles's two; other
 * creators get the same two under their own name.
 */

export interface ReviewRequest {
  id: string;
  title: string;
  message: string;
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

/** The first request starts open, as the design shows it; each folds on its own. */
export function ReviewRequests({ name }: { name: string }) {
  const requests = reviewRequests(name);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([requests[0]!.id]));
  const idBase = useId();
  const toggle = (id: string) => setOpen(current => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  return <div className="home-review home-manage__swap">
    {requests.map(request => {
      const isOpen = open.has(request.id);
      const bodyId = `${idBase}-${request.id}`;
      return <section key={request.id} className={`home-review__card${isOpen ? ' is-open' : ''}`} aria-label={request.title}>
        <h3 className="home-review__heading">
          <button type="button" className="home-review__toggle" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => toggle(request.id)}>
            <span className="home-review__title">{request.title}</span>
            <svg className="home-review__chevron" viewBox="0 0 24 15" aria-hidden="true"><path d="M1.75 1.75 12 13.25 22.25 1.75" /></svg>
          </button>
        </h3>
        {/* Kept in the page while folded so it can slide shut; inert keeps it out of reach until it's open. */}
        <div className="home-review__body" id={bodyId} inert={!isOpen}>
          <div className="home-review__inner">
            <p className="home-review__message">{request.message}</p>
            <div className="home-review__actions">
              <button type="button" className="home-review__accept" aria-disabled="true">Accept</button>
              <button type="button" className="home-review__reply" aria-disabled="true">Reply</button>
              <button type="button" className="home-review__decline" aria-disabled="true">Decline</button>
            </div>
          </div>
        </div>
      </section>;
    })}
  </div>;
}
