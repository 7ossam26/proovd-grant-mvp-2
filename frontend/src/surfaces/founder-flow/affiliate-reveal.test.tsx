import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AffiliateReveal, type RevealPerson } from './AffiliateReveal.js';
import { AffiliateSentence } from './AffiliateSentence.js';
import { AffiliatesParadeStep, paradeLines } from './AffiliatesParadeStep.js';
import { fetchMatches, type FounderMatch } from '../founder/api.js';

vi.mock('../founder/api.js', async importOriginal => ({ ...(await importOriginal<typeof import('../founder/api.js')>()), fetchMatches: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const people: RevealPerson[] = Array.from({ length: 60 }, (_, i) => ({ src: `/face-${i}.webp`, initial: String.fromCharCode(65 + (i % 26)) }));
const section = () => document.querySelector<HTMLElement>('.affiliate-reveal')!;
const faces = () => Array.from(document.querySelectorAll<HTMLImageElement>('.affiliate-reveal__camera img[data-rank]:not([data-layer="rest"])'));
const reveal = (count: number, { lead = null, onCtaClick = vi.fn(), startStill = false }: { lead?: { name: string; detail: string } | null; onCtaClick?: () => void; startStill?: boolean } = {}) => render(
  <AffiliateReveal count={count} people={people.slice(0, count)} lead={lead} title={paradeLines(count).join(' ')}
    ctaLabel={count ? 'Take me to matches' : 'Continue to my homepage'} onCtaClick={onCtaClick} replayKey="test" startStill={startStill} />,
);

/**
 * jsdom lays nothing out: give the screen a 402 × 684 phone, the room above its button from 64 to 578 px, the
 * two-line headline in the middle of it, 20 px gutters, and no canvas.
 */
const SCREEN = { left: 0, right: 402, top: 0, bottom: 684 }, ROOM = { left: 20, right: 382, top: 64, bottom: 578 };
const TITLE = { left: 78, right: 324, top: 292, bottom: 350 };
const rect = (r: { left: number; right: number; top: number; bottom: number }) =>
  ({ ...r, width: r.right - r.left, height: r.bottom - r.top, x: r.left, y: r.top, toJSON: () => ({}) }) as DOMRect;
function phoneLayout() {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) { return this.classList.contains('affiliate-reveal') ? 402 : 0; });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return this.classList.contains('affiliate-reveal') ? 684 : 0; });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('affiliate-reveal')) return rect(SCREEN);
    if (this.classList.contains('affiliate-reveal__stage')) return rect(ROOM);
    if (this.classList.contains('affiliate-reveal__title')) return rect(TITLE);
    return rect({ left: 0, right: 0, top: 0, bottom: 0 });
  });
  const style = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const real = style(el, pseudo);
    return el.classList.contains('affiliate-reveal') ? new Proxy(real, { get: (t, k) => (k === 'paddingLeft' ? '20px' : Reflect.get(t, k)) }) : real;
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
}
/** How far a face is from the headline's box, edge to edge, the headline `drop` px further down. */
const offTitle = ({ x, y, r }: { x: number; y: number; r: number }, drop = 0) => Math.hypot(
  x - Math.max(TITLE.left, Math.min(TITLE.right, x)),
  y - Math.max(TITLE.top + drop, Math.min(TITLE.bottom + drop, y)),
) - r;
/** How far the headline has moved down, from its transform. */
const titleDrop = () => parseFloat(document.querySelector<HTMLElement>('.affiliate-reveal__title')!.style.transform.split(',')[1] ?? '0') || 0;
/** Where a face is drawn, from its transform: it rests at half its box. */
const drawnAt = (face: HTMLElement) => {
  const box = parseFloat(face.style.width), [x, y] = face.style.transform.slice('translate3d('.length).split(',').map(parseFloat);
  return { x: x! + box / 2, y: y! + box / 2, r: box / 4 };
};

