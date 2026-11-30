/**
 * A gifted bonus, everywhere it counts (2026-11-20, the owner: "make any bonus
 * in percentage reflect here and in money raised and in payouts").
 *
 *  - Creator Management says the creator's cut with the bonus in it, in the
 *    right column under Terminate Relationship.
 *  - The bonus is paid on what that creator sells, so it moves that part of
 *    every sale from the Founder to the creators: Money Raised's split and
 *    cut, and Payouts' split and projection.
 *  - It is kept for the visit, so it is still there on the other pages.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { FounderHome, realKit } from './FounderHome.js';
import { FOUNDER_KIT, giftedPoints, kitWithBonus, shareWords } from './home-kit.js';
import { creatorDetailsWith, leaderboardWith } from './founder-home-data.js';
import { useState } from 'react';
import { RelationshipExtras } from './FounderHomeRelationship.js';
import { realHistory } from './FounderHomeHistory.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); window.sessionStorage.clear(); window.localStorage.clear(); });

const board = leaderboardWith([]);
const details = creatorDetailsWith([]);
const raised = FOUNDER_KIT.money.total;
/** What a creator brought in: what they earned, at their cut. */
const salesOf = (id: string) => (details[id]!.earned * 100) / details[id]!.cut;
const share = (kit: typeof FOUNDER_KIT, id: string) => kit.money.shares.find(row => row.id === id)!.share;

describe('what a gifted bonus moves', () => {
  it('is the bonus on that creator’s own sales only: weighed by their part of all the money raised, to one decimal', () => {
    expect(giftedPoints({}, board, details, raised)).toBe(0);
    const first = board[0]!;
    expect(giftedPoints({ [first.id]: 5 }, board, details, raised)).toBe(Math.round(5 * Math.min(1, salesOf(first.id) / raised) * 10) / 10);
    // Somebody who sells little moves little; two gifts add up.
    const last = board[board.length - 1]!;
    expect(giftedPoints({ [last.id]: 5 }, board, details, raised)).toBeLessThan(giftedPoints({ [first.id]: 5 }, board, details, raised));
    expect(giftedPoints({ [first.id]: 5, [last.id]: 5 }, board, details, raised))
      .toBeCloseTo(giftedPoints({ [first.id]: 5 }, board, details, raised) + giftedPoints({ [last.id]: 5 }, board, details, raised), 1);
    // The owner (2026-11-29): one affiliate's bonus must not come off every sale. Alone on the list, they still
    // move only their own part: the rest of the money came in without them.
    expect(giftedPoints({ [first.id]: 5 }, [first], details, raised)).toBe(giftedPoints({ [first.id]: 5 }, board, details, raised));
    expect(giftedPoints({ [first.id]: 5 }, [first], details, raised)).toBeLessThan(5);
    // Before anything is raised, a bonus has moved nothing yet.
    expect(giftedPoints({ [first.id]: 5 }, board, details, 0)).toBe(0);
    // A gift to somebody who is not listed moves nothing.
    expect(giftedPoints({ nobody: 9 }, board, details, raised)).toBe(0);
  });

  it('takes it from the Founder’s part and gives it to the creators’, on Money Raised and on Payouts', () => {
    expect(kitWithBonus(FOUNDER_KIT, 0)).toBe(FOUNDER_KIT);
    const kit = kitWithBonus(FOUNDER_KIT, 5);
    expect(share(kit, 'founder')).toBe(share(FOUNDER_KIT, 'founder') - 5);
    expect(share(kit, 'creators')).toBe(share(FOUNDER_KIT, 'creators') + 5);
    expect(share(kit, 'proovd')).toBe(share(FOUNDER_KIT, 'proovd'));
    expect(kit.money.shares.reduce((sum, row) => sum + row.share, 0)).toBe(100);
    // The cut falls in step with the Founder's part, and Payouts projects the same cut.
    expect(kit.money.cut).toBe(Math.round((FOUNDER_KIT.money.cut * share(kit, 'founder')) / share(FOUNDER_KIT, 'founder')));
    expect(kit.payouts.balance.projected).toBe(kit.money.cut);
    expect(kit.payouts.split.map(slice => slice.share)).toEqual(kit.money.shares.map(row => row.share));
    // Never more than the Founder has.
    expect(share(kitWithBonus(FOUNDER_KIT, 500), 'founder')).toBe(0);
  });

  it('keeps a real campaign’s gifts with Proovd, so the affiliate’s own Money made has them (2026-11-29)', async () => {
    const theirs = { id: 'assoc-1', handle: '@maya', photo: null, platform: 'youtube', percent: 35, bonus: 5 };
    const kit = realKit(FOUNDER_KIT, [theirs, { ...theirs, id: 'assoc-2', handle: '@omar', bonus: null }], [], 'camp-1');
    const ids = leaderboardWith(kit.own ?? [], undefined, true).map(creator => creator.id);
    // What Proovd holds comes back to the creator in their place, and nobody else has one.
    expect(kit.gifting?.saved).toEqual({ [ids[0]!]: 5 });
    const sent = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ bonus: 6 }), { status: 200, headers: { 'content-type': 'application/json' } }));
    await kit.gifting!.save(ids[1]!, 6);
    expect(sent).toHaveBeenCalledTimes(1);
    const [url, init] = sent.mock.calls[0]!;
    expect(String(url)).toBe('/api/founder/campaigns/camp-1/matches/assoc-2/bonus');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ percent: 6 });
    // The sample keeps its gifts for the visit, as before.
    expect(FOUNDER_KIT.gifting).toBeUndefined();
  });

  it('counts a share up in whole numbers and ends on the share itself', () => {
    expect(shareWords(12.7, 55.4)).toBe('13%');
    expect(shareWords(55.4, 55.4)).toBe('55.4%');
    expect(shareWords(57, 57)).toBe('57%');
  });
});

