/**
 * A screen whose own read failed: "We could not open your campaign", "This page did not load" (2026-11-30).
 *
 * The owner, of the six-row panel these used to be (`StatePanel`): make them the "page broke and we are a startup"
 * screen, drawn as the 404 page is. So it is the exception screens' language (`StateScreen`, `proovd.css`): the
 * Problem sticker, the screen's own title large and green, what happened in a line, its own way out as one big
 * round button (a reload where it had none), and the small print under it: what happens next, a way to a person,
 * and the reference a developer needs. It sits inside the page it failed on, under that page's own header, so it
 * has none of its own.
 *
 * It takes the panel's own props, so a screen swaps one for the other and keeps every word it had. §27.1's six
 * questions are all still answered: what happened is the line, what to do is the button, help is "Tell us", and
 * what happens next, who owns it and when it next changes sit with the reference under a quiet "Details", one press
 * away rather than six rows on the page.
 */

import { useId, type ReactNode } from 'react';
import { NO_ACTION, type StateOwner } from './StatePanel.js';

interface LoadFailureProps {
  /** The screen's own title: what could not be opened. */
  state: ReactNode;
  whatHappened: ReactNode;
  next?: ReactNode;
  /** Kept so a screen can hand over the panel's props as they are; the screen doesn't show them. */
  owner?: StateOwner;
  nextUpdate?: Date | ReactNode;
  /** The screen's own way out (a retry), or `NO_ACTION`: then it offers a reload. */
  action?: ReactNode | typeof NO_ACTION;
  reference?: ReactNode;
  getHelp?: { onClick: () => void } | { href: string };
  ring?: boolean;
}

const whenOf = (value: Date | ReactNode) =>
  value instanceof Date ? <time dateTime={value.toISOString()}>{value.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time> : value;

export function LoadFailure({ state, whatHappened, next, owner = 'Proovd', nextUpdate, action, reference, getHelp }: LoadFailureProps) {
  const headId = useId();
  const ownAction = action !== undefined && action !== null && action !== NO_ACTION && action !== false;
  return (
    <section className="load-failure" aria-labelledby={headId}>
      <img className="load-failure__art" src="/assets/sticker-problem-talking.webp" alt="" />
      <h2 className="load-failure__title" id={headId}>
        {state}
      </h2>
      <p className="load-failure__line"><span className="sr-only">What happened: </span>{whatHappened}</p>
      <div className="load-failure__action">
        {ownAction ? (
          action
        ) : (
          <button type="button" className="state-screen__action" onClick={() => window.location.reload()}>
            Reload the page
          </button>
        )}
      </div>
      <div className="state-screen__note load-failure__note">
        <p>
          Still stuck?{' '}
          {getHelp && 'onClick' in getHelp ? (
            <button type="button" className="load-failure__help" onClick={getHelp.onClick}>
              Tell us
            </button>
          ) : (
            <a href={getHelp && 'href' in getHelp ? getHelp.href : '/support'}>Tell us</a>
          )}{' '}
          and a person will sort it out.
        </p>
        <details className="load-failure__details">
          <summary>Details</summary>
          <dl>
            {next ? <div><dt>Next</dt><dd>{next}</dd></div> : null}
            <div><dt>Owner</dt><dd>{owner}</dd></div>
            {nextUpdate ? <div><dt>Next update by</dt><dd>{whenOf(nextUpdate)}</dd></div> : null}
            {reference ? <div><dt>Reference</dt><dd className="state-screen__detail">{reference}</dd></div> : null}
          </dl>
        </details>
      </div>
    </section>
  );
}
