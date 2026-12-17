/**
 * The whole Founder onboarding flow — Founder Flow v2, Sessions B–F.
 *
 * The real route table in a memory router with `fetch` stubbed at the network
 * boundary. What is proved here is the half only the surface owns: that each of
 * the four pages is its own address and survives a reload there, that forward
 * and back work between them, that the help drawer lists what is behind and
 * never what is ahead, that the confirm screens render §9's prefill provenance
 * and never clear a valid field, that the campaign path is a real radio group
 * which explains both options before either is chosen, and a campaign in
 * review cannot issue build writes.
 *
 * The server-side halves — that the type lock is permanent, that a failed save
 * leaves the record alone, that `founder_signup_complete` emits once — are
 * proved in `backend/src/tests/vetting.test.ts` against the real routes.
 *
 * Motion is absent in jsdom (`window.Proovd` is unset), so `relayIn` and
 * `pageExit` no-op and `leave` navigates immediately. That is the same
 * jump-cut path a person with `prefers-reduced-motion` gets (DNA §6.6), which
 * is why it is the one the suite drives rather than a mock.
 */

import { clearMatchPrefetch } from './MatchStep.js';
import { home as qaHome, livePageContent, preview as qaPreview } from '../../features/qa/fixtures.js';
import * as uploadCompression from '../../lib/uploadCompression.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { StrictMode } from 'react';
import { axe } from 'jest-axe';
import {
  FOUNDER_ANSWER_SEQUENCE,
  FOUNDER_FLOW_ABSENCES,
  FOUNDER_FLOW_PAGES,
  OBJECTLESS_CTA_LABELS,
  LISTING_FEE_CHECKOUT_CANCELED,
  LISTING_FEE_LOCKED_AFTER_PAYMENT,
  LISTING_FEE_NEWSLETTER_LABEL,
  SEPARATE_PLATFORM_FEE_NOTE,
  founderAnswerLabel,
  founderFlowPath,
  resolveListingFeeConsent,
} from '@proovd/shared';
import { invalidateSession, readSession } from '../../lib/session.js';
import { appRoutes } from '../../routes.js';
import { canSkipEmailForLocalTesting } from './localEmailTesting.js';
import { clearDraftFlowCache } from '../draft/api.js';
import { clearFounderWorkspaceCache } from '../founder/api.js';
import * as founderApi from '../founder/api.js';
import {
  readReferenceDraft,
  resolvePitchDemoMode,
  writeReferenceDraft,
} from './referenceWalkthrough.js';

describe('Founder Flow pitch-demo build flag', () => {
  it('requires an explicit opt-in in production and never bypasses payment tests', () => {
    expect(resolvePitchDemoMode({ dev: false, mode: 'production' })).toBe(false);
    expect(resolvePitchDemoMode({ dev: false, mode: 'production', flag: 'true' })).toBe(true);
    expect(resolvePitchDemoMode({ dev: false, mode: 'test', flag: 'true' })).toBe(false);
  });

  it('keeps authored walkthrough cards scoped to their campaign and session', () => {
    sessionStorage.clear();
    const faqs = [{ id: 'walkthrough-faq-0', t: 'When?', b: 'March 2027.' }];
    const rewards = [
      {
        id: 'walkthrough-reward-0',
        title: 'Founding Edition',
        date: '03/27',
        body: 'One lamp.',
        price: '$120.50',
        commitment: 'One lamp.',
      },
    ];

    writeReferenceDraft('campaign-a', 'faqs', faqs);
    writeReferenceDraft('campaign-a', 'rewards', rewards);

    expect(readReferenceDraft('campaign-a', 'faqs')).toEqual(faqs);
    expect(readReferenceDraft('campaign-a', 'rewards')).toEqual(rewards);
    expect(readReferenceDraft('campaign-b', 'faqs')).toBeNull();
  });
});

type StubResult = { status: number; body: unknown } | undefined;
type Handler = (url: string, init?: RequestInit) => StubResult | Promise<StubResult>;

let handlers: Handler[] = [];
let requests: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = [];

function respond(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

beforeEach(() => {
  cleanup();
  invalidateSession();
  clearDraftFlowCache();
  clearFounderWorkspaceCache();
  clearMatchPrefetch();
  sessionStorage.clear();
  handlers = [];
  requests = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    requests.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    for (const handler of handlers) {
      const result = await handler(url, init);
      if (result) return respond(result.status, result.body);
    }
    return respond(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TOKEN = 'b'.repeat(43);

const EMPTY_PROVENANCE = {
  supplier: null,
  prefilledText: null,
  prefilledAt: null,
  firstEditedAt: null,
  lastEditedAt: null,
};

const LANDING = {
  recipientName: 'Rowan',
  recipientEmail: 'rowan@example.com',
  productName: 'Benchlight',
  whatWeUnderstood: null,
  senderName: 'Ada',
  expectedSetupTime: 'about 3 minutes',
  lastContactAt: '2026-08-15T09:00:00.000Z',
  viewsCount: 24000,
  reference: 'F-ABCDE',
  processSummary: ['We read it by hand.'],
  noGuarantee: 'Proovd cannot promise acceptance or results.',
};

function vettingState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    draftId: 'd1',
    campaignId: 'c1',
    selectedType: null,
    problem: null,
    solution: null,
    competition: null,
    views: null,
    provenance: {
      problem: { ...EMPTY_PROVENANCE },
      solution: { ...EMPTY_PROVENANCE },
      competition: { ...EMPTY_PROVENANCE },
    },
    lastSavedAt: null,
    resumeStep: null,
    submittedAt: null,
    completeness: { problem: false, solution: false, competition: false },
    campaignStatus: 'invited_draft',
    lockedType: null,
    typeLockedAt: null,
    ...overrides,
  };
}

/** The invite page's own read. */
function stubLanding(overrides: Record<string, unknown> = {}) {
  handlers.push((url) => {
    if (!/\/api\/draft\/[^/]+$/.test(url)) return undefined;
    return { status: 200, body: { ...LANDING, ...overrides } };
  });
}

/** Serves the vetting route, echoing each patch back the way the server does. */
function stubVetting(initial: Record<string, unknown> = {}) {
  let state = vettingState(initial);
  handlers.push((url, init) => {
    if (!url.includes('/vetting')) return undefined;
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
      state = { ...state, ...patch, lastSavedAt: '2026-08-18T12:00:00.000Z' };
      return { status: 200, body: state };
    }
    return { status: 200, body: state };
  });
  return () => state;
}

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

/* Session D: a page is addressed by its own parameter — the draft token
   through the claim, the campaign after it. */
const at = (id: string) => {
  const page = FOUNDER_FLOW_PAGES.find((p) => p.id === id)!;
  return founderFlowPath(id, page.param === 'token' ? TOKEN : CAMPAIGN);
};

const ANSWERED = {
  selectedType: 'pre_build',
  problem: 'Benches are lit from the ceiling, so the board sits in a shadow.',
  solution: 'A clamp lamp with a magnetic arm that holds its position.',
  completeness: { problem: true, solution: true, competition: false },
};

describe('phone and tablet access', () => {
  it('keeps every onboarding page accessible without a desktop handoff', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('pointer: coarse'),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    );
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      const view = renderAt(at(page.id));
      await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
      expect(screen.queryByRole('heading', { name: 'We want you to have a great experience' })).toBeNull();
      expect(view.container.querySelector('.ff-device-gate')).toBeNull();
      expect(view.container.querySelector('.ff__stage[hidden]')).toBeNull();
      view.unmount();
    }
  }, 60_000);
});


/* ══════════════════════════════════════════════════════════════════════════
   The four pages are four addresses
   ══════════════════════════════════════════════════════════════════════════ */

describe('the flow is a sequence of pages', () => {
  it('gives every page its own address, and each one restores there', async () => {
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      const view = renderAt(at(page.id));
      // The heading is what proves the surface rendered rather than an error
      // state — every one of the four owns exactly one `h1`.
      await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
      view.unmount();
    }
  }, 60_000);

  it('walks invite, problem, solution and reach straight to email, without a Back control', async () => {
    const user = userEvent.setup();
    stubLanding();
    stubClaim();
    stubVetting(ANSWERED);
    renderAt(at('invite'));

    // The supplied invitation's CTA still opens the existing Problem step.
    await user.click(await screen.findByRole('button', { name: /accept invite/i }));
    await screen.findByRole('heading', { name: /this is how we understood your.*problem/i });

    await user.click(await screen.findByRole('button', { name: 'Confirm Problem' }));
    await screen.findByRole('heading', { name: /this is how we understood your.*solution/i });

    await user.click(await screen.findByRole('button', { name: 'Confirm Solution' }));
    await screen.findByRole('heading', { name: /new people/i });

    expect(screen.queryByRole('button', { name: /accept invite/i })).not.toBeInTheDocument();
    await screen.findByRole('heading', { name: /verify your email/i }, { timeout: 3000 });

    expect(screen.queryByRole('button', { name: /back/i })).toBeNull();
  }, 30_000);

  it('renders no persistent chrome — no site header, no footer, no progress bar', async () => {
    stubVetting(ANSWERED);
    const { container } = renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });
    expect(container.querySelector('.site-header')).toBeNull();
    expect(container.querySelector('.site-footer')).toBeNull();
    expect(container.querySelector('.progress')).toBeNull();
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   Contextual help — factual guidance and a real support path
   ══════════════════════════════════════════════════════════════════════════ */

describe('the help drawer', () => {
  it('shows factual guidance for the current page and a real support path', async () => {
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    renderAt(at('solution'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('The solution');
    expect(dialog).toHaveTextContent('Describe what you are building and how it addresses the problem.');
    expect(dialog.querySelector('.ff-help-ref__docs section')).toHaveClass('is-current');
    expect(within(dialog).getByRole('link', { name: 'Contact Proovd support' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/support\?reference=/),
    );
    expect(dialog.textContent).not.toMatch(/\.pdf|worked example/i);
  });

  it('is page reading rather than a progress or navigation list', async () => {
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: 'Help' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('The problem');
    expect(dialog).toHaveTextContent('Confirm or correct the problem your product solves.');
    expect(dialog).not.toHaveTextContent('Your solution');
    expect(dialog).not.toHaveTextContent('Your invite');
  });

  it('closes from its X without changing the page', async () => {
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    renderAt(at('solution'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: 'Help' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /close help/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'solution');
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   Screens 2–3 — the confirmation, its provenance, and its autosave
   ══════════════════════════════════════════════════════════════════════════ */

describe('confirming what Proovd understood', () => {
  it('shows the bottom fade only while more of the answer can be scrolled into view', async () => {
    stubVetting(ANSWERED);
    renderAt(at('solution'));
    const field = await screen.findByRole('textbox', { name: 'How we understood your solution' });
    const sheet = field.parentElement!;
    expect(sheet).not.toHaveAttribute('data-more-below');
    Object.defineProperties(field, { clientHeight: { value: 200 }, scrollHeight: { value: 500 } });
    fireEvent.scroll(field, { target: { scrollTop: 100 } });
    expect(sheet).toHaveAttribute('data-more-below');
    fireEvent.scroll(field, { target: { scrollTop: 300 } });
    expect(sheet).not.toHaveAttribute('data-more-below');
  });
  it.each(['problem', 'solution'] as const)('keeps the %s review usable on phones and restores its confirmation after editing', async (answer) => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    const confirmLabel = answer === 'problem' ? 'Confirm Problem' : 'Confirm Solution';
    renderAt(at(answer));
    await screen.findByRole('heading', { name: new RegExp(`this is how we understood your ${answer}`, 'i') });
    expect(screen.queryByRole('heading', { name: 'We want you to have a great experience' })).toBeNull();
    expect(screen.getByRole('button', { name: confirmLabel })).toBeEnabled();
    await user.click(screen.getByRole('textbox'));
    expect(screen.getByRole('dialog')).toHaveAccessibleName(new RegExp(`Edit: How we understood your ${answer}`));
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByRole('textbox')).toHaveFocus();
    expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: confirmLabel })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: confirmLabel })).toBeEnabled();
    expect(requests.every((request) => request.method === 'GET')).toBe(true);
  });

  it('autosaves text from the mobile writing view and preserves it after Done', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('max-width: 600px'), media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    renderAt(at('problem'));
    await screen.findByRole('textbox');
    await user.click(screen.getByRole('button', { name: 'edit' }));
    const editor = within(screen.getByRole('dialog'));
    await user.clear(editor.getByRole('textbox'));
    await user.type(editor.getByRole('textbox'), 'My clearer problem.');
    await waitFor(() => expect(requests.some(request => request.method === 'PATCH' && request.body?.['problem'] === 'My clearer problem.')).toBe(true));
    await user.click(editor.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('textbox')).toHaveValue('My clearer problem.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'edit' })).toHaveFocus());
  });

  it('saves solution edits only to the solution and confirms onward to reach', async () => {
    const user = userEvent.setup();
    stubLanding();
    stubVetting(ANSWERED);
    renderAt(at('solution'));
    const box = await screen.findByRole('textbox', { name: 'How we understood your solution' });
    await user.click(box);
    await user.clear(box);
    await user.type(box, 'A brighter adjustable lamp.');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Solution' }));
    await screen.findByRole('heading', { name: /new people/i });
    const saves = requests.filter((request) => request.method === 'PATCH');
    expect(saves.some((request) => request.body?.['solution'] === 'A brighter adjustable lamp.')).toBe(true);
    expect(saves.every((request) => !Object.hasOwn(request.body ?? {}, 'problem'))).toBe(true);
  });

  it('shows the supplied answer read-only without adding provenance copy', async () => {
    stubVetting({
      ...ANSWERED,
      provenance: {
        problem: {
          ...EMPTY_PROVENANCE,
          supplier: 'proovd',
          prefilledText: 'Benches are poorly lit.',
        },
        solution: { ...EMPTY_PROVENANCE },
        competition: { ...EMPTY_PROVENANCE },
      },
    });
    renderAt(at('problem'));

    await screen.findByRole('heading', { level: 1 });
    const answer = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(answer.value).toBe(ANSWERED.problem);
    expect(answer.readOnly).toBe(true);
    expect(document.body).not.toHaveTextContent(/drafted by proovd/i);
  });

  it('is read-only until Edit, and editing saves what is typed', async () => {
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    const box = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(box.readOnly).toBe(true);

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).readOnly).toBe(false);

    await user.clear(screen.getByRole('textbox'));
    await user.type(screen.getByRole('textbox'), 'A sharper problem.');
    await waitFor(() =>
      expect(
        requests.some(
          (r) => r.method === 'PATCH' && typeof r.body?.['problem'] === 'string',
        ),
      ).toBe(true),
    );
  });

  it('says Saving… then Saved with a time (§9’s vocabulary)', async () => {
    const user = userEvent.setup();
    stubVetting(ANSWERED);
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    await user.type(screen.getByRole('textbox'), '!');
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/^Saved \S/));
  });

  it('a failed save never clears a valid field (§9)', async () => {
    const user = userEvent.setup();
    // Reads succeed, every write fails. What the Founder typed must survive.
    handlers.push((url, init) => {
      if (!url.includes('/vetting')) return undefined;
      if (init?.method === 'PATCH') return { status: 500, body: { error: 'boom' } };
      return { status: 200, body: vettingState(ANSWERED) };
    });
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    await user.type(screen.getByRole('textbox'), ' Still mine.');
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toMatch(/could not save|not saved/i),
    );
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toContain('Still mine.');
  });

  it('a 4xx is a decision, not something to promise to retry (§1.4)', async () => {
    const user = userEvent.setup();
    handlers.push((url, init) => {
      if (!url.includes('/vetting')) return undefined;
      if (init?.method === 'PATCH') {
        return { status: 422, body: { error: 'invalid', title: 'That answer is too long' } };
      }
      return { status: 200, body: vettingState(ANSWERED) };
    });
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    await user.type(screen.getByRole('textbox'), '!');
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/not saved/i));
    expect(screen.getByRole('status').textContent).not.toMatch(/retrying/i);
  });

  /*
    REWRITTEN 2026-08-20. It asserted a DISABLED forward control, and the screen
    was rebuilt to the reference's own `Next`, which is never disabled — the
    file's header records why: `.ff-prob__cta:disabled` renders identically to
    the live control, so a Founder pressed a button that looked exactly as
    pressable as it ever does and nothing happened.

    What it was protecting is what it still asserts, and more of it: an empty
    answer does not go past this screen. That is now load-bearing rather than
    tidy — letting one through deferred the refusal to Positioning six pages
    later, which answered it by navigating BACKWARD to here, and that closed the
    ring this test's neighbour below now covers.
  */
  it('will not continue from an empty answer, and says why at the control', async () => {
    const user = userEvent.setup();
    stubVetting({ selectedType: 'pre_launch' });
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: 'Confirm Problem' }));

    // Still here, and told why — never an inert button and never a silent one.
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot be skipped/i);
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute(
      'data-flow-page',
      'problem',
    );
    // And the box is open, because it is read-only until Edit: a refusal about
    // an empty field with the field still closed names a control nobody sees.
    expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
  });

  it('returns to Positioning when Positioning is what sent you here', async () => {
    // Without the return contract, filling the answer Positioning is waiting on
    // costs seven screens to get back — solution, reach, the campaign path, the
    // address, a NEW six-digit code, and both confirms. That is the ring again,
    // walked by hand. `AnswerPage`'s `?from=review`, for the other place in the
    // flow that sends somebody back for an answer.
    const user = userEvent.setup();
    stubVetting({ selectedType: 'pre_launch' });
    renderAt(`${at('problem')}?from=positioning`);
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('button', { name: 'edit' }));
    await user.type(screen.getByRole('textbox'), 'Benches are lit from the ceiling.');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Problem' }));

    // Straight back, not on to Your solution.
    await waitFor(() =>
      expect(document.querySelector('[data-flow-page]')).toHaveAttribute(
        'data-flow-page',
        'positioning',
      ),
    );
  });
});

describe('the retired campaign type screen', () => {
  it('redirects old links straight to email without asking for a campaign type', async () => {
    stubLanding();
    stubClaim();
    stubVetting(ANSWERED);
    renderAt(`/draft/${TOKEN}/campaign-type`);
    await screen.findByRole('heading', { name: /verify your email/i });
    expect(document.querySelector('.ff-kind')).toBeNull();
    expect(requests.some((request) => request.body && 'selectedType' in request.body)).toBe(false);
  });

  it('removes the Back control from email confirmation', async () => {
    stubClaim();
    renderAt(at('email'));
    await screen.findByRole('heading', { name: /verify your email/i });
    expect(screen.queryByRole('button', { name: /back/i })).toBeNull();
  });});

/* ══════════════════════════════════════════════════════════════════════════
   What the reference draws and the Spec forbids
   ══════════════════════════════════════════════════════════════════════════ */