// 2026-11-26, the owner: circles, "smooth world class animation", "no mint rings", from one affiliate to a bunch;
// 2026-11-27: the sentence first, in the middle, and the faces landing round it, three and more on a ring.
describe('the affiliates reveal on a phone', () => {
  it('shows one affiliate as a portrait with their handle and channel, meeting them', () => {
    reveal(1, { lead: { name: '@maya', detail: 'YouTube · 48K subscribers' } });
    expect(faces()).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'You’re about to meet your affiliate!' })).toBeInTheDocument();
    expect(screen.getByText('@maya')).toBeInTheDocument();
    expect(screen.getByText('YouTube · 48K subscribers')).toBeInTheDocument();
  });

  it('draws every one of eleven, the headline saying how many, the number in its own box to count up', () => {
    reveal(11);
    expect(faces()).toHaveLength(11);
    expect(screen.getByRole('heading', { name: 'You’re about to choose from your 11 affiliates!' })).toBeInTheDocument();
    // No motion engine here: the number simply stands at the count.
    expect(document.querySelector('.affiliate-reveal__count')?.textContent).toBe('11');
    expect(document.querySelector('.affiliate-reveal__caption')).toBeNull();
  });

  it('with nobody yet, shows the headline alone', () => {
    reveal(0);
    expect(faces()).toHaveLength(0);
    expect(document.querySelector('.affiliate-reveal--empty')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Your affiliates are on their way!' })).toBeInTheDocument();
  });

  it('rings a long list round the headline, as many as fit of thirty, each face at half its drawn size, and never sums up the rest', async () => {
    phoneLayout();
    reveal(47);
    // No motion engine here: the ring standing where it stops, words showing.
    await waitFor(() => expect(section().getAttribute('data-phase')).toBe('rest'));
    expect(section()).toHaveClass('affiliate-reveal--ring');
    expect(section()).not.toHaveClass('affiliate-reveal--few');
    expect(faces()).toHaveLength(30);
    const shown = faces().filter(face => !face.hidden);
    expect(shown.length).toBeGreaterThanOrEqual(10);
    for (const face of shown) {
      expect(face.style.visibility).toBe('visible');
      expect(face.style.transform).toMatch(/scale\(0\.50000\)$/);
      // Inside a 402 px screen with 10 px to spare, under the bar, above the button, and well clear of the headline.
      const { x, y, r } = drawnAt(face);
      expect(x - r).toBeGreaterThanOrEqual(10 - 0.75);
      expect(x + r).toBeLessThanOrEqual(392 + 0.75);
      expect(y - r).toBeGreaterThanOrEqual(ROOM.top + 12 - 0.75);
      expect(y + r).toBeLessThanOrEqual(ROOM.bottom + 0.75);
      expect(offTitle({ x, y, r })).toBeGreaterThanOrEqual(17.25);
    }
    // All the way round it, the words where they first rose.
    expect(shown.some(face => drawnAt(face).y < TITLE.top)).toBe(true);
    expect(shown.some(face => drawnAt(face).y > TITLE.bottom)).toBe(true);
    expect(titleDrop()).toBe(0);
    expect(document.body.textContent).not.toMatch(/\+\d/);
    expect(screen.getByRole('heading', { name: 'You’re about to choose from your 47 affiliates!' })).toBeInTheDocument();
  });

  it('puts one affiliate above the headline, their caption under their face, the headline moved down to make room', async () => {
    phoneLayout();
    reveal(1, { lead: { name: '@maya', detail: 'YouTube · 48K subscribers' } });
    await waitFor(() => expect(section().getAttribute('data-phase')).toBe('rest'));
    const { x, y, r } = drawnAt(faces()[0]!), drop = titleDrop();
    expect(x).toBeCloseTo(201, 0);
    expect(parseFloat(document.querySelector<HTMLElement>('.affiliate-reveal__caption')!.style.top)).toBeCloseTo(y + r + 12, 1);
    // The headline down out of the way, caption and all clear of it.
    expect(drop).toBeGreaterThan(40);
    expect(y + r + 56 + 18).toBeLessThanOrEqual(TITLE.top + drop + 0.75);
    expect(TITLE.bottom + drop).toBeLessThanOrEqual(ROOM.bottom);
  });

  it('rings three, bigger and uneven, the headline on its short lines', async () => {
    phoneLayout();
    reveal(3);
    await waitFor(() => expect(section().getAttribute('data-phase')).toBe('rest'));
    expect(section()).toHaveClass('affiliate-reveal--ring');
    expect(section()).toHaveClass('affiliate-reveal--few');
    const drawn = faces().map(drawnAt);
    expect(drawn).toHaveLength(3);
    expect(drawn[0]!.r).toBeGreaterThan(1.6 * Math.min(...drawn.map(f => f.r)));
    for (const f of drawn) expect(offTitle(f)).toBeGreaterThanOrEqual(17.25);
  });

  it('lands two side by side, overlapping, the top match in front, the headline moved down under them', async () => {
    phoneLayout();
    reveal(2);
    await waitFor(() => expect(section().getAttribute('data-phase')).toBe('rest'));
    expect(section()).toHaveClass('affiliate-reveal--pair');
    const [a, b] = faces().map(drawnAt) as [ReturnType<typeof drawnAt>, ReturnType<typeof drawnAt>];
    expect(a.r).toBeCloseTo(b.r, 1);
    expect(a.x).toBeLessThan(b.x);
    expect(b.x - a.x).toBeLessThan(a.r + b.r);
    const drop = titleDrop();
    expect(drop).toBeGreaterThan(40);
    expect(a.y + a.r + 18).toBeLessThanOrEqual(TITLE.top + drop + 0.75);
  });

  it('plays the camera when it can, and comes back to the still frame instead of replaying', async () => {
    phoneLayout();
    const timeline = { to: vi.fn().mockReturnThis(), fromTo: vi.fn().mockReturnThis(), play: vi.fn(), pause: vi.fn(), progress: () => 0, time: vi.fn(), timeScale: vi.fn(), kill: vi.fn() };
    const gsap = { context: (build: () => void) => { build(); return { revert: vi.fn() }; }, timeline: vi.fn(() => timeline), to: vi.fn(), fromTo: vi.fn(() => ({ play: vi.fn(), kill: vi.fn() })) };
    vi.stubGlobal('Proovd', {});
    vi.stubGlobal('gsap', gsap);
    reveal(11);
    await waitFor(() => expect(section().getAttribute('data-phase')).toBe('play'));
    expect(gsap.timeline).toHaveBeenCalledOnce();
    cleanup();
    reveal(11, { startStill: true });
    await waitFor(() => expect(section().getAttribute('data-phase')).toBe('rest'));
    expect(gsap.timeline).toHaveBeenCalledOnce();
  });

  it('goes on to the matches from its button, once however fast it is tapped', () => {
    const onCtaClick = vi.fn();
    reveal(3, { onCtaClick });
    const button = screen.getByRole('button', { name: 'Take me to matches' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onCtaClick).toHaveBeenCalledOnce();
  });
});

