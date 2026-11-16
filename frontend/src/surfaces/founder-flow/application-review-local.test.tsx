import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

const demo = vi.hoisted(() => ({ on: true }));
vi.mock('./referenceWalkthrough.js', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  get PITCH_DEMO() {
    return demo.on;
  },
}));

const { ApplicationReviewStep } = await import('./ApplicationReviewStep.js');

const CAMPAIGN = '7183f882-d9d7-4808-b4c5-77cc7321d6a5';
const APPROVE = `/api/dev/founder-test-invite/campaigns/${CAMPAIGN}/approve-review`;

type Seen = { url: string; method: string };
let requests: Seen[] = [];
let approved = false;
let approveAnswer: { status: number; body: unknown } = { status: 200, body: {} };

function review(outcome: 'waiting' | 'approved') {
  return {
    applicationReview: {
      required: true,
      mayContinue: outcome === 'approved',
      review: {
        round: 1,
        outcome,
        submittedAt: '2026-11-11T09:00:00.000Z',
        decidedAt: outcome === 'approved' ? '2026-11-11T10:00:00.000Z' : null,
        customerExplanation: null,
        changeRequests: [],
      },
    },
  };
}

beforeEach(() => {
  requests = [];
  approved = false;
  approveAnswer = { status: 200, body: {} };
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    requests.push({ url, method });
    const answer = (status: number, body: unknown) =>
      ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
    if (url === APPROVE && method === 'POST') {
      if (approveAnswer.status === 200) approved = true;
      return answer(approveAnswer.status, approveAnswer.body);
    }
    if (url.endsWith('/application-review')) return answer(200, review(approved ? 'approved' : 'waiting'));
    return answer(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  demo.on = true;
});

function renderStep() {
  const router = createMemoryRouter(
    [{ path: '/campaigns/:campaignId/setup/application-review', element: <ApplicationReviewStep /> }],
    { initialEntries: [`/campaigns/${CAMPAIGN}/setup/application-review`] },
  );
  render(<RouterProvider router={router} />);
}

// 2026-11-16: the owner asked for the local-testing Approve button to go. A
// local test Founder is approved from the Admin panel, or by POSTing to the
// dev route in APPROVE directly.
describe('Application Review — no local approval button', () => {
  it('shows no shortcut, even in a local pitch-demo build', async () => {
    renderStep();
    expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
  });
});

// 2026-11-16: an approval made in the Admin panel used to change this screen to
// "approved" with a Jump In button and leave the Founder there.
describe('an approval made in the Admin panel moves the Founder on', () => {
  it('notices the approval, says so, then opens the listing fee by itself', async () => {
    demo.on = false;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const router = createMemoryRouter(
        [
          { path: '/campaigns/:campaignId/setup/application-review', element: <ApplicationReviewStep /> },
          { path: '/campaigns/:campaignId/setup/fee', element: <p>Listing fee</p> },
        ],
        { initialEntries: [`/campaigns/${CAMPAIGN}/setup/application-review`] },
      );
      render(<RouterProvider router={router} />);
      expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();

      approved = true; // Admin presses Approve in the panel.
      await vi.advanceTimersByTimeAsync(4000);
      expect(await screen.findByRole('heading', { name: 'Your application is approved' })).toBeInTheDocument();
      expect(screen.getByText('Taking you to the next step…')).toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(2500);
      expect(await screen.findByText('Listing fee')).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(`/campaigns/${CAMPAIGN}/setup/fee`);
    } finally {
      vi.useRealTimers();
    }
  });

  it('checks at once when the tab comes back into view', async () => {
    demo.on = false;
    renderStep();
    expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();
    const reads = () => requests.filter((r) => r.url.endsWith('/application-review')).length;
    const before = reads();

    approved = true;
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByRole('heading', { name: 'Your application is approved' })).toBeInTheDocument();
    expect(reads()).toBe(before + 1);
  });

  it('keeps Jump In for a Founder who lands here already approved, so Back is not bounced', async () => {
    demo.on = false;
    approved = true;
    renderStep();
    expect(await screen.findByRole('heading', { name: 'Your application is approved' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jump In' })).toBeInTheDocument();
    expect(screen.queryByText('Taking you to the next step…')).toBeNull();
  });
});