describe('the refusals', () => {
  it('keeps the supplied reach figure confined to its own page (§7)', async () => {
    stubLanding();
    stubVetting(ANSWERED);
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      const view = renderAt(at(page.id));
      await screen.findByRole('heading', { level: 1 });
      const text = document.body.textContent ?? '';
      if (page.id === 'reach') expect(text).toMatch(/24,000\s*new people/i);
      else expect(text).not.toMatch(/24,000\s*new people/i);
      view.unmount();
    }
  });

  // DELIBERATELY INVERTED (2026-08-20), by explicit product direction. This
  // test used to refuse the reference's passive legal line on §10/§28.4
  // grounds; screen 1 now ships it verbatim and the reversal is recorded at
  // the top of InviteClaim.tsx.
  //
  // What the refusal was protecting is asserted here instead, because it is
  // the half that is about BEHAVIOUR rather than about copy: the claim still
  // wants three separate acceptances, this page still records none, and the
  // absence of a consent route from it is unchanged. The two other screens
  // that refuse the same sentence — the six-digit code and the Creator's
  // welcome — still assert it is absent, in their own suites.
  it('renders the reference legal line and still records no consent (§10)', async () => {
    stubLanding();
    renderAt(at('invite'));
    await screen.findByRole('heading', { level: 1 });

    const text = document.body.textContent ?? '';
    expect(text).toMatch(/By continuing you(’|')re agreeing to Proovd(’|')s/i);
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy Policy.' })).toBeTruthy();

    // The page asks for nothing and can record nothing: no form, no field, no
    // checkbox, and one control — which navigates.
    expect(document.querySelectorAll('form')).toHaveLength(0);
    expect(document.querySelectorAll('input, select, textarea')).toHaveLength(0);
    expect(
      screen.getAllByRole('button').filter((b) => !/^help$/i.test(b.textContent ?? '')),
    ).toHaveLength(1);
  });

  it('personalizes the supplied invitation and supports a narrow viewport', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    stubLanding({ recipientName: 'Rana', productName: 'North Star', expectedSetupTime: null });
    // Use a fresh token so the landing cache cannot reuse another test's draft.
    renderAt(founderFlowPath('invite', 'r'.repeat(43)));
    await screen.findByRole('heading', { name: /Rana, let.s get North Star off the ground/i });
    expect(screen.queryByRole('heading', { name: 'We want you to have a great experience' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept Invite' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy Policy.' })).toHaveAttribute('href', '/privacy');
    await userEvent.setup().click(screen.getByRole('button', { name: 'HELP' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Claiming your invitation');
    expect(requests.every((request) => request.method === 'GET')).toBe(true);
  });

  it('never renders an internal name (§3.1)', async () => {
    stubLanding();
    stubVetting(ANSWERED);
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      const view = renderAt(at(page.id));
      await screen.findByRole('heading', { level: 1 });
      const text = document.body.textContent ?? '';
      for (const word of ['pre_build', 'pre_launch', 'prebuild', 'prelaunch']) {
        expect(text.toLowerCase()).not.toContain(word);
      }
      view.unmount();
    }
  });

  it('records every refused element with a reason and a section', () => {
    expect(FOUNDER_FLOW_ABSENCES.length).toBeGreaterThan(0);
    for (const absence of FOUNDER_FLOW_ABSENCES) {
      expect(absence.element.trim().length).toBeGreaterThan(20);
      expect(absence.absentBecause.trim().length).toBeGreaterThan(60);
      expect(absence.specRef).toMatch(/§|DNA/);
    }
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   §33.11 — operable
   ══════════════════════════════════════════════════════════════════════════ */

describe('§33.11 the flow is operable', () => {
  it('has no axe violations on any of the four pages', async () => {
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      const view = renderAt(at(page.id));
      await screen.findByRole('heading', { level: 1 });
      expect(await axe(view.container), `axe on ${page.id}`).toHaveNoViolations();
      view.unmount();
    }
  }, 60_000);

  it('exposes exactly one level-1 heading per page (§33.11.2)', async () => {
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      const view = renderAt(at(page.id));
      await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
      view.unmount();
    }
  }, 60_000);

  it('names a destination on every nav control (§33.11.4)', async () => {
    for (const page of FOUNDER_FLOW_PAGES) {
      handlers = [];
      stubAllRegimes();
      stubClaim();
      stubCode();
      const view = renderAt(at(page.id));
      await screen.findByRole('heading', { level: 1 });
      for (const control of screen.getAllByRole('button')) {
        const label = (control.getAttribute('aria-label') ?? control.textContent ?? '').trim().toLowerCase();
        expect(
          OBJECTLESS_CTA_LABELS as readonly string[],
          `${page.id}: "${label}"`,
        ).not.toContain(label);
      }
      view.unmount();
    }
  }, 60_000);

  it('offers the whole walk to the keyboard (§28.5)', async () => {
    const user = userEvent.setup();
    stubLanding();
    stubVetting(ANSWERED);
    renderAt(at('problem'));
    await screen.findByRole('heading', { level: 1 });

    const forward = screen.getByRole('button', { name: 'Confirm Problem' });
    forward.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: /this is how we understood your.*solution/i });
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   Session C — the address, the code, and Positioning
   ══════════════════════════════════════════════════════════════════════════ */

const CLAIM_FIELD = {
  value: null as string | null,
  prefilled: null as string | null,
  supplier: null as string | null,
  editedAt: null as string | null,
};

/**
 * The three §10 documents, as they actually ship: `draft`.
 *
 * A consent may cite only a PUBLISHED version (a trigger, not a service
 * rule). Stubbing an empty list instead would be stubbing a state the
 * product does not have.
 */
const DRAFT_POLICIES = [
  { slug: 'terms', route: '/terms', title: 'Terms of Service', version: 'v1.0', status: 'draft' },
  { slug: 'founder-aup', route: '/founder-aup', title: 'Founder Acceptable Use Policy', version: 'v1.0', status: 'draft' },
  { slug: 'privacy', route: '/privacy', title: 'Privacy Policy', version: 'v1.0', status: 'draft' },
];

function claimView(
  overrides: Record<string, unknown> = {},
  policies: unknown[] = DRAFT_POLICIES,
  founderSessionAuthorized = false,
): Record<string, unknown> {
  return {
    profile: {
      draftId: 'd1',
      campaignId: 'c1',
      fields: {
        legalName: { ...CLAIM_FIELD },
        preferredName: { ...CLAIM_FIELD },
        email: { ...CLAIM_FIELD, value: 'rowan@example.com', prefilled: 'rowan@example.com' },
        phone: { ...CLAIM_FIELD },
        dateOfBirth: { ...CLAIM_FIELD },
        country: { ...CLAIM_FIELD },
        stateRegion: { ...CLAIM_FIELD },
        businessName: { ...CLAIM_FIELD },
        businessEntityType: { ...CLAIM_FIELD },
      },
      soleProprietor: null,
      emailOwnership: 'invited_link',
      phoneVerified: false,
      representations: { usPerson: false, age18Plus: false, sanctions: false },
      lastSavedAt: null,
      claimedAt: null,
      ...overrides,
    },
    policies,
    founderSessionAuthorized,
    canComplete: policies.length > 0,
  };
}

function stubClaim(
  overrides: Record<string, unknown> = {},
  policies: unknown[] = DRAFT_POLICIES,
  founderSessionAuthorized = false,
) {
  const view = claimView(overrides, policies, founderSessionAuthorized);
  handlers.push((url, init) => {
    if (!/\/api\/draft\/[^/]+\/claim$/.test(url)) return undefined;
    const profile = view['profile'] as Record<string, unknown>;
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
      const fields = profile['fields'] as Record<string, Record<string, unknown>>;
      if ('email' in patch) fields['email'] = { ...fields['email'], value: patch['email'] };
      return { status: 200, body: profile };
    }
    return { status: 200, body: view };
  });
  return () => view;
}

/** The two code routes. `accept` is the one value that verifies. */
function stubCode(accept = '418306') {
  const asked: number[] = [];
  handlers.push((url, init) => {
    if (/\/email-code$/.test(url)) {
      asked.push(asked.length);
      return {
        status: 202,
        body: { status: 'sent', title: 'Check your email', whatHappened: 'x', next: 'y' },
      };
    }
    if (/\/email-code\/verify$/.test(url)) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { code?: string };
      return body.code === accept
        ? { status: 200, body: { verified: true } }
        : {
            status: 401,
            body: {
              error: 'link_unavailable',
              title: 'We cannot open this link',
              detail: '',
              next: '',
              support: '/support',
            },
          };
    }
    return undefined;
  });
  return asked;
}

describe('the address', () => {
  it('requires 000000 on the verification screen when the local server suppresses email', async () => {
    const read = stubClaim();
    read().localEmailTesting = true;
    stubVetting(ANSWERED);
    const user = userEvent.setup();
    renderAt(at('email'));
    await user.click(await screen.findByRole('button', { name: 'Confirm email' }));
    const digit = await screen.findByLabelText('Digit 1 of 6');
    await user.click(digit);
    await user.paste('111111');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(digit);
    await user.paste('000000');
    await screen.findByLabelText('New Password');
    expect(requests.some(request => request.url.includes('/email-code'))).toBe(false);
  });
  it.each([
    [true, 'development', 'localhost', true],
    [true, 'development', '127.0.0.1', true],
    [true, 'development', '[::1]', true],
    [false, 'production', 'localhost', false],
    [true, 'production', 'localhost', false],
    [true, 'test', 'localhost', false],
    [true, 'development', 'app.proovd.co', false],
    [true, 'development', 'localhost.example.com', false],
  ] as const)('limits the local skip to development on loopback (%s, %s, %s)', (dev, mode, hostname, expected) => {
    expect(canSkipEmailForLocalTesting({ dev, mode, hostname })).toBe(expected);
  });

  it('continues locally after saving the email without sending or claiming verification', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'development');
    try {
      const user = userEvent.setup();
      const read = stubClaim();
      stubVetting(ANSWERED);
      renderAt(at('email'));
      const field = await screen.findByRole('textbox', { name: 'Your email address' });
      await user.clear(field);
      await user.type(field, 'local-founder@example.com');
      await user.click(screen.getByRole('button', { name: 'Confirm email' }));
      await screen.findByRole('heading', { name: /six digit code/i });
      expect(screen.getByText('local-founder@example.com.')).toBeInTheDocument();
      await user.click(screen.getByLabelText('Digit 1 of 6'));
      await user.keyboard('000000');
      await screen.findByRole('heading', { name: /don’t lose your progress/i });
      const profile = read()['profile'] as { fields: { email: { value: string } }; emailOwnership: string };
      expect(profile.fields.email.value).toBe('local-founder@example.com');
      expect(profile.emailOwnership).not.toBe('code_verified');
      expect(requests.some((request) => request.url.includes('/email-code'))).toBe(false);
      expect(requests.some((request) => request.body && 'emailOwnership' in request.body)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('lets the pencil open the native email field and sends only after edits are saved', async () => {
    const user = userEvent.setup();
    const read = stubClaim();
    const asked = stubCode();
    renderAt(at('email'));
    await user.click(await screen.findByRole('button', { name: 'Edit email address' }));
    const input = screen.getByRole('textbox', { name: 'Your email address' });
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('inputmode', 'email');
    await user.clear(input);
    await user.type(input, 'a.long.founder.address@example.com');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));
    await waitFor(() => expect(asked).toHaveLength(1));
    expect((read()['profile'] as { fields: { email: { value: string } } }).fields.email.value)
      .toBe('a.long.founder.address@example.com');
    const saved = requests.findIndex((request) => request.body?.['email'] === 'a.long.founder.address@example.com');
    expect(saved).toBeGreaterThanOrEqual(0);
    expect(requests.findIndex((request) => request.url.endsWith('/email-code'))).toBeGreaterThan(saved);
  });

  it('keeps the address and retry action visible when a code cannot be sent', async () => {
    const user = userEvent.setup();
    stubClaim();
    handlers.push((url) => url.endsWith('/email-code')
      ? { status: 503, body: { error: 'unavailable' } }
      : undefined);
    renderAt(at('email'));
    await user.click(await screen.findByRole('button', { name: 'Confirm email' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not send your code. Please try again.');
    expect(screen.getByRole('textbox', { name: 'Your email address' })).toHaveValue('rowan@example.com');
    expect(screen.getByRole('button', { name: 'Confirm email' })).toBeEnabled();
  });

  it('restores an existing Founder session and does not ask for email verification again', async () => {
    stubClaim({ emailOwnership: 'code_verified' }, DRAFT_POLICIES, true);
    stubVetting(ANSWERED);
    renderAt(at('email'));

    expect(
      await screen.findByRole('heading', { name: /lets talk about your competitors/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /confirm email/i })).toBeNull();
  });

  it('is prefilled from the invitation, in a field a screen reader can name', async () => {
    stubClaim();
    renderAt(at('email'));
    // Wait for the page rather than the field: a loading panel is announced
    // too, and a label query that matches it passes before the read resolves.
    await screen.findByRole('heading', { level: 1 });
    const field = await screen.findByLabelText(/your email address/i);
    expect((field as HTMLInputElement).value).toBe('rowan@example.com');
    // DELIBERATELY INVERTED (2026-08-20), with the rebuild to the supplied
    // reference: the prefill NOTE is gone. The reference draws no label and no
    // hint on this screen, and one is not invented for it — the address IS the
    // prefill, in a field an `aria-label` names and a pencil marks as editable.
    expect(screen.queryByText(/filled in from your invitation/i)).toBeNull();
  });

  it('carries the reference’s own headline', async () => {
    // DELIBERATELY INVERTED (2026-08-20). This asserted the opposite: the
    // headline was refused because progress is already saved (§9's autosave has
    // been writing through the draft token since screen 2), and it now ships
    // verbatim by explicit product direction. That is a recorded deviation —
    // see the header of `EmailStep.tsx` — and the BEHAVIOUR is unchanged: no
    // save path moved, and confirming an address still saves nothing that was
    // not already saved. The matching `FOUNDER_FLOW_ABSENCES` entry has gone
    // with it, because a register naming an element the page renders is worse
    // than no register.
    stubClaim();
    renderAt(at('email'));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /to save your progress verify your email:/i,
      }),
    ).toBeInTheDocument();
  });

  it('asks for a code and moves on, and nothing branches on the answer', async () => {
    const user = userEvent.setup();
    stubClaim();
    const asked = stubCode();
    stubVetting(ANSWERED);
    renderAt(at('email'));
    // `Confirm email` is the reference's own label for this control.
    await user.click(await screen.findByRole('button', { name: /confirm email/i }));
    await waitFor(() => expect(asked.length).toBe(1));
    await screen.findByRole('heading', { name: /six digit code/i });
  });

  it('will not send to something that is not an address', async () => {
    const user = userEvent.setup();
    stubClaim();
    renderAt(at('email'));
    await screen.findByRole('heading', { level: 1 });
    const field = await screen.findByLabelText(/your email address/i);
    await user.clear(field);
    await user.type(field, 'rowan');
    // The reference's own click is a no-op on an address that is not one
    // (`if(/.+@.+\..+/.test(st.email))`); this is that, with the browser
    // announcing it, and it renders identically — there is no disabled
    // treatment in the reference to contradict.
    expect(screen.getByRole('button', { name: /confirm email/i })).toBeDisabled();
  });

  it('offers the reference’s one control, and it names where it goes', async () => {
    stubClaim();
    renderAt(at('email'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /back/i })).toBeNull();
    // No badge is asked for at all, which is a fact about the markup.
    expect(screen.queryByRole('button', { name: /reading for this step/i })).toBeNull();
  });
});

describe('the six-digit code', () => {
  it('rejects incorrect local codes and keeps resend local before accepting 000000', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'development');
    try {
      const user = userEvent.setup();
      const read = stubClaim();
      stubVetting(ANSWERED);
      renderAt(at('code'));
      await user.click(await screen.findByLabelText('Digit 1 of 6'));
      await user.paste('111111');
      expect(await screen.findByRole('alert')).toHaveTextContent(/may have been mistyped/i);
      expect(screen.getByLabelText('Digit 1 of 6')).toHaveValue('');
      await user.click(screen.getByRole('button', { name: /^resend$/i }));
      expect(await screen.findByRole('status')).toHaveTextContent('Use 000000 to continue testing.');
      expect(screen.getByRole('button', { name: /resend again in/ })).toBeDisabled();
      await user.click(screen.getByLabelText('Digit 1 of 6'));
      await user.paste('000000');
      await screen.findByRole('heading', { name: /don’t lose your progress/i });
      expect(requests.some((request) => request.url.includes('/email-code'))).toBe(false);
      expect((read()['profile'] as { emailOwnership: string }).emailOwnership).not.toBe('code_verified');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('accepts a native one-time-code autofill without dropping digits or submitting twice', async () => {
    stubClaim();
    stubCode();
    stubVetting(ANSWERED);
    renderAt(at('code'));
    const input = await screen.findByLabelText('Digit 1 of 6');
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    fireEvent.change(input, { target: { value: '418306' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await screen.findByRole('heading', { name: /don’t lose your progress/i });
    expect(requests.filter((request) => request.url.endsWith('/email-code/verify'))).toHaveLength(1);
  });

  it('restores an existing Founder session and skips the code on Back, Forward, or reopen', async () => {
    stubClaim({ emailOwnership: 'code_verified' }, DRAFT_POLICIES, true);
    stubVetting(ANSWERED);
    renderAt(at('code'));

    expect(
      await screen.findByRole('heading', { name: /lets talk about your competitors/i }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Digit 1 of 6')).toBeNull();
  });

  it('renders only link-unavailable when authorization fails', async () => {
    handlers.push((url) =>
      /\/api\/draft\/[^/]+\/claim$/.test(url)
        ? {
            status: 401,
            body: {
              error: 'link_unavailable',
              title: 'We cannot open this link',
              detail: '',
              next: '',
              support: '/support/link',
            },
          }
        : undefined,
    );
    renderAt(at('code'));

    expect(
      await screen.findByRole('heading', { name: /link seems to have broken/i }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Digit 1 of 6')).toBeNull();
    expect(screen.queryByRole('button', { name: /^resend$/i })).toBeNull();
  });

  it('labels every box and says what confirming does NOT do', async () => {
    stubClaim();
    stubCode();
    renderAt(at('code'));
    for (let i = 1; i <= 6; i++) {
      expect(await screen.findByLabelText(`Digit ${i} of 6`)).toBeInTheDocument();
    }
    // §1.4, on the screen most likely to read as a sign-in.
    expect(document.body.textContent).toMatch(/creates no account/i);
    expect(screen.queryByRole('button', { name: /back/i })).toBeNull();
  });

  it('advances on the sixth digit', async () => {
    const user = userEvent.setup();
    stubClaim();
    stubCode('418306');
    stubVetting(ANSWERED);
    renderAt(at('code'));
    await user.click(await screen.findByLabelText('Digit 1 of 6'));
    await user.keyboard('418306');
    await screen.findByRole('heading', { name: /don’t lose your progress/i });
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'draft-password');
  });

  it('takes a pasted code, because that is how people enter one', async () => {
    const user = userEvent.setup();
    stubClaim();
    stubCode('418306');
    stubVetting(ANSWERED);
    renderAt(at('code'));
    await user.click(await screen.findByLabelText('Digit 1 of 6'));
    await user.paste('418306');
    await screen.findByRole('heading', { name: /don’t lose your progress/i });
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'draft-password');
  });

  it('offers a real control as well as the auto-advance (§28.5)', async () => {
    const user = userEvent.setup();
    stubClaim();
    stubCode('418306');
    stubVetting(ANSWERED);
    renderAt(at('code'));
    const confirm = await screen.findByRole('button', { name: /confirm your email/i });
    expect(confirm).toBeDisabled();
    await user.click(await screen.findByLabelText('Digit 1 of 6'));
    await user.keyboard('41830');
    expect(confirm).toBeDisabled();
  });

  it('says one thing for every refusal, and lets you try again', async () => {
    const user = userEvent.setup();
    stubClaim();
    stubCode('418306');
    renderAt(at('code'));
    await user.click(await screen.findByLabelText('Digit 1 of 6'));
    await user.keyboard('000000');
    const alert = await screen.findByRole('alert');
    // It says nothing about WHICH of the five things went wrong, because the
    // server tells the surface nothing more (§5.5).
    expect(alert.textContent).toMatch(/may have been mistyped/i);
    expect(alert.textContent).not.toMatch(/too many/i);
    expect(screen.getByLabelText('Digit 1 of 6')).toHaveValue('');
  });

  it('clears the box before it on backspace, so a typo is fixable', async () => {
    const user = userEvent.setup();
    stubClaim();
    stubCode();
    renderAt(at('code'));
    await user.click(await screen.findByLabelText('Digit 1 of 6'));
    await user.keyboard('41');
    // Focus is on box 3 and it is empty, so the keystroke clears box 2 and
    // moves there. Box 1 is untouched — a second backspace would clear it,
    // which is the point: every box is reachable without a mouse.
    await user.keyboard('{Backspace}');
    expect(screen.getByLabelText('Digit 2 of 6')).toHaveValue('');
    expect(screen.getByLabelText('Digit 1 of 6')).toHaveValue('4');
  });

  it('locks Resend while its request is in flight', async () => {
    const user = userEvent.setup();
    stubClaim();
    let finish!: () => void;
    const pending = new Promise<StubResult>((resolve) => {
      finish = () =>
        resolve({
          status: 202,
          body: { status: 'sent', title: 'Check your email', whatHappened: 'x', next: 'y' },
        });
    });
    let calls = 0;
    handlers.push((url) => {
      if (!/\/email-code$/.test(url)) return undefined;
      calls += 1;
      return pending;
    });

    renderAt(at('code'));
    const resend = await screen.findByRole('button', { name: /^resend$/i });
    const first = user.click(resend);
    const second = user.click(resend);
    await Promise.all([first, second]);

    expect(calls).toBe(1);
    expect(resend).toBeDisabled();
    finish();
  });

  it('restores Resend and preserves the current code when the request fails', async () => {
    const user = userEvent.setup();
    stubClaim();
    handlers.push((url) =>
      /\/email-code$/.test(url)
        ? { status: 503, body: { error: 'email_code_unavailable' } }
        : undefined,
    );

    renderAt(at('code'));
    await user.click(await screen.findByLabelText('Digit 1 of 6'));
    await user.keyboard('41');
    const resend = screen.getByRole('button', { name: /^resend$/i });
    await user.click(resend);

    await waitFor(() => expect(resend).toBeEnabled());
    expect(screen.getByLabelText('Digit 1 of 6')).toHaveValue('4');
    expect(screen.getByLabelText('Digit 2 of 6')).toHaveValue('1');
    expect(screen.queryByText(/a new code is on its way/i)).toBeNull();
  });
});

describe('the draft password design', () => {
  it('stays on password setup and explains a failed save', async () => {
    stubClaim();
    handlers.push((url) => url.endsWith('/password') ? { status: 503, body: {
      error: 'unavailable', title: 'Your password was not saved', whatHappened: 'Please try again.',
    } } : undefined);
    renderAt(at('draft-password'));
    await userEvent.type(await screen.findByLabelText('New Password'), 'Testing!12345');
    await userEvent.type(screen.getByLabelText('One more time'), 'Testing!12345');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your password was not saved');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'draft-password');
  });

  it('requires account sign-in to change a claimed account password', async () => {
    stubClaim();
    handlers.push((url) => url.endsWith('/password') ? { status: 401, body: {
      error: 'sign_in_required', title: 'Sign in to set this account’s password',
    } } : undefined);
    renderAt(at('draft-password'));
    await userEvent.type(await screen.findByLabelText('New Password'), 'Testing!12345');
    await userEvent.type(screen.getByLabelText('One more time'), 'Testing!12345');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', `/signin?next=${encodeURIComponent(at('draft-password'))}`);
    expect(screen.getByRole('link', { name: 'Reset your password' })).toHaveAttribute('href', '/reset-password');
  });

  it('updates requirements, toggles both fields, and keeps credentials out of requests', async () => {
    const user = userEvent.setup();
    stubClaim();
    renderAt(at('draft-password'));
    const password = await screen.findByLabelText('New Password');
    const confirmation = screen.getByLabelText('One more time');
    expect(password).toHaveAttribute('type', 'password');
    await user.type(password, 'Testing');
    const requirements = screen.getByRole('list', { name: 'Password requirements' });
    expect(within(requirements).getAllByRole('listitem').filter(item => item.getAttribute('data-met') === 'true')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    await user.type(password, '!12345');
    expect(screen.queryByRole('list', { name: 'Password requirements' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await user.type(confirmation, 'Different!');
    await user.tab();
    expect(await screen.findByRole('alert')).toHaveTextContent('Those passwords do not match.');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(confirmation).toHaveAttribute('type', 'text');
    await user.clear(confirmation);
    await user.type(confirmation, 'Testing!12345');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
    await user.clear(password);
    expect(screen.getByRole('list', { name: 'Password requirements' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    expect(requests.some(request => String(JSON.stringify(request.body)).includes('Testing!'))).toBe(false);
    expect(screen.queryByRole('button', { name: /back/i })).toBeNull();
  });
  it('saves the password before continuing, only after both fields match', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'development');
    try {
      const user = userEvent.setup();
      stubClaim();
      stubVetting(ANSWERED);
      handlers.push((url, init) => url.endsWith('/password') && init?.method === 'POST'
        ? { status: 200, body: { ok: true } } : undefined);
      renderAt(at('draft-password'));
      await user.type(await screen.findByLabelText('New Password'), 'Testing!12345');
      await user.type(screen.getByLabelText('One more time'), 'Testing!12345');
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      await screen.findByRole('heading', { name: /lets talk about your competitors/i });
      expect(requests.filter(request => request.body?.password)).toEqual([
        { url: `/api/draft/${TOKEN}/password`, method: 'POST', body: { password: 'Testing!12345' } },
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('positioning', () => {
  it('keeps saved answers visible when the browser has no account session, rather than redirecting', async () => {
    handlers.push((url) => url.includes('/vetting/submit')
      ? { status: 200, body: { ...vettingState(ANSWERED), submittedAt: '2026-11-07T12:00:00Z', signedIn: false } }
      : url.startsWith('/api/account/me') ? { status: 401, body: { error: 'unauthorized' } } : undefined);
    stubVetting(ANSWERED);
    renderAt(at('positioning'));
    await userEvent.type(await screen.findByLabelText(/who else is solving this/i), 'Spreadsheets, mostly.');
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(await screen.findByRole('link', { name: 'Sign in to continue' })).toHaveAttribute('href', `/signin?next=${encodeURIComponent(at('positioning'))}`);
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'positioning');
    expect(screen.getByRole('textbox')).toHaveValue('Spreadsheets, mostly.');
  });

  it.each(['confirm-problem', 'confirm-solution'])('redirects the retired %s URL to positioning', async (step) => {
    stubVetting(ANSWERED);
    renderAt(at('positioning').replace('/positioning', `/${step}`));
    await screen.findByLabelText(/who else is solving this/i);
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'positioning');
  });

  it('offers Back to password setup without a message badge', async () => {
    stubClaim();
    stubVetting(ANSWERED);
    renderAt(at('positioning'));
    await screen.findByLabelText(/who else is solving this/i);
    expect(screen.getByRole('button', { name: /back/i })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /pages you have answered/i })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(await screen.findByRole('heading', { name: /lose your progress/i })).toBeInTheDocument();
  });

  it('hard-stops an unauthorized direct middle-step URL before Founder content renders', async () => {
    handlers.push((url) =>
      /\/api\/draft\/[^/]+\/vetting$/.test(url)
        ? {
            status: 401,
            body: {
              error: 'link_unavailable',
              title: 'We cannot open this link',
              detail: '',
              next: '',
              support: '/support/link',
            },
          }
        : undefined,
    );
    renderAt(at('positioning'));

    expect(await screen.findByRole('heading', { name: /link seems to have broken/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/positioning/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /next|back/i })).toBeNull();
  });

  it('renders blank with no Proovd draft behind it (§9, §33.1.5)', async () => {
    stubVetting(ANSWERED);
    renderAt(at('positioning'));
    const box = await screen.findByLabelText(/who else is solving this/i);
    expect((box as HTMLTextAreaElement).value).toBe('');
    // The one field the product never drafts. There is no helper that offers
    // to generate, suggest or write the answer for the Founder.
    expect(document.body.textContent).not.toMatch(/we wrote this from our conversation/i);
    expect(document.body.textContent).not.toMatch(/generate|suggest|write .* for me/i);
  });

  it('does not ask Problem or Solution a second time', async () => {
    // The reference asks both twice. §9 has one of each, and a record collected
    // in two places is a record whose copies eventually disagree.
    stubVetting(ANSWERED);
    renderAt(at('positioning'));
    await screen.findByLabelText(/who else is solving this/i);
    expect(screen.queryByDisplayValue(ANSWERED.problem)).toBeNull();
    expect(screen.queryByDisplayValue(ANSWERED.solution)).toBeNull();
  });

  it('names a missing earlier answer and links back to the page that owns it', async () => {
    stubVetting({
      ...ANSWERED,
      completeness: { problem: false, solution: true, competition: false },
    });
    renderAt(at('positioning'));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('link', { name: /your problem/i })).toHaveAttribute(
      'href',
      `${at('problem')}?from=positioning`,
    );
  });

  it('submits, then goes straight to the first campaign-addressed page', async () => {
    // The old token-addressed match/claim result pair left this part of the
    // flow on 2026-08-20, so submission continues to Your visuals with the
    // campaign id the submit response carries. Match now comes after Details.
    const user = userEvent.setup();
    let accountCreated = false;
    handlers.push((url) => url.startsWith('/api/account/me') && !accountCreated
      ? { status: 401, body: { error: 'unauthorized' } }
      : undefined);
    expect(await readSession()).toEqual({ status: 'anonymous' });
    // Registered BEFORE `stubVetting`, whose matcher is `url.includes('/vetting')`
    // and would otherwise answer the submit with the unsubmitted state.
    handlers.push((url, init) => {
      if (url.includes('/vetting/submit') && init?.method === 'POST') {
        accountCreated = true;
        return {
            status: 200,
            body: { ...vettingState(ANSWERED), submittedAt: '2026-08-18T12:00:00.000Z' },
          };
      }
      return undefined;
    });
    stubVetting(ANSWERED);
    stubStage3();
    renderAt(at('positioning'));
    await user.type(
      await screen.findByLabelText(/who else is solving this/i),
      'Spreadsheets, mostly.',
    );
    await user.click(screen.getByRole('button', { name: /next/i }));
    await screen.findByRole('heading', { name: /we want to see your product/i });
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute('data-flow-page', 'visuals');
  });

  it('never answers Next with silence, and never with a step backwards', async () => {
    /*
      Two bugs, and this test is the second half of the correction.

      The first, reported 2026-08-20: `Next` was `disabled` while an earlier §9
      answer was empty, and `.ff-compet__next:disabled` renders identically to
      the live control — same brand fill, same opacity. The button looked
      exactly as pressable as it ever does and did nothing at all. That half
      stands: the control is enabled and it answers.

      The second, reported the same day and REWRITTEN here: the answer it gave
      was to navigate to the page owning the empty answer. Walking forward from
      there arrives back here — problem → solution → reach → campaign type →
      email → code → password → positioning — so Next went round for
      ever and `visuals` was never reached. The guard is still right; §9 submits
      all three together and `submitVetting` refuses a short set by name. What
      it owes is the reason, said here, beside the links that were always on
      this page. An empty answer no longer gets past the screen that owns it
      either, which is what stops anybody arriving here in this state at all.
    */
    const user = userEvent.setup();
    stubVetting({
      ...ANSWERED,
      problem: null,
      completeness: { problem: false, solution: true, competition: false },
    });
    renderAt(at('positioning'));

    const next = await screen.findByRole('button', { name: /next/i });
    expect(next).toBeDisabled();

    await user.type(screen.getByRole('textbox'), 'Spreadsheets, mostly.');
    expect(next).toBeEnabled();
    await user.click(next);

    // Still here, and the one message says what it blocks rather than only
    // what is missing — a second paragraph repeating it is what the first
    // correction shipped and a Founder reported.
    expect(document.querySelector('[data-flow-page]')).toHaveAttribute(
      'data-flow-page',
      'positioning',
    );
    const missing = screen.getByText(/one earlier answer is still empty/i);
    expect(missing).toHaveTextContent(/Next cannot go until it is filled in/i);
    expect(screen.queryAllByText(/is still empty/i)).toHaveLength(1);

    // And Next answers by putting the caret on the way out — a link that comes
    // back here rather than seven screens away, one of which mints a new code.
    const link = within(missing).getByRole('link', { name: /your problem/i });
    expect(link).toHaveAttribute('href', `${at('problem')}?from=positioning`);
    expect(link).toHaveFocus();
  });

  it('renders the dictation absence rather than a microphone that refuses', async () => {
    stubVetting({
      ...ANSWERED,
      transcription: {
        available: false,
        absentBecause: 'Dictation is not set up on this deployment.',
      },
    });
    renderAt(at('positioning'));
    expect(await screen.findByLabelText(/who else is solving this/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /say it instead/i })).toBeNull();
  });

  it('offers nothing that writes for you (§12, §30)', async () => {
    stubVetting({ ...ANSWERED, transcription: { available: true } });
    renderAt(at('positioning'));
    await screen.findByLabelText(/who else is solving this/i);
    expect(screen.getByRole('button', { name: /say it instead/i })).toBeInTheDocument();
    for (const word of [/suggest/i, /rewrite/i, /summari[sz]e/i, /generate/i, /improve/i]) {
      expect(screen.queryByRole('button', { name: word })).toBeNull();
    }
  });

  it('retries inside the recording row without replaying the microphone handoff', async () => {
    const user = userEvent.setup();
    const recognitions: MockRecognition[] = [];

    class MockRecognition {
      continuous = false;
      interimResults = false;
      lang = '';
      onresult: ((event: unknown) => void) | null = null;
      onerror = null;
      onend: (() => void) | null = null;
      onaudiostart: (() => void) | null = null;
      aborted = false;

      constructor() {
        recognitions.push(this);
      }

      start() {
        window.setTimeout(() => this.onaudiostart?.(), 0);
      }

      stop() {
        window.setTimeout(() => this.onend?.(), 0);
      }

      abort() {
        this.aborted = true;
        window.setTimeout(() => this.onend?.(), 0);
      }
    }

    vi.spyOn(window, 'matchMedia').mockImplementation((media) => ({ media, matches: false, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false, addEventListener() {}, removeEventListener() {} }) as MediaQueryList);
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('SpeechRecognition', MockRecognition);
    stubVetting({ ...ANSWERED, transcription: { available: true } });
    const { container } = renderAt(at('positioning'));

    await user.click(await screen.findByRole('button', { name: /say it instead/i }));
    const firstRow = await waitFor(() => {
      const row = container.querySelector('[data-rec-row]');
      expect(row).not.toBeNull();
      return row;
    });

    expect(firstRow?.closest('[data-rec="on"]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /next/i })).toBeNull();
    act(() => recognitions[0]?.onresult?.({ resultIndex: 0, results: [
      { isFinal: true, length: 1, 0: { transcript: 'My direct competitors are x, y, z. My indirect competitors are' } },
      { isFinal: false, length: 1, 0: { transcript: '1, 2, 3.' } },
    ] }));
    expect(container.querySelector('.ff-position__transcript span')).toHaveTextContent('1, 2, 3.');
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(container.querySelector('.ff-position__level')).toHaveTextContent('PAUSED');
    await user.click(screen.getByRole('button', { name: 'Resume' }));

    await user.click(container.querySelector('button.is-retry')!);

    await waitFor(() => expect(recognitions).toHaveLength(2));
    expect(recognitions[0]?.aborted).toBe(true);
    expect(container.querySelector('[data-rec-row]')).toBe(firstRow);
    expect(container.querySelector('[data-say-row]')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('button', { name: /say it instead/i })).toBeInTheDocument();
  });
});

describe('the flow is operable over Session C pages', () => {
  const PAGES = ['email', 'code', 'positioning'];

  function stubEverything() {
    stubClaim();
    stubCode();
    stubVetting(ANSWERED);
  }

  it('has no axe violations on any of them', async () => {
    for (const id of PAGES) {
      handlers = [];
      stubEverything();
      const view = renderAt(at(id));
      await screen.findByRole('heading', { level: 1 });
      expect(await axe(view.container), id).toHaveNoViolations();
      view.unmount();
    }
  }, 30_000);

  it('exposes exactly one level-1 heading per page (§33.11.2)', async () => {
    for (const id of PAGES) {
      handlers = [];
      stubEverything();
      const view = renderAt(at(id));
      await screen.findByRole('heading', { level: 1 });
      expect(screen.getAllByRole('heading', { level: 1 }), id).toHaveLength(1);
      view.unmount();
    }
  }, 30_000);

  it('names a destination on every nav control (§33.11.4)', async () => {
    for (const id of PAGES) {
      handlers = [];
      stubEverything();
      const view = renderAt(at(id));
      await screen.findByRole('heading', { level: 1 });
      for (const button of screen.getAllByRole('button')) {
        const label = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim().toLowerCase();
        expect(OBJECTLESS_CTA_LABELS as readonly string[], `${id}: ${label}`).not.toContain(label);
      }
      view.unmount();
    }
  }, 30_000);
});

/* ══════════════════════════════════════════════════════════════════════════
   SESSION D — the five §12 answers (10–14), and Last look (15)
   ══════════════════════════════════════════════════════════════════════════ */

const CAMPAIGN = 'camp-d1';

function workspaceState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    campaignId: CAMPAIGN,
    campaignStatus: 'account_claimed',
    listingPaid: false,
    items: [
      { item: 'visuals', complete: true, completedAt: '2026-08-18T10:00:00.000Z', decisionSource: 'objective_evidence', rejections: [], locked: false, invalidated: { at: null, explanation: null } },
      { item: 'branding', complete: false, completedAt: null, decisionSource: null, rejections: ['logo_missing'], locked: false, invalidated: { at: null, explanation: null } },
      { item: 'interview', complete: false, completedAt: null, decisionSource: null, rejections: ['booking_absent'], locked: false, invalidated: { at: null, explanation: null } },
      { item: 'story', complete: false, completedAt: null, decisionSource: null, rejections: ['not_approved'], locked: false, invalidated: { at: null, explanation: null } },
      { item: 'socials', complete: false, completedAt: null, decisionSource: null, rejections: ['no_profile'], locked: false, invalidated: { at: null, explanation: null } },
    ],
    fee: {
      baseCents: '3500',
      itemDiscountCents: '200',
      maxDiscountCents: '1000',
      minSubtotalCents: '2500',
      completedItems: 1,
      discountLines: [{ item: 'visuals', discountCents: '200' }],
      discountCents: '200',
      subtotalCents: '3300',
      // What the four remaining optional answers would still take off. Derived
      // on the server (§12 applies a cap AND a floor) and rendered by screen
      // 20's discount control.
      remainingDiscountCents: '800',
      calculatedAt: '2026-08-18T10:00:00.000Z',
      locked: false,
      separateStreamNote: 'The 5% is separate.',
    },
    highEffort: null,
    brand: { colors: null, typography: null, notes: null, approved: false, logos: [] },
    story: { text: null, approved: false },
    visuals: [],
    visualLinks: [],
    socials: [],
    interview: {
      bookable: false,
      missingSettings: ['interview_providers', 'interviewers'],
      providers: [],
      availability: null,
      embed: { available: false, eventTypeLink: null, reference: null },
      booking: null,
    },
    lastSavedAt: null,
    resumeStep: null,
    uploadsAvailable: false,
    transcription: { available: false, absentBecause: 'Dictation is not set up on this deployment.' },
    vetting: {
      problem: 'Benches are lit from the ceiling, so the board sits in a shadow.',
      solution: 'A clamp lamp with a magnetic arm that holds its position.',
      competition: 'Head torches, and putting up with it.',
      submittedAt: '2026-08-18T09:00:00.000Z',
    },
    ...overrides,
  };
}

/** Serves the one workspace read the six stage-3 pages share. */
function stubWorkspace(initial: Record<string, unknown> = {}) {
  let state = workspaceState(initial);
  handlers.push((url, init) => {
    const approval = url.match(/\/uploads\/([^/]+)\/approval$/);
    if (approval && init?.method === 'POST') {
      const assetId = decodeURIComponent(approval[1]!);
      const approved = JSON.parse(String(init.body))['approved'] as boolean;
      const updateAsset = (asset: Record<string, unknown>) =>
        asset['id'] === assetId ? { ...asset, approved } : asset;
      const brand = state['brand'] as Record<string, unknown>;
      state = {
        ...state,
        visuals: (state['visuals'] as Record<string, unknown>[]).map(updateAsset),
        brand: {
          ...brand,
          logos: (brand['logos'] as Record<string, unknown>[]).map(updateAsset),
        },
      };
      return { status: 200, body: { workspace: state } };
    }
    if (!url.includes('/workspace')) return undefined;
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
      // Only what the server DERIVES comes back. The text fields deliberately
      // are not echoed: §9's rule is that the caller's state is the only copy
      // of what was typed, and a suite that echoed them would never catch a
      // surface reading them back.
      if ('brandLogoUrl' in patch) state = { ...state, brand: { ...(state['brand'] as object), logoUrl: patch['brandLogoUrl'] } };
      if ('brandApproved' in patch) {
        state = { ...state, brand: { ...(state['brand'] as object), approved: patch['brandApproved'] } };
      }
      if ('storyApproved' in patch) {
        state = { ...state, story: { ...(state['story'] as object), approved: patch['storyApproved'] } };
      }
      return { status: 200, body: { workspace: state } };
    }
    return { status: 200, body: { workspace: state } };
  });
  return () => state;
}

/** The whole stage-3 sequence, for a walk that crosses pages. */
function stubStage3(initial: Record<string, unknown> = {}) {
  // The six stage-3 pages are behind `RequireRole` — that is the whole point of
  // the stage boundary — so a sweep of them needs an identity as well as data.
  handlers.push((url) =>
    url.startsWith('/api/account/me')
      ? { status: 200, body: { account: { role: 'founder', email: 'rowan@example.com', name: 'Rowan' } } }
      : undefined,
  );
  stubWorkspace(initial);
  handlers.push((url, init) => {
    if (!/\/details$/.test(url)) return undefined;
    const details = {
      name: 'Rowan',
      username: 'rowanbuilds',
      phone: '+1 555 0100',
      dateOfBirth: '1990-01-01',
    };
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
      return { status: 200, body: { details: { ...details, ...patch } } };
    }
    return { status: 200, body: { details } };
  });
  // The affiliates Admin set before the invite (2026-11-16): four community owners. "It's a match" counts these.
  handlers.push((url) =>
    /\/matches$/.test(url)
      ? {
          status: 200,
          body: {
            matches: Array.from({ length: 4 }, (_, index) => ({
              associationId: `assoc-${index + 1}`, handle: `@community${index + 1}`, photo: null, platform: 'community',
              audience: null, niche: null, bio: null, percent: 30, decision: null, affiliateDecision: null, state: 'waiting',
            })),
          },
        }
      : undefined,
  );
  // Session E: the two stage-4 pages read these. The handler here used to
  // match `/api/payouts`, which is not an address this product has — the real
  // bases are `/api/founder/payouts` and `/api/creator/payouts` — so it never
  // fired, and the sweeps below rendered a payout panel with nothing in it.
  stubPayouts({ state: 'complete', listingFeeEligible: true });
  stubListing();
}

describe('the five §12 answers (10–14)', () => {
  it('gives each one its own address and one question', async () => {
    for (const id of ['visuals', 'branding', 'interview', 'story', 'socials']) {
      handlers = [];
      stubStage3();
      const view = renderAt(at(id));
      await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
      view.unmount();
    }
  });

  it('renders the reference Back on Visuals without inventing a spent-token route', async () => {
    stubStage3();
    const view = renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: 'Back to the previous step' })).toBeInTheDocument();
    view.unmount();

    // And every later answer still steps back exactly one page.
    handlers = [];
    stubStage3();
    renderAt(at('branding'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: 'Back to Your visuals' })).toBeInTheDocument();
  });

  it('names the saving from the SETTING, never from a hardcoded $2', async () => {
    // The reference hardcodes FEE_PER=2. §6 makes it a setting, and Phase 06's
    // rule is that a hardcoded number is a bug even when it is right.
    stubStage3({ fee: { ...(workspaceState()['fee'] as object), itemDiscountCents: '350' } });
    renderAt(at('branding'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('optional: $3.50 discount')).toBeInTheDocument();
  });

  it('offers no control that lets the Founder mark an answer done', async () => {
    stubStage3();
    renderAt(at('branding'));
    await screen.findByRole('heading', { level: 1 });

    expect(screen.queryByRole('checkbox', { name: /mark (this )?complete/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /mark (this )?(as )?done/i })).toBeNull();
  });

  it('personalizes the logo page and saves and removes its own logo link', async () => {
    const user = userEvent.setup();
    stubStage3({ businessName: 'Datalink' });
    renderAt(at('branding'));
    await screen.findByRole('heading', { name: /Lets see Datalink/ });
    const add = screen.getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: /paste a link to your logo/i }), 'https://example.com/logo.svg');
    expect(add).toBeEnabled();
    await user.click(add);
    expect(await screen.findByRole('link', { name: 'https://example.com/logo.svg' })).toHaveAttribute('href', 'https://example.com/logo.svg');
    await user.click(screen.getByRole('button', { name: 'Remove logo link' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'https://example.com/logo.svg' })).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Back to Your visuals' })).toBeInTheDocument();
  });

  it('keeps an empty branding answer as an empty upload state', async () => {
    stubStage3();
    renderAt(at('branding'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: /upload logo/i })).toBeInTheDocument();
    expect(document.querySelector('.ff-brandlogo__list')).toBeNull();
  });

  it('keeps the reference upload copy visible when storage is unavailable', async () => {
    stubStage3();
    renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('Tap to add a file')).toBeInTheDocument();
    expect(screen.getByText('PNG, JPG, MP4')).toBeInTheDocument();
    expect(document.querySelector('#ff-vis-file')).toBeDisabled();
  });

  it('opens the native file chooser from Tap to add a file when uploads are available', async () => {
    const user = userEvent.setup();
    stubStage3({ uploadsAvailable: true });
    renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });

    const input = document.querySelector('#ff-vis-file') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    await user.click(screen.getByRole('button', { name: /tap to add a file/i }));

    expect(input).not.toBeDisabled();
    expect(click).toHaveBeenCalledOnce();
  });

  it.each(['stored', 'rejected', 'failed'] as const)('celebrates only a verified product upload: %s', async (result) => {
    const user = userEvent.setup();
    stubStage3({ uploadsAvailable: true });
    const animate = vi.fn();
    vi.spyOn(founderApi, 'fileChecksum').mockResolvedValue('a'.repeat(64));
    const original = new File(['image'], 'product.png', { type: 'image/png' });
    const compress = vi.spyOn(uploadCompression, 'uploadFileImage');
    vi.spyOn(founderApi, 'requestUpload').mockResolvedValue({ assetId: 'new-visual', url: 'https://storage.example/upload', requiredHeaders: {}, expiresAt: '2027-01-01' });
    const put = vi.spyOn(founderApi, 'putToStorage');
    if (result === 'failed') put.mockRejectedValue(new Error('Upload failed'));
    else put.mockResolvedValue(undefined);
    const verify = vi.spyOn(founderApi, 'verifyUpload').mockResolvedValue({ workspace: workspaceState({ uploadsAvailable: true, visuals: [{ id: 'new-visual', filename: 'product.png', contentType: 'image/png', state: result === 'stored' ? 'stored' : 'rejected', rejection: null, approved: false, width: 800, height: 800, byteSize: '1000' }] }) as unknown as founderApi.WorkspaceState });
    vi.spyOn(founderApi, 'removeAsset').mockResolvedValue({ workspace: workspaceState() as unknown as founderApi.WorkspaceState });
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });
    (document.querySelector('.ff-product__pill') as HTMLElement).animate = animate;
    await user.upload(screen.getByLabelText('Choose product files'), original);
    if (result === 'failed') {
      await screen.findByRole('alert');
      expect(verify).not.toHaveBeenCalled();
    } else {
      await screen.findByText(result === 'stored' ? /received and saved\./ : /checked. See the file status/);
      expect(verify).toHaveBeenCalledOnce();
    }
    expect(animate).toHaveBeenCalledTimes(result === 'stored' ? 1 : 0);
    expect(put).toHaveBeenCalledWith(expect.objectContaining({assetId:'new-visual'}), original);
    expect(compress).not.toHaveBeenCalled();
  });

  it.each([false, true])('keeps the actual saving highlighted after approval (reduced motion: %s)', async (reducedMotion) => {
    const user = userEvent.setup();
    const visual = { id: 'discount-visual', filename: 'product.png', contentType: 'image/png', state: 'stored', rejection: null, approved: false, width: 800, height: 800, byteSize: '1000' };
    const originalFee = workspaceState().fee as founderApi.FeeState;
    const awaitingApproval = { visuals: [visual], fee: { ...originalFee, discountLines: [] } };
    stubStage3(awaitingApproval);
    const animate = vi.fn();
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reducedMotion } as MediaQueryList);
    vi.spyOn(founderApi, 'setAssetApproval').mockResolvedValue({ workspace: workspaceState({ visuals: [{ ...visual, approved: true }], fee: { ...originalFee, discountLines: [{ item: 'visuals', discountCents: '275' }] } }) as unknown as founderApi.WorkspaceState });
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
    const view = renderAt(at('visuals'));
    await screen.findByText('$2 saved');
    expect(document.querySelector('.ff-product__pill')).toHaveAttribute('data-discount', 'ready');
    const badge = document.querySelector('.ff-product__pill') as HTMLElement;
    badge.animate = animate;
    await user.click(screen.getByRole('button', { name: 'View' }));
    await user.click(screen.getByRole('checkbox', { name: /approved for use on my campaign/i }));
    await waitFor(() => expect(badge).toHaveTextContent('$2.75 saved'));
    expect(badge).toHaveTextContent('$2.75');
    expect(badge).toHaveAttribute('data-discount', 'earned');
    expect(animate).toHaveBeenCalledTimes(reducedMotion ? 0 : 1);
    view.unmount();
  });

  it('saves a product link and renders the server copy', async () => {
    const user = userEvent.setup();
    stubStage3({ visualLinks: [] });
    handlers.push((url, init) => {
      if (!url.endsWith('/visual-links') || init?.method !== 'POST') return undefined;
      return {
        status: 200,
        body: {
          workspace: workspaceState({
            visualLinks: [{ id: 'visual-link-1', url: 'https://example.com/demo' }],
          }),
        },
      };
    });
    renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });

    await user.type(screen.getByRole('textbox', { name: /paste a link to your product/i }), 'example.com/demo');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    const saved = await screen.findByRole('link', { name: 'https://example.com/demo' });
    expect(saved).toHaveAttribute('href', 'https://example.com/demo');
    expect(
      requests.some(
        (request) =>
          request.method === 'POST' &&
          request.url.endsWith('/visual-links') &&
          request.body?.['url'] === 'example.com/demo',
      ),
    ).toBe(true);
  });

  it('uses the reference ordinal label for an added logo instead of its filename', async () => {
    stubStage3({
      brand: {
        colors: null,
        typography: null,
        notes: null,
        approved: false,
        logos: [
          {
            id: 'logo-1',
            filename: 'founder-final-logo-v7.png',
            contentType: 'image/png',
            state: 'stored',
            rejection: null,
            approved: true,
            width: 1200,
            height: 1200,
            byteSize: '48120',
          },
        ],
      },
    });
    // A unique address avoids the workspace read-through cache populated by
    // earlier Branding renders in this suite.
    renderAt(founderFlowPath('branding', 'camp-logo-row'));
    await screen.findByRole('heading', { level: 1 });

    expect(screen.getByText('Logo 1 received and saved')).toBeInTheDocument();
    expect(screen.queryByText('founder-final-logo-v7.png')).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Logo 1 received and saved' }).querySelector('svg.ff-remove-x')).not.toBeNull();
  });

  it('keeps Socials to the reference input and Add controls only', async () => {
    stubStage3({
      socials: [
        {
          id: 'social-1',
          url: 'https://instagram.com/proovd',
          platform: 'instagram.com',
          handle: 'proovd',
          accessible: false,
          rejection: 'unreachable',
          controlsConfirmed: false,
          checkedAt: '2026-08-18T10:00:00.000Z',
        },
        {
          id:'website-1', url:'https://proovd.example', platform:'proovd.example',
          handle:null, accessible:true, rejection:null, controlsConfirmed:true, checkedAt:null,
        },
      ],
    });
    renderAt(founderFlowPath('socials', 'camp-social-reference'));
    await screen.findByRole('heading', { level: 1 });

    expect(screen.getByRole('button', { name:'Edit Instagram link' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name:'Edit Website link' })).toHaveTextContent('proovd.example');
    expect(screen.getAllByRole('button', { name:/^Add (X|TikTok) link$/ })).toHaveLength(2);
    expect(screen.queryByText('I control this profile')).toBeNull();
    expect(screen.queryByText('Check it again')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(screen.queryByText('That is not a web address we can open.')).toBeNull();
  });

  it('expands a social card, saves it before celebrating, and restores its neighbor', async () => {
    stubStage3();
    let finish = () => {};
    const pending = new Promise<void>(resolve => { finish = resolve; });
    handlers.unshift(async (url, init) => {
      if (!url.endsWith('/socials') || init?.method !== 'POST') return undefined;
      await pending;
      return { status:200, body:{ workspace:workspaceState({ socials:[{ id:'ig-new', url:'https://instagram.com/seif', platform:'instagram.com', handle:'seif', accessible:true, rejection:null, controlsConfirmed:true, checkedAt:null }] }) } };
    });
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches:false } as MediaQueryList);
    renderAt(at('socials'));
    await screen.findByRole('heading', { name:'Links to your socials?' });
    const animate = vi.fn();
    (document.querySelector('.ff-socials__pill') as HTMLElement).animate = animate;
    await userEvent.click(screen.getByRole('button', { name:'Add Instagram link' }));
    expect(screen.queryByRole('button', { name:'Add X link' })).toBeNull();
    expect(screen.getByRole('button', { name:'Add TikTok link' })).toBeVisible();
    await userEvent.type(screen.getByRole('textbox', { name:'Instagram link' }), 'https://instagram.com/seif');
    await userEvent.click(screen.getByRole('button', { name:'Add' }));
    expect(animate).not.toHaveBeenCalled();
    expect(requests.find(request => request.url.endsWith('/socials') && request.method === 'POST')?.body?.['url']).toBe('https://instagram.com/seif');
    finish();
    await screen.findByRole('button', { name:'Edit Instagram link' });
    expect(screen.getByText('@seif')).toBeVisible();
    expect(screen.getByRole('button', { name:'Add X link' })).toBeVisible();
    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('button', { name:'Edit Instagram link' }));
    await userEvent.clear(screen.getByRole('textbox', { name:'Instagram link' }));
    await userEvent.click(screen.getByRole('button', { name:'Cancel Instagram edit' }));
    expect(screen.getByText('@seif')).toBeVisible();
    expect(requests.some(request => request.method === 'DELETE')).toBe(false);
  });

  it('keeps a failed social link editable without celebrating', async () => {
    stubStage3();
    handlers.unshift((url, init) => url.endsWith('/socials') && init?.method === 'POST' ? { status:422, body:{ error:'invalid_social', title:'Invalid link' } } : undefined);
    renderAt(at('socials'));
    await userEvent.click(await screen.findByRole('button', { name:'Add Website link' }));
    await userEvent.type(screen.getByRole('textbox', { name:'Website link' }), 'example.com');
    await userEvent.click(screen.getByRole('button', { name:'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not save that link.');
    expect(screen.getByRole('textbox', { name:'Website link' })).toHaveValue('example.com');
    expect(document.querySelector('.ff-socials__discount')).toBeVisible();
    expect(document.querySelector('.ff-socials__pill')).toHaveAttribute('data-discount','optional');
  });

  it('keeps the interview picker visible without inventing an unavailable embed', async () => {
    stubStage3();
    renderAt(at('interview'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('heading', { name: /book your founder interview/i })).toBeInTheDocument();
    expect(document.querySelector('.ff-interview__embed')).toBeNull();
    const picker = screen.getByRole('combobox', { name:'Interview timezone' });
    expect(within(picker).getAllByRole('group').map(group => group.getAttribute('label'))).toEqual(['United States','Canada']);
    expect(within(picker).getByRole('option', { name:/^Newfoundland St\. John's \(UTC-[23]:30\)$/ })).toHaveValue('America/St_Johns');
    expect(picker).not.toHaveTextContent(/\bEST\b/);
  });

  it.each([
    { platform:true, day:false, time:false, missing:'a day and a time' },
    { platform:false, day:true, time:false, missing:'a meeting platform and a time' },
    { platform:false, day:false, time:true, missing:'a meeting platform and a day' },
    { platform:true, day:true, time:false, missing:'a time' },
    { platform:true, day:false, time:true, missing:'a day' },
    { platform:false, day:true, time:true, missing:'a meeting platform' },
  ])('blocks a partial interview selection missing $missing', async ({ platform, day, time, missing }) => {
    stubStage3();
    renderAt(at('interview'));
    await screen.findByRole('heading', { name:/book your founder interview/i });
    if (platform) await userEvent.click(screen.getByRole('button', { name:'Google Meet' }));
    for (const [label, selected] of [['Pick a date', day], ['Pick a time', time]] as const) {
      const wheel = screen.getByRole('listbox', { name:label });
      vi.spyOn(wheel.firstElementChild!, 'getBoundingClientRect').mockReturnValue({ height:58 } as DOMRect);
      if (selected) fireEvent.scroll(wheel, { target:{ scrollTop:58 } });
    }
    await userEvent.click(screen.getByRole('button', { name:'Next - your story' }));
    expect(screen.getByText(`Choose ${missing} before continuing.`)).toBeVisible();
    expect(screen.getByRole('heading', { name:/book your founder interview/i })).toBeInTheDocument();
    expect(requests.some(request => request.method === 'POST')).toBe(false);
  });

  it('skips the interview without booking when all three choices are empty', async () => {
    stubStage3();
    renderAt(at('interview'));
    await screen.findByRole('heading', { name:/book your founder interview/i });
    await userEvent.click(screen.getByRole('button', { name:'Next - your story' }));
    await screen.findByRole('heading', { name:'We want to know your Story' });
    expect(requests.some(request => request.method === 'POST')).toBe(false);
  });

  it('allows clearing an unfinished interview selection and then skipping', async () => {
    stubStage3();
    renderAt(at('interview'));
    const platform = await screen.findByRole('button', { name:'Google Meet' });
    await userEvent.click(platform);
    const time = screen.getByRole('listbox', { name:'Pick a time' });
    vi.spyOn(time.firstElementChild!, 'getBoundingClientRect').mockReturnValue({ height:58 } as DOMRect);
    fireEvent.scroll(time, { target:{ scrollTop:58 } });
    await userEvent.click(screen.getByRole('button', { name:'Next - your story' }));
    expect(screen.getByText('Choose a day before continuing.')).toBeVisible();
    await userEvent.click(platform);
    expect(platform).toHaveAttribute('aria-pressed', 'false');
    fireEvent.scroll(time, { target:{ scrollTop:0 } });
    await userEvent.click(screen.getByRole('button', { name:'Next - your story' }));
    await screen.findByRole('heading', { name:'We want to know your Story' });
    expect(requests.some(request => request.method === 'POST')).toBe(false);
  });

  it('selects interview dates and times by scrolling, and saves only on Next', async () => {
    const user = userEvent.setup();
    stubStage3();
    handlers.push((url, init) => {
      if (!url.endsWith('/interview') || init?.method !== 'POST') return undefined;
      return { status: 200, body: { workspace: workspaceState() } };
    });
    renderAt(at('interview'));
    await screen.findByRole('heading', { level: 1 });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Interview timezone' }), 'America/New_York');
    await user.click(screen.getByRole('button', { name: 'Google Meet' }));
    const dates = screen.getByRole('listbox', { name: 'Pick a date' });
    const times = screen.getByRole('listbox', { name: 'Pick a time' });
    for (const wheel of [dates, times]) {
      vi.spyOn(wheel.firstElementChild!, 'getBoundingClientRect').mockReturnValue({ height:58 } as DOMRect);
    }
    const scrollTo = vi.fn();
    dates.scrollTo = scrollTo;
    const clock = vi.spyOn(performance, 'now');
    clock.mockReturnValue(0);
    fireEvent.wheel(dates, { deltaY:5000 });
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top:58 }));
    clock.mockReturnValue(100);
    fireEvent.wheel(dates, { deltaY:5000 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(300);
    fireEvent.wheel(dates, { deltaY:5000 });
    expect(scrollTo).toHaveBeenCalledTimes(2);
    clock.mockRestore();
    fireEvent.scroll(dates, { target:{ scrollTop:14 * 58 } });
    expect(within(dates).getAllByRole('option').at(-1)).toHaveAttribute('aria-selected', 'true');
    fireEvent.scroll(times, { target:{ scrollTop:12 * 58 } });
    expect(within(times).getByRole('option', { name:'7:00 PM' })).toHaveAttribute('aria-selected', 'true');
    // Moving backwards must keep all options in order and update the slot.
    fireEvent.scroll(times, { target:{ scrollTop:4 * 58 } });
    expect(within(times).getByRole('option', { name:'11:00 AM' })).toHaveAttribute('aria-selected', 'true');
    expect(within(times).getAllByRole('option')).toHaveLength(12);
    expect(within(times).getAllByRole('option')[0]).toHaveTextContent('8:00 AM');
    expect(requests.some((request) => request.method === 'POST' && request.url.endsWith('/interview'))).toBe(false);
    await user.click(screen.getByRole('button', { name:'Next - your story' }));
    await waitFor(() => expect(requests.some((request) => request.method === 'POST' && request.url.endsWith('/interview'))).toBe(true));
    const body = requests.find((request) => request.method === 'POST' && request.url.endsWith('/interview'))!.body!;
    expect(body['meetingProvider']).toBe('google_meet');
    expect(body['timezone']).toBe('America/New_York');
    expect(new Intl.DateTimeFormat('en-GB', { timeZone:'America/New_York', hour:'2-digit', hourCycle:'h23' }).format(new Date(body['scheduledAt'] as string))).toBe('11');
  });

  it.each(['selected', 'confirmed'])('keeps a %s interview scrollable and reschedules on Next', async (status) => {
    stubStage3({ interview: {
      ...(workspaceState()['interview'] as object),
      booking:{ id:'booking-edit', status, scheduledAt:'2030-03-12T15:00:00.000Z', timezone:'UTC', provider:'google_meet', link:null, interviewer:null },
    } });
    handlers.unshift((url, init) => url.endsWith('/interview/booking-edit/reschedule') && init?.method === 'POST'
      ? { status:200, body:{ workspace:workspaceState() } } : undefined);
    renderAt(at('interview'));
    const times = await screen.findByRole('listbox', { name:'Pick a time' });
    expect(times).toHaveAttribute('aria-disabled', 'false');
    vi.spyOn(times.firstElementChild!, 'getBoundingClientRect').mockReturnValue({ height:58 } as DOMRect);
    expect(screen.getByRole('combobox', { name:'Interview timezone' })).toHaveValue('America/New_York');
    fireEvent.scroll(times, { target:{ scrollTop:9 * 58 } });
    expect(within(times).getByRole('option', { name:'4:00 PM' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('New time selected. Press Next to save.')).toBeVisible();
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name:'Next - your story' }));
    await waitFor(() => expect(requests.some((request) => request.url.endsWith('/interview/booking-edit/reschedule') && request.body?.['scheduledAt'] === '2030-03-12T20:00:00.000Z')).toBe(true));
    expect(requests.some((request) => request.method === 'POST' && request.url.endsWith('/interview'))).toBe(false);
  });

  it('shows a saved interview in Newfoundland time without rescheduling', async () => {
    stubStage3({ interview: {
      ...(workspaceState()['interview'] as object),
      booking:{ id:'booking-zone', status:'confirmed', scheduledAt:'2030-03-12T15:00:00.000Z', timezone:'America/New_York', provider:'zoom', link:null, interviewer:null },
    } });
    renderAt(at('interview'));
    await userEvent.selectOptions(await screen.findByRole('combobox', { name:'Interview timezone' }), 'America/St_Johns');
    expect(screen.getByRole('option', { name:'12:30 PM' })).toHaveAttribute('aria-selected','true');
    expect(screen.getByText('Your interview is confirmed.')).toBeVisible();
    expect(requests.some(request => request.method === 'POST')).toBe(false);
  });

  it('leaves an unchanged saved interview alone on Next', async () => {
    stubStage3({ interview: {
      ...(workspaceState()['interview'] as object),
      booking:{ id:'booking-unchanged', status:'selected', scheduledAt:'2030-03-12T15:30:00.000Z', timezone:'UTC', provider:'zoom', link:null, interviewer:null },
    } });
    renderAt(at('interview'));
    await screen.findByRole('listbox', { name:'Pick a time' });
    await userEvent.click(screen.getByRole('button', { name:'Next - your story' }));
    await screen.findByRole('heading', { name:'We want to know your Story' });
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
  });

  it('does not render a saved-interview banner or cancel control', async () => {
    stubStage3({
      interview: {
        ...(workspaceState()['interview'] as object),
        booking: {
          id: 'booking-1',
          status: 'selected',
          scheduledAt: '2030-03-12T15:30:00.000Z',
          timezone: 'Africa/Cairo',
          provider: 'zoom',
          link: null,
          interviewer: null,
        },
      },
    });
    renderAt(at('interview'));
    await screen.findByRole('heading', { level: 1 });

    expect(screen.queryByText(/your platform and time are saved/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /cancel this interview/i })).toBeNull();
  });

  it('offers factual help, never generated brand work (§12, §30)', async () => {
    // DELIBERATELY MOVED (2026-08-20): it ran on `visuals`, whose rebuild to the
    // supplied reference leaves no helper block — the reference's composition is
    // the zone, the link row and one Next. The rule is about the helper
    // resources rather than about that page, so it runs on `branding`, which
    // still renders them.
    const user = userEvent.setup();
    stubStage3();
    renderAt(at('branding'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getAllByRole('button', { name: 'Help' })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Branding');
    expect(dialog).toHaveTextContent(/product name and logo/i);
    expect(screen.queryByRole('button', { name: /generate/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /write (it|this) for me/i })).toBeNull();
  });

  it('keeps Story editable when dictation is unavailable, without a dead microphone', async () => {
    stubStage3();
    renderAt(at('story'));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /say it instead/i })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Your story' })).toBeInTheDocument();
    // The one thing dictation would do, and nothing beside it (§12, §30).
    expect(screen.queryByRole('button', { name: /summari[sz]e|rewrite|suggest/i })).toBeNull();
  });

  it('edits Story in the phone Notes view and keeps the saved text after Done', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('max-width: 600px'), media: query,
      addEventListener: () => {}, removeEventListener: () => {},
      onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    stubStage3();
    renderAt(at('story'));
    const preview = await screen.findByRole('textbox', { name:'Your story' });
    expect(preview).toHaveAttribute('readonly');
    fireEvent.pointerDown(preview);
    const editor = within(screen.getByRole('dialog', { name:'Edit: Your story' }));
    const input = editor.getByRole('textbox', { name:'Your story' }) as HTMLTextAreaElement;
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('placeholder', 'So it all started when...');
    expect(input.selectionStart).toBe(input.value.length);
    expect(editor.getByRole('button', { name:'Start dictation' })).toBeEnabled();
    fireEvent.change(input, { target:{ value:'Our story from the phone editor.' } });
    await waitFor(() => expect(requests.some(request => request.method === 'PATCH' && request.body?.['storyText'] === 'Our story from the phone editor.')).toBe(true));
    fireEvent.click(editor.getByRole('button', { name:'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(preview).toHaveValue('Our story from the phone editor.');
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('starts Story mic preview in one tap and supports pause, retry and Done on phones', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('max-width: 600px'), media: query,
      addEventListener: () => {}, removeEventListener: () => {},
      onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    stubStage3();
    renderAt(at('story'));
    fireEvent.click(await screen.findByRole('button', { name:'Say it instead' }));
    const editor = within(screen.getByRole('dialog', { name:'Edit: Your story' }));
    fireEvent.click(await editor.findByRole('button', { name:'Pause' }));
    expect(editor.getByRole('button', { name:'Resume' })).toBeEnabled();
    fireEvent.click(editor.getByRole('button', { name:'Resume' }));
    fireEvent.click(editor.getByRole('button', { name:'Retry' }));
    expect(editor.getByRole('button', { name:'Pause' })).toBeEnabled();
    expect(editor.getByRole('textbox')).not.toHaveFocus();
    fireEvent.click(editor.getByRole('button', { name:'Finish dictation' }));
    expect(editor.getByRole('button', { name:'Start dictation' })).toBeEnabled();
    fireEvent.click(editor.getByRole('button', { name:'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name:'Say it instead' })).toBeEnabled();
    expect(requests.some(request => request.url.includes('transcribe'))).toBe(false);
  });

  it('saves a written Story without requiring a second approval control', async () => {
    const user = userEvent.setup();
    stubStage3();
    renderAt(at('story'));

    const story = await screen.findByRole('textbox', { name: 'Your story' });
    await user.type(story, 'Built from a real customer problem.');
    expect(
      screen.queryByRole('checkbox', { name: /approve this story for my public campaign page/i }),
    ).toBeNull();

    await waitFor(() =>
      expect(
        requests.some(
          (request) =>
            request.method === 'PATCH' &&
            request.body?.['storyText'] === 'Built from a real customer problem.',
        ),
      ).toBe(true),
    );
  });

  it('celebrates a Story only after the first successful save', async () => {
    stubStage3();
    let finish = () => {};
    const saved = new Promise<void>((resolve) => { finish = resolve; });
    handlers.unshift(async (url, init) => {
      if (url.endsWith('/workspace') && init?.method === 'PATCH') {
        await saved;
        return { status:200, body:{ workspace:workspaceState() } };
      }
      return undefined;
    });
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches:false } as MediaQueryList);
    renderAt(at('story'));
    const story = await screen.findByRole('textbox', { name:'Your story' });
    expect(story).toHaveAttribute('placeholder', 'So it all started when...');
    const badge = document.querySelector('.ff-story-v2__pill') as HTMLElement;
    const animate = vi.fn();
    badge.animate = animate;
    expect(badge.parentElement).not.toBeVisible();
    fireEvent.change(story, { target:{ value:'We started by solving our own problem.' } });
    await waitFor(() => expect(requests.some((request) => request.method === 'PATCH')).toBe(true));
    expect(animate).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(badge.parentElement).toBeVisible();
    expect(screen.queryByText('$2 saved')).not.toBeInTheDocument();
    fireEvent.change(story, { target:{ value:'We started by solving our own problem. Then others asked for it.' } });
    await waitFor(() => expect(requests.filter((request) => request.method === 'PATCH')).toHaveLength(2));
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('keeps the visual approval and removes the branding-upload approval control', async () => {
    const user = userEvent.setup();
    const visual = {
      id: 'visual-without-approval',
      filename: 'campaign.jpg',
      contentType: 'image/png',
      state: 'stored',
      rejection: null,
      approved: true,
      width: 1200,
      height: 1200,
      byteSize: '48120',
    };
    const logo = { ...visual, id: 'logo-without-approval', filename: 'logo.png' };
    stubStage3({
      visuals: [visual],
      brand: {
        colors: '#41ED98 — primary',
        typography: 'Bold headings and a clean sans-serif body',
        notes: null,
        approved: false,
        logos: [logo],
      },
    });

    const visuals = renderAt(at('visuals'));
    await screen.findByRole('button', { name: 'View' });
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    await user.click(screen.getByRole('button', { name: 'View' }));
    const visualApproval = screen.getByRole('checkbox', {
      name: /approved for use on my campaign/i,
    });
    expect(visualApproval).toBeChecked();
    await user.click(visualApproval);
    expect(
      requests.some(
        (request) =>
          request.url.includes('/uploads/visual-without-approval/approval') &&
          request.body?.['approved'] === false,
      ),
    ).toBe(true);
    visuals.unmount();

    renderAt(at('branding'));
    await screen.findByText('Logo 1 received and saved');
    expect(
      screen.queryByRole('checkbox', { name: 'Approved' }),
    ).not.toBeInTheDocument();
  });

  it('keeps typography and brand-direction approval controls off the brand colour screen', async () => {
    stubStage3({
      brand: {
        colors: '#41ED98 — primary',
        typography: null,
        notes: null,
        approved: false,
        logos: [],
      },
    });
    renderAt(at('color'));

    await screen.findByRole('heading', { name: /show us your colors/i });
    expect(screen.queryByRole('textbox', { name: 'Typography or style' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', {
        name: /approve this brand direction for my campaign/i,
      }),
    ).not.toBeInTheDocument();
  });

  it('saves a color before celebrating, prevents duplicates, and removes it', async () => {
    stubStage3();
    let finish = () => {};
    const saved = new Promise<void>((resolve) => { finish = resolve; });
    handlers.unshift(async (url, init) => {
      if (url.endsWith('/workspace') && init?.method === 'PATCH') {
        await saved;
        return { status: 200, body: { workspace: workspaceState() } };
      }
      return undefined;
    });
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    renderAt(at('color'));
    await screen.findByRole('heading', { name: 'Show us your colors!' });
    const animate = vi.fn();
    (document.querySelector('.ff-colors__pill') as HTMLElement).animate = animate;
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('button', { name: 'Remove #FFE2A3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove #FFE2A3' }).parentElement).toHaveAttribute('data-palette-slot', '1');
    expect(screen.getByRole('button', { name: 'Add' }).parentElement).toHaveAttribute('data-palette-slot', '2');
    expect(animate).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(animate).toHaveBeenCalledTimes(1));
    expect(requests.some((request) => request.body?.['brandColors'] === '#FFE2A3 - ')).toBe(true);
    expect(screen.queryByText('$2 saved')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('This color is already in your palette.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove #FFE2A3' }));
    await waitFor(() => expect(requests.some((request) => request.body?.['brandColors'] === '')).toBe(true));
  });

  // 2026-12-01, the owner: "if the user moves the color around add the first color for them".
  it('adds the first color by itself once the picker stops moving, and only the first', async () => {
    stubStage3();
    renderAt(at('color'));
    await screen.findByRole('heading', { name: 'Show us your colors!' });
    const plane = screen.getByRole('group', { name: /Pick a shade/ });
    fireEvent.keyDown(plane, { key: 'ArrowLeft' });
    expect(screen.queryByRole('button', { name: /^Remove #/ })).toBeNull();
    expect(await screen.findByRole('button', { name: /^Remove #/ }, { timeout: 2500 })).toBeInTheDocument();
    await waitFor(() => expect(requests.some((request) => typeof request.body?.['brandColors'] === 'string' && request.body['brandColors'].startsWith('#'))).toBe(true));
    fireEvent.keyDown(plane, { key: 'ArrowLeft' });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(1);
  });

  it('saves gradient stops and opacity together and restores them as one palette entry', async () => {
    stubStage3();
    const view = renderAt(at('color'));
    await screen.findByRole('heading', { name: 'Show us your colors!' });
    await userEvent.click(screen.getByRole('tab', { name: 'Gradient' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Gradient angle' }), { target: { value: '135' } });
    expect(screen.getByText('135°')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit gradient stop 2' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Colour code' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Colour code' }), '013F17');
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Color opacity' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Color opacity' }), '50');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    const gradient = 'linear-gradient(135deg, #FFE2A3, #013F1780)';
    await waitFor(() => expect(requests.some((request) => request.body?.['brandColors'] === `${gradient} - `)).toBe(true));
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(1);
    view.unmount();
    clearFounderWorkspaceCache();
    handlers.unshift((url) => url.endsWith('/workspace') ? { status: 200, body: { workspace: workspaceState({ brand: { colors: `${gradient} - `, typography: null, notes: null, approved: false, logos: [] } }) } } : undefined);
    renderAt(at('color'));
    expect(await screen.findByRole('button', { name: `Remove ${gradient.toUpperCase()}` })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(1);
  });

  it('keeps a failed color save visible without celebrating and rejects invalid codes', async () => {
    stubStage3();
    handlers.unshift((url, init) => url.endsWith('/workspace') && init?.method === 'PATCH' ? { status: 422, body: { title: 'Could not save this color', whatHappened: 'Please try again.' } } : undefined);
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    renderAt(at('color'));
    await screen.findByRole('heading', { name: 'Show us your colors!' });
    const animate = vi.fn();
    (document.querySelector('.ff-colors__pill') as HTMLElement).animate = animate;
    await userEvent.clear(screen.getByRole('textbox', { name: 'Colour code' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Colour code' }), 'nope');
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Colour code' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Colour code' }), '41ED98');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('button', { name: 'Retry save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove #41ED98' })).toBeInTheDocument();
    expect(animate).not.toHaveBeenCalled();
  });

  it('walks the sequence forward and back, naming each destination', async () => {
    // DELIBERATELY CHANGED (2026-08-20): `visuals` was rebuilt to the supplied
    // reference, whose forward control is its own word — `Next` — so the
    // objectless-CTA rule is answered there the way every other rebuilt screen
    // in this flow answers it, by the reference's copy being the specification.
    // The half this test exists for is unchanged and is still asserted: the
    // page it lands on names where its own Back goes.
    const user = userEvent.setup();
    stubStage3();
    renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });

    // Its visible word is the reference's `Next`; the accessible name adds the
    // destination, which is the half §33.11.4 is actually about.
    await user.click(screen.getByRole('button', { name: 'Next — your brand' }));
    await screen.findByRole('heading', { name: /lets see .*logo/i });

    await user.click(screen.getByRole('button', { name: 'Back to Your visuals' }));
    await screen.findByRole('heading', { name: /we want to see your product/i });
  });

  it('continues from Socials to the profile picture, then to Your details', async () => {
    const user = userEvent.setup();
    stubStage3();
    renderAt(at('socials'));
    await screen.findByRole('heading', { level: 1 });
    await user.click(screen.getByRole('button', { name: 'Continue to Your profile picture' }));
    await screen.findByRole('heading', { name: 'Pick your profile picture' });
    // It opens on the upload, so Confirm waits for a photo or an avatar.
    expect(screen.getByRole('button', { name: 'Confirm profile picture' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Avatar 1' }));
    await user.click(screen.getByRole('button', { name: 'Confirm profile picture' }));
    await screen.findByLabelText('Username:');
  });
});

describe('Details replaces the review screen', () => {
  it('renders the details form at the existing review address', async () => {
    stubStage3();
    renderAt(at('last-look'));
    expect(await screen.findByLabelText('Username:')).toHaveValue('rowanbuilds');
    expect(screen.queryByRole('heading', { name: /last look/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Match me with creators' })).toBeInTheDocument();
  });

  it('returns to the profile picture without looping back to itself', async () => {
    stubStage3();
    renderAt(at('last-look'));
    await userEvent.click(await screen.findByRole('button', { name: 'Back to Your profile picture' }));
    await screen.findByRole('heading', { name: 'Pick your profile picture' });
  });
});

describe('the help drawer on campaign-addressed pages', () => {
  it('shows only factual guidance for that page', async () => {
    const user = userEvent.setup();
    stubStage3();
    renderAt(at('visuals'));
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getAllByRole('button', { name: 'Help' })[0]!);
    const drawer = await screen.findByRole('dialog');

    expect(drawer).toHaveTextContent('Campaign visuals');
    expect(drawer).toHaveTextContent('Add visuals you have the right to publish.');
    expect(drawer).toHaveTextContent('Contact Proovd support');
    expect(drawer.textContent).not.toMatch(/\.pdf|handbook|worked example/i);
    expect(drawer).not.toHaveTextContent('Your positioning');
  });
});

describe('§33.11 the flow is operable over Session D pages', () => {
  const PAGES = ['visuals', 'branding', 'interview', 'story', 'socials', 'last-look'];

  function stubAll() {
    stubClaim();
    stubStage3();
  }

  it('has no axe violations on any of them', async () => {
    for (const id of PAGES) {
      handlers = [];
      stubAll();
      const view = renderAt(at(id));
      await screen.findByRole('heading', { level: 1 });
      expect((await axe(view.container)).violations, id).toEqual([]);
      view.unmount();
    }
  }, 30_000);

  it('exposes exactly one level-1 heading per page (§33.11.2)', async () => {
    for (const id of PAGES) {
      handlers = [];
      stubAll();
      const view = renderAt(at(id));
      await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 }), id).toHaveLength(1));
      view.unmount();
    }
  }, 30_000);

  it('names a destination on every nav control (§33.11.4)', async () => {
    for (const id of PAGES) {
      handlers = [];
      stubAll();
      const view = renderAt(at(id));
      await screen.findByRole('heading', { level: 1 });
      for (const control of screen.getAllByRole('button')) {
        const name = (control.getAttribute('aria-label') ?? control.textContent ?? '').trim().toLowerCase();
        expect(OBJECTLESS_CTA_LABELS as readonly string[], `${id}: ${name}`).not.toContain(name);
      }
      view.unmount();
    }
  }, 30_000);
});

/**
 * Every read the flow makes, across all three auth regimes.
 *
 * The sweeps below walk all twenty-four pages, and after Session D those cross
 * from the draft token to a Founder session, on to the money, and into the
 * build. A loop that stubbed only the draft reads would render fifteen error
 * states and report them as swept —
 which is exactly the failure §33.11.1's own stub-server check exists for.
 */
function stubAllRegimes() {
  stubLanding();
  stubVetting(ANSWERED);
  stubClaim();
  stubCode();
  stubStage3();
  // Session F's seven pages read the openness, the build and the roster.
  stubStage5();
}

/* ══════════════════════════════════════════════════════════════════════════
   Session E — the money (screens 25, 20)
   ══════════════════════════════════════════════════════════════════════════ */

const PAYOUTS_BASE = {
  stripeAccountId: null as string | null,
  missingRequirements: [] as string[],
  pendingVerification: [] as string[],
  disabledReason: null as string | null,
  canResume: true,
  onboardingAvailable: true,
  listingFeeEligible: false,
  linkActivationBlocked: false,
  paymentReceiptBlocked: false,
  campaignReviewBlocked: false,
  lastSyncedAt: null as string | null,
};

function stubPayouts(overrides: Record<string, unknown> = {}) {
  const payouts = { ...PAYOUTS_BASE, state: 'not_started', ...overrides };
  handlers.push((url) =>
    /\/api\/founder\/payouts$/.test(url) ? { status: 200, body: { payouts } } : undefined,
  );
  handlers.push((url) =>
    /\/api\/founder\/payouts\/link$/.test(url)
      ? { status: 200, body: { url: 'https://connect.stripe.example/x', expiresAt: '2026-08-19T12:00:00.000Z', reused: false } }
      : undefined,
  );
  return payouts;
}

const QUOTE = {
  url: 'https://checkout.stripe.example/s/1',
  sessionId: 'cs_1',
  baseCents: '3500',
  discountLines: [{ item: 'visuals', discountCents: '200' }],
  discountCents: '200',
  subtotalCents: '3300',
  taxCents: '272',
  totalCents: '3572',
  descriptor: 'PROOVD LISTING',
};

function stubListing(overrides: Record<string, unknown> = {}, quote = QUOTE) {
  const listing = {
    paid: false,
    onboardingState: 'complete',
    listingFeeEligible: true,
    taxAvailable: true,
    checkoutAvailable: true,
    ...overrides,
  };
  handlers.push((url, init) => {
    if (/\/listing\/checkout$/.test(url) && init?.method === 'POST') {
      return { status: 200, body: { checkout: quote } };
    }
    if (/\/listing$/.test(url)) return { status: 200, body: { listing } };
    return undefined;
  });
  return listing;
}

/** The §24.6 record a paid campaign renders. */
function paidListing(overrides: Record<string, unknown> = {}) {
  return {
    paid: true,
    payment: {
      baseCents: '3500',
      discountLines: [{ item: 'visuals', discountCents: '200' }],
      discountCents: '200',
      promotionCents: '0',
      subtotalCents: '3300',
      taxCents: '272',
      totalCents: '3572',
      descriptor: 'PROOVD LISTING',
      receiptUrl: null,
      paidAt: '2026-08-19T10:00:00.000Z',
      responseDeadlineAt: '2026-08-22T10:00:00.000Z',
      freeCancellationDeadlineAt: '2099-01-01T10:00:00.000Z',
    },
    refund: null,
    cancellation: null,
    ...overrides,
  };
}

/**
 * Screen 20's pay sheet — the step §13's billing address, tax total and
 * Appendix A.5 live on since the 1:1 rebuild (2026-08-21).
 *
 * The reference's `payAndStart` advances a step; here it opens a charge, and
 * none of what §13 requires before one fits the composition. So the assertions
 * that used to read the page directly open the sheet first.
 */
async function openPaySheet() {
  await screen.findByRole('heading', { name: /Last look[.]/i });
  await userEvent.click(screen.getByRole('button', { name: /^Checkout$/i }));
  await screen.findByRole('dialog');
}

function stubMoney(payouts: Record<string, unknown> = {}, listing: Record<string, unknown> = {}) {
  handlers.push((url) =>
    url.startsWith('/api/account/me')
      ? { status: 200, body: { account: { role: 'founder', email: 'rowan@example.com', name: 'Rowan' } } }
      : undefined,
  );
  stubPayouts(payouts);
  stubListing(listing);
  stubWorkspace();
}

describe('retired payout and review screens', () => {
  it.each([
    ['payouts', 'not_started'],
    ['payouts', 'complete'],
    ['payouts', 'under_review'],
    ['in-review', 'not_started'],
  ])('redirects %s (%s) to the dashboard handoff without changing campaign state', async (path, state) => {
    stubStage5({ campaignStatus: 'pending_review' });
    stubMoney({ state });
    const router = createMemoryRouter(appRoutes, {
      initialEntries: [`/campaigns/${CAMPAIGN}/setup/${path}`],
    });
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole('heading', { name: /You.re about to choose from your 2 creators!/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(at('live'));
    expect(router.state.historyAction).toBe('REPLACE');
    expect(document.body.textContent).not.toMatch(/how you get paid|all set to get paid|campaign in review|where your campaign stands/i);
    expect(requests.some(request => /payouts|roster/.test(request.url))).toBe(false);
    expect(requests.every(request => request.method === 'GET')).toBe(true);
  });
});

describe('the listing fee (20)', () => {
  it('renders the server’s subtotal and derives none of its own', async () => {
    // A surface that recalculated would produce US$25.00 from a US$35.00 base
    // and five savings whatever the server said. The reference does exactly
    // that — `max(25, 35 − 2 × n)` — which is how the preview and the charge
    // come to disagree (Phase 09's trap).
    stubMoney(
      { state: 'complete', listingFeeEligible: true },
      {},
    );
    handlers.unshift((url) =>
      url.includes('/workspace')
        ? {
            status: 200,
            body: {
              workspace: workspaceState({
                fee: { ...(workspaceState()['fee'] as object), subtotalCents: '2900', completedItems: 5 },
              }),
            },
          }
        : undefined,
    );
    renderAt(at('fee'));
    await screen.findByRole('heading', { name: /Last look[.]/i });

    // UPDATED 2026-08-21 for the 1:1 rebuild: the hero is the reference's own
    // `${{ feeNow }}` — a literal `$` and the server's amount — so what is
    // asserted is the same fact in the shape the screen now renders it.
    const hero = document.querySelector('.ff-fee-summary__total b, .ff-fee__amount') as HTMLElement;
    expect(hero.textContent).toBe('$29');
    expect(document.body.textContent).not.toContain('25.00');
  });

  /*
    DELIBERATELY INVERTED 2026-08-21. This asserted that `You saved $0` never
    renders — Session E's judgement, recorded on `payoutSavedLine`, and reversed
    by product direction with the 1:1 rebuild: the supplied screenshot shows
    that line at zero and the reference's copy is the specification on these
    pages. What the test protected is the half that matters and it is what is
    asserted now: every amount on the screen is the SERVER's, in the reference's
    own sentence, and nothing here computes one.
  */
  it('renders the reference’s saved line, with the server’s amount', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    handlers.unshift((url) =>
      url.includes('/workspace')
        ? {
            status: 200,
            body: {
              workspace: workspaceState({
                fee: {
                  ...(workspaceState()['fee'] as object),
                  completedItems: 0,
                  discountLines: [],
                  discountCents: '0',
                  subtotalCents: '3500',
                },
              }),
            },
          }
        : undefined,
    );
    renderAt(at('fee'));
    await screen.findByRole('heading', { name: /Last look[.]/i });

    expect(screen.getByText('−$0')).toBeInTheDocument();
    // `payCanLower` is the server's `remainingDiscountCents`, not
    // `subtotal − floor`: the reference's subtraction is its own cap and floor
    // coinciding rather than the rule.
    expect(screen.getByText('$8 away from the lowest fee')).toBeInTheDocument();
  });

  it('shows the base line and each earned saving on its own labeled line (§13)', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('fee'));
    // UPDATED 2026-08-21: §13's itemisation has no room in the reference's
    // composition, so it is on the pay sheet — the step before anybody agrees
    // to anything, which is where §13 wants it.
    await openPaySheet();

    expect(screen.getByText('Listing a campaign')).toBeInTheDocument();
    expect(screen.getByText('US$35.00')).toBeInTheDocument();
    expect(screen.getByText('Visuals completed')).toBeInTheDocument();
    expect(screen.getByText('−US$2.00')).toBeInTheDocument();
    // Tax is Stripe's, against a real address. A US$0.00 line here would be a
    // claim nobody has made (§1.4).
    expect(screen.getByText(/Worked out from your billing address/)).toBeInTheDocument();
  });

  it('explains the separate 8% without conflating the two streams (§24.6)', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('fee'));
    await openPaySheet();

    const note = screen.getByText(SEPARATE_PLATFORM_FEE_NOTE);
    const text = note.textContent?.toLowerCase() ?? '';
    // The three facts §24.6 needs, whatever the wording: which fee this is,
    // that the 8% is a different one, and that the two never commingle.
    expect(text).toContain('8%');
    expect(text).toContain('separately from this listing fee');
    expect(text).toContain('unchanged by anything on this page');
  });

  it('refuses while payout setup is unfinished, and names the reason', async () => {
    stubMoney({ state: 'more_information_required' }, { checkoutAvailable: false, listingFeeEligible: false, onboardingState: 'more_information_required' });
    renderAt(at('fee'));
    await screen.findByText(/Your payout setup is not finished/);

    expect(screen.queryByRole('button', { name: /agree and pay/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /work out my total/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /get help with payout setup/i })).toBeInTheDocument();
  });

  it('offers a restricted account no payment control at all (§13)', async () => {
    stubMoney({ state: 'restricted' }, { checkoutAvailable: false, listingFeeEligible: false, onboardingState: 'restricted' });
    renderAt(at('fee'));
    await screen.findByText(/Payment is not available/);

    for (const control of screen.getAllByRole('button')) {
      const label = (control.textContent ?? '').toLowerCase();
      expect(label).not.toMatch(/pay|total|finish setting up/);
    }
  });

  it('renders Appendix A.5 verbatim once the total is known, with A.5’s own action', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('fee'));
    await openPaySheet();

    await userEvent.type(screen.getByLabelText(/billing zip/i), '97201');
    await userEvent.click(screen.getByRole('button', { name: /work out my total/i }));

    const consent = await screen.findByTestId('listing-consent');
    const expected = resolveListingFeeConsent({ subtotal: '33.00', total: '35.72' });
    // Byte-identical, and the resolver throws on any surviving bracket.
    expect(consent.textContent).toBe(expected.body);
    expect(expected.body).not.toMatch(/\[[A-Z]+\]/);

    // §30: ONE action in a payment state, and A.5 fixes its words. The
    // reference's own `Pay & Start` would leave the consent's opening clause —
    // "By clicking Agree and Pay" — describing a control that is not there.
    expect(screen.getByRole('link', { name: expected.action })).toBeInTheDocument();
    // `Pay & Start` is the control that OPENED this sheet, and the background
    // is `inert` while it is open — so it is not something a person can press
    // from here (§30).
    expect(document.querySelector('.ff-fee__page')?.hasAttribute('inert')).toBe(true);
    const rows = document.querySelectorAll('.ff-fee__line--total dd');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toBe('US$35.72');
  });

  it('keeps the newsletter its own unchecked control (§28.4)', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('fee'));
    await openPaySheet();
    await userEvent.type(screen.getByLabelText(/billing zip/i), '97201');
    await userEvent.click(screen.getByRole('button', { name: /work out my total/i }));
    await screen.findByTestId('listing-consent');

    const optIn = screen.getByRole('checkbox', { name: LISTING_FEE_NEWSLETTER_LABEL });
    expect(optIn).not.toBeChecked();
  });

  it('does not advance on Enter (disagreement 10)', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('fee'));
    await openPaySheet();

    // The reference binds Enter to the current page's primary action
    // throughout. §30 forbids competing actions in a payment state, and a
    // stray keystroke in a ZIP field must not authorize a charge.
    await userEvent.type(screen.getByLabelText(/billing zip/i), '97201{Enter}');
    await new Promise((r) => setTimeout(r, 20));
    expect(requests.some((r) => r.url.includes('/listing/checkout'))).toBe(false);
    expect(screen.queryByTestId('listing-consent')).not.toBeInTheDocument();
  });

  it('renders §24.6’s record and §31.6’s decision once the fee is paid', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true }, paidListing());
    renderAt(at('fee') + '?listing=record');
    // UPDATED 2026-08-21: the paid state keeps the reference's composition —
    // a headline, the amount, a line, one quiet control and one loud one — so
    // §24.6's record and §31.6's decision are behind `See what you paid`, and
    // the deadline itself is on the screen in the chrome.
    await screen.findByRole('heading', { name: /paid\. now build it/i });

    const total = document.querySelector('.ff-fee-summary__total b, .ff-fee__amount') as HTMLElement;
    expect(total.textContent).toBe('$35.72');
    expect(document.body.textContent).toMatch(/whole amount back/i);

    await userEvent.click(screen.getByRole('button', { name: /see what you paid/i }));
    expect(await screen.findByText(/PROOVD LISTING/)).toBeInTheDocument();
    expect(screen.getByText(LISTING_FEE_LOCKED_AFTER_PAYMENT)).toBeInTheDocument();
    // §31.6, inside the window: the whole amount back, including its tax.
    expect(
      screen.getByRole('button', { name: /cancel and refund my listing fee/i }),
    ).toBeInTheDocument();
    // §30: the payment action is gone once there is nothing to pay.
    expect(screen.queryByRole('link', { name: /agree and pay/i })).not.toBeInTheDocument();
  });

  it('says nothing was charged when Stripe sends somebody back (§30)', async () => {
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(`${at('fee')}?listing=canceled`);
    await screen.findByRole('heading', { name: /Last look[.]/i });

    expect(screen.getByText(LISTING_FEE_CHECKOUT_CANCELED)).toBeInTheDocument();
  });
});

