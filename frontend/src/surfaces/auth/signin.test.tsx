/**
 * The account door — §5.1, §5.2, §5.3, §5.5, §1.1, §3.1, §33.11.4.
 *
 * What these prove, in order of how easy each is to break by accident:
 *
 *  1. There IS a door, and it is reachable from the root address. That was the
 *     defect: sign-in existed twice, each time embedded inside a surface you
 *     had to already know the URL of.
 *  2. The refusal never varies by cause. A wrong password and an unknown
 *     address produce one sentence — the assertion is on the STRING, because
 *     "roughly the same message" is how an oracle is reintroduced.
 *  3. The role decides the destination and the role is never rendered (§3.1:
 *     `affiliate` must not reach a person).
 *  4. There is no signup path anywhere on it (§5, §33.2.1).
 *  5. §5.5's reset acknowledgement is one frozen sentence for every outcome.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { appRoutes } from '../../routes.js';
import { RESET_ACKNOWLEDGEMENT } from './SignIn.js';
import { roleHome } from './api.js';
import { rememberPlace } from '../../lib/lastPlace.js';

/**
 * The real route table in a memory router — `appRoutes`' own `Root` supplies
 * `MotionProvider`, which reads `useLocation` and therefore has to sit inside
 * the router rather than around it. Walking a hand-written copy of the routes
 * would prove nothing about the ones that ship.
 */
function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return { router, ...render(<RouterProvider router={router} />) };
}

type Reply = { status: number; body?: unknown };

/**
 * `afterSignIn` models what the server does, rather than counting calls.
 *
 * A test that signs in needs `/api/account/me` to answer 401 before and 200
 * after — the form only renders for an anonymous visitor now, and the
 * destination is only chosen once a session exists.
 *
 * The obvious fixture is "401 on the first call, 200 on the second", and it is
 * wrong: the number of session reads is an implementation detail of the guards
 * and React's render scheduling, so under load an extra read shifts the
 * sequence and the test fails for a reason that has nothing to do with the
 * product. Keying on whether the sign-in POST has actually happened is what the
 * server does, and it holds however many times anything asks.
 */
type Reply2 = Reply & { afterSignIn?: Reply };

/** Replies per URL; anything unmatched fails loudly rather than 404ing quietly. */
function stub(replies: Record<string, Reply2>) {
  const seen: string[] = [];
  // Every guarded surface asks who is signed in before it renders. An anonymous
  // visitor is the default, so the session read is answered 401 unless a case
  // overrides it — a test that had to remember to stub it would fail as
  // 'unstubbed request' and blame the wrong thing.
  const table: Record<string, Reply2> = { '/api/account/me': { status: 401 }, ...replies };
  let signedIn = false;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : String(input);
      seen.push(url);
      const entry = table[url];
      if (!entry) throw new Error(`unstubbed request: ${url}`);
      if (url === '/api/auth/sign-in/email' && entry.status < 400) signedIn = true;
      const reply = signedIn && entry.afterSignIn ? entry.afterSignIn : entry;
      return {
        ok: reply.status >= 200 && reply.status < 300,
        status: reply.status,
        json: async () => reply.body ?? {},
      } as Response;
    }),
  );
  return seen;
}

/** The session read: 401 while nobody has signed in, this account afterwards. */
function signsInAs(role: 'founder' | 'affiliate' | 'admin'): Reply2 {
  return {
    status: 401,
    afterSignIn: {
      status: 200,
      body: { account: { role, email: 'someone@example.com', name: 'Someone' } },
    },
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
  // The page each account was last on is kept in the browser: one test's must not be the next one's.
  window.localStorage.clear();
});

/**
 * As `stub`, for a case that ends on a page whose own reads are not its
 * subject: anything unnamed answers 503, which every page has a state for.
 */
function stubThrough(replies: Record<string, Reply2>) {
  stub(replies);
  const named = vi.mocked(fetch);
  const answer = named.getMockImplementation()!;
  named.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      return await answer(input, init);
    } catch {
      return { ok: false, status: 503, json: async () => ({}) } as Response;
    }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/* ══════════════════════════════════════════════════ there is a way in at all */

