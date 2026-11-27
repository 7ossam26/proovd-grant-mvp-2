import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CampaignPageLoading, CampaignRevealScreen } from './CampaignRevealStep.js';
import { campaignAnswerFragments, fragmentAnswers, referenceAnswerFragments } from './campaign-reveal-content.js';
import type { BuildFields, BuildState, WorkspaceState } from '../founder/api.js';

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function motion(reduced = false) {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: reduced, media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  const timeline = { fromTo: vi.fn().mockReturnThis(), to: vi.fn().mockReturnThis(), kill: vi.fn() };
  const gsap = {
    timeline: vi.fn((_options?: Record<string, unknown>) => timeline),
    context: vi.fn((callback: () => void) => { callback(); return { revert: vi.fn() }; }),
  };
  vi.stubGlobal('gsap', gsap);
  return gsap;
}

function renderScreen(campaignId = 'campaign-a') {
  const onContinue = vi.fn();
  const onBack = vi.fn();
  const view = render(<CampaignRevealScreen campaignId={campaignId} answers={['My product.', 'My campaign story.']} onContinue={onContinue} onBack={onBack} />);
  const frame = screen.getByTitle<HTMLIFrameElement>('Campaign design preview and editor');
  return { ...view, frame, onContinue, onBack };
}

function message(frame: HTMLIFrameElement, action: string, overrides: Partial<MessageEventInit> = {}) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', {
      origin: window.location.origin, source: frame.contentWindow,
      data: { type: `proovd:campaign:${action}` }, ...overrides,
    }));
  });
}

describe('campaign answer fragments', () => {
  it('includes browser-local FAQ and plan copy without treating metadata as answers', () => {
    expect(referenceAnswerFragments([{ t: 'Can I try it?', b: 'Yes, at launch.', key: 'private-key' }, null], [{ title: 'Creator plan', body: 'Caption your videos', price: 'private-price', commitment: 'Built for creators' }])).toEqual(['Can I try it?', 'Yes, at launch.', 'Creator plan', 'Caption your videos', 'Built for creators']);
    expect(referenceAnswerFragments('invalid', undefined)).toEqual([]);
  });
  it('retains every word of long answers while omitting blank and duplicate answers', () => {
    const longAnswer = Array.from({ length: 500 }, (_, i) => `word-${i}`).join(' ');
    const fragments = fragmentAnswers([null, undefined, '', '  ', longAnswer, `  ${longAnswer}  `]);
    expect(fragments).toHaveLength(8);
    expect(fragments.join(' ')).toBe(longAnswer);
    expect(fragmentAnswers([' A short answer. ', 'A short answer.', 'Another\n\tanswer.'])).toEqual(['A short answer.', 'Another answer.']);
  });

  it('uses campaign answers and excludes account, identity, financial and review metadata', () => {
    // Deliberately supply private fields alongside the projected content: this
    // catches accidental expansion to Object.values/JSON.stringify of a record.
    const workspace = {
      campaignId: 'private-campaign-id', businessName: 'Public product',
      campaignStatus: 'private-review-status',
      vetting: { problem: 'Public problem', solution: 'Public solution', competition: 'Public competition', submittedAt: 'private-timestamp' },
      story: { text: 'Public origin story', approved: false },
      brand: { colors: 'Public palette', typography: 'Public typography', notes: 'Public brand notes' },
      interview: { booking: { link: 'private-interview-link' } },
      fee: { subtotalCents: 'private-fee' },
    } as unknown as WorkspaceState;
    const build = {
      build: {
        title: 'Public title', brandVoice: 'Public voice', publicStory: 'Public campaign story',
        heroHeadline: 'Public headline', communityUrl: 'Public community',
        founderDisplayName: 'private-founder-name', founderEntityDisplay: 'private-legal-name',
        founderCountry: 'private-country', founderProfileUrl: 'private-profile', internalTargetCents: 'private-target',
      } as BuildFields,
      faqs: [{ id: 'private-faq-id', question: 'Public question?', answer: 'Public answer.' }],
      rewardPackages: [{ id: 'private-reward-id', title: 'Public reward', contents: 'Public contents', fulfillmentCommitment: 'Public fulfillment', delivery: 'Public delivery', priceCents: 'private-price' }],
      demoMoments: [{ headline: 'Public demo', momentLabel: 'Public moment', signalText: 'Public signal' }],
      benefitCards: [{ title: 'Public benefit', footerWord: 'Public footer' }],
    } as unknown as BuildState;
    const result = campaignAnswerFragments(workspace, build);
    expect(result.join(' ')).not.toContain('private-');
    expect(result).toEqual(expect.arrayContaining([
      'Public product', 'Public problem', 'Public solution', 'Public competition', 'Public origin story',
      'Public title', 'Public headline', 'Public voice', 'Public campaign story', 'Public community',
      'Public question?', 'Public answer.', 'Public reward', 'Public contents', 'Public fulfillment', 'Public delivery',
      'Public demo', 'Public moment', 'Public signal', 'Public benefit', 'Public footer',
    ]));
  });
});