describe('what Session E moved', () => {
  it('redirects the retired campaign workspace to the listing fee', async () => {
    // The address survives its component: §27.3/§27.4 campaign emails sent
    // since Phase 12 point at it, so do Appendix C's §34 walkthrough steps, and
    // the listing fee is what a Founder following one was coming for.
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(`/campaigns/${CAMPAIGN}/workspace`);
    // The fee page rendered, which is the whole claim — the memory router the
    // suite drives never touches `window.location`.
    await screen.findByRole('heading', { name: /Last look[.]/i });
    expect(screen.getByText('−$2')).toBeInTheDocument();
  });

  it('continues from the replacement review screen to creator matching', async () => {
    stubStage3();
    renderAt(at('last-look'));
    await userEvent.click(await screen.findByRole('button', { name: 'Match me with creators' }));
    await screen.findByRole('heading', { name: '4 Creators' });
  });

  it('requires a birthdate, and opens an old phone with extra digits as empty boxes without a word about it', async () => {
    stubStage3();
    handlers.unshift(url => url.endsWith('/details') ? { status:200, body:{ details:{ name:'Rowan', username:'rowan', phone:'+1325460415222', dateOfBirth:null } } } : undefined);
    renderAt(at('details'));
    expect(await screen.findByRole('button', { name:'Match me with creators' })).toBeDisabled();
    expect(screen.queryByText(/extra digits/)).not.toBeInTheDocument();
    const digits = [...document.querySelectorAll<HTMLInputElement>('.ff-hl__phone-digit')];
    expect(digits).toHaveLength(10);
    expect(digits.every(box => box.value === '')).toBe(true);
  });

  it('prefills the onboarding username and lets the Founder correct it', async () => {
    stubStage3();
    renderAt(at('details'));

    const username = await screen.findByLabelText('Username:');
    expect(username).toHaveValue('rowanbuilds');

    await userEvent.clear(username);
    await userEvent.type(username, 'rowan-labs');
    await userEvent.tab();

    await waitFor(() =>
      expect(
        requests.some(
          (request) =>
            request.method === 'PATCH' &&
            request.url.endsWith('/details') &&
            request.body?.['username'] === 'rowan-labs',
        ),
      ).toBe(true),
    );
  });

  // 2026-11-30, the owner: "the username is on file tho". Rendered twice over (StrictMode, as the app runs in
  // development), the boxes opened empty and leaving the username box saved it as empty.
  it('keeps the username on file when rendered in StrictMode, and saves nothing on leaving it untouched', async () => {
    stubStage3();
    const router = createMemoryRouter(appRoutes, { initialEntries: [at('details')] });
    render(<StrictMode><RouterProvider router={router} /></StrictMode>);

    const username = await screen.findByLabelText('Username:');
    await waitFor(() => expect(username).toHaveValue('rowanbuilds'));
    username.focus();
    await userEvent.tab();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests.some((request) => request.method === 'PATCH' && request.url.endsWith('/details'))).toBe(false);
  });

  it('counts the affiliates set for the campaign, with their type', async () => {
    stubStage3();
    renderAt(at('match'));

    expect(await screen.findByRole('heading', { name: '4 Creators' })).toBeInTheDocument();
    expect(screen.getByText('4 Community owners')).toBeInTheDocument();
  });

  it('goes back from Match with Enter without advancing to payment', async () => {
    stubStage3();
    renderAt(at('match'));
    const back = await screen.findByRole('button', { name: 'Back to Your details' });
    back.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByLabelText('Username:')).toBeInTheDocument();
    expect(requests.some((request) => request.url.endsWith('/fixed-payment-openness'))).toBe(false);
  });

  it('counts the affiliates set for the campaign and stacks their types without a middle-dot separator', async () => {
    stubStage3();
    // The affiliates Admin assigned before the invite: their channels decide their types, and an ended one is not counted.
    const assigned = (associationId: string, platform: string, state = 'waiting') => ({
      associationId, handle: `@${associationId}`, photo: null, platform, audience: null, niche: null, bio: null,
      percent: 30, decision: null, affiliateDecision: null, state,
    });
    handlers.unshift((url) =>
      /\/matches$/.test(url)
        ? {
            status: 200,
            body: {
              matches: [
                assigned('a-1', 'newsletter'),
                assigned('a-2', 'student_affiliate'),
                assigned('a-3', 'tiktok', 'ended'),
              ],
            },
          }
        : undefined,
    );
    renderAt(at('match'));

    expect(await screen.findByRole('heading', { name: '2 Creators' })).toBeInTheDocument();
    const types = document.querySelector('.match-sequence__types');
    expect(types).not.toBeNull();
    expect(Array.from(types!.children).map((item) => item.textContent)).toEqual([
      'Newsletter operator',
      'Student club',
    ]);
    expect(types).not.toHaveTextContent('·');
  });

  it('hides the next screen loading record during the Match handoff', async () => {
    stubStage3();
    stubStage5();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    handlers.unshift(async (url) => {
      if (!/fixed-payment-openness$/.test(url)) return undefined;
      await held;
      return {
        status: 200,
        body: {
          openness: {
            applicable: true,
            campaignType: 'pre_launch',
            stance: null,
            recordedAt: null,
            standardBasePercent: 30,
            withFixedBasePercent: 20,
          },
        },
      };
    });
    renderAt(at('match'));

    await screen.findByRole('heading', { name: '4 Creators' });
    await userEvent.click(screen.getByRole('button', { name: 'Lets start' }));
    expect(document.documentElement).toHaveClass('ff-transitioning');

    release();
    await screen.findByRole('heading', { name: 'No optional fixed Creator payment' });
    expect(document.documentElement).not.toHaveClass('ff-transitioning');
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   Session F — openness, the build, and live (18, 21–24, 19, 26)
   ══════════════════════════════════════════════════════════════════════════ */

const BUILD_FIELDS = {
  title: null as string | null,
  founderDisplayName: null,
  founderEntityDisplay: null,
  founderCountry: null,
  founderProfileUrl: null,
  opensAt: null,
  closesAt: null,
  brandPerception: null,
  brandVoice: null,
  heroPreference: null,
  publicStory: null,
  orderThreshold: null as number | null,
  deliveryWindow: null,
  earlyProductDisclaimer: null,
  risksAndChallenges: null,
  internalTargetCents: null,
};

function buildState(overrides: Record<string, unknown> = {}) {
  return {
    build: { ...BUILD_FIELDS },
    rewardPackages: [],
    faqs: [],
    demoMoments: [],
    benefitCards: [],
    buildStatus: 'in_progress',
    missing: ['title', 'publicStory', 'rewardPackages'],
    campaignStatus: 'affiliate_response_and_build',
    model: 'product',
    reviewReadiness: { rosterStatus: 'gathering', buildStatus: 'in_progress', reviewReady: false },
    ...overrides,
  };
}

interface BuildStubOptions {
  beforeFaqSave?: () => Promise<void>;
  beforeRewardSave?: () => Promise<void>;
}

function stubBuild(initial: Record<string, unknown> = {}, options: BuildStubOptions = {}) {
  let state: Record<string, unknown> = buildState(initial);
  handlers.push((url, init) => {
    if (!/\/build$/.test(url)) return undefined;
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as Record<string, unknown>;
      // Only what the server DERIVES comes back (§9). The text fields are
      // deliberately not echoed.
      state = {
        ...state,
        build: { ...(state['build'] as object), ...patch },
      };
      return {
        status: 200,
        body: {
          buildStatus: state['buildStatus'],
          missing: state['missing'],
          build: state['build'],
        },
      };
    }
    return { status: 200, body: state };
  });
  handlers.push(async (url, init) => {
    if (!/\/build\/faqs$/.test(url) || init?.method !== 'PUT') return undefined;
    await options.beforeFaqSave?.();
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const faqs = (state['faqs'] ?? []) as Array<Record<string, unknown>>;
    const id = typeof body['faqId'] === 'string' ? body['faqId'] : `faq-${String(faqs.length + 1)}`;
    const faq = {
      id,
      question: String(body['question'] ?? ''),
      answer: String(body['answer'] ?? ''),
    };
    state = { ...state, faqs: [...faqs.filter((entry) => entry['id'] !== id), faq] };
    return { status: 200, body: { faq } };
  });
  handlers.push(async (url, init) => {
    if (!/\/build\/rewards$/.test(url) || init?.method !== 'PUT') return undefined;
    await options.beforeRewardSave?.();
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    const rewards = (state['rewardPackages'] ?? []) as Array<Record<string, unknown>>;
    const id =
      typeof body['packageId'] === 'string'
        ? body['packageId']
        : `rw-${String(rewards.length + 1)}`;
    const reward = {
      id,
      sku: String(body['sku'] ?? ''),
      title: String(body['title'] ?? ''),
      priceCents: String(body['priceCents'] ?? ''),
      afterLaunchPriceCents: body['afterLaunchPriceCents'] ?? null,
      contents: String(body['contents'] ?? ''),
      fulfillmentCommitment: String(body['fulfillmentCommitment'] ?? ''),
      delivery: String(body['delivery'] ?? ''),
      limitedQuantity: body['limitedQuantity'] ?? null,
      badge: body['badge'] ?? null,
      sortOrder: body['sortOrder'] ?? 0,
    };
    state = {
      ...state,
      rewardPackages: [...rewards.filter((entry) => entry['id'] !== id), reward],
    };
    return { status: 200, body: { package: reward } };
  });
  return () => state;
}

function stubOpenness(overrides: Record<string, unknown> = {}) {
  const openness = {
    applicable: true,
    campaignType: 'pre_launch',
    stance: null,
    recordedAt: null,
    standardBasePercent: 30,
    withFixedBasePercent: 20,
    ...overrides,
  };
  handlers.push((url, init) => {
    if (!/fixed-payment-openness$/.test(url)) return undefined;
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { stance: string };
      return { status: 200, body: { openness: { ...openness, stance: body.stance } } };
    }
    return { status: 200, body: { openness } };
  });
  return openness;
}

