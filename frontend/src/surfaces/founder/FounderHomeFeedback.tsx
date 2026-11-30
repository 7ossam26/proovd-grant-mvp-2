import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { BackersTable } from './FounderHomeBackersTable.js';
import { BackerQuestions, CurrentTools, ReasonsToBack, RecommendationNotes, WhosBuying, buildScreenReveal } from './FounderHomeFeedbackMore.js';
import { HomeHead } from './FounderHomeHead.js';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { FounderHomeMenu, type HomePage } from './FounderHomeMenu.js';
import { Copy, liveGsap, settleOnto, type Timeline } from './FounderHomeScreens.js';
import { useFeedback, type FeedbackKit } from './home-kit.js';
import { BACKERS_ASK_AGAIN_MS } from './real-backers.js';
import './founder-feedback.css';
import {
  BACKER_SENTIMENT,
  SENTIMENT_SHAPES,
  filledShapes,
  sentimentPercent,
  type BackerSentiment,
  type SentimentShape,
} from './founder-home-data.js';
import { PageRail } from './FounderHomePageRail.js';

/*
 * Backers Feedback, the side menu's page for what backers think. It opens on
 * the table of every backer; next comes the Sentiment Overview, which this
 * file draws: how many backers feel the product is nice to
 * have, a need, or something they backed to show support, each as a grid of 25
 * shapes, one for every four percent; and under it, what most backers said
 * about why they backed, what they use now and who they are. Positions are
 * reference pixels from the 2000 × 1239 design.
 */

type Vars = Record<string, unknown>;
interface Gsap {
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  timeline: (vars: Vars) => Timeline;
}
const gsapNow = () => liveGsap() as unknown as Gsap | null;

/** A rounded heart, as the design draws them. */
const HEART = 'M29 50.2C26.6 48.4 1.2 33.4 1.2 16.4 1.2 7.6 7.7 1.2 15.9 1.2c5.6 0 10.4 2.3 13.1 6.2 2.7-3.9 7.5-6.2 13.1-6.2 8.2 0 14.7 6.4 14.7 15.2 0 17-25.4 32-27.8 33.8Z';
/** Shapes a row in each grid. */
const PER_ROW = 7;

/** The bigger the share, the bigger its figure: the design sets each column's by its rank. */
const RANK_TYPE = [
  { size: 100.5, count: 29.9, base: 688 },
  { size: 87.2, count: 25.9, base: 690.5 },
  { size: 75, count: 21.9, base: 691.5 },
] as const;

/** The middle insight sits a little higher than the other two, as drawn. */
const INSIGHT_TYPE = [
  { label: 920.5, answer: 984.5 },
  { label: 908.5, answer: 971.5 },
  { label: 920.5, answer: 983.5 },
] as const;

function Shape({ shape, index, filled }: { shape: SentimentShape; index: number; filled: boolean }) {
  return <span
    className={`home-feedback__shape${filled ? ' is-filled' : ''}`}
    style={{ '--x': index % PER_ROW, '--y': Math.floor(index / PER_ROW) } as CSSProperties}
  >
    {shape === 'heart' && <svg viewBox="0 0 58 51" aria-hidden="true"><path d={HEART} /></svg>}
  </span>;
}

