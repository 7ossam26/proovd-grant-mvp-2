import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';

const demo = vi.hoisted(() => ({ on: true }));
vi.mock('./referenceWalkthrough.js', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  get PITCH_DEMO() {
    return demo.on;
  },
}));

const { InviteClaim } = await import('./InviteClaim.js');

type Seen = { url: string; method: string };
let requests: Seen[] = [];
/** What the development-only test-invite route answers; null means it is not mounted. */
let testInvite: { path: string } | null = null;

function response(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

beforeEach(() => {
  requests = [];
  testInvite = { path: '/draft/fresh-token' };
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    requests.push({ url, method });
    if (url === '/api/dev/founder-test-invite' && method === 'POST') {
      return testInvite ? response(201, testInvite) : response(404, { error: 'not_found' });
    }
    return response(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  demo.on = true;
});

function renderAt(path: string) {
  const router = createMemoryRouter([{ path: '/draft/:token', element: <InviteClaim /> }], {
    initialEntries: [path],
  });
  render(<RouterProvider router={router} />);
  return router;
}

describe('/draft/reference — local test invites', () => {
  it('creates one fresh test invite and forwards to it', async () => {
    const router = renderAt('/draft/reference');
    await waitFor(() => expect(router.state.location.pathname).toBe('/draft/fresh-token'));
    expect(requests.filter((r) => r.url === '/api/dev/founder-test-invite')).toHaveLength(1);
  });

  it('falls back to the intro-only sample when the test-invite route is not there', async () => {
    testInvite = null;
    const user = userEvent.setup();
    const router = renderAt('/draft/reference');

    const accept = await screen.findByRole('button', { name: /accept invite/i });
    expect(screen.getAllByText(/Maya/).length).toBeGreaterThan(0);
    await user.click(accept);
    expect(await screen.findByRole('button', { name: /accept invite/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/draft/reference');
    expect(requests.some((r) => r.url.startsWith('/api/draft/'))).toBe(false);
  });

  it('is an ordinary (broken) link when pitch-demo mode is off', async () => {
    demo.on = false;
    renderAt('/draft/reference');
    await screen.findByText(/link seems to have broken/i);
    expect(requests.some((r) => r.url === '/api/dev/founder-test-invite')).toBe(false);
    expect(requests.some((r) => r.url.includes('/api/draft/reference'))).toBe(true);
  });
});