const match = (over: Partial<FounderMatch> = {}): FounderMatch => ({
  associationId: 'a-1', handle: 'maya', photo: null, platform: 'youtube', audience: '250000', niche: null, bio: null, percent: 20,
  decision: null, affiliateDecision: null, state: 'waiting', ...over,
});
const livePage = () => render(<MemoryRouter initialEntries={['/campaigns/c-1/setup/live']}>
  <Routes><Route path="/campaigns/:campaignId/setup/live" element={<AffiliatesParadeStep />} /></Routes>
</MemoryRouter>);
const phoneWidth = (phone: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
  matches: phone && query.includes('max-width: 600px'), media: query, onchange: null,
  addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
}) as unknown as MediaQueryList);

describe('the screen before the matches', () => {
  it('on a phone, reveals the affiliates, captioning one with their channel and audience', async () => {
    phoneWidth(true);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match()] });
    livePage();
    expect(await screen.findByText('@maya')).toBeInTheDocument();
    expect(screen.getByText('YouTube · 250K subscribers')).toBeInTheDocument();
    expect(document.querySelector('.affiliate-reveal')).not.toBeNull();
    expect(document.querySelector('.affiliate-sentence')).toBeNull();
  });

  it('drops what Proovd does not know from the caption', async () => {
    phoneWidth(true);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match({ handle: '@kai', platform: 'tiktok', audience: null })] });
    livePage();
    expect(await screen.findByText('@kai')).toBeInTheDocument();
    expect(screen.getByText('TikTok')).toBeInTheDocument();
    expect(screen.queryByText(/·/)).toBeNull();
  });

  it('shows the sentence with the faces in it on a computer', async () => {
    phoneWidth(false);
    vi.mocked(fetchMatches).mockResolvedValue({ matches: [match(), match({ associationId: 'a-2', handle: 'theo' })] });
    livePage();
    expect(await screen.findByRole('heading', { name: /about to choose from/ })).toBeInTheDocument();
    await act(async () => undefined);
    expect(document.querySelector('.affiliate-sentence')).not.toBeNull();
    expect(document.querySelector('.affiliate-reveal')).toBeNull();
  });
});