function SentimentColumn({ sentiment, percent, index, rank }: { sentiment: BackerSentiment; percent: number; index: number; rank: number }) {
  const filled = filledShapes(percent);
  const type = RANK_TYPE[Math.min(rank, RANK_TYPE.length - 1)]!;
  // Pointing at a column sends a ripple through its filled shapes.
  const ripple = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gsap = gsapNow();
    if (!gsap || event.pointerType !== 'mouse') return;
    gsap.fromTo(event.currentTarget.querySelectorAll('.home-feedback__shape.is-filled'), { scale: 1 }, { scale: 1.16, duration: 0.14, yoyo: true, repeat: 1, stagger: 0.03, ease: 'power2.out', overwrite: 'auto' });
  };
  return <div className={`home-feedback__col home-feedback__col--${sentiment.shape}`} style={{ '--col': index } as CSSProperties} onPointerEnter={ripple}>
    {/* A box of its own that nothing animates, so a small screen can move the lot. */}
    <div className="home-feedback__inner">
      <div className="home-feedback__grid" aria-hidden="true">
        {Array.from({ length: SENTIMENT_SHAPES }, (_, shape) => <Shape key={shape} shape={sentiment.shape} index={shape} filled={shape < filled} />)}
      </div>
      <Copy base={type.base} size={type.size} weight={500} className="home-feedback__pct">
        <span className="home-feedback__percent" data-to={percent}>{`${percent}%`}</span>
        <span className="home-feedback__count" data-to={sentiment.count} style={{ '--cs': type.count } as CSSProperties}>{`(${sentiment.count})`}</span>
      </Copy>
      <p className="home-feedback__desc">{sentiment.label}</p>
    </div>
  </div>;
}

/** The Sentiment Overview: three grids of how backers feel, and under them what most of them said. */
function SentimentOverview() {
  const { content, real } = useFeedback();
  const BACKER_INSIGHTS = content.insights;
  // A real campaign's are its backers' answers to question 2, each a share of those who answered.
  const sentiments = real?.sentiment ?? BACKER_SENTIMENT;
  const percentOf = real ? (count: number) => (real.answered > 0 ? Math.round((count / real.answered) * 100) : 0) : sentimentPercent;
  const ranked = [...sentiments].sort((a, b) => b.count - a.count);
  return <>
    <Copy x={110} base={226.5} size={25.3} weight={500} className="home-feedback__title">Sentiment Overview</Copy>
    {sentiments.map((sentiment, index) => <SentimentColumn key={sentiment.id} sentiment={sentiment} percent={percentOf(sentiment.count)} index={index} rank={ranked.indexOf(sentiment)} />)}
    <div className="home-feedback__band" aria-hidden="true" />
    {BACKER_INSIGHTS.map((insight, index) => {
      const type = INSIGHT_TYPE[index] ?? INSIGHT_TYPE[0];
      return <div key={insight.label} className="home-feedback__insight" style={{ '--col': index, '--answer': type.answer } as CSSProperties}>
        <div className="home-feedback__inner">
          <Copy base={type.label} size={25.2} weight={500} className="home-feedback__label">{insight.label}</Copy>
          <p className="home-feedback__answer">{insight.answer}</p>
          <div className="home-feedback__bar" role="img" aria-label={`${insight.share}% of backers`}>
            <span className="home-feedback__fill" style={{ '--share': insight.share } as CSSProperties} />
          </div>
          <Copy x={207} base={1096} size={18} weight={700} className="home-feedback__share" countTo={insight.share}>{`${insight.share}%`}</Copy>
        </div>
      </div>;
    })}
  </>;
}

interface FeedbackProps {
  campaignId: string;
  shopName: string;
  onPage: (page: HomePage) => void;
}

/**
 * Whether a screen has anything to show. The example has all of them; a real campaign's page shows a screen only
 * once its backers' answers give it something (2026-11-29), and never Reasons To Back, which the checkout does not
 * ask. Its table is always there, saying so when nobody has reserved yet.
 */
function shows(id: FeedbackView, kit: FeedbackKit): boolean {
  const { real, content } = kit;
  if (!real || id === 'table') return true;
  if (id === 'overview' || id === 'buying') return real.answered > 0;
  if (id === 'notes') return content.notes.length > 0;
  if (id === 'reasons') return content.reasons.length > 0;
  if (id === 'tools') return content.tools.length > 0;
  return content.questions.length > 0;
}

export function FounderFeedbackScreen(props: FeedbackProps) {
  const kit = useFeedback();
  // A real campaign's page asks again while it is open, so a backer who reserves now shows without a reload.
  const refresh = kit.real?.refresh;
  useEffect(() => {
    if (!refresh) return;
    refresh();
    const again = window.setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, BACKERS_ASK_AGAIN_MS);
    return () => window.clearInterval(again);
  }, [refresh]);
  const screens = useMemo(() => PAGE.filter(screen => shows(screen.id, kit)), [kit]);
  // A screen arriving or leaving is a page of another length: it is laid out and watched afresh.
  return <FeedbackPage key={screens.map(screen => screen.id).join()} screens={screens} {...props} />;
}