describe('the root address offers a way into the product (§1.1, §5)', () => {
  it('opens the root address straight onto the sign-in form', async () => {
    // There is no home page: `app.proovd.co` is the account door itself.
    stub({});
    const { router } = renderAt('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: /sign in to proovd/i }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe('/signin');
    expect(screen.queryByText(/prove people want it/i)).toBeNull();
  });

  it('wears only Help — no site navigation, no footer', async () => {
    stub({});
    const { container } = renderAt('/signin');
    await screen.findByRole('heading', { level: 1, name: /sign in to proovd/i });
    expect(container.querySelector('.site-header')).toBeNull();
    expect(container.querySelector('footer.site-footer')).toBeNull();
    const bar = container.querySelector('header') as HTMLElement;
    expect(within(bar).queryByRole('img')).toBeNull();
    expect(within(bar).getByRole('link', { name: /^help$/i })).toHaveAttribute('href', '/support');
    // The title says "Sign in to" and then shows the logo in place of the
    // word, whose alt text keeps the heading's name "Sign in to Proovd".
    const title = screen.getByRole('heading', { level: 1 });
    expect(within(title).getByRole('img', { name: 'Proovd' })).toBeTruthy();
  });

  it('sends a signed-in Founder from the root address to their own home', async () => {
    stub({
      '/api/account/me': {
        status: 200,
        body: { account: { role: 'founder', email: 'someone@example.com', name: 'Someone' } },
      },
    });
    const { router } = renderAt('/');
    await waitFor(() => expect(router.state.location.pathname).toBe(roleHome.founder));
  });

  it('offers sign-in from the header of every public page', () => {
    for (const path of ['/about', '/safety', '/how-payments-work']) {
      const { container, unmount } = renderAt(path);
      const header = container.querySelector('.site-header');
      expect(header, path).not.toBeNull();
      const signIn = header?.querySelector('a[href="/signin"]');
      expect(signIn, `no sign-in link in the header on ${path}`).not.toBeNull();
      unmount();
    }
  });

  it('renders the sign-in form at /signin', async () => {
    // Async now: the page asks whether somebody is already signed in before it
    // decides to show a credential form at all.
    stub({});
    renderAt('/signin');
    expect(
      await screen.findByRole('heading', { level: 1, name: /sign in to proovd/i }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeTruthy();
  });

  it('names both account roles, so a founder and a creator both know it is theirs', async () => {
    stub({});
    const { container } = renderAt('/signin');
    await screen.findByRole('heading', { level: 1, name: /sign in to proovd/i });
    const text = (container.textContent ?? '').toLowerCase();
    expect(text).toContain('founder');
    expect(text).toContain('creator');
  });

  /**
   * §5, §1.4. An already-authenticated person is not asked to prove an identity
   * they have already proved. Before this the form rendered for everybody, so a
   * signed-in Founder who clicked "Sign in" in the header was shown a password
   * box whose only possible outcome was the session they already had.
   */
  it('never shows the credential form to somebody who is already signed in', async () => {
    stub({
      '/api/account/me': {
        status: 200,
        body: { account: { role: 'founder', email: 'f@example.com', name: 'F' } },
      },
      '/api/founder/campaigns': { status: 200, body: { campaigns: [] } },
    });

    const { router } = renderAt('/signin');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns');
    });
    expect(screen.queryByLabelText(/^password$/i)).toBeNull();
  });
});

/* ══════════════════════════════════════════════ §5: no signup, for any role */

describe('§5 — the door offers no way to create an account', () => {
  it('has no signup control and no link to one (§33.2.1)', async () => {
    stub({});
    const { container } = renderAt('/signin');
    await screen.findByRole('heading', { level: 1, name: /sign in to proovd/i });
    const labels = [
      ...container.querySelectorAll('button'),
      ...container.querySelectorAll('a'),
    ].map((el) => (el.textContent ?? '').toLowerCase());

    for (const label of labels) {
      expect(label).not.toMatch(/sign up|create an account|register|get started free/);
    }
    const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs.some((h) => h?.includes('signup') || h?.includes('sign-up'))).toBe(false);
  });

  it('says where an account comes from instead (§1.4)', async () => {
    stub({});
    const { container } = renderAt('/signin');
    await screen.findByRole('heading', { level: 1, name: /sign in to proovd/i });
    expect((container.textContent ?? '').toLowerCase()).toContain('invitation');
  });
});

