import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

/*
 * The deployed pitch build: demo mode on, but not a development build. There
 * the campaign is approved from the Admin Founders panel, so the local
 * approval shortcut must not show, and the waiting screen notices the Admin's
 * decision on its own.
 */
vi.stubEnv('DEV', false);
vi.mock('./referenceWalkthrough.js', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  PITCH_DEMO: true,
}));

const { ApplicationReviewStep } = await import('./ApplicationReviewStep.js');

const CAMPAIGN = '7183f882-d9d7-4808-b4c5-77cc7321d6a5';
let approved = false;
let reads = 0;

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
  approved = false;
  reads = 0;
  vi.stubGlobal('fetch', async (input: string) => {
    const url = String(input);
    const answer = (status: number, body: unknown) =>
      ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
    if (url.endsWith('/application-review')) {
      reads += 1;
      return answer(200, review(approved ? 'approved' : 'waiting'));
    }
    return answer(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderStep() {
  const router = createMemoryRouter(
    [{ path: '/campaigns/:campaignId/setup/application-review', element: <ApplicationReviewStep /> }],
    { initialEntries: [`/campaigns/${CAMPAIGN}/setup/application-review`] },
  );
  render(<RouterProvider router={router} />);
}

describe('Application Review in the deployed pitch build', () => {
  it('offers no local approval shortcut', async () => {
    renderStep();
    expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /approve/i })).not.toBeInTheDocument();
  });

  it('shows an Admin approval without a reload', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderStep();
    expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();
    approved = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    expect(await screen.findByRole('heading', { name: 'Your application is approved' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jump In' })).toBeInTheDocument();
    expect(reads).toBeGreaterThanOrEqual(2);
  });
});