// 2026-11-27, the owner, on a computer: the headline big and bold, its button close under it, and the faces showing in
// the spaces between its words on a loop.
describe('the affiliates’ sentence on a computer', () => {
  const sentence = (count: number, onCtaClick = vi.fn()) => render(
    <AffiliateSentence count={count} people={people.slice(0, count)} lines={paradeLines(count)} ctaLabel={count ? 'Take me to matches' : 'Continue to my homepage'} onCtaClick={onCtaClick} />,
  );
  const spaces = () => Array.from(document.querySelectorAll<HTMLElement>('.affiliate-sentence__space'));
  const scaleOf = (img: HTMLElement) => parseFloat(img.style.transform.replace('scale(', '')) || 0;

  it('says the headline whole, the number in it, with a space between each two words', () => {
    sentence(11);
    expect(screen.getByRole('heading', { name: 'You’re about to choose from your 11 affiliates!' })).toBeInTheDocument();
    expect(document.querySelector('.affiliate-sentence__count')?.textContent).toBe('11');
    // Four spaces in "You’re about to choose from", two in "your 11 affiliates!", each with room for three faces.
    expect(spaces()).toHaveLength(6);
    for (const space of spaces()) expect(space.querySelectorAll('img')).toHaveLength(3);
    expect(document.querySelector('.affiliate-sentence__split')).toBeNull();
  });

  it('with no motion engine, stands still on its opening: every space open with a face in it', () => {
    sentence(11);
    for (const space of spaces()) {
      expect(parseFloat(space.style.width)).toBeGreaterThan(1);
      expect(scaleOf(space.querySelector('img')!)).toBeCloseTo(1, 2);
      expect(space.querySelector('img')!.getAttribute('src')).toMatch(/face-\d+\.webp$/);
    }
  });

  it('parts the lines round one to three, big, and draws each of them there', () => {
    sentence(2);
    const split = document.querySelector('.affiliate-sentence__split')!;
    expect(split).not.toBeNull();
    const faces = Array.from(split.querySelectorAll<HTMLImageElement>('img'));
    expect(faces.map(img => img.getAttribute('src'))).toEqual(['/face-0.webp', '/face-1.webp']);
    for (const img of faces) expect(scaleOf(img)).toBeCloseTo(1, 2);
    expect(parseFloat((split as HTMLElement).style.height)).toBeGreaterThan(2);
  });

  it('with nobody yet, says so and goes on, with no faces', () => {
    sentence(0);
    expect(screen.getByRole('heading', { name: 'Your affiliates are on their way!' })).toBeInTheDocument();
    for (const space of spaces()) expect(space.querySelector('img')!.getAttribute('src')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue to my homepage' })).toBeInTheDocument();
  });

  it('goes on to the matches from its button, once however fast it is tapped', () => {
    const onCtaClick = vi.fn();
    sentence(3, onCtaClick);
    const button = screen.getByRole('button', { name: 'Take me to matches' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onCtaClick).toHaveBeenCalledOnce();
  });
});
