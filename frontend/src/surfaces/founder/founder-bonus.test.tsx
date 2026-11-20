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
import { FounderHome } from './FounderHome.js';
import { FOUNDER_KIT, giftedPoints, kitWithBonus, shareWords } from './home-kit.js';
import { leaderboardWith } from './founder-home-data.js';

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); window.sessionStorage.clear(); window.localStorage.clear(); });

const board = leaderboardWith([]);
const sold = board.reduce((sum, creator) => sum + creator.sold, 0);
const share = (kit: typeof FOUNDER_KIT, id: string) => kit.money.shares.find(row => row.id === id)!.share;

describe('what a gifted bonus moves', () => {
  it('is the bonus weighed by the creator’s part of the sales, to one decimal', () => {
    expect(giftedPoints({}, board)).toBe(0);
    const first = board[0]!;
    expect(giftedPoints({ [first.id]: 5 }, board)).toBe(Math.round((5 * first.sold * 10) / sold) / 10);
    // Somebody who sells little moves little; two gifts add up.
    const last = board[board.length - 1]!;
    expect(giftedPoints({ [last.id]: 5 }, board)).toBeLessThan(giftedPoints({ [first.id]: 5 }, board));
    expect(giftedPoints({ [first.id]: 5, [last.id]: 5 }, board)).toBeCloseTo(giftedPoints({ [first.id]: 5 }, board) + giftedPoints({ [last.id]: 5 }, board), 1);
    // The only creator there is sells all of it: their bonus is the whole move.
    expect(giftedPoints({ [first.id]: 5 }, [first])).toBe(5);
    // A gift to somebody who is not listed moves nothing.
    expect(giftedPoints({ nobody: 9 }, board)).toBe(0);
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
    const moved = giftedPoints({ [board[0]!.id]: 5 }, board);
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