/* ═══════════════════════════════════════ §5.5: one refusal, whatever the cause */

describe('§5.5 — the refusal is identical whatever the cause', () => {
  async function refusalFor(status: number, body: unknown): Promise<string> {
    stub({ '/api/auth/sign-in/email': { status, body } });
    const user = userEvent.setup();
    const { container, unmount } = renderAt('/signin');
    const view = within(container);

    await user.type(await view.findByLabelText(/email address/i), 'someone@example.com');
    await user.type(view.getByLabelText(/^password$/i), 'whatever-it-was');
    await user.click(view.getByRole('button', { name: /^sign in$/i }));

    const alert = await view.findByRole('alert');
    const text = alert.textContent ?? '';
    // Unmount before the next call: two mounted copies make every query
    // ambiguous, and the comparison below is the point of the test.
    unmount();
    vi.unstubAllGlobals();
    return text;
  }

  it('answers a wrong password and an unknown address with the same string', async () => {
    // Better Auth answers both with 401; the surface must not start
    // distinguishing them from a body it is handed either.
    const wrongPassword = await refusalFor(401, { error: 'INVALID_EMAIL_OR_PASSWORD' });
    const unknownAddress = await refusalFor(401, { error: 'USER_NOT_FOUND' });

    expect(unknownAddress).toBe(wrongPassword);
    expect(wrongPassword).toContain('confirmed or denied');
  });

  it('never names the account, the role, or the reason', async () => {
    const refusal = (await refusalFor(401, { error: 'USER_NOT_FOUND' })).toLowerCase();
    for (const leak of ['not found', 'no account', 'incorrect password', 'founder', 'creator', 'admin']) {
      expect(refusal, leak).not.toContain(leak);
    }
  });

  it('keys on the status, so Better Auth’s own body shape cannot change the answer', async () => {
    // Better Auth answers a bad credential with 401 and a body carrying
    // neither `title` nor `whatHappened`. A client that classified by body
    // would call every real wrong password a transport failure.
    const bareBody = await refusalFor(401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'x' });
    expect(bareBody).toContain('confirmed or denied');
  });

  it('says the server is unavailable rather than blaming the password (§1.4)', async () => {
    // A 503 is not a decision about the credential. Telling somebody their
    // password was rejected here makes them retype one that cannot help.
    const unavailable = await refusalFor(503, {});
    expect(unavailable).not.toContain('confirmed or denied');
    expect(unavailable.toLowerCase()).toContain('503');
  });
});

/* ═══════════════════════════════════════ the server decides the destination */

