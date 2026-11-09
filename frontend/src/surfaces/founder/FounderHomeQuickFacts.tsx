import type { RefObject } from 'react';
import { Copy, liveGsap, type Timeline } from './FounderHomeScreens.js';
import { QUICK_FACTS, formatMoney } from './founder-home-data.js';

/* The dial, in the campaign card's reference pixels, as measured from the design. */
const DIAL_X = 402.5;
const DIAL_Y = 796.5;
const DIAL_INNER = 355.1;
const DIAL_OUTER = 414.7;
const TICK_COUNT = 37;
const FIRST_TICK = 180.6;
const TICK_STEP = 5.028;

const PERCENT = QUICK_FACTS.percent;
const FILLED_TICKS = Math.round((QUICK_FACTS.raised / QUICK_FACTS.goal) * (TICK_COUNT - 1));

const TICKS = Array.from({ length: TICK_COUNT }, (_, index) => {
  const angle = ((FIRST_TICK - index * TICK_STEP) * Math.PI) / 180;
  const along = (radius: number) => ({ x: DIAL_X + radius * Math.cos(angle), y: DIAL_Y - radius * Math.sin(angle) });
  const inner = along(DIAL_INNER);
  const outer = along(DIAL_OUTER);
  return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y };
});

export function QuickFacts({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  const { raised, goal, channel, postsLive, creator, post } = QUICK_FACTS;
  return <section className="home-quick" ref={sectionRef} aria-label="Quick facts">
    <article className="home-quick__card home-quick__card--campaign">
      <Copy base={161.1} size={79.1} center>Campaign Progress</Copy>
      <Copy base={252} size={39.5} weight={500} center>{`$${raised} Made from $${goal} goal`}</Copy>
      <svg className="home-quick__dial" viewBox="0 0 806.5 800.5" role="img" aria-label={`${PERCENT}% of the goal raised`}>
        {TICKS.map(tick => <line key={tick.x1} className="home-quick__track" {...tick} />)}
        {TICKS.slice(0, FILLED_TICKS).map(tick => <line key={tick.x1} className="home-quick__fill" pathLength={1} {...tick} />)}
      </svg>
      <Copy base={743.5} size={203.5} weight={500} center className="home-quick__percent">{`${PERCENT}%`}</Copy>
    </article>

    <article className="home-quick__card home-quick__card--channel">
      <Copy x={27.5} base={69} size={51}>Highest Sales</Copy>
      <Copy x={27.5} base={138} size={51.2}>Channel</Copy>
      <div className="home-quick__chip">
        <Copy base={55} size={31.8} center>{channel.name}</Copy>
        <Copy base={151.2} size={87.3} weight={500} center className="home-quick__count" countTo={channel.sales}>{formatMoney(channel.sales)}</Copy>
      </div>
    </article>

    <article className="home-quick__card home-quick__card--posts">
      <Copy x={118.8} base={353.5} size={311} weight={500} className="home-quick__big">{postsLive}</Copy>
      <Copy x={15.5} base={64.2} size={39.3}>Number of posts</Copy>
      <Copy x={14.5} base={116.2} size={39.3}>live</Copy>
    </article>

    <article className="home-quick__card home-quick__card--creator">
      <Copy x={27.5} base={82} size={49.7}>Highest Sales</Copy>
      <Copy x={27.5} base={149} size={49.6}>Creator</Copy>
      <Copy x={27.5} base={327} size={21} weight={500}>{creator.handle}</Copy>
      <Copy x={27.5} base={415.2} size={91.2} weight={500} className="home-quick__count" countTo={creator.sales}>{formatMoney(creator.sales)}</Copy>
      <span className="home-quick__photo home-quick__photo--creator" data-tilt="-13"><img src="/assets/founder-home/creator-night.webp" alt="" /></span>
    </article>

    <article className="home-quick__card home-quick__card--post">
      <Copy x={24.5} base={80.7} size={54.6}>Highest Sales</Copy>
      <Copy x={24.5} base={154.1} size={54.4}>Post</Copy>
      <Copy x={34.5} base={303.5} size={19.8} weight={500}>
        <button type="button" className="home-quick__link" aria-disabled="true">
          {post.link}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
        </button>
      </Copy>
      <Copy x={25.5} base={419.4} size={96.3} weight={500} className="home-quick__count" countTo={post.sales}>{formatMoney(post.sales)}</Copy>
      <span className="home-quick__photo home-quick__photo--post" data-tilt="-13.6"><img src="/assets/founder-home/post-consulting.webp" alt="" /></span>
    </article>
  </section>;
}

const TICK_STAGGER = 0.03;
const TICK_DRAW = 0.2;
const DIAL_START = 0.5;
const COUNT_START = 0.6;
const COUNT_DURATION = 1.1;
/* A count passing through a wider value, like $2.7K, would run into a photo that was already there. */
const PHOTOS_START = COUNT_START + COUNT_DURATION;

/** One paused timeline, so arriving plays it and leaving runs the same thing backwards. */
export function buildQuickFactsReveal(section: HTMLElement): Timeline | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(section.querySelectorAll<HTMLElement>(selector));
  const dialDuration = TICK_DRAW + (FILLED_TICKS - 1) * TICK_STAGGER;

  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .fromTo(all('.home-quick__card'), { autoAlpha: 0, y: 90, scale: 0.93 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.05, stagger: 0.085 }, 0)
    .fromTo(all('.home-copy:not(.home-quick__big):not(.home-quick__percent)'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.03 }, 0.28)
    .fromTo(all('.home-quick__chip'), { yPercent: 105 }, { yPercent: 0, duration: 0.95 }, 0.42)
    .fromTo(all('.home-quick__track'), { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.012, ease: 'power1.out' }, 0.3)
    .fromTo(all('.home-quick__fill'), { strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: TICK_DRAW, stagger: TICK_STAGGER, ease: 'power2.out' }, DIAL_START)
    .fromTo(all('.home-quick__percent'), { autoAlpha: 0, scale: 0.86 }, { autoAlpha: 1, scale: 1, duration: dialDuration, ease: 'back.out(1.6)' }, DIAL_START)
    .fromTo(all('.home-quick__big'), { autoAlpha: 0, yPercent: 22 }, { autoAlpha: 1, yPercent: 0, duration: 1.15 }, 0.36)
    .fromTo(all('.home-quick__photo'), { autoAlpha: 0, x: 130, y: 110, rotation: 7 }, {
      autoAlpha: 1,
      x: 0,
      y: 0,
      rotation: (_: number, photo: HTMLElement) => Number(photo.dataset.tilt),
      duration: 1.2,
      stagger: 0.12,
      ease: 'back.out(1.25)',
    }, PHOTOS_START);

  const countUp = (node: HTMLElement, to: number, format: (value: number) => string, at: number, duration: number, ease: string) => {
    const state = { value: 0 };
    node.textContent = format(0);
    timeline.fromTo(state, { value: 0 }, { value: to, duration, ease, onUpdate: () => { node.textContent = format(state.value); } }, at);
  };
  all('.home-quick__percent').forEach(node => countUp(node, PERCENT, value => `${Math.round(value)}%`, DIAL_START, dialDuration, 'none'));
  all('.home-quick__big').forEach(node => countUp(node, QUICK_FACTS.postsLive, value => String(Math.round(value)), 0.5, 0.9, 'power2.out'));
  all('.home-quick__count').forEach(node => countUp(node, Number(node.dataset.to), formatMoney, COUNT_START, COUNT_DURATION, 'power2.out'));
  return timeline;
}