function home() {
  const router = createMemoryRouter([{ path: 'campaigns/:campaignId/home', element: <FounderHome /> }], { initialEntries: ['/campaigns/reference/home'] });
  render(<RouterProvider router={router} />);
}
const manage = () => screen.getByRole('region', { name: 'Creator management' });
const openPage = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name }));
};

describe('raising a gifted bonus (2026-11-29)', () => {
  function Card({ onGift }: { onGift: (percent: number | null) => void }) {
    const [bonus, setBonus] = useState(3);
    return <RelationshipExtras bonus={bonus} onBonus={setBonus} gifted={5} onGift={onGift} name="Maya Lin" pronoun="her" final />;
  }

  it('lets a real campaign’s gift go up, never down, with one confirmation', () => {
    const onGift = vi.fn();
    render(<Card onGift={onGift} />);
    const slider = screen.getByRole('slider', { name: 'Creator bonus' });
    // It starts at what was gifted, and moves again.
    expect(slider.getAttribute('aria-valuetext')).toBe('5%');
    expect(slider).not.toBeDisabled();
    expect(screen.getByRole('status').textContent).toContain('5% bonus gifted to Maya');
    // Down is held at what was gifted.
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.getAttribute('aria-valuetext')).toBe('5%');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider.getAttribute('aria-valuetext')).toBe('7%');
    fireEvent.click(screen.getByRole('button', { name: 'Raise to 7%' }));
    expect(screen.getByText(/goes from an extra 5% to an extra 7%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Raise Maya to 7%' }));
    expect(onGift).toHaveBeenCalledWith(7);
  });

  it('says a raise in History as a raise', () => {
    const events = realHistory('Maya', [
      { id: 'bonus:1', at: '2026-11-20T10:00:00.000Z', type: 'bonus', detail: '5' },
      { id: 'bonus:2', at: '2026-11-29T10:00:00.000Z', type: 'bonus', detail: '8' },
    ]);
    expect(events.map(event => [event.label, event.text])).toEqual([
      ['Bonus gifted', 'You gifted Maya an extra 5% on every sale they bring in'],
      ['Bonus raised', 'You raised Maya’s bonus to an extra 8% on every sale they bring in'],
    ]);
  });
});

