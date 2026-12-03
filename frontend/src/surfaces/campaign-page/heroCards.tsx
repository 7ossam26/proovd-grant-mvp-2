/**
 * The campaign page's hero previews, drawn as the Founder dashboard's Live now cards (2026-12-03, the owner: "I want
 * this and all the other previews on the landing page to have the same previews from the live now section", then
 * "not the actual live posts, the shape of them the new format visually").
 *
 * The page (`public/campaign-reference`) keeps its own sample slides, Clipzy's: a TikTok, Stream Notes' video, the
 * Blogpost episode, the NYU club, Ksenia's post, The Creator Ledger, the community message and the course.
 * Each is held here as the dashboard holds a post (`RealPost`) and drawn by the dashboard's own card for its kind
 * (`realFace`): the same parts and the same stylesheet, so the two cannot drift apart.
 *
 * This file is bundled on its own into `/campaign-reference/hero-cards.js` and `.css` (frontend/campaign-hero), which
 * the page loads as plain files. The page calls `window.ProovdHeroCards.render(box, slide)` for the slide on show.
 */
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import '../founder/founder-home.css';
import './hero-cards.css';
import { realFace } from '../founder/FounderHomeLivePosts.js';
import { SAMPLE_EPISODE, SAMPLE_X_THREAD, type RealPost } from '../founder/founder-home-data.js';

/** A slide as the campaign page lists it (`heroSlides` in campaign-page.js); only what a card needs is read. */
export interface HeroSlide {
  kind: string;
  who?: string;
  media?: string;
  heading?: string;
  body?: string;
  meta?: string;
  overlay?: string;
  creator?: string;
  episodeTitle?: string;
  avatar?: string;
  handle?: string;
}

/**
 * The community card always wears Discord's mark (2026-12-03, the owner: "use the discord logo"), whatever the
 * Founder's community is: the dashboard draws it for a Discord address (`isDiscord`). The card goes nowhere.
 */
const DISCORD = 'https://discord.gg/';

/** The card's own width in the dashboard's units: everything in it is drawn from this (`--p`). */
const CARD_WIDTH = 376;
const CARD_HEIGHT = 556.5;

/** The sample episode's length: the dashboard demo's (`SAMPLE_EPISODE`), whose art the page's podcast card now shares. */
const EPISODE_SECONDS = SAMPLE_EPISODE.seconds;

/** A picture's address as the card needs it, whichever page it is drawn on. */
const absolute = (src: string | undefined) => (src ? new URL(src, document.baseURI).href : null);

