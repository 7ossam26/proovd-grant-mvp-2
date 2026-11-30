/**
 * The Admin panel's frame: its stylesheet, its top bar and its section tabs.
 *
 * The Founders panel authored this frame for itself (`main.admin-shell` with
 * its own `header.topbar`, styled by `/admin-founders.css`). The Affiliates
 * panel is the second section built in the same language, so the frame moved
 * here and the two sections share it — one top bar, one sign-out, and the tabs
 * that move between them (2026-11-16).
 *
 * The stylesheet is attached on mount and removed on unmount, so its tokens
 * govern these panels and stop governing the moment you leave them.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { invalidateSession } from '../../lib/session.js';
import { signOut } from './api.js';
import { CountDot } from './CountDot.js';
import { PasteNote, usePastedPictures } from './pastedPictures.js';
import { postsWaitingLabel, usePostsAwaitingTotal } from './postsAwaiting.js';

/**
 * The panel's isolated reference stylesheet.
 *
 * There is no scale sheet beside it. The panel briefly carried
 * `html { font-size: 87.5% }` to stop the bands clipping, which treated a
 * symptom: `--rail-x` was used by the topbar, record bar, glance and workspace
 * but never defined, so `padding-inline: var(--rail-x)` was invalid at computed
 * value time and fell back to `0`. The reference's own v2 defines it as
 * `var(--gutter-x)`, which is responsive by construction.
 */
const PANEL_STYLESHEETS = ['/admin-founders.css'] as const;

function useReferenceStylesheet(): boolean {
  const [ready, setReady] = useState(
    () =>
      typeof document !== 'undefined' &&
      PANEL_STYLESHEETS.every((href) => !!document.querySelector(`link[href="${href}"]`)),
  );

  useEffect(() => {
    const attached: HTMLLinkElement[] = [];
    let settled = 0;
    const done = () => {
      settled += 1;
      if (settled >= 1) setReady(true);
    };

    for (const href of PANEL_STYLESHEETS) {
      if (document.querySelector(`link[href="${href}"]`)) {
        done();
        continue;
      }
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      // Painting the panel's markup before its rules have arrived shows an
      // unstyled skeleton for a frame; waiting is honest.
      link.addEventListener('load', done);
      // A stylesheet that will not load must not hide the panel forever —
      // render it unstyled rather than a blank screen with no explanation.
      link.addEventListener('error', done);
      document.head.appendChild(link);
      attached.push(link);
    }

    return () => {
      for (const link of attached) link.remove();
    };
  }, []);

  return ready;
}

/** The panel's sections, in the order the tabs show them. */
const SECTIONS = [
  { to: '/admin/founders', label: 'Founders' },
  { to: '/admin/creators', label: 'Affiliates' },
  // The keys for the services Proovd runs on (2026-11-30): today the Apify token.
  { to: '/admin/settings', label: 'Settings' },
] as const;

interface Props {
  /**
   * Whether this section answers the "Search anything" control. The trigger is
   * wired by the section itself (`useOverlayShortcuts`), so a section with no
   * search leaves it out rather than showing a button that does nothing.
   */
  search?: boolean;
  children: ReactNode;
}

export function PanelShell({ search = false, children }: Props) {
  const navigate = useNavigate();
  const stylesReady = useReferenceStylesheet();
  const [signingOut, setSigningOut] = useState(false);
  // A picture on the clipboard goes into the picture field being pointed at, anywhere in the panel
  // (pastedPictures): both sections and every dialog they open are inside this frame.
  const pasteNote = usePastedPictures();
  // Posts affiliates handed in that wait on Admin, on the Founders tab: each one is on its Founder's page (2026-11-29).
  const postsWaiting = usePostsAwaitingTotal();

  const onSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      // The route guard shares a cached account read. Clear it before leaving
      // so the sign-in door asks the server again instead of briefly restoring
      // the Admin page from an identity whose cookie has just been removed.
      invalidateSession();
      navigate('/admin/signin', { replace: true });
    }
  }, [navigate, signingOut]);

  if (!stylesReady) {
    // Deliberately bare: this is the sub-second gap before the reference's own
    // rules arrive, and any styling here would be styling the reference does
    // not have.
    return <div aria-busy="true" />;
  }

  return (
    <main className="admin-shell">
      <header className="topbar">
        <a className="wordmark u" href="#main">
          PROOVD
        </a>
        <span className="admin-label">ADMIN</span>
        <nav className="section-tabs" aria-label="Admin sections">
          {SECTIONS.map((section) => (
            <NavLink
              key={section.to}
              to={section.to}
              className={({ isActive }) => (isActive ? 'is-active' : undefined)}
            >
              {section.label}
              {section.to === '/admin/founders' ? (
                <CountDot count={postsWaiting} label={postsWaitingLabel(postsWaiting ?? 0)} />
              ) : null}
            </NavLink>
          ))}
        </nav>
        <div className="topbar-actions">
          {search ? (
            <button className="search-trigger" type="button">
              <span>Search anything</span>
              <kbd>⌘ K</kbd>
            </button>
          ) : null}
          <button
            className="sign-out-button"
            type="button"
            disabled={signingOut}
            onClick={() => void onSignOut()}
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </header>

      {children}
      <PasteNote message={pasteNote} />
    </main>
  );
}
