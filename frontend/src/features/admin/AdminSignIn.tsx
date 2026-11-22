/**
 * Admin sign-in — Spec §5.1, §28.2, §5.5.
 *
 * ── Its own address, and its own shell ──────────────────────────────────────
 * This used to render INSIDE `AdminFrame`, as the signed-out branch of
 * `AdminLayout`. That put the Admin wordmark, the four section tabs, the
 * Explore control, and the environment chip on the screen of anybody who typed
 * `/admin` — signed in or not. No data leaked (every request behind it 401s),
 * but an operations chrome shown to a stranger is still telling them what
 * exists, and it made the URL lie about what was being looked at.
 *
 * So it lives at `/admin/signin` now, outside the protected layout, and renders
 * the authentication experience and nothing else. `AdminLayout` no longer has a
 * signed-out branch at all — the absence is what keeps the shell from coming
 * back.
 *
 * ── One step, since 2026-08-10 ──────────────────────────────────────────────
 * There was a second step here: password, then a TOTP code. The second factor
 * was removed by product direction (see `backend/src/auth/auth.ts`), so this is
 * one form. Nothing about the authorization changed — `requireAdmin` still
 * decides on the server whether this session may reach anything under
 * `/api/admin`, and signing in here does not make anybody an Admin.
 *
 * ── The failure message says nothing about the account ──────────────────────
 * A wrong password and an address with no account produce the same refusal.
 * That is §5.5's non-enumeration rule applied at the surface: a sign-in page
 * that distinguishes them is an account-existence oracle, and this one would
 * publish the Admin roster.
 *
 * The refusal logic is imported from the account door rather than restated —
 * two copies of "which failures are a credential decision" is how one of them
 * comes to leak.
 *
 * ── It looks like the account door ──────────────────────────────────────────
 * Drawn in `/signin`'s language (`surfaces/auth/sign-in.css`): the Proovd logo
 * standing in for the word in the title ("Sign in to [logo] Admin"), the dark
 * green Satoshi title, the tall soft fields, the brand green action, and the
 * same reading-order entrance. Only the look is shared — its content is its
 * own and nothing was added: no HELP, no intro line, no small print, no
 * show-password eye.
 */

import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { CREDENTIAL_REFUSAL, refusalFor } from '../../surfaces/auth/refusal.js';
import { AuthField } from '../../surfaces/auth/SignIn.js';
import { returnTo } from '../../lib/routeGuards.js';
import { invalidateSession } from '../../lib/session.js';
import { fetchAccount, signInWithPassword } from '../../surfaces/auth/api.js';
import { authPageIn, authShellIn } from '../../components/anim.js';
import { keyboardLift } from '../../surfaces/founder-flow/keyboardLift.js';
import '../../surfaces/auth/sign-in.css';
// Phone-width corrections for the Admin door only (the `admin-signin` class below is what they hang on).
import './admin-phone.css';

export function AdminSignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  // The same entrance `/signin` has: the logo settles, then the page reads in
  // from its title down. Shell first, page second — layout effects run
  // child-first, so the page is started from the shell's effect.
  useLayoutEffect(() => {
    const stopShell = authShellIn(shellRef.current);
    const stopPage = authPageIn(sectionRef.current);
    return () => {
      stopPage();
      stopShell();
    };
  }, []);
  // Phones: the form sits just above the on-screen keyboard while typing.
  useLayoutEffect(() => keyboardLift(mainRef.current), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return; // No duplicate submit while one is in flight.
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(email.trim(), password);
      setPassword('');

      // The cached identity is from before this sign-in. Clearing it first is
      // what stops the destination rendering against a stale "anonymous".
      invalidateSession();
      const account = await fetchAccount();

      if (account.role !== 'admin') {
        // A real session for somebody who is not an Admin. Refused here as a
        // rendering decision only — the server has been refusing them all
        // along — and refused without naming what is behind this door.
        setError(
          'That account cannot open the Proovd Admin panel. If you have a Proovd account, sign in at the main sign-in page instead.',
        );
        return;
      }

      navigate(returnTo(location.search, '/admin/founders'), { replace: true });
    } catch (caught) {
      setError(refusalFor(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="signin-shell admin-signin" ref={shellRef} data-auth-shell>
      {/* No bar at all: the Proovd logo is in the title, as on `/signin`.
          Deliberately nothing else either — no section tabs, no Explore
          control, no environment chip. Those belong to the authenticated
          shell and are what this page used to leak. */}
      <main className="signin-shell__main" id="admin-main" ref={mainRef} tabIndex={-1}>
        <section
          className="signin"
          data-kb-group
          aria-labelledby="admin-signin-heading"
          ref={sectionRef}
        >
          <h1 id="admin-signin-heading" data-auth-anim="head">
            Sign in to{' '}
            {/* The logo and "Admin" stay together if the title wraps. */}
            <span className="signin__title-mark">
              <img className="signin__title-logo" src="/assets/proovd-logo.svg" alt="Proovd" />{' '}
              <span className="signin__title-tag">Admin</span>
            </span>
          </h1>

          <form className="signin__form" onSubmit={submit} noValidate>
            <AuthField id="admin-email" label="Email address">
              {(described) => (
                <input
                  {...described}
                  type="email"
                  name="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
            </AuthField>
            <AuthField id="admin-password" label="Password" error={error}>
              {(described) => (
                <input
                  {...described}
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </AuthField>

            <button
              className="signin__submit"
              type="submit"
              data-auth-anim="cta"
              disabled={busy || !email || !password}
            >
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="signin__aside">
            <p data-auth-anim="link">
              <RouterLink className="signin__link" to="/reset-password">
                Reset your password
              </RouterLink>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

export { CREDENTIAL_REFUSAL };