function stubStage5(
  build: Record<string, unknown> = {},
  openness: Record<string, unknown> = {},
  applicationReviewRequired = false,
  buildOptions: BuildStubOptions = {},
) {
  handlers.push((url) =>
    url.startsWith('/api/account/me')
      ? { status: 200, body: { account: { role: 'founder', email: 'rowan@example.com', name: 'Rowan' } } }
      : undefined,
  );
  stubOpenness(openness);
  let applicationSubmitted = false;
  handlers.push((url, init) => {
    if (!/\/application-review(?:\/submit)?$/.test(url)) return undefined;
    if (init?.method === 'POST') applicationSubmitted = true;
    const review = applicationReviewRequired
      ? {
          required: true,
          mayContinue: false,
          review: applicationSubmitted
            ? {
                round: 1,
                outcome: 'waiting',
                submittedAt: '2026-08-23T09:00:00.000Z',
                decidedAt: null,
                customerExplanation: null,
                changeRequests: [],
              }
            : null,
        }
      : { required: false, mayContinue: true, review: null };
    if (init?.method === 'POST' || !init?.method) {
      return { status: 200, body: { applicationReview: review } };
    }
    return undefined;
  });

  handlers.push((url) => {
    if (url.endsWith('/preview')) return { status: 200, body: { preview: { ...qaPreview, campaignId: CAMPAIGN } } };
    if (url.endsWith('/home')) return { status: 200, body: { home: { ...qaHome, campaignId: CAMPAIGN } } };
    if (url.endsWith('/home/seen')) return { status: 200, body: { acknowledged: true, advanced: true } };
    if (url.endsWith('/page-content')) return { status: 200, body: { approved: true, accepted: false, content: livePageContent } };
    if (url.endsWith('/page-status')) return { status: 200, body: { approved: true, accepted: false } };
    if (url.endsWith('/setup-change-requests')) return { status: 200, body: { requests: [] } };
    return undefined;
  });
  const readBuild = stubBuild(build, buildOptions);
  handlers.push((url) => /\/dashboard$/.test(url) ? {
    status: 200,
    body: { dashboard: {
      campaignId: CAMPAIGN,
      status: readBuild().campaignStatus,
      type: 'pre_build',
      campaignLiveAt: null,
      campaignCloseAt: null,
      listingPaidAt: '2026-08-23T12:00:00.000Z',
      highEffort: false,
      title: 'Test campaign',
      founderName: 'Rowan',
      founderEmail: 'rowan@example.com',
    } },
  } : undefined);
  // The affiliates Proovd set for this campaign (2026-11-16): what the parade counts and the matches show.
  handlers.push((url) =>
    /\/matches$/.test(url)
      ? {
          status: 200,
          body: {
            matches: [
              { associationId: 'creator-1', handle: '@creator-one', platform: 'youtube', audience: '96K subscribers', niche: 'Bench builds', bio: 'Creator profile.', percent: 30, decision: null, affiliateDecision: null, state: 'waiting' },
              { associationId: 'creator-2', handle: '@creator-two', platform: 'tiktok', audience: '40K followers', niche: null, bio: null, percent: 25, decision: null, affiliateDecision: 'accept', state: 'waiting' },
            ],
          },
        }
      : undefined,
  );
  // An answer to one of them, saved (2026-11-27: with no Finalize, answering the last of them is how the screen ends).
  handlers.push((url, init) => {
    const decided = /\/matches\/([^/]+)\/decision$/.exec(url);
    if (!decided || init?.method !== 'POST') return undefined;
    const { decision } = JSON.parse(String(init.body ?? '{}')) as { decision?: string };
    return { status: 200, body: { match: { associationId: decided[1], handle: decided[1] === 'creator-1' ? '@creator-one' : '@creator-two', platform: 'youtube', audience: null, niche: null, bio: null, percent: 30, decision: decision ?? null, affiliateDecision: null, state: 'waiting' } } };
  });
  handlers.push((url) =>
    /\/roster$/.test(url)
      ? {
          status: 200,
          body: {
            roster: {
              responseDeadlineAt: null,
              fullRefundOutcome: 'x',
              pendingProposalNote: 'y',
              terms: {
                basePercent: 30,
                ceilingPercent: 50,
                bidAllowed: true,
                fixedPaymentAllowed: true,
                highEffort: false,
              },
              creators: [
                { associationId: 'a1', handle: '@nolan', channelType: null, audienceMetric: null, niche: null, bio: null, statusLabel: 'Accepted', openProposal: null, lockedTerms: { totalPercent: 30, fixedPaymentCents: null }, meetingRequest: null },
                { associationId: 'a2', handle: '@wren', channelType: null, audienceMetric: null, niche: null, bio: null, statusLabel: 'Reviewing', openProposal: null, lockedTerms: null, meetingRequest: null },
              ],
            },
          },
        }
      : undefined,
  );
  return readBuild;
}