function FeedbackPage({ campaignId, shopName, onPage, screens }: FeedbackProps & { screens: readonly FeedbackScreenSpec[] }) {
  const root = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<FeedbackView>(screens[0]!.id);
  // In a demo: that it is one, said from the top of the page.
  const { note } = useFeedback();
  const sections = () => Array.from(root.current?.querySelectorAll<HTMLElement>('section[data-screen]') ?? []);
  const layout = useMemo(() => pageLayout(screens), [screens]);

  useEffect(() => {
    if (!root.current) return;
    return watchFeedback(root.current, sections(), index => setView(screens[index]?.id ?? screens[0]!.id));
  }, [screens]);

  // The dock's tab reissues itself when the screen it names changes, as on Reach.
  const shownView = useRef(view);
  useLayoutEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    const tab = dock.current?.querySelector<HTMLElement>('.home__dock-tab');
    if (tab && tab.dataset.state !== 'open') gsapNow()?.fromTo(tab, { yPercent: 45 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' });
  }, [view]);

  const pickDock = (next: FeedbackView) => {
    setView(next);
    const index = screens.findIndex(screen => screen.id === next);
    // A phone's stacked screens get a little room above their title.
    const room = window.matchMedia?.('(min-width:901px)').matches === false ? PHONE_ROOM : 0;
    root.current?.scrollTo?.({ top: index > 0 ? Math.max(0, (sections()[index]?.offsetTop ?? 0) - room) : 0, behavior: 'smooth' });
  };

  return <div className="home home--feedback" ref={root}>
    <PageRail />
    <div
      className="home__stage home__stage--feedback"
      // A page with fewer screens than the example's seven says how many, so the stage is as tall as they are.
      {...(screens.length !== PAGE.length ? { 'data-screens': screens.length } : {})}
      style={{ '--pulled-up': layout.total, '--screens': screens.length } as CSSProperties}
    >
      <div className="home__pins">
        <HomeHead campaignId={campaignId} shopName={shopName} menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} note={note} />
        <div className="home__dock" ref={dock}>
          <FounderHomeFilter kind="dock" pillClass="home__dock-tab home__dock-tab--data" align="end" label="Sections" value={view} rows={layout.dock} onPick={pickDock} />
          <a className="home__help" href="/support" aria-label="Get help"><span>?</span></a>
        </div>
        <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page="feedback" onPage={onPage} />
      </div>

      {screens.map(({ id, label, render }, index) => <section
        key={id}
        data-screen={id}
        className={id === 'overview' ? 'home-feedback' : `home-fb-screen home-fb-screen--${id}`}
        style={{ '--screen-i': index, '--pulled-up': layout.pulledUp[index] } as CSSProperties}
        aria-label={label}
      >
        {render(campaignId)}
      </section>)}
    </div>
  </div>;
}

type FeedbackView = 'table' | 'overview' | 'notes' | 'buying' | 'reasons' | 'tools' | 'questions';

/**
 * The page's screens, a window's height each, in the order they scroll by:
 * every backer first, then the Sentiment Overview and the rest. Each has the
 * name the dock gives it; the overview keeps the design's "Data overview".
 * The next screen tucks under each one's empty foot by its `trim` (reference
 * pixels), measured to stop short of this screen's last content and the next
 * one's title, so a screen at rest shows nothing of its neighbours.
 */