describe('a gifted bonus on the homepage', () => {
  it('says the creator’s cut under Terminate Relationship, with the bonus counted in', () => {
    home();
    const cut = () => manage().querySelector('.home-manage__cut')!;
    expect(cut().textContent).toBe('Creator cut is currently 30%');
    // In the right column, after the button it sits under.
    expect(cut().classList.contains('home-manage__right')).toBe(true);
    expect(manage().querySelector('.home-manage__terminate')!.compareDocumentPosition(cut()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(manage().querySelector('.home-manage__profile .home-manage__cut')).toBeNull();

    fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Bonus' }));
    fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Charles 5%' }));
    expect(cut().textContent).toBe('Creator cut is currently 35%');
    // Each creator's own: the next one's cut is as it was.
    fireEvent.click(within(screen.getByRole('list', { name: 'Creators' })).getAllByRole('button').find(card => card.textContent?.includes('@angela_yang'))!);
    expect(cut().textContent).toBe('Creator cut is currently 30%');
  });

  it('shows on Money Raised and Payouts, and is still there when Reach comes back', () => {
    // Payouts already set up on this visit, so the page opens without its card asking for that first.
    window.sessionStorage.setItem('proovd:founder-home:reference:payouts', 'ready');
    home();
    fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Bonus' }));
    fireEvent.click(within(manage()).getByRole('button', { name: 'Gift Charles 5%' }));
    const moved = giftedPoints({ [board[0]!.id]: 5 }, board, details, raised);
    expect(moved).toBeGreaterThan(0);
    const founder = share(FOUNDER_KIT, 'founder') - moved;
    const creators = share(FOUNDER_KIT, 'creators') + moved;

    openPage('Money Raised');
    expect(screen.getByRole('group', { name: new RegExp(`How the money splits: .* ${founder}%, Content Creators ${creators}%, Proovd 8%`) })).toBeTruthy();
    expect(Array.from(document.querySelectorAll('.home-money__pct'), node => node.getAttribute('data-to'))).toEqual([String(founder), String(creators), '8']);
    expect(document.querySelector('.home-money__cut .home-money__count')?.getAttribute('data-to')).toBe(String(kitWithBonus(FOUNDER_KIT, moved).money.cut));

    openPage('Payouts');
    expect(Array.from(document.querySelectorAll('.home-pay__pct'), node => node.getAttribute('data-to'))).toEqual([String(founder), String(creators), '8']);

    openPage('Reach');
    expect(manage().querySelector('.home-manage__cut')?.textContent).toBe('Creator cut is currently 35%');
    // Taken back, it is gone from the split too.
    fireEvent.click(within(manage()).getByRole('button', { name: 'Undo' }));
    expect(manage().querySelector('.home-manage__cut')?.textContent).toBe('Creator cut is currently 30%');
    openPage('Money Raised');
    expect(Array.from(document.querySelectorAll('.home-money__pct'), node => node.getAttribute('data-to'))).toEqual(['57', '35', '8']);
  });
});

describe('what Money Raised’s tasks open (2026-11-29)', () => {
  // The owner: "it goes to the invite which is insane". A running campaign changes in Manage Shop, so each task
  // opens the screen of it the task is about, on this homepage, and never the setup flow's pages.
  it('opens Manage Shop at the screen the task is about', () => {
    home();
    openPage('Money Raised');
    const go = screen.getByRole('button', { name: 'Go to task: Strengthen your main reward' });
    fireEvent.click(go);
    expect(document.querySelector('.home-shop-edit')?.getAttribute('data-section')).toBe('pricing');
    // Read once: Manage Shop opened from its menu item next time is its page again.
    expect(window.sessionStorage.getItem('proovd:founder-home:reference:shop-target')).toBeNull();
  });

  it('never sends a Founder to the setup flow from a task', () => {
    home();
    openPage('Money Raised');
    fireEvent.click(screen.getByRole('button', { name: /More Tasks/ }));
    const goes = screen.getAllByRole('button', { name: /^Go to task: / });
    expect(goes.map(go => go.getAttribute('aria-label'))).toEqual([
      'Go to task: Strengthen your main reward',
      'Go to task: Improve your Hero Visual',
      'Go to task: Share an update with your current backers',
      'Go to task: Answer your backers’ top questions in your FAQs',
      'Go to task: Tighten the story on your campaign page',
      'Go to task: Invite your community to back you',
    ]);
    expect(document.querySelectorAll('a.home-tasks__go')).toHaveLength(0);
  });
});