describe('how Creators are paid (18)', () => {
  it('clones the Product campaign payment-structure picker', async () => {
    stubStage5();
    renderAt(at('creator-payment'));
    await screen.findByRole('heading', { name: 'No optional fixed Creator payment' });

    expect(screen.getByText('Choose your creator payment structure')).toBeInTheDocument();
    expect(screen.getByText('Creators are paid only through their agreed share of captured pre-orders.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next payment structure' }));
    expect(screen.getByRole('heading', { name: 'Open to an optional fixed Creator payment' })).toBeInTheDocument();
    expect(screen.getByText('A Creator may propose a fixed payment alongside a lower agreed percentage. Nothing is agreed on this screen.')).toBeInTheDocument();
  });

  it('records the selected structure and goes directly to the listing fee', async () => {
    stubStage5();
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('creator-payment'));
    await screen.findByRole('heading', { name: 'No optional fixed Creator payment' });

    await userEvent.click(screen.getByRole('button', { name: 'Select' }));

    await waitFor(() =>
      expect(
        requests.some((r) => r.url.includes('fixed-payment-openness') && r.method === 'PUT'),
      ).toBe(true),
    );
    const sent = requests.find((r) => r.url.includes('fixed-payment-openness') && r.method === 'PUT');
    expect(sent!.body).toEqual({ stance: 'not_open' });
    await screen.findByRole('heading', { name: /Last look[.]/i });
  });

  it('holds a campaign at Application Review when the Admin requirement is on', async () => {
    stubStage5({}, {}, true);
    renderAt(at('creator-payment'));
    await screen.findByRole('heading', { name: 'No optional fixed Creator payment' });

    await userEvent.click(screen.getByRole('button', { name: 'Select' }));

    expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();
    expect(screen.getByText(/reviewing your Idea/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Last look[.]/i })).not.toBeInTheDocument();
  });

  it('does not show Creator payment again after Application Review has started', async () => {
    stubStage5({}, { stance: 'open', recordedAt: '2026-08-23T08:30:00.000Z' }, true);
    handlers.unshift((url) =>
      /\/application-review$/.test(url)
        ? {
            status: 200,
            body: {
              applicationReview: {
                required: true,
                mayContinue: false,
                review: {
                  round: 1,
                  outcome: 'waiting',
                  submittedAt: '2026-08-23T09:00:00.000Z',
                  decidedAt: null,
                  customerExplanation: null,
                  changeRequests: [],
                },
              },
            },
          }
        : undefined,
    );
    renderAt(at('creator-payment'));

    expect(await screen.findByRole('heading', { name: 'Application in review' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Open to an optional fixed Creator payment' }),
    ).not.toBeInTheDocument();
  });

  it('sends an old Creator-payment link straight to the fee after approval', async () => {
    stubStage5({}, { stance: 'open', recordedAt: '2026-08-23T08:30:00.000Z' }, true);
    stubMoney({ state: 'complete', listingFeeEligible: true });
    handlers.unshift((url) =>
      /\/application-review$/.test(url)
        ? {
            status: 200,
            body: {
              applicationReview: {
                required: true,
                mayContinue: true,
                review: {
                  round: 1,
                  outcome: 'approved',
                  submittedAt: '2026-08-23T09:00:00.000Z',
                  decidedAt: '2026-08-23T10:00:00.000Z',
                  customerExplanation: null,
                  changeRequests: [],
                },
              },
            },
          }
        : undefined,
    );
    renderAt(at('creator-payment'));

    expect(await screen.findByRole('heading', { name: /Last look[.]/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Open to an optional fixed Creator payment' }),
    ).not.toBeInTheDocument();
  });

  it('shows an approved Application Review in the supplied designed shell', async () => {
    stubStage5();
    handlers.unshift((url) =>
      /\/application-review$/.test(url)
        ? {
            status: 200,
            body: {
              applicationReview: {
                required: true,
                mayContinue: true,
                review: {
                  round: 1,
                  outcome: 'approved',
                  submittedAt: '2026-08-23T09:00:00.000Z',
                  decidedAt: '2026-08-23T10:00:00.000Z',
                  customerExplanation: null,
                  changeRequests: [],
                },
              },
            },
          }
        : undefined,
    );

    renderAt(at('application-review'));

    expect(
      await screen.findByRole('heading', { name: 'Your application is approved' }),
    ).toBeInTheDocument();
    expect(document.querySelector('.ff-application-review')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jump In' })).toBeInTheDocument();
  });

  it('gives an Idea campaign the reference explainer and continuation instead of the picker', async () => {
    stubStage5({}, { applicable: false, campaignType: 'pre_build' });
    stubMoney({ state: 'complete', listingFeeEligible: true });
    renderAt(at('creator-payment'));
    await screen.findByRole('heading', { name: /Creators and proovd make a cut on each sale driven to your campaign/i });

    expect(screen.queryByText('Choose your creator payment structure')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I understand' })).toBeInTheDocument();
    // The three shares, biggest first, each percent said whole where there is no motion to count it up (it counts
    // up to `data-to` as its cake lands, as on the dashboard's Payouts page).
    const shares = Array.from(document.querySelectorAll('.ff-payment-split__shares figure'));
    expect(shares.map(share => [share.querySelector('strong')?.textContent, share.querySelector('strong')?.getAttribute('data-to'), share.querySelector('figcaption span')?.textContent])).toEqual([
      ['57%', '57', 'You keep'],
      ['35%', '35', 'Creators'],
      ['8%', '8', 'Proovd'],
    ]);
  });
});

describe('the build steps (23–26)', () => {
  it('opens with the two Admin brand-voice descriptors ready to edit', async () => {
    stubStage5({
      build: { ...BUILD_FIELDS, brandVoice: 'Confident, Friendly' },
    });
    renderAt(at('voice'));

    expect(await screen.findByRole('button', { name: 'Replace Confident' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace Friendly' })).toBeInTheDocument();
  });

  it('composes the voice chips into the one §14.4 field, with no cap', async () => {
    stubStage5();
    renderAt(at('voice'));
    await screen.findByRole('heading', { name: /brand voice and tone/i });

    await userEvent.click(screen.getByRole('button', { name: /add more/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Fun' }));
    await userEvent.click(screen.getByRole('button', { name: 'Regal' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(screen.getByRole('button', { name: 'Replace Fun' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace Regal' })).toBeInTheDocument();

    // §14.4 caps nothing — the reference stops at six. Every suggestion is
    // still offered after two are in.
    await userEvent.click(screen.getByRole('button', { name: /add more/i }));
    expect(screen.getAllByRole('button', { pressed: false }).length).toBeGreaterThan(6);
  });

  it('opens the add-more sheet while the campaign is editable', async () => {
    stubStage5();
    renderAt(at('voice'));
    await screen.findByRole('heading', { name: /brand voice and tone/i });

    await userEvent.click(screen.getByRole('button', { name: /add more/i }));

    expect(await screen.findByRole('dialog', { name: /is also/i })).toBeInTheDocument();
  });

  it('does not issue build writes after the campaign is locked for review', async () => {
    stubStage5({
      campaignStatus: 'pending_review',
      build: { ...BUILD_FIELDS, brandVoice: 'Fun' },
    });
    renderAt(at('voice'));
    await screen.findByRole('heading', { name: 'Test campaign dashboard' });

    expect(document.querySelector('[data-flow-page="voice"]')).toBeNull();
    expect(
      requests.some((request) => request.method === 'PATCH' && /\/build$/.test(request.url)),
    ).toBe(false);
  });

  it('does not let a stale local walkthrough marker override lifecycle state in tests', async () => {
    sessionStorage.setItem('proovd:founder-reference-walkthrough:camp-d1', '1');
    stubStage5({
      campaignStatus: 'vetting',
      build: { ...BUILD_FIELDS, brandVoice: 'Fun' },
    });
    renderAt(at('voice'));
    await screen.findByRole('heading', { name: 'Test campaign dashboard' });

    expect(
      requests.some((request) => request.method === 'PATCH' && /\/build$/.test(request.url)),
    ).toBe(false);
  });

  // DELIBERATELY UPDATED (2026-11-15): this step asked an Idea Founder for the
  // threshold in dollars, with the reference's `(USD)`, `$1,000`, `Min. $500`
  // and `Maximum $50K`. §14.4's threshold is a COUNT of pre-orders (§4.1) with
  // no minimum and no cap, and the server stores a count — `flow.ts` already
  // listed the dollar screen as absent. The step now asks what
  // `/campaigns/:campaignId/build` asks.
  it('asks an Idea Founder for a number of pre-orders, at least 40 and with no cap', async () => {
    stubStage5({ model: 'idea' });
    renderAt(at('threshold'));
    await screen.findByRole('heading', { name: 'Set your order threshold' });

    expect(screen.getByText('(number of pre-orders)')).toBeInTheDocument();
    expect(screen.getByText(/This is the number of pre-orders\. It should be high enough that you and your affiliates are excited, and reachable in 14 days\./)).toBeInTheDocument();
    expect(screen.queryByText('(USD)')).toBeNull();
    expect(screen.getByText(/Min\.\s+40/)).toBeInTheDocument();
    const input = screen.getByLabelText('Order threshold, in pre-orders');

    await userEvent.type(input, '12');
    expect(input).toHaveValue('12');
    await userEvent.type(input, '{ArrowLeft}3');
    expect(input).toHaveValue('132');
    await userEvent.tab();
    expect(input).toHaveValue('132');

    await userEvent.clear(input);
    await userEvent.type(input, '39');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to plans' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter at least 40 pre-orders');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(requests.some((request) => request.method === 'PATCH' && request.body?.['orderThreshold'] === 39)).toBe(false);

    // Past the old $50K cap: a count has none.
    await userEvent.clear(input);
    await userEvent.type(input, '75000');
    await userEvent.tab();
    expect(input).toHaveValue('75,000');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to plans' }));
    await waitFor(() =>
      expect(
        requests.some(
          (request) =>
            request.method === 'PATCH' &&
            /\/build$/.test(request.url) &&
            request.body?.['orderThreshold'] === 75000,
        ),
      ).toBe(true),
    );
  });

  it('asks a Product Founder for the private internal target in dollars, capped at $50K', async () => {
    stubStage5({ model: 'product', build: { ...BUILD_FIELDS, internalTargetCents: '75000' } });
    renderAt(at('threshold'));
    await screen.findByRole('heading', { name: 'Set your internal target' });

    expect(screen.getByText('(USD)')).toBeInTheDocument();
    const input = screen.getByLabelText('Internal target in US dollars');
    expect(input).toHaveValue('$750');

    await userEvent.clear(input);
    expect(screen.getByText(/Max\.\s*\$50K/)).toBeInTheDocument();
    await userEvent.type(input, '50001');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to plans' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Maximum $50K');

    // No $500 floor: the server takes anything from US$0.01.
    await userEvent.clear(input);
    await userEvent.type(input, '499');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to plans' }));
    await waitFor(() =>
      expect(
        requests.some(
          (request) =>
            request.method === 'PATCH' &&
            /\/build$/.test(request.url) &&
            request.body?.['internalTargetCents'] === '49900',
        ),
      ).toBe(true),
    );
  });

  // DELIBERATELY UPDATED (2026-08-21): screen 23 was rebuilt 1:1 from the
  // reference, so the surface this named is gone — its heading was `What will
  // people ask?`, its field `The question`, and its `.ff-faq__preview` a
  // stacked card list. What the test was protecting is unchanged and is what it
  // still asserts: the preview renders what is typed, from the same values.
  // The reference's own placeholder is what stands there before anything is.
  it('previews the authored FAQ and keeps it when returning to editing', async () => {
    stubStage5();
    renderAt(at('faqs'));
    await screen.findByRole('heading', { name: 'Edit your FAQs.' });
    await userEvent.type(screen.getByLabelText(/FAQ 1 Title/i), 'When will I get it?');
    await userEvent.type(screen.getByLabelText(/FAQ 1 Body/i), 'March 2027.');
    await userEvent.click(screen.getByRole('switch', { name: 'Preview Live' }));
    const preview = screen.getByRole('region', { name: 'FAQ live preview' });
    expect(within(preview).getByRole('heading', { name: 'A few things worth knowing.' })).toBeVisible();
    expect(within(preview).getByText('When will I get it?')).toBeVisible();
    expect(within(preview).getByText('March 2027.')).not.toBeVisible();
    const question = within(preview).getByText('When will I get it?');
    await userEvent.click(question);
    expect(within(preview).getByText('March 2027.')).toBeVisible();
    await userEvent.click(question);
    expect(within(preview).getByText('March 2027.')).not.toBeVisible();
    expect(screen.queryByLabelText(/FAQ 1 Title/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: 'Preview Live' }));
    expect(screen.getByLabelText(/FAQ 1 Title/i)).toHaveValue('When will I get it?');
  });

  it('waits for an in-flight FAQ save and restores it after returning to the page', async () => {
    let releaseSave!: () => void;
    const saveGate = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    stubStage5({}, {}, false, { beforeFaqSave: () => saveGate });
    stubMoney();
    const user = userEvent.setup();
    const router = createMemoryRouter(appRoutes, { initialEntries: [at('faqs')] });
    render(<RouterProvider router={router} />);
    await screen.findByRole('heading', { name: 'Edit your FAQs.' });

    await user.type(screen.getByLabelText(/FAQ 1 Title/i), 'When will I get it?');
    await user.type(screen.getByLabelText(/FAQ 1 Body/i), 'March 2027.');
    await waitFor(() =>
      expect(requests.some((request) => request.url.endsWith('/build/faqs'))).toBe(true),
    );

    await user.click(screen.getByRole('button', { name: 'Next — set up your community' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least 3');
    for (const index of [2, 3]) {
      await user.click(screen.getByRole('button', { name: 'Add a question' }));
      fireEvent.change(screen.getByLabelText('FAQ ' + index + ' Title'), { target: { value: 'Question ' + index + '?' } });
      fireEvent.change(screen.getByLabelText('FAQ ' + index + ' Body'), { target: { value: 'Answer ' + index } });
    }
    await user.click(screen.getByRole('button', { name: 'Next — set up your community' }));
    expect(screen.getByRole('heading', { name: 'Edit your FAQs.' })).toBeInTheDocument();

    releaseSave();
    await screen.findByRole('heading', { name: 'Backers need a community' });
    await act(async () => { await router.navigate(-1); });

    expect(await screen.findByLabelText(/FAQ 1 Title/i)).toHaveValue('When will I get it?');
    expect(screen.getByLabelText(/FAQ 1 Body/i)).toHaveValue('March 2027.');
  });

  it('opens and closes community links, validates them, and restores a saved link', async () => {
    stubStage5();
    const page = renderAt(at('community'));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Discord' }));
    await user.click(screen.getByRole('button', { name: 'Save community link' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Paste a link first.');
    expect(requests.filter(request => request.method === 'PATCH')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Change community' }));
    expect(screen.queryByLabelText('Community link for Discord')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'YouTube' }));
    await user.click(screen.getByRole('button', { name: 'Close community link' }));
    await user.click(screen.getByRole('button', { name: 'Discord' }));
    await user.type(screen.getByLabelText('Community link for Discord'), 'discord.gg/proovd');
    await user.click(screen.getByRole('button', { name: 'Save community link' }));
    await screen.findByRole('button', { name: 'Continue to your campaign' }, { timeout: 2500 });
    expect(requests).toContainEqual(expect.objectContaining({ method: 'PATCH', body: { communityUrl: 'https://discord.gg/proovd' } }));
    expect(screen.getByRole('button', { name: 'Discord, saved' })).toBeVisible();
    page.unmount();
    renderAt(at('community'));
    await user.click(await screen.findByRole('button', { name: 'Discord, saved' }));
    expect(screen.getByLabelText('Community link for Discord')).toHaveValue('https://discord.gg/proovd');
  });

  it('keeps an unsaved community link editable when the save fails', async () => {
    stubStage5();
    handlers.unshift((url, init) => /\/build$/.test(url) && init?.method === 'PATCH' ? { status: 503, body: { title: 'Unavailable' } } : undefined);
    renderAt(at('community'));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Reddit' }));
    await user.type(screen.getByLabelText('Community link for Reddit'), 'https://reddit.com/r/proovd');
    await user.click(screen.getByRole('button', { name: 'Save community link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t save your link. Please try again.');
    expect(screen.getByLabelText('Community link for Reddit')).toHaveValue('https://reddit.com/r/proovd');
    expect(screen.getByRole('button', { name: 'Save community link' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Continue to your campaign' })).not.toBeInTheDocument();
  });

  it.each([null, 'https://discord.gg/proovd'])('continues from community (%s) to the dashboard handoff and back without a write', async (communityUrl) => {
    stubStage5({ build: { ...BUILD_FIELDS, communityUrl } });
    renderAt(at('community'));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: communityUrl ? 'Continue to your campaign' : 'Skip community setup' }));
    expect(await screen.findByRole('heading', { name: /You.re about to choose from your 2 creators!/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /back to your backer community/i }));
    expect(await screen.findByRole('heading', { name: 'Backers need a community' })).toBeVisible();
    expect(requests.every(request => request.method === 'GET')).toBe(true);
  });

  it('saves both plan prices in cents and continues without a delivery date', async () => {
    stubStage5();
    renderAt(at('rewards'));
    await userEvent.click(await screen.findByRole('button', { name: 'Close guide recommendation' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // A new draft starts with one plan, so there are no plan tabs yet.
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Add plan' })).toBeVisible();
    await userEvent.type(screen.getByLabelText('Plan name'), 'Founding Edition');
    await userEvent.type(screen.getByRole('textbox', {name:'Preorder price'}), '120.5');
    await userEvent.type(screen.getByLabelText('After launch price'), '250.75');
    await userEvent.type(screen.getByLabelText('Feature 1'), 'One lamp.');
    await userEvent.type(screen.getByLabelText('Plan description'), 'For early supporters.');
    await userEvent.click(screen.getByRole('button', { name: 'Next — review your FAQs' }));
    await waitFor(() => expect(requests.some((r) => r.url.endsWith('/build/rewards'))).toBe(true));
    const sent = requests.find((r) => r.url.endsWith('/build/rewards'))!;
    // A new plan is billed every month until the Founder says otherwise (billing.ts).
    expect(sent.body).toMatchObject({priceCents:'12050',afterLaunchPriceCents:'25075',billingPeriod:'month',delivery:''});
    expect(screen.queryByLabelText('Plan delivery')).not.toBeInTheDocument();
    await screen.findByRole('heading', { name: 'Edit your FAQs.' });
  });

  it('adds suggested FAQ questions, saves separate rows and removes a saved row', async () => {
    const state = stubStage5();
    handlers.push((url, init) => /\/build\/faqs\/faq-1$/.test(url) && init?.method === 'DELETE'
      ? { status: 200, body: { removed: true } } : undefined);
    renderAt(at('faqs'));
    await screen.findByRole('heading', { name: 'Edit your FAQs.' });
    await userEvent.click(screen.getByRole('button', { name: 'When will I get access?' }));
    expect(screen.getByLabelText('FAQ 1 Title')).toHaveValue('When will I get access?');
    expect(screen.getByLabelText('FAQ 1 Body')).toHaveFocus();
    fireEvent.change(screen.getByLabelText('FAQ 1 Body'), { target: { value: 'When the campaign ships.' } });
    await userEvent.click(screen.getByRole('button', { name: 'What if the order threshold isn’t reached?' }));
    fireEvent.change(screen.getByLabelText('FAQ 2 Body'), { target: { value: 'Your reservation is refunded.' } });
    await waitFor(() => expect(state()['faqs']).toHaveLength(2), { timeout: 2500 });
    expect(state()['faqs']).toEqual(expect.arrayContaining([
      expect.objectContaining({ question: 'When will I get access?', answer: 'When the campaign ships.' }),
      expect.objectContaining({ question: 'What if the order threshold isn’t reached?', answer: 'Your reservation is refunded.' }),
    ]));
    await userEvent.click(screen.getByRole('button', { name: 'Delete FAQ 1' }));
    await waitFor(() => expect(screen.queryByLabelText('FAQ 2 Title')).not.toBeInTheDocument());
    expect(screen.getByLabelText('FAQ 1 Title')).toHaveValue('What if the order threshold isn’t reached?');
    expect(requests.some(request => request.method === 'DELETE' && request.url.endsWith('/build/faqs/faq-1'))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Add a question' }));
    expect(screen.getByLabelText('FAQ 2 Title')).toHaveValue('');
    expect(screen.getByLabelText('FAQ 2 Title')).toHaveFocus();
  });

  it('keeps an FAQ editable if deleting it fails and blocks incomplete navigation', async () => {
    stubStage5();
    handlers.push((url, init) => /\/build\/faqs\/faq-1$/.test(url) && init?.method === 'DELETE'
      ? { status: 500, body: { error: 'delete_failed' } } : undefined);
    renderAt(at('faqs'));
    await screen.findByRole('heading', { name: 'Edit your FAQs.' });
    fireEvent.change(screen.getByLabelText('FAQ 1 Title'), { target: { value: 'When?' } });
    await userEvent.click(screen.getByRole('button', { name: 'Next — set up your community' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Add a question and answer');
    expect(screen.getByLabelText('FAQ 1 Body')).toHaveFocus();
    fireEvent.change(screen.getByLabelText('FAQ 1 Body'), { target: { value: 'Soon.' } });
    await userEvent.click(screen.getByRole('button', { name: 'Delete FAQ 1' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t remove');
    expect(screen.getByLabelText('FAQ 1 Title')).toHaveValue('When?');
    expect(screen.getByLabelText('FAQ 1 Body')).toHaveValue('Soon.');
  });

  it('waits for a reward save and restores the reward after returning to the page', async () => {
    let releaseSave!: () => void;
    const saveGate = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    stubStage5({}, {}, false, { beforeRewardSave: () => saveGate });
    const user = userEvent.setup();
    renderAt(at('rewards'));
    await user.click(await screen.findByRole('button', { name: 'Close guide recommendation' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const values = { 'Plan name': 'Founding Edition', 'Preorder price': '120.5', 'After launch price': '250.75', 'Feature 1': 'One lamp.', 'Plan description': 'Early supporters' };
    for (const [label, value] of Object.entries(values)) await user.type(screen.getByLabelText(label), value);
    await user.click(screen.getByRole('button', { name: 'Next — review your FAQs' }));
    await waitFor(() => expect(requests.some(request => request.url.endsWith('/build/rewards'))).toBe(true));
    expect(screen.getByLabelText('Plan name')).toHaveValue(values['Plan name']);
    expect(screen.queryByRole('heading', { name: 'Edit your FAQs.' })).toBeNull();
    releaseSave();
    await screen.findByRole('heading', { name: 'Edit your FAQs.' });
    await user.click(screen.getByRole('button', { name: /back to your plans/i }));
    await screen.findByText('Set your plans');
    const close = screen.queryByRole('button', { name: 'Close guide recommendation' });
    if (close) await user.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    for (const [label, value] of Object.entries(values)) {
      const input = screen.getByLabelText<HTMLInputElement>(label);
      if (label.includes('price')) expect(Number(input.value)).toBe(Number(value));
      else expect(input).toHaveValue(value);
    }
  });

  it('does not claim the build is finished when it is not', async () => {
    stubStage5();
    renderAt(at('rewards'));
    await userEvent.click(await screen.findByRole('button', { name: 'Close guide recommendation' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Set your plans' })).toBeVisible();
    for (const label of ['Plan name', 'Plan description', 'Preorder price', 'After launch price', 'Feature 1']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Next — review your FAQs' })).toHaveAttribute('aria-disabled', 'true');
    expect(document.body.textContent).not.toMatch(/your campaign is (built|ready|complete)/i);
  });


});

describe('the founder dashboard handoff', () => {
  it('shows the affiliate parade for the affiliates Proovd set, then those matches, then the connected dashboard', async () => {
    stubStage5();
    renderAt(`/campaigns/${CAMPAIGN}/setup/live`);

    // The screen counts this campaign's own matches, and shows a face for each of the two, never a stock face.
    expect(await screen.findByRole('heading', { name: /You.re about to choose from your 2 creators!/ })).toBeInTheDocument();
    expect(document.querySelectorAll('.affiliate-sentence__split img')).toHaveLength(2);
    expect(document.body.innerHTML).not.toMatch(/affiliates-parade/);
    await userEvent.click(screen.getByRole('button', { name: 'Take me to matches' }));
    expect(await screen.findByRole('heading', { name: '@creator-one' })).toBeVisible();
    // What the affiliate earns, and what they have said so far; nothing is read from the old roster.
    expect(screen.getByText('Their share').parentElement).toHaveTextContent('30%');
    expect(screen.queryByText(/has not answered your pitch yet/)).toBeNull();
    expect(requests.some(request => /\/roster$/.test(request.url))).toBe(false);
    // An answer to each; the last brings up who you accepted, and Finalize goes on.
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByRole('heading', { name: '@creator-two' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Finalize' }, { timeout: 3000 }));
    expect(await screen.findByRole('heading', { name: 'Test campaign dashboard' }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View creators' })).toHaveAttribute('href', '/campaigns/' + CAMPAIGN + '/roster');
    // Nothing but the two answers is sent.
    expect(requests.filter(request => request.method !== 'GET' && !request.url.endsWith('/home/seen')).map(request => new URL(request.url, 'http://localhost').pathname))
      .toEqual([`/api/founder/campaigns/${CAMPAIGN}/matches/creator-1/decision`, `/api/founder/campaigns/${CAMPAIGN}/matches/creator-2/decision`]);
  });

  it('redirects the password URL to the connected dashboard intro', async () => {
    stubStage5({ campaignStatus: 'live' });
    renderAt(`/campaigns/${CAMPAIGN}/setup/password`);

    expect(await screen.findByRole('heading', { name: 'Test campaign dashboard' }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View creators' })).toHaveAttribute('href', '/campaigns/' + CAMPAIGN + '/roster');
  });
});