interface FeedbackScreenSpec { id: FeedbackView; label: string; dock: string; trim: number; render: (campaignId: string) => ReactNode }
const PAGE: readonly FeedbackScreenSpec[] = [
  { id: 'table', label: 'Backers', dock: 'All Backers', trim: 84, render: () => <BackersTable /> },
  { id: 'overview', label: 'Sentiment overview', dock: 'Data overview', trim: 133, render: () => <SentimentOverview /> },
  { id: 'notes', label: 'User recommendations', dock: 'User Recommendations', trim: 200, render: () => <RecommendationNotes /> },
  { id: 'buying', label: 'Who’s buying', dock: 'Who’s Buying', trim: 170, render: () => <WhosBuying /> },
  { id: 'reasons', label: 'Reasons to back', dock: 'Reasons To Back', trim: 200, render: () => <ReasonsToBack /> },
  { id: 'tools', label: 'Most backers currently use', dock: 'Current Tools', trim: 200, render: () => <CurrentTools /> },
  { id: 'questions', label: 'Questions', dock: 'Questions', trim: 0, render: campaignId => <BackerQuestions campaignId={campaignId} /> },
];
/** Pixels left above a screen's title when the dock jumps to it on a phone. */
const PHONE_ROOM = 20;

/** Row baselines in the dock's menu: Reach's five, carried on at the same pitch. */
const DOCK_BASELINES = [191.7, 355.6, 516, 678, 840, 1002, 1164] as const;

/**
 * The screens' places: how far up each starts, in reference pixels (the empty foot of every screen before it,
 * given over), how much the stage gives over in all, and the dock's menu in page order. The last screen has no
 * next one to tuck under its foot, so it gives nothing over (the example's last, Questions, trims nothing).
 */
function pageLayout(screens: readonly FeedbackScreenSpec[]): { pulledUp: number[]; total: number; dock: FilterRow<FeedbackView>[] } {
  const trims = screens.map((screen, index) => (index === screens.length - 1 ? 0 : screen.trim));
  return {
    pulledUp: screens.map((_, index) => trims.slice(0, index).reduce((sum, trim) => sum + trim, 0)),
    total: trims.reduce((sum, trim) => sum + trim, 0),
    dock: screens.map((screen, index) => ({ value: screen.id, label: screen.dock, baseline: DOCK_BASELINES[index]! })),
  };
}

/**
 * The page's scrolling: the dock names the screen in view, the page settles
 * onto each screen the way Reach's does, each screen plays its arrival the
 * first time it's reached, and an open menu holds the page still.
 */
function watchFeedback(scroller: HTMLElement, screens: readonly HTMLElement[], onView: (index: number) => void): () => void {
  const wide = window.matchMedia?.('(min-width:901px)');
  // The screen in view is the last one to start above the window's middle.
  let frame = 0;
  const name = () => {
    frame = 0;
    const middle = scroller.scrollTop + scroller.clientHeight / 2;
    onView(screens.reduce((current, screen, index) => (screen.offsetTop <= middle ? index : current), 0));
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(name); };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  const reveals = new Map(screens.map(screen => [screen, screen.classList.contains('home-feedback') ? buildFeedbackReveal(screen) : buildScreenReveal(screen)]));
  // Each plays once its top is well up the window, so a screen taller than a phone isn't left blank waiting.
  const arrival = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      reveals.get(entry.target as HTMLElement)?.play();
      arrival?.unobserve(entry.target);
    });
  }, { root: scroller, rootMargin: '0px 0px -30% 0px' });
  screens.forEach(screen => arrival?.observe(screen));
  // Not the sections menu: a scroll closes it and carries on (FounderHomeFilter).
  const menuOpen = () => Boolean(scroller.querySelector('.home-menu, .home-filter-anchor:not(.home-filter-anchor--dock), .home-fb-table.is-expanded'));
  const stopSettling = settleOnto(scroller, {
    stops: () => screens.map(screen => screen.offsetTop),
    free: () => [],
    paused: () => !wide?.matches || menuOpen(),
  });
  const holdForMenu = (event: WheelEvent) => {
    if (menuOpen() && !(event.target as Element).closest('.home-menu, .home-filter-anchor, .home-fb-table.is-expanded')) event.preventDefault();
  };
  scroller.addEventListener('wheel', holdForMenu, { passive: false });
  return () => {
    cancelAnimationFrame(frame);
    scroller.removeEventListener('scroll', onScroll);
    arrival?.disconnect();
    stopSettling();
    scroller.removeEventListener('wheel', holdForMenu);
    reveals.forEach(reveal => reveal?.kill());
  };
}

