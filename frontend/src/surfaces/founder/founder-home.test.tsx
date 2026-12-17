import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FounderHomePages, FounderHomeScreen } from './FounderHome.js';
import { FounderFeedbackScreen } from './FounderHomeFeedback.js';
import { pageButtons } from './FounderHomeBackersTable.js';
import { barWidths } from './FounderHomePayoutsBalance.js';
import { PAYOUT_BALANCE, dollars, payoutBalance, withdrawalDay } from './founder-payouts-data.js';
import { BACKERS_TOTAL, backersCsv, buildBackers, filterBackers } from './founder-feedback-data.js';
import { FounderMoneyScreen } from './FounderHomeMoney.js';
import { HomePageNav } from './FounderHomeNotifications.js';
import { raisedArea } from './FounderHomeRaised.js';
import { GLINT_SPEED, PILL_GLINT_EVERY, PILL_GLINT_SWEEP, glintLoop } from './FounderHomeLeaderboard.js';
import { historyDay } from './FounderHomeHistory.js';
import { creatorSeries } from './FounderHomePerformance.js';
import { bonusAt, bonusPosition } from './FounderHomeRelationship.js';
import { aroundFrame, settleTarget } from './FounderHomeScreens.js';
import { BACKER_INSIGHTS, BACKER_SENTIMENT, SENTIMENT_SHAPES, filledShapes, sentimentPercent, LEADERBOARD, MONEY_PROGRESS, MONEY_PROGRESS_SHOWN, MONEY_RAISED, PROGRESS_BARS, RAISED_POINTS, axisStep, dollarsAndCents, litBars, ordinal, raisedPointTime, channelPartsFor, creatorPartsFor, formatPartTotal, formatShare, formatTotal, HOME_CHANNELS, HOME_CREATORS, HOME_POST_IDS, partsFor, seriesFor } from './founder-home-data.js';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe('backers feedback', () => {
  it('turns each answer’s count into a share, and the share into shapes of four percent each', () => {
    expect(BACKER_SENTIMENT.map(sentiment => sentimentPercent(sentiment.count))).toEqual([44, 38, 18]);
    expect([44, 38, 18].map(filledShapes)).toEqual([11, 10, 5]);
    expect(filledShapes(100)).toBe(SENTIMENT_SHAPES);
  });

  it('opens from the side menu', () => {
    render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    expect(screen.getByRole('button', { name: 'Backers Feedback' }).getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Backers Feedback' }));
    expect(screen.getByRole('region', { name: 'Sentiment overview' })).toBeTruthy();
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:page')).toBe('feedback');
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    expect(screen.getByRole('button', { name: 'Backers Feedback' }).getAttribute('aria-current')).toBe('page');
  });

  it('shows how backers feel and what most of them said', () => {
    const { container } = render(<FounderFeedbackScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const overview = within(screen.getByRole('region', { name: 'Sentiment overview' }));
    expect(overview.getByText('Sentiment Overview')).toBeTruthy();
    expect(overview.getByText('44%')).toBeTruthy();
    expect(overview.getByText('(52)')).toBeTruthy();
    expect(overview.getByText('backed to show support / don’t necessarily need it')).toBeTruthy();
    const grids = Array.from(container.querySelectorAll('.home-feedback__grid'));
    expect(grids.map(grid => grid.querySelectorAll('.home-feedback__shape').length)).toEqual([25, 25, 25]);
    expect(grids.map(grid => grid.querySelectorAll('.is-filled').length)).toEqual([11, 10, 5]);
    expect(container.querySelectorAll('.home-feedback__col--heart svg')).toHaveLength(25);
    for (const insight of BACKER_INSIGHTS) {
      expect(overview.getByText(insight.label)).toBeTruthy();
      expect(overview.getByText(insight.answer)).toBeTruthy();
      expect(overview.getByRole('img', { name: `${insight.share}% of backers` })).toBeTruthy();
    }
  });

  const renderFeedback = () => render(<FounderFeedbackScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);

  it('opens on every backer, then goes on through the overview and the rest', () => {
    renderFeedback();
    expect(screen.getAllByRole('region').map(region => region.getAttribute('aria-label'))).toEqual([
      'Backers', 'Sentiment overview', 'User recommendations', 'Who’s buying', 'Reasons to back', 'Most backers currently use', 'Questions',
    ]);
    const titles: [string, string][] = [
      ['User recommendations', 'User Recommendations'],
      ['Who’s buying', 'Who’s Buying'],
      ['Reasons to back', 'Reasons To Back'],
      ['Most backers currently use', 'Most Backers Currently Use'],
      ['Questions', 'Questions'],
    ];
    for (const [region, title] of titles) expect(within(screen.getByRole('region', { name: region })).getByText(title)).toBeTruthy();
  });

  it('names every screen in the dock’s menu, in page order, and jumps to the one picked', () => {
    renderFeedback();
    fireEvent.keyDown(screen.getByRole('button', { name: 'All Backers' }), { key: 'Enter' });
    expect(screen.getByRole('menu', { name: 'Sections' })).toBeTruthy();
    expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual([
      'All Backers', 'Data overview', 'User Recommendations', 'Who’s Buying', 'Reasons To Back', 'Current Tools', 'Questions',
    ]);
    expect(screen.getByRole('menuitemradio', { name: 'All Backers' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Questions' }));
    expect(screen.getByRole('button', { name: 'Questions' })).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Sections' })).toBeNull();
  });

  it('steps the notes along one card at a time, stopping at either end', () => {
    const { container } = renderFeedback();
    const notes = within(screen.getByRole('region', { name: 'User recommendations' }));
    const track = container.querySelector<HTMLElement>('.home-fb-track--notes')!;
    expect(notes.getByText('08 NOTES')).toBeTruthy();
    expect(notes.getAllByRole('listitem')).toHaveLength(8);
    const back = notes.getByRole('button', { name: 'Previous' }) as HTMLButtonElement;
    const next = notes.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(back.disabled).toBe(true);
    for (let step = 0; step < 7; step += 1) fireEvent.click(next);
    expect(track.style.getPropertyValue('--at')).toBe('5');
    expect(next.disabled).toBe(true);
    fireEvent.click(back);
    expect(track.style.getPropertyValue('--at')).toBe('4');
  });

  it('lets a row of cards be grabbed and dragged along, without clicking the card it started on', () => {
    // jsdom lays nothing out, so each card stands 500px after the last.
    const offsetLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get(this: HTMLElement) { return this.matches('.home-fb-note, .home-fb-question') ? Number(this.style.getPropertyValue('--i')) * 500 : 0; },
    });
    try {
      const { container } = renderFeedback();
      const pointer = (target: Element, type: string, clientX: number) => fireEvent(target, new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY: 300 }));
      const track = container.querySelector<HTMLElement>('.home-fb-track--questions')!;
      const answer = within(screen.getByRole('region', { name: 'Questions' })).getAllByRole('button', { name: 'Answer' })[0]!;

      pointer(answer, 'pointerdown', 700);
      pointer(answer, 'pointermove', 400);
      expect(track.className).toContain('is-dragging');
      expect(document.documentElement.className).toContain('is-grabbing');
      pointer(answer, 'pointerup', 400);
      fireEvent.click(answer);
      expect(document.documentElement.className).not.toContain('is-grabbing');
      expect(Number(track.style.getPropertyValue('--at'))).toBeGreaterThan(0);
      expect(container.querySelector('.home-fb-question.is-open')).toBeNull();

      // A press that doesn't move is still a click.
      fireEvent.click(within(screen.getByRole('region', { name: 'Questions' })).getAllByRole('button', { name: 'Answer' })[0]!);
      expect(container.querySelector('.home-fb-question.is-open')).not.toBeNull();
    } finally {
      if (offsetLeft) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', offsetLeft);
    }
  });

  it('lights the occupation and the age pointed at', () => {
    renderFeedback();
    const buying = within(screen.getByRole('region', { name: 'Who’s buying' }));
    const row = (label: string) => buying.getByText(label).closest('li')!;
    expect(row('Software & tech').className).toContain('is-active');
    fireEvent.pointerEnter(row('Healthcare'));
    expect(row('Healthcare').className).toContain('is-active');
    expect(row('Software & tech').className).not.toContain('is-active');
    const age = (label: string) => buying.getByText(label).closest('li')!;
    expect(age('25—34').className).toContain('is-active');
    fireEvent.pointerEnter(age('55+'));
    expect(age('55+').className).toContain('is-active');
    fireEvent.pointerLeave(buying.getByRole('list', { name: 'Backers by age' }));
    expect(age('25—34').className).toContain('is-active');
  });

  it('swaps a reason into the headline when it is picked', () => {
    const { container } = renderFeedback();
    const reasons = within(screen.getByRole('region', { name: 'Reasons to back' }));
    const quote = () => container.querySelector('.home-fb-reason__quote')!.textContent;
    expect(quote()).toBe('“Stop chasing payments myself”');
    fireEvent.click(reasons.getByRole('button', { name: '17% Catch subscriptions before they renew. Show it large' }));
    expect(quote()).toBe('“Catch subscriptions before they renew”');
    expect(reasons.getByRole('button', { name: '31% Stop chasing payments myself. Show it large' })).toBeTruthy();
    expect(reasons.getAllByRole('button')).toHaveLength(5);
  });

  it('answers a backer’s question into the FAQ, and remembers it', () => {
    const { unmount } = renderFeedback();
    const questions = within(screen.getByRole('region', { name: 'Questions' }));
    expect(questions.getAllByRole('link', { name: /or discuss in Discord/ })).toHaveLength(5);
    fireEvent.click(questions.getAllByRole('button', { name: 'Answer' })[0]!);
    const field = questions.getByRole('textbox', { name: /Your answer to “Will this include bank sync/ });
    const publish = questions.getByRole('button', { name: 'Publish to FAQ' }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'Yes, credit unions are supported at launch.' } });
    fireEvent.click(questions.getByRole('checkbox'));
    fireEvent.click(publish);
    expect(questions.getByText('In the FAQ')).toBeTruthy();
    expect(questions.getByText('Yes, credit unions are supported at launch.')).toBeTruthy();
    expect(JSON.parse(window.sessionStorage.getItem('proovd:founder-home:reference:faq-answers')!)).toEqual({
      'credit-unions': { text: 'Yes, credit unions are supported at launch.', inUpdate: false },
    });
    unmount();
    renderFeedback();
    const again = within(screen.getByRole('region', { name: 'Questions' }));
    expect(again.getByText('Yes, credit unions are supported at launch.')).toBeTruthy();
    fireEvent.click(again.getByRole('button', { name: 'Edit answer' }));
    expect((again.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Yes, credit unions are supported at launch.');
    fireEvent.click(again.getByRole('button', { name: 'Cancel' }));
    expect(again.queryByRole('textbox')).toBeNull();
    expect(again.getAllByRole('button', { name: 'Answer' })).toHaveLength(4);
  });

  it('pages, filters and searches the backers table', () => {
    renderFeedback();
    const table = within(screen.getByRole('region', { name: 'Backers' }));
    const names = () => table.getAllByRole('row').slice(1).map(row => row.querySelector('.home-fb-backer__name')?.textContent);
    expect(table.getByText('Showing 1,284 backers')).toBeTruthy();
    expect(names()).toEqual(['Jessica Miller', 'Tyler Johnson', 'Madison Brooks', 'Ashley Carter', 'Michael Thompson', expect.any(String)]);
    fireEvent.click(table.getByRole('button', { name: '2' }));
    expect(table.getByRole('button', { name: '2' }).getAttribute('aria-current')).toBe('page');
    expect(names()).not.toContain('Jessica Miller');
    fireEvent.click(table.getByRole('button', { name: '214' }));
    expect((table.getByRole('button', { name: 'Next ›' }) as HTMLButtonElement).disabled).toBe(true);
    const tabs = table.getAllByRole('tab');
    expect(tabs.map(tab => tab.textContent)).toEqual(['All1,284', 'Needs it702', 'Asked a question318']);
    fireEvent.click(tabs[1]!);
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(table.getByText('Showing 702 backers')).toBeTruthy();
    expect(table.getByRole('button', { name: '1' }).getAttribute('aria-current')).toBe('page');
    fireEvent.change(table.getByRole('searchbox', { name: 'Search backers or answers' }), { target: { value: 'jessica.miller' } });
    expect(table.getByText('Showing 1 backer')).toBeTruthy();
    expect(names()).toEqual(['Jessica Miller']);
    fireEvent.change(table.getByRole('searchbox'), { target: { value: 'nobody at all' } });
    expect(table.getByText('No backers match that.')).toBeTruthy();
  });

  it('exports the backers shown as a CSV, and opens the table out to the window', () => {
    const created = vi.fn(() => 'blob:backers');
    const urls = URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    const saved = { create: urls.createObjectURL, revoke: urls.revokeObjectURL };
    urls.createObjectURL = created;
    urls.revokeObjectURL = () => undefined;
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { expect(this.download).toBe('backers-asked.csv'); });
    try {
      const { container } = renderFeedback();
      const table = within(screen.getByRole('region', { name: 'Backers' }));
      fireEvent.click(table.getAllByRole('tab')[2]!);
      vi.useFakeTimers();
      fireEvent.click(table.getByRole('button', { name: 'Export CSV' }));
      vi.runAllTimers();
      vi.useRealTimers();
      expect(created).toHaveBeenCalledTimes(1);
      expect(clicked).toHaveBeenCalledTimes(1);
      fireEvent.click(table.getByRole('button', { name: 'Expand table' }));
      expect(container.querySelector('.home-fb-table')!.className).toContain('is-expanded');
      expect(screen.getByRole('dialog', { name: 'All backers' })).toBeTruthy();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      vi.useRealTimers();
      clicked.mockRestore();
      urls.createObjectURL = saved.create;
      urls.revokeObjectURL = saved.revoke;
    }
  });
});