describe('§5.1–§5.3 — the role decides where you land, and is never rendered', () => {
  it.each([
    ['founder' as const, '/campaigns'],
    ['affiliate' as const, '/creator-invitation/me/home'],
    ['admin' as const, '/admin'],
  ])('sends a %s to %s', async (role, destination) => {
    expect(roleHome[role]).toBe(destination);

    stub({
      '/api/auth/sign-in/email': { status: 200, body: {} },
      // Anonymous until the sign-in POST, then this account — which is what
      // makes the form render at all now.
      '/api/account/me': signsInAs(role),
      // Whatever the destination then loads is not this test's subject — but
      // it has to succeed, because a destination that refuses is a different
      // assertion (see the Admin session-ended case, which is terminal by
      // design so the two surfaces cannot bounce each other).
      '/api/founder/campaigns': { status: 200, body: { campaigns: [] } },
      '/api/creator/matches': {
        status: 200,
        body: { profile: { firstName: 'Wren', handle: '@wren', platform: 'youtube', audience: '48K subscribers', bio: '', email: 'someone@example.com' }, pitches: [] },
      },
      '/api/admin/me': {
        status: 200,
        body: {
          id: 'a1',
          name: 'An Admin',
          email: 'admin@example.com',
          sessionEstablishedAt: '2026-08-10T10:00:00.000Z',
          prerequisiteKeys: [],
        },
      },
      '/api/admin/founders': { status: 200, body: { founders: [] } },
    });

    const user = userEvent.setup();
    const { router } = renderAt('/signin');

    await user.type(await screen.findByLabelText(/email address/i), 'someone@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-real-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(destination);
    });
  });

  it('opens the page the account was last on, rather than its front door', async () => {
    // Kept as they used the product (`RequireRole` records each page it shows).
    rememberPlace('someone@example.com', '/campaigns/c-9/setup/review');
    stubThrough({
      '/api/auth/sign-in/email': { status: 200, body: {} },
      '/api/account/me': signsInAs('founder'),
    });

    const user = userEvent.setup();
    const { router } = renderAt('/signin');
    await user.type(await screen.findByLabelText(/email address/i), 'someone@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-real-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns/c-9/setup/review');
    });
  });

  it('keeps one account’s last page from the next person to sign in on that browser', async () => {
    rememberPlace('somebody-else@example.com', '/campaigns/c-9/setup/review');
    stubThrough({
      '/api/auth/sign-in/email': { status: 200, body: {} },
      '/api/account/me': signsInAs('founder'),
      '/api/founder/campaigns': { status: 200, body: { campaigns: [] } },
    });

    const user = userEvent.setup();
    const { router } = renderAt('/signin');
    await user.type(await screen.findByLabelText(/email address/i), 'someone@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-real-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns');
    });
  });

  it('shows no page between the password and the product', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    stubThrough({
      '/api/auth/sign-in/email': { status: 200, body: {} },
      '/api/account/me': signsInAs('founder'),
      '/api/founder/campaigns': { status: 200, body: { campaigns: [] } },
    });
    // The read that says who signed in is held open, so what shows meanwhile can be looked at.
    const answer = vi.mocked(fetch).getMockImplementation()!;
    let signedIn = false;
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/sign-in/email') signedIn = true;
      else if (url === '/api/account/me' && signedIn) await held;
      return answer(input, init);
    });

    const user = userEvent.setup();
    const { router } = renderAt('/signin');
    await user.type(await screen.findByLabelText(/email address/i), 'someone@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-real-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('button', { name: /signing in/i })).toBeTruthy();
    expect(screen.queryByText(/opening your account/i)).toBeNull();
    release();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns');
    });
  });

  it('never prints the internal role name (§3.1)', async () => {
    stub({
      '/api/auth/sign-in/email': { status: 200, body: {} },
      '/api/account/me': signsInAs('affiliate'),
      // Signed in, and refused: the homepage says so in the server's words.
      '/api/creator/matches': { status: 403, body: { error: 'forbidden', title: 'This page is not available', whatHappened: 'Your account cannot open it right now.' } },
    });

    const user = userEvent.setup();
    const { container } = renderAt('/signin');

    await user.type(await screen.findByLabelText(/email address/i), 'c@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-real-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(container.textContent ?? '').not.toMatch(/\baffiliate\b/i);
    });
  });

  /**
   * The second factor is gone (2026-08-10, product direction — see
   * `backend/src/auth/auth.ts`), and this asserts its ABSENCE rather than
   * deleting the case.
   *
   * Deleting it would leave nothing to notice a half-restored factor: a
   * `twoFactorRedirect` in a response that the surface silently ignores would
   * mean the server thinks it withheld the session and the browser thinks it
   * got one, which is the worst of both.
   */
  it('has no second-factor step, and does not invent one from a stray flag', async () => {
    stub({
      '/api/auth/sign-in/email': { status: 200, body: { twoFactorRedirect: true } },
      '/api/account/me': signsInAs('admin'),
      '/api/admin/me': {
        status: 200,
        body: {
          id: 'a1',
          name: 'An Admin',
          email: 'admin@example.com',
          sessionEstablishedAt: '2026-08-10T10:00:00.000Z',
          prerequisiteKeys: [],
        },
      },
      '/api/admin/founders': { status: 200, body: { founders: [] } },
    });

    const user = userEvent.setup();
    const { router } = renderAt('/signin');

    await user.type(await screen.findByLabelText(/email address/i), 'admin@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'a-real-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    // The session decides, not the flag: it lands, and never asks for a code.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin');
    });
    expect(screen.queryByLabelText(/authenticator|one-time|verification code/i)).toBeNull();
  });
});