describe('campaign preview handoff', () => {
  // DELIBERATELY UPDATED (2026-11-26), the owner: no loading screen on the way to the page, on a computer or a
  // phone. The review card opens at once, over the page while it loads, and what it asks for waits for the page.
  it('opens the review message at once, with no loading screen, and edits once the page is ready', () => {
    const gsap = motion();
    const { frame } = renderScreen();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByText('A little bit of you. In every detail.')).toBeNull();
    expect(screen.queryByText('Your campaign is coming together.')).toBeNull();
    expect(gsap.timeline).not.toHaveBeenCalled();
    expect(screen.queryByText('Let me look around first')).toBeNull();
    expect(screen.queryByText(/Review experience preview/)).toBeNull();
    expect(screen.queryByText(/While you wait for approval/)).toBeNull();
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    const edit = [{ type: 'proovd:campaign:mode', mode: 'edit' }, window.location.origin];
    fireEvent.click(screen.getByRole('button', { name: 'Edit my campaign' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalledWith(...edit);
    message(frame, 'ready', { origin: 'https://untrusted.example' });
    expect(post).not.toHaveBeenCalledWith(...edit);
    message(frame, 'ready');
    expect(post).toHaveBeenCalledWith(...edit);
    message(frame, 'ready');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post.mock.calls.filter(([data]) => (data as { type?: string }).type === 'proovd:campaign:mode')).toHaveLength(1);
  });
  it('edits at once when the page was ready before the card was answered', () => {
    const { frame } = renderScreen();
    message(frame, 'ready');
    const post = vi.spyOn(frame.contentWindow!, 'postMessage');
    fireEvent.click(screen.getByRole('button', { name: 'Edit my campaign' }));
    expect(post).toHaveBeenCalledWith({ type: 'proovd:campaign:mode', mode: 'edit' }, window.location.origin);
  });
  it('keeps trusted back and continue navigation', () => {
    const { frame, onContinue, onBack } = renderScreen();
    message(frame, 'continue', { origin: 'https://untrusted.example' });
    expect(onContinue).not.toHaveBeenCalled();
    message(frame, 'continue'); message(frame, 'back');
    expect(onContinue).toHaveBeenCalledOnce();
    expect(onBack).toHaveBeenCalledOnce();
  });
});

// DELIBERATELY UPDATED (2026-11-16): the Founder saw "We're writing your
// campaign page" until Admin approved it. Proovd now writes the page while it
// approves the Founder for payment, so there is no writing screen at all.
describe('opening the page (2026-11-16)', () => {
  // DELIBERATELY UPDATED (2026-11-26), the owner: no loading screen. Reading the page takes a moment, so nothing
  // shows; only a read that takes long says the page is opening.
  it('shows nothing while the page opens, says so only when it takes long, and goes back on request', () => {
    vi.useFakeTimers();
    const onBack = vi.fn();
    render(<CampaignPageLoading failed={false} onRetry={vi.fn()} onBack={onBack} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByRole('heading', { name: 'Opening your campaign page…' })).toBeInTheDocument();
    expect(screen.queryByText(/writing your campaign page/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    expect(screen.queryByTitle('Campaign design preview and editor')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('offers to try again when loading failed', () => {
    const onRetry = vi.fn();
    render(<CampaignPageLoading failed onRetry={onRetry} onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'We couldn’t load your page.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

// 2026-11-16: Admin accepting the campaign moves the Founder on from here.
describe('when Admin accepts the campaign', () => {
  it('says so and offers Continue when it was already accepted', () => {
    const onContinue = vi.fn();
    render(<CampaignRevealScreen campaignId="campaign-a" accepted="already" onContinue={onContinue} onBack={vi.fn()} />);
    const frame = screen.getByTitle<HTMLIFrameElement>('Campaign design preview and editor');
    message(frame, 'ready');
    expect(screen.getByText('Your campaign is approved.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('says it is taking the Founder on when the acceptance arrives while they watch', () => {
    render(<CampaignRevealScreen campaignId="campaign-a" accepted="arrived" onContinue={vi.fn()} onBack={vi.fn()} />);
    message(screen.getByTitle<HTMLIFrameElement>('Campaign design preview and editor'), 'ready');
    expect(screen.getByRole('status')).toHaveTextContent('Your campaign is approved. Taking you to the next step…');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });
});
