import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { FounderHomePages } from './FounderHome.js';
import { FounderFeedbackScreen } from './FounderHomeFeedback.js';
import { backerAmount, backerDay } from './FounderHomeBackersTable.js';
import { FOUNDER_KIT, HomeKitProvider, type HomeKit } from './home-kit.js';
import { realFeedbackContent, realFeedbackKit, useCampaignBackers, type BackersRead } from './real-backers.js';
import type { FounderHomeBackers } from './backers-api.js';

/*
 * A real campaign's Backers Feedback (2026-11-29): the pre-orders its campaign page's checkout took and what those
 * backers answered, in the page's own design, with nothing of the example's and nothing made up.
 */

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
});

const USES = 'Nothing — I just live with it';
const VIEW: FounderHomeBackers = {
  rows: [
    { reference: 'r3', email: 'gone@example.com', name: null, plan: 'Founding plan', amountCents: '2500', currency: 'USD', reservedAt: '2026-11-28T10:03:00.000Z', status: 'canceled', statusLabel: 'Canceled', backing: false, via: null, answers: null },
    { reference: 'r2', email: 'grace@example.com', name: null, plan: 'Founding plan', amountCents: '2500', currency: 'USD', reservedAt: '2026-11-28T10:02:00.000Z', status: 'reserved', statusLabel: 'Reserved', backing: true, via: '@rosa.builds', answers: null },
    {
      reference: 'r1', email: 'ada@example.com', name: 'Ada Lovelace', plan: 'Team plan', amountCents: '9000', currency: 'USD', reservedAt: '2026-11-28T10:01:00.000Z', status: 'charged', statusLabel: 'Charged', backing: true, via: null,
      answers: { feeling: { id: 'very', label: 'Need it' }, uses: USES, want: 'Stop switching tabs.', describes: 'Other: Night-shift nurse', note: 'Is there a Mac app?' },
    },
  ],
  backing: 2,
  summary: {
    backers: 2,
    answered: 2,
    feeling: [
      { id: 'very', label: 'Need it', count: 1 },
      { id: 'somewhat', label: 'Nice to have', count: 1 },
      { id: 'support', label: 'Showing support', count: 0 },
    ],
    uses: [{ label: USES, count: 2 }],
    describes: [{ label: 'Freelancer', count: 1 }, { label: 'Other', count: 1 }],
    answers: [
      { backer: { name: 'Ada Lovelace', email: 'ada@example.com' }, feeling: 'Need it', uses: USES, want: 'Stop switching tabs.', describes: 'Other: Night-shift nurse', note: 'Is there a Mac app?' },
      { backer: null, feeling: 'Nice to have', uses: USES, want: 'Plan the morning.', describes: 'Freelancer', note: null },
    ],
  },
};

const NOBODY: FounderHomeBackers = {
  rows: [],
  backing: 0,
  summary: { backers: 0, answered: 0, feeling: VIEW.summary.feeling.map(entry => ({ ...entry, count: 0 })), uses: [], describes: [], answers: [] },
};

function kitOf(read: Partial<BackersRead> & { view: FounderHomeBackers | null }): HomeKit {
  const full: BackersRead = { state: 'ready', refresh: vi.fn(), ...read };
  return { ...FOUNDER_KIT, feedback: realFeedbackKit(full, 'c-real', 'Rivera Labs') };
}
const renderReal = (kit: HomeKit) => render(<HomeKitProvider value={kit}>
  <FounderFeedbackScreen campaignId="c-real" shopName="Rivera Labs’s Shop" onPage={() => undefined} />
</HomeKitProvider>);