/** The colours a shape lights up from and to, as the stylesheet has them. */
const SHAPE_COLOURS: Record<SentimentShape, { from: string; to: string }> = {
  circle: { from: '#ebf0f1', to: '#0088ff' },
  heart: { from: '#e0f9ec', to: '#41ed98' },
  square: { from: '#f3e4f8', to: '#c855f5' },
};

/**
 * The screen's arrival. Column by column, the shapes pop up across their grid,
 * then the filled ones light up one after another, each with a little beat,
 * while the percent and the count of backers count up with them. Under them,
 * the insights rise in and their bars fill to their share.
 */
function buildFeedbackReveal(root: HTMLElement): Timeline | null {
  const gsap = gsapNow();
  if (!gsap) return null;
  const all = (from: ParentNode, selector: string) => Array.from(from.querySelectorAll<HTMLElement>(selector));
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  const countUp = (node: HTMLElement, at: number, duration: number, write: (value: number) => string) => {
    const state = { value: 0 };
    node.textContent = write(0);
    timeline.fromTo(state, { value: 0 }, { value: Number(node.dataset.to), duration, ease: 'power2.out', onUpdate: () => { node.textContent = write(state.value); } }, at);
  };

  timeline.fromTo(all(root, '.home-feedback__title'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0);
  all(root, '.home-feedback__col').forEach((column, index) => {
    const start = 0.1 + index * 0.14;
    const shape = (BACKER_SENTIMENT[index]?.shape ?? 'circle') as SentimentShape;
    const colours = SHAPE_COLOURS[shape];
    const filled = all(column, '.home-feedback__shape.is-filled');
    const paint = shape === 'heart' ? filled.map(node => node.querySelector('path')) : filled;
    const lightAt = start + 0.42;
    const lightEach = 0.055;
    timeline
      .fromTo(all(column, '.home-feedback__shape'), { autoAlpha: 0, scale: 0.2 }, { autoAlpha: 1, scale: 1, duration: 0.5, stagger: 0.012, ease: 'back.out(2.2)' }, start)
      .fromTo(paint, shape === 'heart' ? { fill: colours.from } : { backgroundColor: colours.from }, { ...(shape === 'heart' ? { fill: colours.to } : { backgroundColor: colours.to }), duration: 0.2, stagger: lightEach, ease: 'power1.out' }, lightAt)
      .fromTo(filled, { scale: 1 }, { scale: shape === 'heart' ? 1.24 : 1.14, duration: 0.12, stagger: lightEach, yoyo: true, repeat: 1, ease: 'power2.out' }, lightAt)
      .fromTo(all(column, '.home-feedback__pct, .home-feedback__desc'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08 }, start + 0.3);
    const fillTime = filled.length * lightEach + 0.2;
    all(column, '.home-feedback__percent').forEach(node => countUp(node, lightAt, fillTime, value => `${Math.round(value)}%`));
    all(column, '.home-feedback__count').forEach(node => countUp(node, lightAt, fillTime, value => `(${Math.round(value)})`));
  });
  timeline
    .fromTo(all(root, '.home-feedback__band'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 0.7)
    .fromTo(all(root, '.home-feedback__label'), { autoAlpha: 0, x: -16 }, { autoAlpha: 1, x: 0, duration: 0.6, stagger: 0.1 }, 0.8)
    .fromTo(all(root, '.home-feedback__answer'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.1 }, 0.86)
    .fromTo(all(root, '.home-feedback__bar, .home-feedback__share'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 1.0)
    .fromTo(all(root, '.home-feedback__fill'), { scaleX: 0 }, { scaleX: 1, duration: 0.9, stagger: 0.12, ease: 'power3.out' }, 1.05);
  all(root, '.home-feedback__share').forEach((node, index) => countUp(node, 1.05 + index * 0.12, 0.9, value => `${Math.round(value)}%`));
  return timeline;
}