describe('payouts', () => {
  const PAGE_KEY = 'proovd:founder-home:reference:page';
  const READY_KEY = 'proovd:founder-home:reference:payouts';
  const renderPages = () => render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);

  it('opens from the side menu under a card that asks for payouts to be set up', () => {
    renderPages();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Payouts' }));
    expect(window.sessionStorage.getItem(PAGE_KEY)).toBe('payouts');
    const setup = within(screen.getByRole('dialog', { name: 'Setup payouts' }));
    expect(setup.getByText('Get paid straight to your bank, through your own Stripe account.')).toBeTruthy();
    expect(setup.getByText('Stripe will ask for your ID, tax details, and bank account.')).toBeTruthy();
    expect(setup.getByText('Your ID and bank details stay with Stripe, not Proovd.')).toBeTruthy();
    expect(setup.getByText('US bank accounts only, for now.')).toBeTruthy();
    expect(setup.getByRole('button', { name: 'Setup with Stripe' })).toBeTruthy();
    // The page waits underneath.
    expect(screen.getByRole('region', { name: 'How you get paid', hidden: true })).toBeTruthy();
  });

  it('goes back to the page it was opened from', () => {
    window.sessionStorage.setItem(PAGE_KEY, 'money');
    renderPages();
    fireEvent.click(within(screen.getByRole('region', { name: 'Money made' })).getByRole('link', { name: 'Withdraw' }));
    expect(screen.getByRole('dialog', { name: 'Setup payouts' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('region', { name: 'Money made' })).toBeTruthy();
    expect(window.sessionStorage.getItem(PAGE_KEY)).toBe('money');
  });

  it('sets up with Stripe, says so, and then shows how and when the founder gets paid', () => {
    window.sessionStorage.setItem(PAGE_KEY, 'payouts');
    renderPages();
    fireEvent.click(screen.getByRole('button', { name: 'Setup with Stripe' }));
    expect(screen.getByRole('heading', { name: 'You’re all set to get paid!' })).toBeTruthy();
    expect(window.sessionStorage.getItem(READY_KEY)).toBe('ready');
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Payouts' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    const how = within(screen.getByRole('region', { name: 'How you get paid' }));
    expect(how.getByText('Straight to your own Stripe account.')).toBeTruthy();
    const open = how.getByRole('link', { name: 'Open Stripe' });
    expect(open.getAttribute('target')).toBe('_blank');
    expect(open.getAttribute('href')).toContain('stripe.com');
    expect(how.getByText('57%')).toBeTruthy();
    expect(how.getByText('You keep')).toBeTruthy();
    expect(how.getByRole('img', { name: 'You keep 57%, Creator 35%, Proovd 8%' })).toBeTruthy();
    expect(how.getByText('Stripe’s card fee of 2.9% + 30¢ per charge comes out of your part.')).toBeTruthy();

    const when = within(screen.getByRole('region', { name: 'When you get paid' }));
    const steps = when.getAllByRole('listitem');
    expect(steps.map(step => step.querySelector('.home-pay__step-title')?.textContent)).toEqual(['Target met', 'Build', 'Check', 'Final notice', 'Charge', 'Payout']);
    expect(steps[1]!.getAttribute('aria-current')).toBe('step');
    expect(within(steps[1]!).getByText('Now')).toBeTruthy();
    expect(steps.filter(step => step.className.includes('is-done'))).toHaveLength(2);
  });

  it('moves on from “all set” by itself, and doesn’t ask again this visit', () => {
    vi.useFakeTimers();
    try {
      window.sessionStorage.setItem(PAGE_KEY, 'payouts');
      const { unmount } = renderPages();
      fireEvent.click(screen.getByRole('button', { name: 'Setup with Stripe' }));
      expect(screen.getByRole('heading', { name: 'You’re all set to get paid!' })).toBeTruthy();
      act(() => { vi.advanceTimersByTime(3000); });
      expect(screen.getByRole('region', { name: 'When you get paid' })).toBeTruthy();
      unmount();
      renderPages();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('region', { name: 'How you get paid' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens on how much is the founder’s: projected, available, withdrawn, and each withdrawal', () => {
    window.sessionStorage.setItem(PAGE_KEY, 'payouts');
    window.sessionStorage.setItem(READY_KEY, 'ready');
    renderPages();
    const regions = screen.getAllByRole('region').map(region => region.getAttribute('aria-label'));
    expect(regions.slice(0, 3)).toEqual(['How much you have', 'How you get paid', 'When you get paid']);
    const money = within(screen.getByRole('region', { name: 'How much you have' }));
    expect(money.getByText('$3,240 ready to withdraw.')).toBeTruthy();
    expect(money.getByRole('link', { name: 'Withdraw' }).getAttribute('href')).toBe('https://dashboard.stripe.com/payouts');
    const figures = within(money.getByRole('list', { name: 'Your money' })).getAllByRole('listitem').map(item => item.querySelector('.home-pay__amount')?.textContent);
    expect(figures).toEqual(['$24,500Projected', '$3,240Available', '$4,000Withdrawn']);
    expect(money.getByRole('img', { name: 'Withdrawn $4,000, Available $3,240, Still to come $17,260' })).toBeTruthy();
    const rows = within(money.getByRole('list', { name: 'Withdrawal history' })).getAllByRole('listitem');
    expect(rows.map(row => row.textContent)).toEqual([
      'Nov 8, 2026To Chase •••• 4821$1,500.00In transit',
      'Oct 31, 2026To Chase •••• 4821$1,500.00Paid',
      'Oct 24, 2026To Chase •••• 4821$1,000.00Paid',
    ]);
  });

  it('adds up the balance and gives every part of its bar room for its words', () => {
    expect(PAYOUT_BALANCE).toEqual({ projected: 24_500, available: 3_240, withdrawn: 4_000, toCome: 17_260 });
    expect(payoutBalance(1_000, 800, [{ id: 'a', date: '2026-01-01', amount: 500, status: 'paid', bank: 'x' }]).toCome).toBe(0);
    const widths = barWidths([4_000, 3_240, 17_260]);
    expect(widths.every(width => width >= 250)).toBe(true);
    expect(Math.round(widths.reduce((sum, width) => sum + width, 0))).toBe(1514);
    expect(barWidths([1, 1, 1]).map(Math.round)).toEqual([505, 505, 505]);
    expect(dollars(24_500)).toBe('$24,500');
    expect(dollars(1_500, 'always')).toBe('$1,500.00');
    expect(withdrawalDay('2026-11-08')).toBe('Nov 8, 2026');
  });

  it('closes the card with Escape, as Back does', () => {
    window.sessionStorage.setItem(PAGE_KEY, 'feedback');
    renderPages();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Payouts' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Setup payouts' }), { key: 'Escape' });
    expect(window.sessionStorage.getItem(PAGE_KEY)).toBe('feedback');
  });
});

describe('manage shop', () => {
  it('opens the invite flow’s campaign editor from the side menu, hosted by the homepage', () => {
    render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Manage Shop' }));
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:page')).toBe('shop');
    const editor = screen.getByTitle('Your campaign page and editor') as HTMLIFrameElement;
    expect(editor.getAttribute('src')).toBe('/campaign-reference/editor.html?campaign=reference&host=home');
    expect(screen.getByRole('status').textContent).toContain('Opening your shop…');
    // Once the page inside says it's drawn, the waiting screen goes.
    act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'proovd:campaign:ready' }, origin: window.location.origin, source: editor.contentWindow })); });
    expect(screen.queryByRole('status')).toBeNull();
    // The homepage's menu is still to hand.
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeTruthy();
  });

  const SHOP_PAGE = 'proovd:founder-home:reference:page';
  const openShop = () => {
    window.sessionStorage.setItem(SHOP_PAGE, 'shop');
    render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);
    const editor = screen.getByTitle('Your campaign page and editor') as HTMLIFrameElement;
    const fromEditor = (data: Record<string, unknown>) => act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, origin: window.location.origin, source: editor.contentWindow }));
    });
    fromEditor({ type: 'proovd:campaign:ready', count: 0 });
    return { editor, fromEditor };
  };

  it('opens its own page from the editor’s Pricing, FAQs & more button, with the invite flow’s editors in tabs', () => {
    const { fromEditor } = openShop();
    fromEditor({ type: 'proovd:campaign:manage' });
    const tabs = within(screen.getByRole('navigation', { name: 'Manage shop' })).getAllByRole('button');
    expect(tabs.map(tab => tab.textContent)).toEqual(['Pricing', 'FAQs', 'Post an update', 'Community link']);
    expect(tabs[0]!.getAttribute('aria-current')).toBe('page');
    // Pricing is the invite flow's plans editor, holding the shop's plans.
    expect((screen.getAllByRole('textbox', { name: 'Plan name' }) as HTMLInputElement[]).map(input => input.value)).toEqual(['Early access', 'Creator']);
    fireEvent.click(tabs[1]!);
    expect(screen.getByRole('heading', { name: 'Edit your FAQs.' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'FAQ 1 Title' }) as HTMLInputElement).value).toBe('When will I get access?');
    fireEvent.click(tabs[3]!);
    expect(screen.getByRole('heading', { name: 'Backers need a community' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to my campaign' }));
    expect(screen.queryByRole('navigation', { name: 'Manage shop' })).toBeNull();
  });

  it('says once that edits go to Proovd for approval, and marks them not approved', () => {
    const { fromEditor } = openShop();
    fromEditor({ type: 'proovd:campaign:manage' });
    expect(screen.queryByText('Updates not approved yet')).toBeNull();
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Plan name' })[0]!, { target: { value: 'Founding backer' } });
    expect(screen.getByText('Edits go to the Proovd team for approval first.')).toBeTruthy();
    expect(screen.getByText('Updates not approved yet')).toBeTruthy();
    expect(JSON.parse(window.sessionStorage.getItem('proovd:founder-home:reference:shop-edits')!).plans[0].title).toBe('Founding backer');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Edits go to the Proovd team for approval first.')).toBeNull();
    // Only the first time: an edit made in the editor doesn't bring it back.
    fromEditor({ type: 'proovd:campaign:edited', count: 1 });
    expect(screen.queryByText('Edits go to the Proovd team for approval first.')).toBeNull();
    window.localStorage.clear();
  });

  it('shows the toast for a first edit made in the campaign editor too', () => {
    const { fromEditor } = openShop();
    fromEditor({ type: 'proovd:campaign:edited', count: 1 });
    expect(screen.getByText('Edits go to the Proovd team for approval first.')).toBeTruthy();
    window.localStorage.clear();
  });

  it('posts an update for approval', () => {
    const { fromEditor } = openShop();
    fromEditor({ type: 'proovd:campaign:manage' });
    fireEvent.click(screen.getByRole('button', { name: 'Post an update' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    expect(screen.getByRole('alert').textContent).toBe('Give your update a title.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Update title' }), { target: { value: 'Week two' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Update' }), { target: { value: 'The captions now follow your brand colours.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    const sent = within(screen.getByRole('list', { name: 'Your updates' })).getAllByRole('listitem');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.textContent).toContain('Week two');
    expect(sent[0]!.textContent).toContain('Not approved yet');
    window.localStorage.clear();
  });
});

describe('backers table data', () => {
  it('builds every backer the same way each time, the design’s five first', () => {
    const backers = buildBackers();
    expect(backers).toHaveLength(BACKERS_TOTAL);
    expect(backers.slice(0, 5).map(backer => backer.name)).toEqual(['Jessica Miller', 'Tyler Johnson', 'Madison Brooks', 'Ashley Carter', 'Michael Thompson']);
    expect(filterBackers(backers, 'needs', '')).toHaveLength(702);
    expect(filterBackers(backers, 'asked', '')).toHaveLength(318);
    expect(buildBackers()).toEqual(backers);
  });

  it('searches every answer, ignoring case, within the tab picked', () => {
    const backers = buildBackers();
    const found = filterBackers(backers, 'all', '  CREDIT UNION ');
    expect(found.length).toBeGreaterThan(0);
    expect(found.every(backer => `${backer.question} ${backer.comment} ${backer.request}`.toLowerCase().includes('credit union'))).toBe(true);
    expect(filterBackers(backers, 'needs', 'nice to have')).toEqual([]);
  });

  it('writes a CSV with a header and quotes what needs quoting', () => {
    const [first] = buildBackers();
    const lines = backersCsv([{ ...first!, comment: 'Fast, "simple" and clear' }]).split('\n');
    expect(lines[0]).toBe('Backer,Email,Profession,Age,Needs it?,Currently uses,Reason to back,Request,Question,Comment');
    expect(lines[1]!.startsWith('Jessica Miller,jessica.miller@example.com,Nurse,31,Needs it,')).toBe(true);
    expect(lines[1]!.endsWith(',"Fast, ""simple"" and clear"')).toBe(true);
  });

  it('shows the first pages, the pages round the current one, and the last', () => {
    expect(pageButtons(1, 214)).toEqual([1, 2, 3, 'gap', 214]);
    expect(pageButtons(50, 214)).toEqual([1, 2, 3, 'gap', 49, 50, 51, 'gap', 214]);
    expect(pageButtons(214, 214)).toEqual([1, 2, 3, 'gap', 213, 214]);
    expect(pageButtons(4, 214)).toEqual([1, 2, 3, 4, 5, 'gap', 214]);
    expect(pageButtons(1, 1)).toEqual([1]);
  });
});

describe('money raised', () => {
  const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));

  it('writes whole dollars without separators and the cents apart, as the design sets them', () => {
    expect(dollarsAndCents(50_000)).toEqual({ dollars: '$50000', cents: '.00' });
    expect(dollarsAndCents(24_500.5)).toEqual({ dollars: '$24500', cents: '.50' });
    expect(dollarsAndCents(0.07)).toEqual({ dollars: '$0', cents: '.07' });
  });

  it('opens Money Raised from the side menu and goes back to Reach', () => {
    render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);
    expect(screen.getByRole('tablist', { name: 'Charts' })).toBeTruthy();
    openMenu();
    // Every section opens its page now.
    for (const section of ['Money Raised', 'Backers Feedback', 'Manage Shop', 'Payouts']) {
      expect(screen.getByRole('button', { name: section }).getAttribute('aria-disabled')).toBeNull();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Money Raised' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('region', { name: 'Money made' })).toBeTruthy();
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:page')).toBe('money');

    openMenu();
    expect(screen.getByRole('button', { name: 'Money Raised' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Reach' }).getAttribute('aria-current')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reach' }));
    expect(screen.getByRole('tablist', { name: 'Charts' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Money made' })).toBeNull();
  });

  it('opens on the page it was last on', () => {
    window.sessionStorage.setItem('proovd:founder-home:reference:page', 'money');
    render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);
    expect(screen.getByRole('region', { name: 'Money made' })).toBeTruthy();
  });

  it('shows the total, the founder’s cut and how the money splits', () => {
    render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const money = within(screen.getByRole('region', { name: 'Money made' }));
    expect(money.getByText('Total raised')).toBeTruthy();
    expect(money.getByText('$50000')).toBeTruthy();
    expect(money.getByText('Day 13 of Campaign')).toBeTruthy();
    expect(money.getByText('$24500')).toBeTruthy();
    expect(money.getAllByText('.00')).toHaveLength(2);
    expect(money.getByText('(Your Cut)')).toBeTruthy();
    expect(money.getByRole('img', { name: 'Your Proovd card' })).toBeTruthy();
    expect(money.getByRole('link', { name: 'Withdraw' }).getAttribute('href')).toContain('payouts');
    expect(money.getByRole('group', { name: 'How the money splits: Mohab 57%, Content Creators 35%, Proovd 8%' })).toBeTruthy();
    expect(screen.getByText('Money Made')).toBeTruthy();
  });

  it('lights the progress bars to the share of the target raised, the whole row past it', () => {
    // The designs light 33 bars at 60% and 47 at 85%: the goal is the 55th.
    expect(litBars(60)).toBe(33);
    expect(litBars(85)).toBe(47);
    expect(litBars(100)).toBe(55);
    expect(litBars(120)).toBe(PROGRESS_BARS);
    expect(litBars(0)).toBe(0);
  });

  it('shows the sample campaign’s own Progress state unless the address asks for another', () => {
    render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const progress = within(screen.getByRole('region', { name: 'Progress' }));
    const card = progress.getByRole('group', { name: new RegExp(`^${MONEY_PROGRESS[MONEY_PROGRESS_SHOWN].title.replace(/[()!]/g, '\\$&')}`) });
    expect(card.classList.contains(`home-progress--${MONEY_PROGRESS_SHOWN}`)).toBe(true);
  });

  it('shows each Progress state the address asks for, its bars lit to the share raised', () => {
    const before = window.location.href;
    const expected = [
      { state: 'over', title: /^You’re Overperforming!/, note: 'With 1 day Left you’ve hit your target', raised: '120%', daily: '$250', lit: PROGRESS_BARS },
      { state: 'on-track', title: /^You’re on Track!/, note: 'With 3 days Left you’re likely to hit your target', raised: '85%', daily: '$158', lit: 47 },
      { state: 'under', title: /^You’re underperforming :\(/, note: '...But we can fix that look for tasks below', raised: '60%', daily: '$158', lit: 33 },
    ];
    try {
      for (const { state, title, note, raised, daily, lit } of expected) {
        window.history.replaceState(null, '', `?progress=${state}`);
        render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
        const card = screen.getByRole('group', { name: title });
        expect(card.classList.contains(`home-progress--${state}`)).toBe(true);
        expect(within(card).getByText(note)).toBeTruthy();
        expect(within(card).getByText(raised)).toBeTruthy();
        expect(within(card).getByText(daily)).toBeTruthy();
        expect(card.querySelectorAll('.home-progress__bar')).toHaveLength(PROGRESS_BARS);
        expect(card.querySelectorAll('.home-progress__bar.is-lit')).toHaveLength(lit);
        cleanup();
      }
    } finally {
      window.history.replaceState(null, '', before);
    }
  });

  it('lists the tasks under Progress, each opening the screen of Manage Shop it’s about', () => {
    // 2026-11-29, the owner: they went to the setup flow's pages ("it goes to the invite which is insane").
    const opened: string[] = [];
    render(<HomePageNav.Provider value={page => { opened.push(page); }}><FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} /></HomePageNav.Provider>);
    const tasks = within(screen.getByRole('region', { name: 'Tasks' }));
    expect(tasks.getByRole('heading', { name: 'We recommend doing some of these to boost your numbers...' })).toBeTruthy();
    expect(tasks.getByText('We provide you with learning material for each one for the smoothest possible experience')).toBeTruthy();
    expect(tasks.getAllByRole('button', { name: /^Go to task: / }).map(go => go.getAttribute('aria-label'))).toEqual([
      'Go to task: Strengthen your main reward',
      'Go to task: Improve your Hero Visual',
      'Go to task: Share an update with your current backers',
    ]);
    expect(tasks.queryAllByRole('link')).toHaveLength(0);
    fireEvent.click(tasks.getByRole('button', { name: 'Go to task: Strengthen your main reward' }));
    expect(opened).toEqual(['shop']);
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:shop-target')).toBe('pricing');
  });

  it('ticks a task off and keeps it ticked through a reload', () => {
    const first = render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const check = screen.getByRole('checkbox', { name: 'Done: Improve your Hero Visual' });
    expect(check.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(check);
    expect(check.getAttribute('aria-checked')).toBe('true');
    expect(check.closest('.home-tasks__row')?.classList.contains('is-done')).toBe(true);
    first.unmount();
    render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    expect(screen.getByRole('checkbox', { name: 'Done: Improve your Hero Visual' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Done: Improve your Hero Visual' }));
    expect(screen.getByRole('checkbox', { name: 'Done: Improve your Hero Visual' }).getAttribute('aria-checked')).toBe('false');
  });

  it('brings in more tasks from More Tasks and puts them away again', () => {
    render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const tasks = within(screen.getByRole('region', { name: 'Tasks' }));
    expect(tasks.getAllByRole('checkbox')).toHaveLength(3);
    fireEvent.click(tasks.getByRole('button', { name: 'More Tasks' }));
    expect(tasks.getAllByRole('checkbox')).toHaveLength(6);
    expect(tasks.getByRole('button', { name: 'Go to task: Answer your backers’ top questions in your FAQs' })).toBeTruthy();
    expect(tasks.getByRole('button', { name: 'Fewer Tasks' }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(tasks.getByRole('button', { name: 'Fewer Tasks' }));
    expect(tasks.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('draws every range’s money-raised area with the same commands, so one can turn into another', () => {
    const shape = (path: string) => path.replace(/-?\d+(\.\d+)?/g, '#');
    const areas = (['week', 'today', '3day'] as const).map(range => {
      expect(MONEY_RAISED[range].values).toHaveLength(RAISED_POINTS);
      return raisedArea(MONEY_RAISED[range].values, MONEY_RAISED[range].step);
    });
    expect(new Set(areas.map(shape)).size).toBe(1);
    expect(areas[0]!.startsWith('M107.00 733.00 C')).toBe(true);
    expect(areas[0]!.match(/C/g)).toHaveLength(RAISED_POINTS - 1);
    // Closed down to the x axis at both ends.
    expect(areas[0]!.endsWith('L939.50 733.00 L107.00 733.00 Z')).toBe(true);
  });

  it('ends each range’s line on its total, so the chart and the big figure agree', () => {
    for (const range of ['week', 'today', '3day'] as const) {
      const { values, total } = MONEY_RAISED[range];
      expect(values[0]).toBe(0);
      expect(values[values.length - 1]).toBe(total);
      expect(values.every((value, index) => index === 0 || value >= values[index - 1]!)).toBe(true);
    }
    expect(raisedPointTime('week', 0)).toBe('sep 6, 12am');
    expect(raisedPointTime('week', 14)).toBe('sep 9, 12pm');
    expect(raisedPointTime('3day', 13)).toBe('sep 11, 2am');
    expect(raisedPointTime('today', 3)).toBe('8:15am');
    expect(raisedPointTime('today', 24)).toBe('12am');
  });

  it('shows money raised this week, and another range from the pill', () => {
    render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const raised = within(screen.getByRole('region', { name: 'Money raised over time' }));
    expect(raised.getByRole('img', { name: 'Money raised, this week: $12567 total raised' })).toBeTruthy();
    expect(raised.getByText('total raised')).toBeTruthy();
    expect(raised.getByText('12K')).toBeTruthy();
    expect(raised.getByText('sep 12')).toBeTruthy();
    fireEvent.keyDown(raised.getByRole('button', { name: 'This week' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Today' }));
    expect(raised.getByRole('img', { name: 'Money raised, today: $1312 total raised' })).toBeTruthy();
    expect(raised.getByText('$1312')).toBeTruthy();
    expect(raised.getByText('1.2K')).toBeTruthy();
    expect(raised.getByText('6am')).toBeTruthy();
  });

  it('says what had been raised at the point the pointer is over', () => {
    const { container } = render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    const plot = container.querySelector<SVGSVGElement>('.home-raised__plot')!;
    // The plot drawn one to one: a client x is a chart x.
    plot.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1474.5, bottom: 863.5, width: 1474.5, height: 863.5, x: 0, y: 0, toJSON: () => ({}) });
    const tip = container.querySelector('.home-raised__tip')!;
    // jsdom has no PointerEvent, so the move goes as a mouse event carrying the pointer's x.
    const moveTo = (clientX: number) => fireEvent(plot, new MouseEvent('pointermove', { bubbles: true, clientX }));
    expect(tip.classList.contains('is-shown')).toBe(false);
    moveTo(939);
    expect(tip.classList.contains('is-shown')).toBe(true);
    expect(tip.textContent).toBe('$12567raised by sep 12, 12am');
    moveTo(107 + 34.69 * 12);
    expect(tip.textContent).toBe(`$${MONEY_RAISED.week.values[12]}raised by sep 9, 12am`);
    fireEvent.pointerLeave(plot);
    expect(tip.classList.contains('is-shown')).toBe(false);
  });

  it('opens Reach at the part a quick link names', () => {
    window.sessionStorage.setItem('proovd:founder-home:reference:page', 'money');
    render(<FounderHomePages campaignId="reference" shopName="Data link’s Shop" />);
    const links = within(screen.getByRole('region', { name: 'Money raised over time' })).getAllByRole('button').filter(button => button.getAttribute('aria-label')?.startsWith('Highest Sales'));
    expect(links.map(link => link.getAttribute('aria-label'))).toEqual([
      'Highest Sales Channel: Social Media. Open it in Reach',
      'Highest Sales Creator: @Chandler_Posts. Open it in Reach',
      'Highest Sales Post: Marks Post. Open it in Reach',
    ]);
    fireEvent.click(links[1]!);
    expect(screen.getByRole('tablist', { name: 'Charts' })).toBeTruthy();
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:page')).toBe('reach');
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:section')).toBe('leaderboard');
  });

  it('names the screen in the dock and offers both screens from it', () => {
    render(<FounderMoneyScreen campaignId="reference" shopName="Data link’s Shop" onPage={() => undefined} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Money Made' }), { key: 'Enter' });
    expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual(['Money Made', 'Progress']);
  });
});

describe('founder home sample data', () => {
  it('matches the design with nothing selected', () => {
    const series = seriesFor('views', 'week');
    expect(formatTotal(series.total)).toBe('2.84M');
    expect(series.step).toBe(100_000);
    expect(series.labels).toHaveLength(7);
  });

  it('splits every bar across posts without losing or inventing any of it', () => {
    for (const range of ['week', 'today', '3day'] as const) {
      const series = seriesFor('views', range);
      const parts = partsFor('views', range, new Set(HOME_POST_IDS));
      series.values.forEach((value, index) => {
        const stacked = parts.reduce((sum, part) => sum + (part.values[index] ?? 0), 0);
        expect(Math.abs(stacked - value)).toBeLessThan(10);
      });
    }
  });

  it('gives the posts the design draws its exact numbers, in list order', () => {
    const parts = partsFor('views', 'week', new Set(['discord', 'wallet', 'consulting']));
    expect(parts.map(part => part.id)).toEqual(['wallet', 'consulting', 'discord']);
    expect(parts[0]!.values).toEqual([10_000, 100_000, 23_000, 200_000, 200_000, 220_000, 420_000]);
    expect(parts.map(part => formatPartTotal(part.total))).toEqual(['1.173M', '667K', '2.5K']);
    expect(formatShare(667_000 / 2_840_000)).toBe('23.5%');
    expect(formatShare(2_500 / 2_840_000)).toBe('0.09%');
  });

  it('splits every bar across the creators as well', () => {
    const series = seriesFor('views', 'week');
    const parts = creatorPartsFor('views', 'week', new Set(HOME_CREATORS.map(creator => creator.id)));
    series.values.forEach((value, index) => {
      const stacked = parts.reduce((sum, part) => sum + (part.values[index] ?? 0), 0);
      expect(Math.abs(stacked - value)).toBeLessThan(10);
    });
  });

  it('splits every bar across the channels, with the design’s numbers on the three it draws', () => {
    const series = seriesFor('views', 'week');
    const all = channelPartsFor('views', 'week', new Set(HOME_CHANNELS.map(channel => channel.id)));
    series.values.forEach((value, index) => {
      const stacked = all.reduce((sum, part) => sum + (part.values[index] ?? 0), 0);
      expect(Math.abs(stacked - value)).toBeLessThan(10);
    });
    const drawn = channelPartsFor('views', 'week', new Set(['social', 'blogs', 'promoters']));
    expect(drawn.map(part => part.name)).toEqual(['Social Media', 'Blogs', 'Student Promoters']);
    expect(drawn.map(part => formatPartTotal(part.total))).toEqual(['1.173M', '667K', '2.5K']);
  });

  it('gives the creators the design draws its exact numbers', () => {
    const parts = creatorPartsFor('views', 'week', new Set(['night', 'portrait', 'locs']));
    expect(parts.map(part => part.name)).toEqual(['@Alan', '@Chen', '@Marc']);
    expect(parts.map(part => formatPartTotal(part.total))).toEqual(['1.173M', '667K', '2.5K']);
  });

  it('takes the shorter ranges from the end of the week', () => {
    expect(partsFor('views', '3day', new Set(['wallet']))[0]!.values).toEqual([200_000, 220_000, 420_000]);
  });

  it('keeps the tallest bar near the top of the axis at any scale', () => {
    for (const max of [12, 730, 27_600, 655_000, 4_100_000]) {
      const steps = max / axisStep(max);
      expect(steps).toBeLessThanOrEqual(6.6);
      expect(steps).toBeGreaterThan(2);
    }
  });
});

describe('settling the page onto a screen', () => {
  const screens = [0, 1000, 2000, 3000];
  const settle = (now: number, heading: number) => settleTarget({ now, heading, stops: screens });

  it('never leaves the page resting between two screens', () => {
    expect(settle(500, 1)).toBe(1000);
    expect(settle(200, 1)).toBe(1000);
    expect(settle(1100, -1)).toBe(1000);
    expect(settle(1800, -1)).toBe(1000);
  });

  it('only ever carries on the way the founder was scrolling, never back against them', () => {
    expect(settle(1300, 1)).toBe(2000);
    expect(settle(1700, -1)).toBe(1000);
    expect(settle(1950, 1)).toBe(2000);
    expect(settle(1050, -1)).toBe(1000);
  });

  it('lets a small look past a screen stay where it is', () => {
    expect(settle(1080, 1)).toBeNull();
    expect(settle(940, -1)).toBeNull();
    expect(settle(1000, 1)).toBeNull();
    expect(settle(1500, 0)).toBeNull();
  });

  it('rests anywhere in a free stretch, like the rows of Live Posts', () => {
    const rows = [0, 1000, 1800, 2800];
    const free = [[1000, 1800]] as const;
    expect(settleTarget({ now: 1400, heading: 1, stops: rows, free })).toBeNull();
    expect(settleTarget({ now: 1100, heading: -1, stops: rows, free })).toBeNull();
    expect(settleTarget({ now: 2300, heading: 1, stops: rows, free })).toBe(2800);
    expect(settleTarget({ now: 2300, heading: -1, stops: rows, free })).toBe(1800);
  });
});

describe('the dock’s trip round the frame', () => {
  const at = (progress: number) => aroundFrame({ x: 1700, y: 1200 }, { x: 1500, y: 20 }, 1900, 50, progress);

  it('starts on the bottom edge and ends on the top edge, turned half way round', () => {
    expect(at(0)).toEqual({ x: 1700, y: 1200, angle: 0 });
    expect(at(1).x).toBeCloseTo(1500);
    expect(at(1).y).toBe(20);
    expect(at(1).angle).toBe(-180);
  });

  it('climbs the right side a quarter turned', () => {
    const middle = at(0.5);
    expect(middle.x).toBe(1900);
    expect(middle.angle).toBe(-90);
    expect(middle.y).toBeGreaterThan(70);
    expect(middle.y).toBeLessThan(1150);
  });
});

describe('founder home screen', () => {
  const chart = () => screen.getByRole('img', { name: /total/ });
  const renderHome = () => render(<FounderHomeScreen campaignId="reference" shopName="Data link’s Shop" />);

  it('opens on the weekly views chart, with the total shown', () => {
    const { container } = renderHome();
    expect(chart().getAttribute('aria-label')).toBe('Weekly Views: 2.84M total views');
    expect(container.querySelector('.home-stat__total')?.textContent).toBe('2.84M');
    expect(screen.getByRole('tab', { name: 'Weekly Views' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Data link’s Shop')).toBeTruthy();
  });

  it('switches charts from the tabs and updates the matching filters', () => {
    renderHome();
    fireEvent.click(screen.getByRole('tab', { name: '3 Day Clicks' }));
    expect(chart().getAttribute('aria-label')).toBe('3 Day Clicks: 70.8K total clicks');
    expect(screen.getByRole('button', { name: 'Clicks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Past 3 Days' })).toBeTruthy();
  });

  it('preserves the native touch click and opens the sections menu only on that click', () => {
    const { container } = renderHome();
    const pill = container.querySelector<HTMLButtonElement>('[data-filter="dock"]')!;
    const touch = (type: string) => fireEvent(pill, Object.assign(
      new MouseEvent(type, { bubbles: true, cancelable: true }), { pointerType: 'touch' },
    ));

    touch('pointerdown');
    touch('pointercancel');
    touch('pointerup');
    expect(pill).toHaveAttribute('aria-expanded', 'false');

    expect(touch('pointerdown')).toBe(true); // WebKit needs an uncancelled press to generate click.
    touch('pointerup');
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(pill, { detail: 1 });
    expect(screen.getByRole('menuitemradio', { name: 'Quick Facts' })).toBeVisible();
  });

  it('stays open when the press that opened a filter menu is released over a row', async () => {
    const user = userEvent.setup();
    renderHome();
    await user.pointer({ keys: '[MouseLeft>]', target: screen.getByRole('button', { name: 'Views' }) });
    await user.pointer({ keys: '[/MouseLeft]', target: screen.getByRole('menuitemradio', { name: 'Clicks' }) });
    expect(screen.getByRole('menu', { name: 'Metric' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Weekly Views' }).getAttribute('aria-selected')).toBe('true');
  });

  it('switches the chart from the filter menus and keeps the open tab in step', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Clicks' }));
    expect(screen.getByRole('tab', { name: 'Weekly Clicks' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Sales' }));
    expect(screen.getByRole('tab', { name: 'Weekly Sales' }).getAttribute('aria-selected')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('total sales');
  });

  const chartTabs = () => within(screen.getByRole('tablist', { name: 'Charts' })).getAllByRole('tab').map(tab => tab.textContent);
  const tabMenu = (name: string) => fireEvent.contextMenu(screen.getByRole('tab', { name }), { clientX: 40, clientY: 40 });

  it('opens Add Chart on a plain click and adds a chart that has no tab', async () => {
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole('button', { name: '+ Add Chart' }));
    expect(screen.getByRole('menu', { name: '+ Add Chart' })).toBeTruthy();
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Weekly Sales', 'Today’s Sales', '3 Day Sales']);
    // A second click on the button closes it again.
    await user.click(screen.getByRole('button', { name: '+ Add Chart' }));
    expect(screen.queryByRole('menu', { name: '+ Add Chart' })).toBeNull();

    await user.click(screen.getByRole('button', { name: '+ Add Chart' }));
    await user.click(screen.getByRole('menuitem', { name: 'Today’s Sales' }));
    expect(screen.getByRole('tab', { name: 'Today’s Sales' }).getAttribute('aria-selected')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('total sales');
    expect(chartTabs()).toHaveLength(7);
    // Seven fill the row, so Add Chart steps aside until one closes.
    expect(screen.queryByRole('button', { name: '+ Add Chart' })).toBeNull();
  });

  it('pins a tab to the front of the row from the icon bar a right-click brings up', () => {
    renderHome();
    tabMenu('3 Day Clicks');
    expect(within(screen.getByRole('toolbar', { name: '3 Day Clicks tab' })).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Pin tab', 'Close tab']);
    fireEvent.click(screen.getByRole('button', { name: 'Pin tab' }));
    expect(chartTabs()).toEqual(['3 Day Clicks', 'Weekly Views', 'Today’s Views', '3 Day Views', 'Weekly Clicks', 'Today’s Clicks']);
    expect(screen.getByRole('tab', { name: '3 Day Clicks' }).classList.contains('is-pinned')).toBe(true);
    // Pinning doesn't change which chart is showing.
    expect(screen.getByRole('tab', { name: 'Weekly Views' }).getAttribute('aria-selected')).toBe('true');

    tabMenu('3 Day Clicks');
    fireEvent.click(screen.getByRole('button', { name: 'Unpin tab' }));
    expect(chartTabs()).toEqual(['Weekly Views', 'Today’s Views', '3 Day Views', 'Weekly Clicks', 'Today’s Clicks', '3 Day Clicks']);
  });

  it('closes tabs from their right-click bar, offering them back from Add Chart', async () => {
    const user = userEvent.setup();
    renderHome();
    tabMenu('Today’s Views');
    fireEvent.click(screen.getByRole('button', { name: 'Close tab' }));
    expect(chartTabs()).toEqual(['Weekly Views', '3 Day Views', 'Weekly Clicks', 'Today’s Clicks', '3 Day Clicks']);
    await user.click(screen.getByRole('button', { name: '+ Add Chart' }));
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Today’s Views', 'Weekly Sales', 'Today’s Sales', '3 Day Sales']);
    await user.keyboard('{Escape}');

    // Closing the open tab shows the one before it.
    fireEvent.click(screen.getByRole('tab', { name: 'Weekly Clicks' }));
    tabMenu('Weekly Clicks');
    fireEvent.click(screen.getByRole('button', { name: 'Close tab' }));
    expect(screen.getByRole('tab', { name: '3 Day Views' }).getAttribute('aria-selected')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('3 Day Views');

    // The last tab can't be closed.
    for (const name of ['Weekly Views', '3 Day Views', 'Today’s Clicks']) {
      tabMenu(name);
      fireEvent.click(screen.getByRole('button', { name: 'Close tab' }));
    }
    expect(chartTabs()).toEqual(['3 Day Clicks']);
    expect(screen.getByRole('tab', { name: '3 Day Clicks' }).getAttribute('aria-selected')).toBe('true');
    tabMenu('3 Day Clicks');
    expect(screen.getByRole('button', { name: 'Close tab' }).hasAttribute('disabled')).toBe(true);
  });

  it('keeps the tab row through a reload', () => {
    const first = renderHome();
    tabMenu('Weekly Clicks');
    fireEvent.click(screen.getByRole('button', { name: 'Pin tab' }));
    tabMenu('Today’s Views');
    fireEvent.click(screen.getByRole('button', { name: 'Close tab' }));
    first.unmount();
    renderHome();
    expect(chartTabs()).toEqual(['Weekly Clicks', 'Weekly Views', '3 Day Views', 'Today’s Clicks', '3 Day Clicks']);
    // It opens on the first tab in the row.
    expect(screen.getByRole('tab', { name: 'Weekly Clicks' }).getAttribute('aria-selected')).toBe('true');
  });

  it('offers the posts views from the Active posts button and shows the one picked', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Active posts' }), { key: 'Enter' });
    expect(screen.getByRole('menu', { name: 'Posts view' })).toBeTruthy();
    expect(screen.getByRole('menuitemradio', { name: 'Active posts' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creators' }));
    expect(screen.getByRole('button', { name: 'Creators' })).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Posts view' })).toBeNull();
  });

  it('swaps the list for creators, with their own selection and chart slices', () => {
    const { container } = renderHome();
    const pickView = (from: string, to: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
    };

    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    pickView('Active posts', 'Creators');
    expect(screen.getByText('Click any creator or multiple to see performance')).toBeTruthy();
    expect(container.querySelectorAll('.home-creator')).toHaveLength(6);
    expect(container.querySelector('.home-post')).toBeNull();
    expect(container.querySelector('.home-legend')).toBeNull();

    const creator = screen.getByRole('button', { name: 'The Blogpost' });
    fireEvent.click(creator);
    expect(creator.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Selected creators' }).textContent).toContain('The Blogpost');
    expect(chart().getAttribute('aria-label')).toContain('2.84M');

    pickView('Creators', 'Active posts');
    expect(screen.getByRole('button', { name: 'Wallet video' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Selected posts' }).textContent).toContain('@Alans’s Tiktok');
  });

  it('shows the quick facts, with the dial filled as the design draws it', () => {
    const { container } = renderHome();
    const section = screen.getByRole('region', { name: 'Quick facts' });
    expect(section.textContent).toContain('Campaign Progress');
    expect(section.textContent).toContain('$3900 Made from $5000 target');
    expect(section.textContent).toContain('$950');
    expect(section.textContent).toContain('$3K');
    expect(section.textContent).toContain('$2.5K');
    expect(container.querySelector('.home-quick__percent')?.textContent).toBe('87%');
    expect(container.querySelectorAll('.home-quick__track')).toHaveLength(37);
    expect(container.querySelectorAll('.home-quick__fill')).toHaveLength(28);
  });

  it('can jump to the quick facts from the Views and Clicks menu', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Quick Facts' }));
    expect(screen.getByRole('button', { name: 'Quick Facts' })).toBeTruthy();
  });

  it('lists every live post with its stats and where it ran', () => {
    renderHome();
    const posts = within(screen.getByRole('region', { name: 'Live posts' })).getAllByRole('article');
    const platforms = ['TikTok', 'TikTok', 'YouTube', 'Discord', 'Course', 'Podcast', 'Blogpost', 'Student Club', 'X'];
    expect(posts).toHaveLength(platforms.length);
    posts.forEach((post, index) => {
      for (const text of ['260K', 'Views', '21K', 'Clicks', '18%', 'CTR', platforms[index]!]) expect(post.textContent).toContain(text);
    });
  });

  // 2026-12-02, the owner: "the content in the demo dashboard like the posts have an outdated format take from the
  // actual dashboard". The sample's posts are drawn by the real dashboard's cards for their kinds.
  it('draws the sample’s posts as the real dashboard draws each kind, and opens them big with nowhere to go', () => {
    renderHome();
    const live = screen.getByRole('region', { name: 'Live posts' });
    const card = (name: string) => within(live).getByRole('article', { name });
    expect(card('Ksenia’s post on X').querySelector('.home-x')).not.toBeNull();
    expect(card('The Blogpost podcast').querySelector('.home-disc')).not.toBeNull();
    expect(card('Intermediate Financial Accounting course').querySelector('.home-live__written-title')?.textContent).toBe('Course: Intermediate Financial Accounting');
    expect(card('NYU Finance Club first meeting').querySelector('.home-live__club-title')?.textContent).toBe('The NYU Finance Club’s 1st meeting');
    // The Discord message is its words alone, with no picture under them (the owner, 2026-12-02).
    expect(card('Discord announcement').querySelector('.home-live__message')?.textContent).toContain('@all new finance tool');
    expect(card('Discord announcement').querySelector('.home-live__message-under')).toBeNull();
    expect(card('Discord announcement').textContent).toContain('Discord');
    expect(card('Wallet video').querySelector('.home-live__play')).not.toBeNull();
    // Its link has nowhere to go.
    expect(within(card('Wallet video')).queryByRole('link')).toBeNull();

    // Pressed, a sample post opens big, with what its club wrote beside it and no way out to anywhere.
    fireEvent.click(within(card('NYU Finance Club first meeting')).getByRole('button', { name: 'View NYU Finance Club first meeting' }));
    const stage = screen.getByRole('dialog', { name: 'NYU Finance Club’s Post' });
    expect(stage.querySelector('.home-live__club-title')).not.toBeNull();
    expect(stage.textContent).toContain('We put the app on the big screen');
    expect(within(stage).queryByRole('link')).toBeNull();
  });

  it('draws the sample’s Active posts as the real dashboard draws each kind', () => {
    const { container } = renderHome();
    const tile = (id: string) => container.querySelector(`.home-post[data-post="${id}"]`)!;
    expect(tile('thread').className).toContain('home-post--x');
    expect(tile('thread').querySelector('.home-x--tile')).not.toBeNull();
    expect(tile('discord').querySelector('.home-post__band')).not.toBeNull();
    expect(tile('club').querySelector('.home-post__title--flow')?.textContent).toBe('The NYU Finance Club’s 1st meeting');
    expect(tile('podcast').querySelector('.home-disc--tile')).not.toBeNull();
    expect(tile('course').className).toContain('home-post--written');
    // Chen's video is YouTube's wide card, and called what it is.
    expect(tile('blog').className).toContain('home-post--wide');
    expect(tile('blog').getAttribute('aria-label')).toBe('@Chen’s YouTube video');
  });

  describe('live posts controls', () => {
    const postNames = () => within(screen.getByRole('region', { name: 'Live posts' })).getAllByRole('article').map(post => post.getAttribute('aria-label'));
    const pick = (from: string, to: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
    };
    const allPosts = ['Consulting checklist video', 'Wallet video', 'Finance explainer video', 'Discord announcement', 'Intermediate Financial Accounting course', 'The Blogpost podcast', 'What You Need to Know About the Fed article', 'NYU Finance Club first meeting', 'Ksenia’s post on X'];

    it('shows the design’s order to begin with', () => {
      renderHome();
      expect(postNames()).toEqual(allPosts);
    });

    it('flips the order from the Performance button', () => {
      renderHome();
      fireEvent.click(screen.getByRole('button', { name: 'Performance, highest first' }));
      expect(postNames()).toEqual([...allPosts].reverse());
      fireEvent.click(screen.getByRole('button', { name: 'Performance, lowest first' }));
      expect(postNames()).toEqual(allPosts);
    });

    it('filters by platform, and the pill reads the choice until it is cleared', () => {
      renderHome();
      pick('Platform', 'TikTok');
      expect(postNames()).toEqual(['Consulting checklist video', 'Wallet video']);
      expect(screen.getByRole('button', { name: 'TikTok' }).className).toContain('is-current');
      pick('TikTok', 'All platforms');
      expect(postNames()).toEqual(allPosts);
      expect(screen.getByRole('button', { name: 'Platform' }).className).not.toContain('is-current');
    });

    it('only offers creators that still have posts on the chosen platform', () => {
      renderHome();
      pick('Platform', 'TikTok');
      fireEvent.keyDown(screen.getByRole('button', { name: 'Creator' }), { key: 'Enter' });
      expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual(['All creators', '@Markovitch', '@Alans']);
      fireEvent.click(screen.getByRole('menuitemradio', { name: '@Alans' }));
      expect(postNames()).toEqual(['Wallet video']);
    });

    it('changes the figures and the ranking with the time range', () => {
      renderHome();
      pick('Today’s', 'This Week’s');
      expect(postNames()[0]).toBe('Finance explainer video');
      const best = within(screen.getByRole('region', { name: 'Live posts' })).getAllByRole('article')[0]!;
      expect(best.textContent).toContain('1.92M');
      expect(best.textContent).toContain('156K');
      expect(best.textContent).toContain('21%');
    });
  });

  describe('creator leaderboard', () => {
    const board = () => screen.getByRole('region', { name: 'Creator leaderboard' });
    const handles = () => [...board().querySelectorAll('.home-board__row .home-board__name')].map(node => node.textContent);

    it('puts the three best sellers on the podium, winner first for screen readers', () => {
      renderHome();
      const places = within(screen.getByRole('list', { name: 'Top sellers' })).getAllByRole('listitem');
      expect(places.map(place => place.getAttribute('aria-label'))).toEqual([
        '1. @sofiasaves, 62 sold',
        '2. @angela_yang, 50 sold',
        '3. @thefinanceblog, 32 sold',
      ]);
      expect(places[0]!.textContent).toContain('62 SOLD');
    });

    it('opens on the top four with the design’s figures', () => {
      renderHome();
      expect(screen.getByRole('tab', { name: 'Top 4' }).getAttribute('aria-selected')).toBe('true');
      expect(handles()).toEqual(['@sofiasaves', '@angela_yang', '@thefinanceblog', '@elanabudgets']);
      const first = board().querySelector('.home-board__row')!;
      for (const text of ['Youtuber', 'Sold 62', 'CTR 18%', 'Views 225K', 'Clicks 185']) expect(first.textContent).toContain(text);
    });

    it('switches between all, hot and lowest performance', () => {
      renderHome();
      fireEvent.click(screen.getByRole('tab', { name: 'All' }));
      expect(handles()).toHaveLength(8);
      expect(handles()[0]).toBe('@sofiasaves');
      fireEvent.click(screen.getByRole('tab', { name: 'lowest performance' }));
      expect(handles()[0]).toBe('@numbers.nate');
      expect(handles().at(-1)).toBe('@sofiasaves');
      fireEvent.click(screen.getByRole('tab', { name: 'hot' }));
      expect(handles()[0]).toBe('@thefinanceblog');
      expect(handles()).not.toContain('@numbers.nate');
      expect(screen.getByRole('tab', { name: 'hot' }).getAttribute('aria-selected')).toBe('true');
    });

    it('sweeps each highlight at its own steady pace, starting part way through', () => {
      const slowest = glintLoop(120, () => 0);
      const fastest = glintLoop(120, () => 0.999);
      expect(slowest.duration).toBeCloseTo(120 / GLINT_SPEED[0]);
      expect(fastest.duration).toBeLessThan(slowest.duration);
      expect(fastest.duration).toBeGreaterThanOrEqual(120 / GLINT_SPEED[1]);
      expect(glintLoop(240, () => 0.5).duration).toBeCloseTo(2 * glintLoop(120, () => 0.5).duration);
      expect(glintLoop(120, () => 0.3).phase).toBe(0.3);
    });

    it('flashes the pills on a 3 second beat, with time off the pill between passes', () => {
      expect(PILL_GLINT_EVERY).toBe(3);
      expect(PILL_GLINT_SWEEP).toBeGreaterThan(0);
      expect(PILL_GLINT_SWEEP).toBeLessThan(PILL_GLINT_EVERY);
    });

    it('gives every ring and pill a highlight that can travel off and back', () => {
      renderHome();
      const shiny = [...board().querySelectorAll<HTMLElement>('[data-glint-out]')];
      expect(shiny).toHaveLength(6);
      for (const part of shiny) {
        expect(Number(part.dataset.glintOut)).toBeGreaterThan(0);
        expect(Number(part.dataset.glintBack)).toBeGreaterThan(0);
      }
    });

    it('can be reached from the sections menu', () => {
      renderHome();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creator Leaderboard' }));
      expect(screen.getByRole('button', { name: 'Creator Leaderboard' })).toBeTruthy();
    });
  });

  describe('creator management', () => {
    const manage = () => screen.getByRole('region', { name: 'Creator management' });
    const cards = () => within(screen.getByRole('list', { name: 'Creators' })).queryAllByRole('button');

    it('opens on the best seller with the design’s overview', () => {
      renderHome();
      const text = manage().textContent ?? '';
      for (const line of [
        'Manage your creators',
        'Creator cut is currently 30%',
        'Ranked 1st',
        'among all other creators.',
        'Money Charles Made',
        '$4850',
        'Relationship Overview',
        'Charles Has been promoting datalink for 6 days now, he’s ranked 1st among all other creators.',
      ]) expect(text).toContain(line);
      expect(cards()[0]!.getAttribute('aria-pressed')).toBe('true');
      expect(within(manage()).getByRole('tab', { name: 'Relationship' }).getAttribute('aria-selected')).toBe('true');
    });

    it('shows whichever creator is picked from the list', () => {
      renderHome();
      fireEvent.click(cards().find(card => card.textContent?.includes('@angela_yang'))!);
      const text = manage().textContent ?? '';
      expect(text).toContain('Ranked 2nd');
      expect(text).toContain('Money Angela Made');
      expect(text).toContain('Angela Has been promoting datalink for 6 days now, they’re ranked 2nd among all other creators.');
    });

    it('narrows the list from the search box', () => {
      renderHome();
      fireEvent.change(within(manage()).getByRole('searchbox', { name: 'Search creators' }), { target: { value: 'podcast' } });
      expect(cards().map(card => card.textContent)).toEqual(['Podcast host@angela_yang', 'Podcast Host@elanabudgets', 'Podcast host@theblogpost']);
      fireEvent.change(within(manage()).getByRole('searchbox', { name: 'Search creators' }), { target: { value: 'zzz' } });
      expect(cards()).toHaveLength(0);
      expect(manage().textContent).toContain('No creators match “zzz”');
    });

    it('charts the creator’s performance, Charles with the design’s figures', () => {
      renderHome();
      fireEvent.click(within(manage()).getByRole('tab', { name: 'Performance' }));
      expect(within(manage()).getByRole('tab', { name: 'Performance' }).getAttribute('aria-selected')).toBe('true');
      const card = () => within(manage()).getByRole('region', { name: 'Creator performance' });
      expect(within(card()).getByRole('img', { name: 'Views, this week: 2.84M total views' })).toBeTruthy();
      expect(card().textContent).toContain('600K');
      expect(card().textContent).toContain('sep 12');
      expect(card().querySelectorAll('.home-perf__bar')).toHaveLength(7);
      expect(within(card()).getByRole('button', { name: 'Views' })).toBeTruthy();
      expect(within(card()).getByRole('button', { name: 'This week' })).toBeTruthy();
      expect(manage().textContent).not.toContain('Relationship Overview');
    });

    it('scales other creators’ charts by how they compare with Charles', () => {
      const charles = LEADERBOARD.find(creator => creator.id === 'charles')!;
      const angela = LEADERBOARD.find(creator => creator.id === 'angela')!;
      expect(creatorSeries(charles, 'views', 'week')).toEqual(seriesFor('views', 'week'));
      const scaled = creatorSeries(angela, 'views', 'week');
      expect(scaled.values[6]).toBe(Math.round(seriesFor('views', 'week').values[6]! * (angela.views / charles.views)));
      expect(scaled.total).toBe(scaled.values.reduce((sum, value) => sum + value, 0));
      expect(creatorSeries(angela, 'clicks', '3day').values).toHaveLength(3);
    });

    it('lists the creator’s history, searchable and linking to their posts', () => {
      renderHome();
      fireEvent.click(within(manage()).getByRole('tab', { name: 'History' }));
      const history = () => within(manage()).getByRole('region', { name: 'History' });
      const moments = () => within(history()).getAllByRole('listitem').map(item => item.querySelector('.home-history__label')?.textContent);
      expect(moments()).toEqual(['It’s a match', 'First post!', 'First sale']);
      expect(history().textContent).toContain('You and Charles accepted each others pitches');
      expect(history().textContent).toContain('Mon, 12oct 2026');
      expect(within(history()).getByRole('button', { name: 'select date' })).toBeTruthy();
      expect(within(history()).getByRole('button', { name: 'type' })).toBeTruthy();

      fireEvent.change(within(history()).getByRole('searchbox', { name: 'Search history' }), { target: { value: 'sale' } });
      expect(moments()).toEqual(['First sale']);
      fireEvent.change(within(history()).getByRole('searchbox', { name: 'Search history' }), { target: { value: 'zzz' } });
      expect(history().textContent).toContain('Nothing in Charles’s history matches that.');
      fireEvent.change(within(history()).getByRole('searchbox', { name: 'Search history' }), { target: { value: '' } });

      fireEvent.click(within(history()).getByRole('button', { name: 'here' }));
      expect(within(manage()).getByRole('tab', { name: 'Posts' }).getAttribute('aria-selected')).toBe('true');
    });

    it('shows the posts, the design’s six for Charles and each creator’s own count otherwise', () => {
      renderHome();
      fireEvent.click(within(manage()).getByRole('tab', { name: 'Posts' }));
      const posts = () => within(manage()).getByRole('list', { name: /posts$/ });
      expect(within(posts()).getAllByRole('article')).toHaveLength(6);
      expect(within(posts()).getAllByRole('article')[0]!.textContent).toBe('Views260KClicks21KCTR18%TikTok');
      const star = within(posts()).getByRole('button', { name: 'Star TikTok post 1' });
      fireEvent.click(star);
      expect(star.getAttribute('aria-pressed')).toBe('true');

      fireEvent.click(cards().find(card => card.textContent?.includes('@angela_yang'))!);
      expect(within(posts()).getAllByRole('article')).toHaveLength(2);
      expect(within(posts()).getAllByRole('article')[0]!.textContent).toBe('Views75KClicks75CTR0.1%Podcast');
    });

    it('writes days as the design does, from the real calendar', () => {
      expect(historyDay('2026-10-12')).toEqual(['Mon, 12', 'oct 2026']);
      expect(historyDay('2026-10-13')).toEqual(['Tues, 13', 'oct 2026']);
    });

    it('lets the founder set a bonus, kept for each creator', () => {
      renderHome();
      const slider = () => within(manage()).getByRole('slider', { name: 'Creator bonus' });
      expect(slider().getAttribute('aria-valuetext')).toBe('5%');
      fireEvent.keyDown(slider(), { key: 'ArrowRight' });
      fireEvent.keyDown(slider(), { key: 'ArrowRight' });
      expect(slider().getAttribute('aria-valuetext')).toBe('7%');
      fireEvent.keyDown(slider(), { key: 'End' });
      fireEvent.keyDown(slider(), { key: 'ArrowRight' });
      expect(slider().getAttribute('aria-valuetext')).toBe('10%');

      fireEvent.click(cards().find(card => card.textContent?.includes('@thefinanceblog'))!);
      expect(slider().getAttribute('aria-valuetext')).toBe('4%');
      fireEvent.click(cards().find(card => card.textContent?.includes('@sofiasaves'))!);
      expect(slider().getAttribute('aria-valuetext')).toBe('10%');
    });

    it('explains the bonus in the design’s words for Charles, and in their own for others', () => {
      renderHome();
      expect(manage().textContent).toContain('Give Charles a thank you bonus so he more excited to perform and wants to keep working with you after the campaign ends');
      expect(within(manage()).getByRole('button', { name: 'Gift Bonus' })).toBeTruthy();
      fireEvent.click(cards().find(card => card.textContent?.includes('@angela_yang'))!);
      expect(manage().textContent).toContain('Give Angela a thank you bonus so they’re more excited to perform and want to keep working with you after the campaign ends');
    });

    it('gifts the bonus once confirmed, holds it, and takes it back with Undo', () => {
      renderHome();
      const slider = () => within(manage()).getByRole('slider', { name: 'Creator bonus' });
      fireEvent.keyDown(slider(), { key: 'ArrowRight' });
      fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Bonus' }));
      // Asked once, with the amount, and Cancel goes back.
      fireEvent.click(within(manage()).getByRole('button', { name: 'Cancel' }));
      fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Bonus' }));
      fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Charles 6%' }));
      expect(within(manage()).getByRole('status')).toHaveTextContent('6% bonus gifted to Charles');
      // What he gets on every sale now has it in it.
      expect(manage().textContent).toContain('Creator cut is currently 36%');
      expect(slider()).toBeDisabled();
      expect(manage().textContent).toContain('Charles gets an extra 6% on every sale');

      // Kept for this creator, not the next one.
      fireEvent.click(cards().find(card => card.textContent?.includes('@angela_yang'))!);
      expect(within(manage()).getByRole('button', { name: 'Gift Bonus' })).toBeTruthy();
      fireEvent.click(cards().find(card => card.textContent?.includes('@sofiasaves'))!);
      fireEvent.click(within(manage()).getByRole('button', { name: 'Undo' }));
      expect(within(manage()).getByRole('button', { name: 'Gift Bonus' })).toBeTruthy();
      expect(manage().textContent).toContain('Creator cut is currently 30%');
      expect(slider()).not.toBeDisabled();
    });

    it('picks one call app and one time at a time', () => {
      renderHome();
      expect(manage().textContent).toContain('Talk to your Creator');
      const book = () => within(manage()).queryByRole('button', { name: 'Book Meeting' });
      const zoom = within(manage()).getByRole('button', { name: 'Zoom' });
      const teams = within(manage()).getByRole('button', { name: 'Teams' });
      expect(book()).toBeNull();
      fireEvent.click(zoom);
      fireEvent.click(teams);
      expect(zoom.getAttribute('aria-pressed')).toBe('false');
      expect(teams.getAttribute('aria-pressed')).toBe('true');
      expect(book()).toBeNull();
      const thursday = within(manage()).getByRole('button', { name: 'Thu 09:30' });
      fireEvent.click(thursday);
      expect(thursday.getAttribute('aria-pressed')).toBe('true');
      expect(book()).toBeTruthy();
      fireEvent.click(thursday);
      expect(book()).toBeNull();
    });

    it('only shows the bonus and booking on the Relationship tab', () => {
      renderHome();
      fireEvent.click(within(manage()).getByRole('tab', { name: 'History' }));
      expect(within(manage()).queryByRole('slider')).toBeNull();
      expect(manage().textContent).not.toContain('Talk to your Creator');
    });

    it('lists the creator’s requests on the Review tab, folding each on its own', () => {
      renderHome();
      fireEvent.click(within(manage()).getByRole('tab', { name: 'Review' }));
      const request = (name: string) => within(manage()).getByRole('button', { name });
      const folded = (toggle: HTMLElement) => document.getElementById(toggle.getAttribute('aria-controls')!)!.hasAttribute('inert');
      const tone = request('Charles wants to change the brand tone to witty');
      const meeting = request('The Proovd team and Charles would like to request a meeting with you');

      // The first starts open, as the design draws it; the other is folded and out of reach.
      expect(tone.getAttribute('aria-expanded')).toBe('true');
      expect(folded(tone)).toBe(false);
      expect(meeting.getAttribute('aria-expanded')).toBe('false');
      expect(folded(meeting)).toBe(true);
      expect(manage().textContent).toContain('I’ve been looking at what the viewers like and I think every time I sneak in a lil wit or a fun element to the brand tone they convert more, lmk I’m definitely down to lean into it more');
      expect(manage().textContent).not.toContain('Relationship Overview');
      expect(within(manage()).queryByRole('slider')).toBeNull();

      fireEvent.click(meeting);
      fireEvent.click(tone);
      expect(meeting.getAttribute('aria-expanded')).toBe('true');
      expect(tone.getAttribute('aria-expanded')).toBe('false');
      expect(folded(tone)).toBe(true);

      // Another creator's requests carry their name and start as the design does.
      fireEvent.click(cards().find(card => card.textContent?.includes('@angela_yang'))!);
      expect(request('Angela wants to change the brand tone to witty').getAttribute('aria-expanded')).toBe('true');
      expect(request('The Proovd team and Angela would like to request a meeting with you').getAttribute('aria-expanded')).toBe('false');
    });

    it('can be reached from the sections menu', () => {
      renderHome();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creator Management' }));
      expect(screen.getByRole('button', { name: 'Creator Management' })).toBeTruthy();
    });
  });

  it('reopens on the section it was left on after a reload', () => {
    const first = renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creator Leaderboard' }));
    first.unmount();

    renderHome();
    expect(screen.getByRole('button', { name: 'Creator Leaderboard' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Views and Clicks' })).toBeNull();
  });

  it('starts at the top when nothing was saved, or the saved section is not one it knows', () => {
    window.sessionStorage.setItem('proovd:founder-home:reference:section', 'nowhere');
    renderHome();
    expect(screen.getByRole('button', { name: 'Views and Clicks' })).toBeTruthy();
  });

  it('puts 5% where the design draws it and keeps the bonus scale in order', () => {
    expect(bonusPosition(3)).toBe(0);
    expect(bonusPosition(5)).toBeCloseTo(0.4856);
    expect(bonusPosition(10)).toBe(1);
    for (let value = 3; value < 10; value++) expect(bonusPosition(value + 1)).toBeGreaterThan(bonusPosition(value));
    for (let value = 3; value <= 10; value++) expect(bonusAt(bonusPosition(value))).toBe(value);
    expect(bonusAt(-1)).toBe(3);
    expect(bonusAt(2)).toBe(10);
  });

  it('counts places in plain English', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st']);
  });

  it('can jump to the live posts from the Views and Clicks menu', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Live Posts' }));
    expect(screen.getByRole('button', { name: 'Live Posts' })).toBeTruthy();
  });

  it('opens the Views and Clicks menu and shows the section picked', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    expect(screen.getByRole('menu', { name: 'Sections' })).toBeTruthy();
    expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual([
      'Views and Clicks', 'Quick Facts', 'Live Posts', 'Creator Leaderboard', 'Creator Management',
    ]);
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Quick Facts' }));
    expect(screen.getByRole('button', { name: 'Quick Facts' })).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Sections' })).toBeNull();
  });

  it('swaps the list for channels, each view keeping its own selection', () => {
    const { container } = renderHome();
    const pickView = (from: string, to: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
    };

    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    pickView('Active posts', 'Channel');
    expect(screen.getByText('Click any channel or multiple to see channel performance')).toBeTruthy();
    expect(container.querySelectorAll('.home-channel')).toHaveLength(6);
    expect(container.querySelector('.home-post')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();

    const blogs = screen.getByRole('button', { name: 'Blogs' });
    fireEvent.click(blogs);
    expect(blogs.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Selected channels' }).textContent).toContain('667K Views');
    expect(screen.queryByRole('button', { name: 'Creator Leaderboard' })).toBeNull();

    pickView('Channel', 'Active posts');
    expect(screen.getByRole('button', { name: 'Wallet video' }).getAttribute('aria-pressed')).toBe('true');
    pickView('Active posts', 'Channel');
    fireEvent.click(screen.getByRole('button', { name: 'Deselect All' }));
    expect(screen.getByRole('button', { name: 'Blogs' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Selected channels' })).toBeNull();
  });

  it('only offers Deselect All while creators are selected, and it clears them', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Active posts' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creators' }));
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();

    const alan = screen.getByRole('button', { name: '@Alan' });
    fireEvent.click(alan);
    fireEvent.click(screen.getByRole('button', { name: 'Deselect All' }));
    expect(alan.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Selected creators' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();
  });

  it('offers Deselect All on the active posts too, once one is selected', () => {
    renderHome();
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();
    const wallet = screen.getByRole('button', { name: 'Wallet video' });
    fireEvent.click(wallet);
    expect(screen.queryByRole('button', { name: 'Creator Leaderboard' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Deselect All' }));
    expect(wallet.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Selected posts' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();
  });

  it('opens the menu with Reach as the current section, and closes it again', () => {
    renderHome();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reach' }).getAttribute('aria-current')).toBe('page');
    for (const section of ['Money Raised', 'Backers Feedback', 'Manage Shop', 'Payouts']) {
      expect(screen.getByRole('button', { name: section })).toBeTruthy();
    }
    // In the menu's own order: what backers think comes before the shop's page (2026-11-18).
    expect(Array.from(document.querySelectorAll('.home-menu__item'), item => item.textContent)).toEqual(['Reach', 'Money Raised', 'Backers Feedback', 'Manage Shop', 'Payouts']);
    // The sections with no page yet are listed but go nowhere.
    expect(screen.getByRole('button', { name: 'Manage Shop' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the original posts and lists the other media after the YouTube card', () => {
    renderHome();
    const posts = within(screen.getByRole('region', { name: 'Active posts' })).getAllByRole('button').filter(button => button.hasAttribute('aria-pressed')).map(button => button.getAttribute('data-post'));
    expect(posts).toEqual(['wallet', 'consulting', 'discord', 'club', 'blog', 'course', 'thread', 'article', 'podcast']);
  });

  it('reports a bar in its tooltip on hover and dims the others', () => {
    const { container } = renderHome();
    const bars = [...container.querySelectorAll<HTMLElement>('.home-bar')];
    fireEvent.pointerEnter(bars[6]!);
    expect(container.querySelector('.home-tip__date')?.textContent).toBe('Sep 12');
    expect(container.querySelector('.home-tip__value')?.textContent).toBe('640K Views');
    expect(bars[6]!.style.opacity).toBe('1');
    expect(bars[5]!.style.opacity).toBe('0.35');
  });

  it('singles out a hovered slice and adds it under the bar’s total', () => {
    const { container } = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    fireEvent.click(screen.getByRole('button', { name: 'Consulting checklist video' }));
    const bar = [...container.querySelectorAll<HTMLElement>('.home-bar')][6]!;
    const slice = bar.querySelector<HTMLElement>('[data-seg="wallet"]')!;
    const tip = container.querySelector<HTMLElement>('.home-tip')!;

    fireEvent.pointerEnter(bar);
    expect(tip.classList.contains('has-part')).toBe(false);

    fireEvent.pointerEnter(slice);
    expect(slice.classList.contains('is-hot')).toBe(true);
    expect(bar.querySelector('[data-value="wallet"]')!.classList.contains('is-hot')).toBe(true);
    expect(bar.querySelector('[data-seg="consulting"]')!.classList.contains('is-hot')).toBe(false);
    expect(tip.classList.contains('has-part')).toBe(true);
    expect(container.querySelector('.home-tip__value')?.textContent).toBe('640K Views');
    expect(container.querySelector('.home-tip__name')?.textContent).toBe('@Alans’s Tiktok');
    expect(container.querySelector('.home-tip__amount')?.textContent).toBe('420K Views');

    fireEvent.pointerLeave(slice);
    expect(slice.classList.contains('is-hot')).toBe(false);
    expect(tip.classList.contains('has-part')).toBe(false);
  });

  it('slices the full bars by the selected posts and lists them, then clears', () => {
    const { container } = renderHome();
    const wallet = screen.getByRole('button', { name: 'Wallet video' });
    const lastBar = () => [...container.querySelectorAll<HTMLElement>('.home-bar')][6]!;
    const value = () => lastBar().querySelector('.home-bar__values')?.textContent;

    fireEvent.click(wallet);
    expect(wallet.getAttribute('aria-pressed')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('2.84M');
    expect(value()).toBe('420K');
    expect(screen.getByRole('list', { name: 'Selected posts' }).textContent).toContain('1.173M Views - 41.3%');
    expect(lastBar().querySelector<HTMLElement>('[data-seg="wallet"]')!.style.height).not.toBe('0%');
    expect(lastBar().querySelector<HTMLElement>('[data-seg="consulting"]')!.style.height).toBe('0%');

    fireEvent.click(wallet);
    expect(value()).toBe('');
    expect(screen.queryByRole('list', { name: 'Selected posts' })).toBeNull();
  });

  it('stacks the labels above a bar with the first post nearest it, skipping empty days', () => {
    const { container } = renderHome();
    for (const name of ['Wallet video', 'Consulting checklist video', 'Discord announcement']) {
      fireEvent.click(screen.getByRole('button', { name }));
    }
    const labels = (slot: number) => [...[...container.querySelectorAll('.home-bar')][slot]!.querySelectorAll('.home-bar__value')].map(node => node.textContent);
    expect(labels(4)).toEqual(['2K', '30K', '200K']);
    expect(labels(6)).toEqual(['150K', '420K']);
  });
});