/** "Oct 2, 2026" (and "9:41 AM" before it, where given) in a slide's line, as the moment it names. */
function momentIn(meta: string | undefined): string | null {
  const day = /([A-Z][a-z]{2,8} \d{1,2}, \d{4})/.exec(meta ?? '')?.[1];
  if (!day) return null;
  const time = /(\d{1,2}:\d{2} [AP]M)/.exec(meta ?? '')?.[1] ?? '12:00 PM';
  const at = new Date(`${day} ${time}`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/** "12.4K Views" in a slide's line, as a count. */
function viewsIn(meta: string | undefined): number | null {
  const found = /([\d.]+)\s*([KM]?)\s*Views/i.exec(meta ?? '');
  if (!found) return null;
  const scale = found[2]?.toUpperCase() === 'M' ? 1e6 : found[2]?.toUpperCase() === 'K' ? 1e3 : 1;
  return Math.round(Number(found[1]) * scale);
}

/** A slide held as the dashboard holds a post of its kind (`formatOf` reads the kind from these). */
export function heroPost(slide: HeroSlide, n = 0): RealPost {
  const base = { id: `hero-${n}`, place: null, handle: slide.who ?? '', url: '', mark: null, video: false } as const;
  const written = (title: string) => ({ title, site: slide.who ?? null, publishedAt: momentIn(slide.meta), minutes: 0, from: '' });
  switch (slide.kind) {
    case 'tiktok':
      return { ...base, still: absolute(slide.media), where: 'TikTok', kind: 'Tiktok', video: true, mark: 'tiktok', channel: 'social' };
    case 'youtube':
      return { ...base, still: absolute(slide.media), where: 'YouTube', kind: 'Video', video: true, mark: 'youtube', channel: 'social', caption: slide.heading || null };
    case 'podcast': {
      return {
        ...base,
        still: absolute(slide.media),
        where: 'Podcast',
        kind: 'Episode',
        mark: 'podcast',
        channel: 'podcasts',
        episode: {
          title: slide.episodeTitle || slide.who || '',
          show: slide.creator || slide.who || '',
          seconds: EPISODE_SECONDS,
          audio: null,
          art: absolute(slide.media),
          releasedAt: null,
        },
      };
    }
    case 'club':
      return { ...base, still: absolute(slide.media), where: 'Student Club', kind: 'Post', channel: 'promoters', caption: slide.overlay || slide.who || null };
    case 'tweet': {
      const views = viewsIn(slide.meta);
      return {
        ...base,
        still: null,
        where: 'X',
        kind: 'Post',
        channel: 'social',
        xPost: {
          // Ksenia, with the picture the demo's post on X has (2026-12-03): the old one is gone.
          ...SAMPLE_X_THREAD,
          text: slide.body || SAMPLE_X_THREAD.text,
          postedAt: momentIn(slide.meta) ?? SAMPLE_X_THREAD.postedAt,
          stats: SAMPLE_X_THREAD.stats && views !== null ? { ...SAMPLE_X_THREAD.stats, views } : SAMPLE_X_THREAD.stats,
        },
      };
    }
    case 'blog':
      return { ...base, still: null, where: 'Blogpost', kind: 'Article', mark: 'blog', channel: 'blogs', article: written(slide.heading || slide.who || '') };
    case 'discord':
      return { ...base, still: null, where: 'Community', kind: 'Message', channel: 'communities', url: DISCORD, photo: absolute(slide.avatar), caption: slide.body || null };
    case 'course':
      return { ...base, still: absolute(slide.media), where: 'Course', kind: 'Course', channel: 'courses', article: written(slide.heading || slide.who || '') };
    default:
      return { ...base, still: absolute(slide.media), where: slide.kind, kind: 'Post', channel: 'social' };
  }
}

/** The slide's card, as the dashboard's Live now draws a post of its kind, at the card's own shape. */
function HeroCard({ slide, n }: { slide: HeroSlide; n: number }) {
  const face = realFace(heroPost(slide, n));
  return <div className="hero-live__card">
    <div className={`home-live__media${face.look ? ` ${face.look}` : ''}`}>{face.media}</div>
  </div>;
}

interface Drawn { root: Root; sizer: ResizeObserver; signature: string }
const drawn = new WeakMap<HTMLElement, Drawn>();

/**
 * Sizes the card to fill its box (2026-12-03, the owner: "make these cards fill the space"). The dashboard draws every
 * part of it in `--p`, the card's width over 376. The box is the hero's frame: on a phone the card's own shape, on a
 * wide screen a panel as tall as the window, taller than the card. The card takes the whole width and grows down to
 * the box's foot (`--card-h`); only in a box wider than the card's shape does it stand at its own shape, as tall as
 * the box, in the middle.
 */
function fit(box: HTMLElement) {
  const style = getComputedStyle(box);
  const width = box.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
  const height = box.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
  if (width <= 0 || height <= 0) return;
  const p = Math.min(width / CARD_WIDTH, height / CARD_HEIGHT);
  const fillsWidth = width / CARD_WIDTH <= height / CARD_HEIGHT;
  box.style.setProperty('--p', `${p}px`);
  box.style.setProperty('--u', `${p / 2.5}px`);
  box.style.setProperty('--card-w', `${CARD_WIDTH * p}px`);
  box.style.setProperty('--card-h', `${fillsWidth ? height : CARD_HEIGHT * p}px`);
}

/** Draws `slide` into `box`, at once, so the page's slide change animates the card it has just drawn. */
function render(box: HTMLElement, slide: HeroSlide, n = 0) {
  let state = drawn.get(box);
  if (!state) {
    const sizer = new ResizeObserver(() => fit(box));
    sizer.observe(box);
    state = { root: createRoot(box), sizer, signature: '' };
    drawn.set(box, state);
  }
  fit(box);
  const signature = JSON.stringify([n, slide]);
  if (signature === state.signature) return;
  state.signature = signature;
  const root = state.root;
  flushSync(() => root.render(<HeroCard slide={slide} n={n} />));
}

/**
 * The dashboard's cards move only where Proovd's motion layer has started (`motionLive`: `window.Proovd`, GSAP, and
 * motion not turned off), which the campaign page does not load; it has GSAP. Where the layer is absent, the cards are
 * told it is there, with no timings of its own, so the disc turns as it does on the dashboard and each motion keeps
 * its default timing. Turned-off motion still turns it off. The page itself reads nothing from `window.Proovd`.
 */
const motionWindow = window as unknown as { Proovd?: unknown };
if (!motionWindow.Proovd) motionWindow.Proovd = { failed: false, MOTION: { dur: {}, ease: {}, stagger: {} } };

declare global {
  interface Window { ProovdHeroCards?: { render: typeof render; heroPost: typeof heroPost } }
}
window.ProovdHeroCards = { render, heroPost };
