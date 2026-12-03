/**
 * The one render-error boundary. §1.1, §27.1, §30.
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 * Before this file the app had no boundary anywhere, so a single throw during
 * render or in a layout effect unmounted the whole tree and left the viewer a
 * blank page. That is the worst failure this product can produce and the one
 * §30 names directly: "no generic errors without money/data status and
 * recovery". A blank page is not even a generic error — it states nothing at
 * all, so an Admin cannot tell a crash from a slow load, and a Founder cannot
 * tell a crash from having been signed out.
 *
 * It is worse than that on a portal surface. A Radix dialog marks `#root`
 * `aria-hidden` while it is open; if the tree crashes with that attribute
 * applied, it is never cleaned up, focus is stranded on the trigger behind the
 * hidden wall, and the browser logs an aria-hidden violation that reads like an
 * accessibility defect rather than the crash it actually is.
 *
 * ── What it says ────────────────────────────────────────────────────────────
 * §27.1's six questions, with the error's own name and message shown as
 * technical detail rather than as the explanation. The message is written by
 * whoever threw, so it is never the sentence a person is given — but hiding it
 * entirely is how a reproducible bug becomes an unreproducible report, so it
 * rides along under its own heading, exactly as the Admin workspace renders a
 * raw lifecycle value under "Technical details".
 *
 * Recovery is a reload, because a boundary that offers "try again" without
 * remounting anything is a button that re-renders the same throw.
 *
 * ── Drawn as the 404 page is (2026-11-30) ───────────────────────────────────
 * The owner: "I want this to be the page broke and we are a startup one". It
 * is the exception screens' own full-screen shell (`StateScreen`'s classes in
 * `proovd.css`): the logo to go home, Help, one flocked sticker (the shouting
 * face, the Problem sticker), a title in Proovd's voice, one line that says
 * nothing saved was touched, and one green button that reloads. The thrower's
 * words stay, small, as the detail a developer needs. Its links are plain
 * ones, not the router's: it has to draw whatever broke, the router included,
 * and a full load is the cleanest way out of a crash.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Where this boundary sits, so the screen can name it. */
  area?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Server-side reporting is Sentry's (see backend/src/index.ts); in the
    // browser the console is what a developer and a support session both read.
    // eslint-disable-next-line no-console
    console.error('[proovd] a surface failed to render', error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const where = this.props.area ? ` on ${this.props.area}` : '';
    return (
      <div className="state-screen state-screen--artwork state-screen--broke">
        <header className="state-screen__header">
          <a className="state-screen__brand" href="/" aria-label="Go to the Proovd homepage">
            <img src="/assets/proovd-logo.svg" alt="" />
          </a>
          <a className="state-screen__help" href="/support">
            Help
          </a>
        </header>
        <main className="state-screen__main">
          <img className="state-screen__artwork" src="/assets/sticker-problem-talking.webp" alt="A hand-drawn face talking into a phone" />
          <div className="state-screen__copy">
            <h1 className="state-screen__title">Well, that broke&hellip;</h1>
            <p className="state-screen__description">
              We&rsquo;re a startup and this page tripped over itself{where}. Nothing you saved was changed.
            </p>
            <button type="button" className="state-screen__action" onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </div>
          <div className="state-screen__note">
            <p>
              Still broken? <a href="/support">Tell us</a> and a person will fix it.
            </p>
            {/* The thrower's own words: never the explanation, always the detail a developer needs. */}
            <p className="state-screen__detail">
              {error.name}: {error.message}
            </p>
          </div>
        </main>
      </div>
    );
  }
}
