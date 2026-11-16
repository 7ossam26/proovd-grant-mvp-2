/**
 * The shell around the account door — `/signin` and `/reset-password`.
 *
 * `app.proovd.co/` opens here, so this is the first thing a Founder or a
 * Creator sees. It is deliberately not `PublicLayout`: no site navigation, no
 * footer sitemap, no chat. The only furniture is HELP, top right (the
 * Founder flow's); the Proovd logo lives in the sign-in title instead of the
 * corner, and the page is the form.
 *
 * The entrance is one sequence across this shell and the page inside it (see
 * `authShellIn` / `authPageIn` in `components/anim.ts`): the page reads in
 * from its title down, and HELP arrives last.
 */

import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { keyboardLift } from '../founder-flow/keyboardLift.js';
import { authShellIn } from '../../components/anim.js';
import './sign-in.css';

export function AuthLayout() {
  const location = useLocation();
  const shellRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  // Once, when the shell opens. It stays mounted between sign-in and reset,
  // so moving between them replays the page, not the corner marks.
  useLayoutEffect(() => authShellIn(shellRef.current), []);

  // Phones: the form rides up to sit just above the on-screen keyboard while a
  // field is in use, the same way every Founder flow page does.
  useLayoutEffect(() => keyboardLift(mainRef.current), [location.pathname]);

  // Moving between sign-in and reset puts focus at the top of the new page,
  // the way `PublicLayout` does for the site.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus();
  }, [location.pathname]);

  return (
    <div className="signin-shell" ref={shellRef} data-auth-shell>
      {/* HELP alone: the Proovd logo is in the sign-in title itself. */}
      <header className="state-screen__header signin-shell__header signin-shell__header--help-only">
        <Link className="state-screen__help" to="/support" data-auth-anim="help">
          Help
        </Link>
      </header>
      <main id="main" className="signin-shell__main" ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