describe('a real campaign’s Backers page', () => {
  it('lists its real backers in the table, newest first, with plan, amount, status and affiliate', () => {
    renderReal(kitOf({ view: VIEW }));
    const table = within(screen.getByRole('region', { name: 'Backers' }));
    expect(table.getAllByRole('columnheader').map(head => head.textContent)).toEqual([
      'Backer', 'Plan', 'Amount', 'Status', 'Reserved', 'Affiliate', 'Needs it?', 'Currently uses', 'Request', 'Question',
    ]);
    const rows = table.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    // Newest first: the one who canceled, then the one who came through an affiliate, then the one charged.
    expect(within(rows[0]!).getByText('gone@example.com')).toBeTruthy();
    expect(within(rows[0]!).getByText('Canceled')).toBeTruthy();
    expect(within(rows[0]!).getByText('$25.00')).toBeTruthy();
    expect(within(rows[0]!).getByText('Direct')).toBeTruthy();
    expect(within(rows[1]!).getByText('grace@example.com')).toBeTruthy();
    expect(within(rows[1]!).getByText('@rosa.builds')).toBeTruthy();
    expect(within(rows[1]!).getByText('Reserved')).toBeTruthy();
    // Kept private: no answers beside their row.
    expect(within(rows[1]!).getAllByLabelText('Not shared')).toHaveLength(4);
    const ada = within(rows[2]!);
    expect(ada.getByText('Ada Lovelace')).toBeTruthy();
    expect(ada.getByText('ada@example.com')).toBeTruthy();
    expect(ada.getByText('Team plan')).toBeTruthy();
    expect(ada.getByText('$90.00')).toBeTruthy();
    expect(ada.getByText('Charged').className).toContain('home-fb-need--needs');
    expect(ada.getByText('Need it')).toBeTruthy();
    expect(ada.getByText('Stop switching tabs.')).toBeTruthy();
    expect(ada.getByText('Is there a Mac app?')).toBeTruthy();
    expect(ada.getByText(backerDay('2026-11-28T10:01:00.000Z'))).toBeTruthy();
    // Known only by their email, it stands in the name's place on one line.
    expect(within(rows[1]!).getByText('grace@example.com').className).toContain('is-email');

    expect(table.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['All3', 'Backing2', 'Through an affiliate1', 'No longer backing1']);
    expect(table.getByText('Showing 3 backers')).toBeTruthy();
    // The download is the list Proovd composes, not one made in the browser.
    expect(table.getByRole('link', { name: 'Export CSV' }).getAttribute('href')).toBe('/api/founder/campaigns/c-real/backers/export');
    // Nothing of the example's.
    expect(screen.queryByText('Jessica Miller')).toBeNull();
    expect(screen.queryByText('Example answers')).toBeNull();
  });

  it('narrows the table by tab and by search', () => {
    renderReal(kitOf({ view: VIEW }));
    const table = within(screen.getByRole('region', { name: 'Backers' }));
    fireEvent.click(table.getByRole('tab', { name: /Through an affiliate/ }));
    expect(table.getAllByRole('row').slice(1).map(row => row.textContent)).toEqual([expect.stringContaining('grace@example.com')]);
    fireEvent.click(table.getByRole('tab', { name: /All/ }));
    fireEvent.change(table.getByRole('searchbox', { name: 'Search backers or answers' }), { target: { value: 'mac app' } });
    expect(table.getAllByRole('row').slice(1).map(row => row.textContent)).toEqual([expect.stringContaining('Ada Lovelace')]);
  });

  it('draws the rest of the page from their answers, and leaves out what the checkout does not ask', () => {
    const { container } = renderReal(kitOf({ view: VIEW }));
    expect(screen.getAllByRole('region').map(region => region.getAttribute('aria-label'))).toEqual([
      'Backers', 'Sentiment overview', 'User recommendations', 'Who’s buying', 'Most backers currently use', 'Questions',
    ]);
    // Question 2, a share of the two who answered.
    const overview = within(screen.getByRole('region', { name: 'Sentiment overview' }));
    const texts = (selector: string) => Array.from(container.querySelectorAll(selector)).map(node => node.textContent);
    expect(texts('.home-feedback__percent')).toEqual(['50%', '50%', '0%']);
    expect(texts('.home-feedback__count')).toEqual(['(1)', '(1)', '(0)']);
    expect(container.querySelectorAll('.home-feedback__shape.is-filled')).toHaveLength(13 + 13);
    expect(overview.getByText('“Need it”')).toBeTruthy();
    expect(overview.getByText(USES)).toBeTruthy();
    expect(overview.getByRole('img', { name: '100% of backers' })).toBeTruthy();
    // What they want it to help them do, by name only where they allowed it, and nobody's age.
    const notes = within(screen.getByRole('region', { name: 'User recommendations' }));
    expect(notes.getByText('BACKERS EXPECT FROM RIVERA LABS...')).toBeTruthy();
    expect(notes.getByText('“Stop switching tabs.”')).toBeTruthy();
    expect(notes.getByText('Ada Lovelace')).toBeTruthy();
    expect(notes.getByText('Night-shift nurse')).toBeTruthy();
    expect(notes.getByText('A backer')).toBeTruthy();
    expect(container.querySelector('.home-fb-note__age')).toBeNull();
    // Who they are, and no ages.
    const buying = within(screen.getByRole('region', { name: 'Who’s buying' }));
    expect(buying.getByText('Freelancer')).toBeTruthy();
    expect(buying.queryByText('By Age')).toBeNull();
    // What they use, out of the two who answered.
    const tools = within(screen.getByRole('region', { name: 'Most backers currently use' }));
    expect(tools.getByText('2 Backers')).toBeTruthy();
    expect(tools.getByText('100%')).toBeTruthy();
    // Their questions have the card's buttons (2026-11-29), which do what they say (the test below).
    const questions = within(screen.getByRole('region', { name: 'Questions' }));
    expect(questions.getByText('“Is there a Mac app?”')).toBeTruthy();
    expect(questions.getByRole('button', { name: 'Answer' })).toBeTruthy();
    // In the dock's menu, in page order.
    fireEvent.keyDown(screen.getByRole('button', { name: 'All Backers' }), { key: 'Enter' });
    expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual([
      'All Backers', 'Data overview', 'User Recommendations', 'Who’s Buying', 'Current Tools', 'Questions',
    ]);
  });

  it('answers a backer’s question into the FAQ and to the backers as an update, and opens on it after (2026-11-29)', async () => {
    const refresh = vi.fn();
    const sent = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      faq: { id: 'faq-1', question: 'Is there a Mac app?', answer: 'Yes, from the day it opens.' }, update: 'posted',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    renderReal(kitOf({ view: { ...VIEW, community: 'https://discord.gg/rivera' }, refresh }));
    const questions = within(screen.getByRole('region', { name: 'Questions' }));
    // The Discord link is the campaign's own.
    expect(questions.getByRole('link', { name: /discuss in Discord/ }).getAttribute('href')).toBe('https://discord.gg/rivera');
    fireEvent.click(questions.getByRole('button', { name: 'Answer' }));
    expect(questions.getByText('To your 2 backers')).toBeTruthy();
    fireEvent.change(questions.getByRole('textbox', { name: /Your answer to/ }), { target: { value: 'Yes, from the day it opens.' } });
    fireEvent.click(questions.getByRole('button', { name: 'Publish to FAQ' }));
    expect(await questions.findByText('In your FAQ, and posted to your backers')).toBeTruthy();
    expect(questions.getByText('Yes, from the day it opens.')).toBeTruthy();
    const [url, init] = sent.mock.calls[0]!;
    expect(String(url)).toBe('/api/founder/campaigns/c-real/home/backers/answers');
    // The backer's own words, without the card's quote marks.
    expect(JSON.parse(String(init?.body))).toEqual({ question: 'Is there a Mac app?', answer: 'Yes, from the day it opens.', update: true });
    // Read again, so the FAQ comes back with the rest.
    expect(refresh).toHaveBeenCalled();
    cleanup();
    // Read back with its FAQ, the card opens on the answer.
    renderReal(kitOf({ view: { ...VIEW, faqs: [{ id: 'faq-1', question: 'Is there a Mac app?', answer: 'Yes, from the day it opens.' }] } }));
    const again = within(screen.getByRole('region', { name: 'Questions' }));
    expect(again.getByText('In your FAQ')).toBeTruthy();
    expect(again.getByRole('button', { name: 'Edit answer' })).toBeTruthy();
  });

  it('says why an answer was not saved, in the card', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      error: 'needs_review', whatHappened: 'This answer names date, which is a promise your campaign already makes, so it can’t go into your FAQ from here.', next: 'Answer without it, or ask Proovd to change it from Manage Shop.',
    }), { status: 422, headers: { 'content-type': 'application/json' } }));
    renderReal(kitOf({ view: VIEW }));
    const questions = within(screen.getByRole('region', { name: 'Questions' }));
    fireEvent.click(questions.getByRole('button', { name: 'Answer' }));
    fireEvent.change(questions.getByRole('textbox', { name: /Your answer to/ }), { target: { value: 'In March 2027.' } });
    fireEvent.click(questions.getByRole('button', { name: 'Publish to FAQ' }));
    expect((await questions.findByRole('alert')).textContent).toContain('Answer without it, or ask Proovd');
    // Still open, with what they wrote.
    expect((questions.getByRole('textbox', { name: /Your answer to/ }) as HTMLTextAreaElement).value).toBe('In March 2027.');
  });

  it('is its table alone, saying so, before anybody has reserved', () => {
    renderReal(kitOf({ view: NOBODY }));
    expect(screen.getAllByRole('region').map(region => region.getAttribute('aria-label'))).toEqual(['Backers']);
    expect(screen.getByText('Nobody has reserved yet. Backers show here as they reserve on your campaign page.')).toBeTruthy();
    expect(screen.queryByText('Jessica Miller')).toBeNull();
  });

  it('says when the backers could not be read, and asks again when told to', () => {
    const refresh = vi.fn();
    renderReal(kitOf({ state: 'failed', view: null, refresh }));
    // The page asks once as it opens.
    expect(refresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('shows real backers even before a post is accepted, and the waiting page while there are none', () => {
    const waiting = [{ word: 'Posting', tone: 'mint' as const, photos: [] }];
    window.sessionStorage.setItem('proovd:founder-home:c-real:page', 'feedback');
    const pages = (kit: HomeKit) => <HomeKitProvider value={kit}><FounderHomePages campaignId="c-real" shopName="Rivera Labs’s Shop" waiting={waiting} /></HomeKitProvider>;
    const { rerender } = render(pages(kitOf({ view: VIEW })));
    expect(within(screen.getByRole('region', { name: 'Backers' })).getByText('Ada Lovelace')).toBeTruthy();
    rerender(pages(kitOf({ view: NOBODY })));
    expect(screen.queryByRole('region', { name: 'Backers' })).toBeNull();
  });

  it('says what the backers are doing, not an empty table, once posts are up and nobody has reserved yet (2026-11-29)', () => {
    vi.useFakeTimers();
    try {
      window.sessionStorage.setItem('proovd:founder-home:c-real:page', 'feedback');
      const refresh = vi.fn();
      render(<HomeKitProvider value={kitOf({ view: NOBODY, refresh })}><FounderHomePages campaignId="c-real" shopName="Rivera Labs’s Shop" waiting={null} /></HomeKitProvider>);
      expect(screen.queryByRole('region', { name: 'Backers' })).toBeNull();
      expect(document.body.textContent).toContain('Your backers’ thoughts are');
      expect(document.body.textContent).toContain('once someone reserves on your campaign page');
      // It keeps asking, so the first backer shows without a reload.
      const before = refresh.mock.calls.length;
      act(() => { vi.advanceTimersByTime(15_000); });
      expect(refresh.mock.calls.length).toBeGreaterThan(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the sample campaign’s example as it is', () => {
    render(<FounderFeedbackScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    expect(screen.getAllByRole('region')).toHaveLength(7);
    expect(within(screen.getByRole('region', { name: 'Backers' })).getByText('Jessica Miller')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Backers' })).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['All1,284', 'Needs it702', 'Asked a question318']);
  });
});

describe('how a row says its amount and its day', () => {
  it('says the amount in the currency reserved in, and the year only when it is not this one', () => {
    expect(backerAmount({ amountCents: '9000', currency: 'USD' })).toBe('$90.00');
    expect(backerAmount({ amountCents: '123456', currency: 'USD' })).toBe('$1,234.56');
    const now = new Date('2026-11-29T12:00:00.000Z');
    expect(backerDay('2026-11-28T12:00:00.000Z', now)).toBe('Nov 28');
    expect(backerDay('2025-12-30T12:00:00.000Z', now)).toBe('Dec 30, 2025');
    expect(backerDay('not a day', now)).toBe('');
  });
});

describe('what the page says of the answers', () => {
  it('turns counts into shares of those who answered, and the checkout’s questions into the page’s screens', () => {
    const content = realFeedbackContent(VIEW);
    expect(content.reasons).toEqual([]);
    expect(content.tools).toEqual([{ label: USES, share: 100 }]);
    expect(content.insights).toEqual([
      { label: 'Most backers feel', answer: '“Need it”', share: 50 },
      { label: 'Most backers currently use', answer: USES, share: 100 },
      { label: 'Who’s buying', answer: 'Freelancer', share: 50 },
    ]);
    expect(content.notes.map(note => [note.name, note.quote])).toEqual([['Ada Lovelace', '“Stop switching tabs.”'], ['A backer', '“Plan the morning.”']]);
    expect(content.questions.map(question => question.question)).toEqual(['“Is there a Mac app?”']);
    expect(realFeedbackContent(null)).toMatchObject({ notes: [], tools: [], questions: [], insights: [] });
  });

  it('keeps a long list to the rows the screen has, the rest together', () => {
    const many = { ...VIEW, summary: { ...VIEW.summary, answered: 10, uses: Array.from({ length: 8 }, (_, index) => ({ label: `Tool ${index + 1}`, count: index < 2 ? 2 : 1 })) } };
    const tools = realFeedbackContent(many).tools;
    expect(tools).toHaveLength(6);
    // Five kept (2, 2, 1, 1, 1 of 10); the last three together are 3 of 10.
    expect(tools[5]).toEqual({ label: 'Everything else', share: 30 });
  });
});

describe('reading a campaign’s backers', () => {
  it('reads them once it opens, keeps what it read, and says when it could not', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ backers: VIEW }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useCampaignBackers('c-real', true));
    expect(result.current?.state).toBe('loading');
    await waitFor(() => expect(result.current?.state).toBe('ready'));
    expect(result.current?.view?.rows).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledWith('/api/founder/campaigns/c-real/home/backers', expect.objectContaining({ credentials: 'same-origin' }));

    // A failed read after a good one keeps the good one.
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    await act(async () => { result.current!.refresh(); });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(result.current?.state).toBe('ready');
    expect(result.current?.view?.rows).toHaveLength(3);
  });

  it('says it could not read them, before it ever has', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })));
    const { result } = renderHook(() => useCampaignBackers('c-real', true));
    await waitFor(() => expect(result.current?.state).toBe('failed'));
  });

  it('reads nothing for the sample campaign or a demo', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useCampaignBackers('reference', false));
    expect(result.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