/* ══════════════════════════════════════════════ §5.5: the reset acknowledgement */

describe('§5.5 — the reset acknowledgement is frozen', () => {
  it('renders the same sentence whether or not the address has an account', async () => {
    for (const status of [200, 400, 500]) {
      const seen = stub({ '/api/auth/request-password-reset': { status, body: {} } });
      const user = userEvent.setup();
      const { unmount } = renderAt('/reset-password');

      await user.type(await screen.findByLabelText(/email address/i), 'someone@example.com');
      await user.click(screen.getByRole('button', { name: /send me a reset link/i }));

      const panel = await screen.findByText(RESET_ACKNOWLEDGEMENT);
      expect(panel, `status ${status}`).toBeTruthy();
      expect(seen).toContain('/api/auth/request-password-reset');
      expect(seen).not.toContain('/api/auth/forget-password');
      const request = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/auth/request-password-reset')?.[1];
      expect(request?.method).toBe('POST');
      expect(JSON.parse(request?.body as string)).toEqual({
        email: 'someone@example.com',
        redirectTo: '/reset-password',
      });
      unmount();
      vi.unstubAllGlobals();
    }
  });

  it('confirms nothing about the address', () => {
    expect(RESET_ACKNOWLEDGEMENT).toMatch(/^If that email address has a Proovd account/);
    expect(RESET_ACKNOWLEDGEMENT).not.toMatch(/replaces|invalidates/i);
  });
});

describe('the password-reset link', () => {
  it('uses the emailed router token, saves the password, and offers sign in', async () => {
    stub({ '/api/auth/reset-password': { status: 200, body: { status: true } } });
    const user = userEvent.setup();
    const { router } = renderAt('/reset-password?token=founder-reset-token');

    await user.type(await screen.findByLabelText(/^new password$/i), 'A new founder password');
    await user.type(screen.getByLabelText(/^new password again$/i), 'A new founder password');
    await user.click(screen.getByRole('button', { name: /save my new password/i }));

    await screen.findByText('Your password is set');
    const request = vi.mocked(fetch).mock.calls.find(([url]) => url === '/api/auth/reset-password')?.[1];
    expect(request?.method).toBe('POST');
    expect(JSON.parse(request?.body as string)).toEqual({
      token: 'founder-reset-token',
      newPassword: 'A new founder password',
    });
    await user.click(screen.getByRole('button', { name: /sign in to proovd/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
  });

  it('keeps the form and explains a password that is too short', async () => {
    const seen = stub({});
    const user = userEvent.setup();
    renderAt('/reset-password?token=founder-reset-token');

    const password = await screen.findByLabelText(/^new password$/i);
    await user.type(password, 'short');
    await user.type(screen.getByLabelText(/^new password again$/i), 'short');
    await user.click(screen.getByRole('button', { name: /save my new password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Use a password between 8 and 128 characters.');
    expect(password).toHaveValue('short');
    expect(seen).not.toContain('/api/auth/reset-password');
    expect(password).toHaveAttribute('maxlength', '128');
  });

  it('keeps both inputs when the passwords do not match', async () => {
    const seen = stub({});
    const user = userEvent.setup();
    renderAt('/reset-password?token=founder-reset-token');

    const password = await screen.findByLabelText(/^new password$/i);
    const confirmation = screen.getByLabelText(/^new password again$/i);
    await user.type(password, 'First password');
    await user.type(confirmation, 'Second password');
    await user.click(screen.getByRole('button', { name: /save my new password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The two passwords do not match.');
    expect(password).toHaveValue('First password');
    expect(confirmation).toHaveValue('Second password');
    expect(seen).not.toContain('/api/auth/reset-password');
  });

  it('explains an invalid emailed callback and allows a fresh request', async () => {
    const seen = stub({ '/api/auth/request-password-reset': { status: 200 } });
    const user = userEvent.setup();
    renderAt('/reset-password?error=INVALID_TOKEN');

    expect(await screen.findByRole('alert')).toHaveTextContent('That reset link cannot be used.');
    expect(screen.queryByLabelText(/^new password$/i)).toBeNull();
    await user.type(screen.getByLabelText(/email address/i), 'founder@example.com');
    await user.click(screen.getByRole('button', { name: /send me a reset link/i }));
    await screen.findByText(RESET_ACKNOWLEDGEMENT);
    expect(seen).toContain('/api/auth/request-password-reset');
  });

  for (const code of ['PASSWORD_TOO_SHORT', 'PASSWORD_TOO_LONG']) {
    it(`shows ${code} as password feedback rather than rejecting the link`, async () => {
      stub({ '/api/auth/reset-password': { status: 400, body: { code, message: 'Password validation failed' } } });
      const user = userEvent.setup();
      renderAt('/reset-password?token=founder-reset-token');

      const password = await screen.findByLabelText(/^new password$/i);
      await user.type(password, 'A new founder password');
      await user.type(screen.getByLabelText(/^new password again$/i), 'A new founder password');
      await user.click(screen.getByRole('button', { name: /save my new password/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Use a password between 8 and 128 characters.');
      expect(password).toHaveValue('A new founder password');
      expect(screen.queryByText(/that reset link cannot be used/i)).toBeNull();
    });
  }

  it('explains a rejected token and opens a clean request form from the same page', async () => {
    stub({ '/api/auth/reset-password': { status: 400, body: { code: 'INVALID_TOKEN', message: 'Invalid token' } } });
    const user = userEvent.setup();
    const { router } = renderAt('/reset-password?token=used-reset-token');

    await user.type(await screen.findByLabelText(/^new password$/i), 'A new founder password');
    await user.type(screen.getByLabelText(/^new password again$/i), 'A new founder password');
    await user.click(screen.getByRole('button', { name: /save my new password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That reset link cannot be used.');
    await user.click(screen.getByRole('link', { name: /request a new reset link/i }));
    await screen.findByLabelText(/email address/i);
    expect(router.state.location.search).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  for (const failure of ['server', 'network']) {
    it(`keeps the entered password for retry after a ${failure} failure`, async () => {
      const reply: Reply = { status: failure === 'server' ? 500 : 200 };
      stub({ '/api/auth/reset-password': reply });
      const user = userEvent.setup();
      renderAt('/reset-password?token=founder-reset-token');

      const password = await screen.findByLabelText(/^new password$/i);
      const confirmation = screen.getByLabelText(/^new password again$/i);
      await user.type(password, 'A new founder password');
      await user.type(confirmation, 'A new founder password');
      if (failure === 'network') vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Network unavailable'));
      await user.click(screen.getByRole('button', { name: /save my new password/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('We could not confirm the password change. Try again.');
      expect(password).toHaveValue('A new founder password');
      expect(confirmation).toHaveValue('A new founder password');
      expect(screen.queryByText(/that reset link cannot be used/i)).toBeNull();
      reply.status = 200;
      await user.click(screen.getByRole('button', { name: /save my new password/i }));
      await screen.findByText('Your password is set');
    });
  }
});

/* ══════════════════════════════════════ §1.1: the Founder landing is not a dead end */

describe('§1.1 — a signed-in Founder has somewhere to be', () => {
  const SIGNED_IN_FOUNDER: Reply = {
    status: 200,
    body: { account: { role: 'founder', email: 'f@example.com', name: 'F' } },
  };

  const campaign = (campaignId: string, status: string) => ({ campaignId, status, type: 'pre_build', listingPaid: true, highEffort: false });

  /**
   * There was a page here that listed the campaigns and waited for one to be
   * picked (and offered sign-out). The owner had it removed on 2026-11-20: a
   * Founder goes straight into their campaign, on the page its state calls for.
   */
  it('opens their campaign straight away, with no page to pick it on', async () => {
    stubThrough({
      '/api/account/me': SIGNED_IN_FOUNDER,
      '/api/founder/campaigns': { status: 200, body: { campaigns: [campaign('c-1', 'live')] } },
    });

    const { router } = renderAt('/campaigns');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns/c-1/home');
    });
    expect(screen.queryByRole('heading', { level: 1, name: /your campaigns/i })).toBeNull();
  });

  it('opens the page each campaign state calls for', async () => {
    stubThrough({
      '/api/account/me': SIGNED_IN_FOUNDER,
      '/api/founder/campaigns': { status: 200, body: { campaigns: [campaign('c-1', 'listing_fee_pending')] } },
    });

    const { router } = renderAt('/campaigns');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns/c-1/setup/fee');
    });
  });

  it('with more than one campaign, opens the one they were last in', async () => {
    rememberPlace('f@example.com', '/campaigns/c-2/build');
    stubThrough({
      '/api/account/me': SIGNED_IN_FOUNDER,
      '/api/founder/campaigns': { status: 200, body: { campaigns: [campaign('c-1', 'live'), campaign('c-2', 'live')] } },
    });

    const { router } = renderAt('/campaigns');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/campaigns/c-2/home');
    });
  });

  it('answers an empty account with a named state, not a blank page (§27.1)', async () => {
    stub({
      '/api/account/me': SIGNED_IN_FOUNDER,
      '/api/founder/campaigns': { status: 200, body: { campaigns: [] } },
    });

    renderAt('/campaigns');
    await screen.findByText(/no campaign is open on your account yet/i);
    expect(screen.getByText(/what happened/i)).toBeTruthy();
    expect(screen.getByText(/^next$/i)).toBeTruthy();
  });

  /**
   * The signed-out case is now decided by the route guard, before the surface
   * renders at all — which is the improvement, not a regression. A person with
   * no session is sent to the door carrying where they were going, instead of
   * being shown a Founder page containing a sign-in button.
   */
  it('sends a visitor with no session to the door, carrying where they were going', async () => {
    stub({ '/api/account/me': { status: 401 } });
    const { router } = renderAt('/campaigns');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/signin');
    });
    expect(router.state.location.search).toContain('next=%2Fcampaigns');
  });

  it('does not ask for a password when the server is merely down (§1.4)', async () => {
    // The session IS valid; the data read failed. Nothing about a password can
    // fix that, so the surface offers a retry and no sign-in control.
    stub({
      '/api/account/me': SIGNED_IN_FOUNDER,
      '/api/founder/campaigns': { status: 503, body: {} },
    });
    const view = renderAt('/campaigns');

    expect(
      await within(view.container).findByRole('button', {
        name: /try loading your campaigns again/i,
      }),
    ).toBeTruthy();
    expect(
      within(view.container).queryByRole('button', { name: /sign in to proovd/i }),
    ).toBeNull();
  });

  it('does not ask for a password when the session itself cannot be read either', async () => {
    // §1.4 again, one layer up: a 503 on the session read is not "you are
    // signed out", so the guard must not send anybody to the sign-in page.
    stub({ '/api/account/me': { status: 503 } });
    const { router, container } = renderAt('/campaigns');

    expect(
      await within(container).findByRole('button', { name: /try again/i }),
    ).toBeTruthy();
    expect(router.state.location.pathname).toBe('/campaigns');
  });
});
