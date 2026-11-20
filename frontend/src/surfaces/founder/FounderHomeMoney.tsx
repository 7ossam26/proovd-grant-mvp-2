import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { motionLive } from '../../components/anim.js';
import { CampaignPicker } from './FounderHomeCampaignPick.js';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { HomeHead } from './FounderHomeHead.js';
import { FounderHomeMenu, type HomePage } from './FounderHomeMenu.js';
import { ProgressCard, buildProgressReveal, progressCardHeight } from './FounderHomeProgress.js';
import { RaisedChart, RaisedLinks, buildRaisedReveal } from './FounderHomeRaised.js';
import { Copy, settleOnto } from './FounderHomeScreens.js';
import { MoneyTasks, buildTasksReveal } from './FounderHomeTasks.js';
import { PROGRESS_STATES, dollarsAndCents, type MoneyShareId, type ProgressState } from './founder-home-data.js';
import { shareWords, useHomeKit } from './home-kit.js';
import { PageRail } from './FounderHomePageRail.js';

/*
 * Money Raised, the side menu's second page. Its first screen, Money Made: the
 * campaign's total, the founder's card, their cut, and how the money splits
 * between them, the creators and Proovd. Scrolling on brings up Progress, with
 * the split still showing above it. Every position is a reference pixel from
 * the 2000 × 1239 design, like the rest of the homepage.
 */

type Vars = Record<string, unknown>;
interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  play: () => Timeline;
  kill: () => void;
}
interface Gsap {
  to: (target: unknown, vars: Vars) => unknown;
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  set: (target: unknown, vars: Vars) => void;
  timeline: (vars?: Vars) => Timeline;
}
const liveGsap = () => (motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null);

type MoneyView = 'performance' | 'money-made' | 'progress';
const DOCK_ROWS: readonly FilterRow<MoneyView>[] = [
  { value: 'money-made', label: 'Money Made', baseline: 191.7 },
  { value: 'progress', label: 'Progress', baseline: 355.6 },
];
/** With a performance screen after Money Made, the dock names three. */
const LEAD_DOCK_ROWS: readonly FilterRow<MoneyView>[] = [
  { value: 'money-made', label: 'Money Made', baseline: 191.7 },
  { value: 'performance', label: 'Performance', baseline: 355.6 },
  { value: 'progress', label: 'Progress', baseline: 519.5 },
];

/**
 * Which Progress the page shows: the sample campaign's, unless the address asks
 * for another with `?progress=over`, `on-track` or `under`, to look at each.
 */
function shownProgress(fallback: ProgressState): ProgressState {
  try {
    const asked = new URLSearchParams(window.location.search).get('progress');
    return PROGRESS_STATES.find(state => state === asked) ?? fallback;
  } catch {
    return fallback;
  }
}

const ART = '/assets/founder-home';
/** How far the card leans towards the pointer at its edges, in degrees. */
const TILT = { x: 7, y: 10 };

/** Proovd's P, solid green with a stitched edge, on its dark coin. */
function ProovdMark() {
  return <svg className="home-money__face home-money__face--proovd" viewBox="0 0 34 34" aria-hidden="true">
    <circle cx="17" cy="17" r="17" fill="#000e01" />
    <path className="home-money__p" d="M9 7.7h11.6a5.75 5.75 0 0 1 0 11.5h-4.9v6.4H9Z" />
    <path className="home-money__p-stitch" d="M20.6 9.4a4.05 4.05 0 0 1 0 8.1M15.4 17.5H17M10.6 9.4v14.6" />
  </svg>;
}

function ArrowIcon() {
  return <svg viewBox="0 0 22 18" aria-hidden="true"><path d="M1 9h19.5M12.6 1.2 20.5 9l-7.9 7.8" /></svg>;
}

const shareClass = (id: MoneyShareId) => `home-money__share home-money__share--${id}`;

/** The parts of Reach a quick link can open it at. */
export type ReachSection = 'quick-facts' | 'leaderboard' | 'live-posts';

export function FounderMoneyScreen({ campaignId, shopName, onPage }: {
  campaignId: string;
  shopName: string;
  /** Switches page; for Reach, optionally opening it at one of its sections. */
  onPage: (page: HomePage, section?: ReachSection) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const progressSection = useRef<HTMLElement>(null);
  const tasksSection = useRef<HTMLElement>(null);
  const raisedSection = useRef<HTMLElement>(null);
  const madeSection = useRef<HTMLElement>(null);
  const perfSection = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { money, head } = useHomeKit();
  const lead = money.lead ?? null;
  const [view, setView] = useState<MoneyView>('money-made');
  // A campaign picked on a Creator's page can stand differently from the last.
  const progressState = useMemo(() => shownProgress(money.progressShown), [money.progressShown]);
  const [tasksOpen, setTasksOpen] = useState(false);
  const raised = dollarsAndCents(money.total);
  const cut = dollarsAndCents(money.cut);
  const [founder, creators, proovd] = money.shares;
  const splitLabel = money.shares.map(share => `${share.label} ${share.share}%`).join(', ');

  // Each screen plays as it's reached, Money Made as the page opens. A campaign
  // picked on a Creator's page sets them up afresh, so the screen in view plays
  // again with the new numbers and the rest wait to be reached.
  useEffect(() => {
    const card = progressSection.current?.querySelector<HTMLElement>('.home-progress');
    const list = tasksSection.current?.querySelector<HTMLElement>('.home-tasks__list');
    const raised = money.raisedChart ? raisedSection.current : null;
    const chart = raised?.querySelector<HTMLElement>('.home-raised__card') ?? null;
    if (!root.current || !madeSection.current || !progressSection.current || !tasksSection.current || !card || !list || (money.raisedChart && !chart)) return;
    return watchMoney({
      scroller: root.current,
      made: madeSection.current,
      perf: perfSection.current,
      progress: progressSection.current,
      tasks: tasksSection.current,
      raised,
      reveals: [
        { target: madeSection.current, reveal: enterMoney(root.current) },
        { target: card, reveal: buildProgressReveal(card, progressState, money.progress[progressState]) },
        { target: list, reveal: buildTasksReveal(tasksSection.current) },
        ...(raised && chart ? [{ target: chart, reveal: buildRaisedReveal(raised) }] : []),
      ],
      onView: setView,
    });
  }, [progressState, money]);

  // More Tasks makes the page longer; it then carries on down so the new rows are in view, and back up when they go.
  const shownTasksOpen = useRef(tasksOpen);
  useLayoutEffect(() => {
    if (shownTasksOpen.current === tasksOpen || !root.current || !tasksSection.current) return;
    shownTasksOpen.current = tasksOpen;
    const tasks = tasksSection.current;
    const end = tasks.offsetTop + tasks.offsetHeight - root.current.clientHeight;
    root.current.scrollTo?.({ top: tasksOpen ? Math.max(tasks.offsetTop, end) : tasks.offsetTop, behavior: 'smooth' });
  }, [tasksOpen]);

  // The dock's tab reissues itself when the screen it names changes, as on Reach.
  const shownView = useRef(view);
  useLayoutEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    const tab = dock.current?.querySelector<HTMLElement>('.home__dock-tab');
    if (tab && tab.dataset.state !== 'open') liveGsap()?.fromTo(tab, { yPercent: 45 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' });
  }, [view]);

  const pickDock = (next: MoneyView) => {
    setView(next);
    const section = next === 'progress' ? progressSection.current : next === 'performance' ? perfSection.current : null;
    root.current?.scrollTo?.({ top: section?.offsetTop ?? 0, behavior: 'smooth' });
  };

  // The card leans towards the pointer and its light follows; it settles back when the pointer leaves.
  const lean = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gsap = liveGsap();
    if (!gsap || !tilt.current || event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    gsap.to(tilt.current, { rotateY: x * TILT.y * 2, rotateX: -y * TILT.x * 2, '--shine-x': `${50 + x * 70}%`, '--shine': 1, transformPerspective: 1600, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
  };
  const settle = () => {
    const gsap = liveGsap();
    if (!gsap || !tilt.current) return;
    gsap.to(tilt.current, { rotateY: 0, rotateX: 0, '--shine': 0, duration: 1.1, ease: 'elastic.out(1, 0.55)', overwrite: 'auto' });
  };

  return <div className="home home--money" ref={root} data-kit={head ? 'creator' : undefined}>
    <PageRail />
    <div className="home__stage home__stage--money" style={{ '--progress-h': progressCardHeight(progressState), '--tasks-more': tasksOpen ? money.moreTasks.length : 0 } as CSSProperties}>
      <div className="home__pins">
        <HomeHead campaignId={campaignId} shopName={shopName} menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
        <div className="home__dock" ref={dock}>
          <FounderHomeFilter kind="dock" pillClass={`home__dock-tab home__dock-tab--${view}`} align="end" label="Sections" value={view} rows={lead ? LEAD_DOCK_ROWS : DOCK_ROWS} onPick={pickDock} />
          <a className="home__help" href="/support" aria-label="Get help"><span>?</span></a>
        </div>
        <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page="money" onPage={onPage} />
      </div>

      <section className="home-money home-money--made" ref={madeSection} aria-label="Money made">
        <div className="home-money__frame">
        <CampaignPicker tone="light" align="end" className="home-pick--made" />
        <Copy x={594.5} base={205} size={18.3} weight={500} className="home-money__raised-label">{money.totalLabel}</Copy>
        <Copy x={592} base={255.5} size={35.5} weight={500} className="home-money__raised">
          <span className="home-money__count" data-to={money.total}>{raised.dollars}</span><small>{raised.cents}</small>
        </Copy>
        {money.dayLine && <Copy base={248} size={24.5} weight={400} className="home-money__day">{money.dayLine}</Copy>}

        <div className="home-money__card" onPointerMove={lean} onPointerLeave={settle}>
          <div className="home-money__tilt" ref={tilt}>
            <img src={money.card} alt="Your Proovd card" draggable={false} />
            <span className="home-money__shine" aria-hidden="true" />
          </div>
        </div>

        <Copy x={590} base={919} size={88} weight={500} className="home-money__cut">
          <span className="home-money__count" data-to={money.cut}>{cut.dollars}</span><small>{cut.cents}</small>
          <span className="home-money__cut-label">{money.cutLabel}</span>
        </Copy>
        {/* Withdrawing happens in Stripe; Payouts explains it and links there. */}
        <a className="home-money__withdraw" href={money.withdrawHref(campaignId)} onClick={event => { event.preventDefault(); onPage('payouts'); }}>Withdraw<ArrowIcon /></a>

        <div
          className="home-money__split"
          role="group"
          aria-label={`How the money splits: ${splitLabel}`}
          style={{ '--s-founder': founder?.share ?? 0, '--s-creators': creators?.share ?? 0, '--s-proovd': proovd?.share ?? 0 } as CSSProperties}
        >
          {founder && <div className={shareClass('founder')}>
            <Copy x={601} base={1050} size={33.4} weight={400} className="home-money__who">{founder.label}</Copy>
            <img className="home-money__face home-money__face--founder" src={money.founderFace} alt="" />
            <Copy x={662} base={1119.5} size={45} weight={400} className="home-money__pct" countTo={founder.share}>{`${founder.share}%`}</Copy>
          </div>}
          {creators && <div className={shareClass('creators')}>
            <Copy x={1039} base={1061} size={21.5} weight={400} className="home-money__who">{creators.label}</Copy>
            <span className="home-money__faces" aria-hidden="true">
              {money.creatorFaces.map((face, index) => <img key={face} className="home-money__face" src={face} alt="" style={{ '--i': index } as CSSProperties} />)}
            </span>
            <Copy x={1099} base={1110.6} size={28.3} weight={400} className="home-money__pct" countTo={creators.share}>{`${creators.share}%`}</Copy>
          </div>}
          {proovd && <div className={shareClass('proovd')}>
            <Copy x={1292} base={1061} size={21.5} weight={400} className="home-money__who">{proovd.label}</Copy>
            <ProovdMark />
            <Copy x={1329} base={1110.6} size={28.3} weight={400} className="home-money__pct" countTo={proovd.share}>{`${proovd.share}%`}</Copy>
          </div>}
          <div className="home-money__bar" aria-hidden="true">
            {money.shares.map(share => <span key={share.id} className={`home-money__seg home-money__seg--${share.id}`} />)}
          </div>
        </div>
        </div>
      </section>

      {lead && <section className="home-money home-money--perf" ref={perfSection} aria-label="Performance">{lead}</section>}

      {/* It starts where the split is left showing across the top, as the design scrolls to it. */}
      <section className="home-money home-money--progress" ref={progressSection} aria-label="Progress">
        <div className="home-money__frame">
          <CampaignPicker tone="light" align="end" className="home-pick--progress" />
          <ProgressCard state={progressState} />
        </div>
      </section>

      {/* It rests with the foot of the Progress card still showing across the top, as the design scrolls to it. */}
      <section className="home-money home-money--tasks" ref={tasksSection} aria-label="Tasks">
        <div className="home-money__frame">
          <CampaignPicker tone="light" align="end" className="home-pick--tasks" />
          <MoneyTasks campaignId={campaignId} open={tasksOpen} onOpen={setTasksOpen} />
        </div>
      </section>

      {money.raisedChart && <section className="home-money home-money--raised" ref={raisedSection} aria-label="Money raised over time">
        <div className="home-money__frame">
          <RaisedChart />
          {money.quickLinks && <RaisedLinks onLink={section => onPage('reach', section)} />}
        </div>
      </section>}
    </div>
  </div>;
}

interface Reveal {
  /** What has to be well into view before it plays. */
  target: HTMLElement;
  reveal: { play: () => unknown; kill: () => void } | null;
}

/**
 * Everything that follows the page's position: the dock names the screen in
 * view, the page settles onto each screen the way Reach's does, each screen
 * plays the first time it's reached, and an open menu holds the page still.
 */
function watchMoney({ scroller, made, perf, progress, tasks, raised, reveals, onView }: {
  scroller: HTMLElement;
  made: HTMLElement;
  /** The performance screen after Money Made, when the page has one. */
  perf: HTMLElement | null;
  progress: HTMLElement;
  tasks: HTMLElement;
  /** The money-over-time chart that closes the page, when it has one. */
  raised: HTMLElement | null;
  reveals: readonly Reveal[];
  onView: (view: MoneyView) => void;
}): () => void {
  const wide = window.matchMedia?.('(min-width:901px)');
  let frame = 0;
  // The dock names whichever screen the page is past the halfway mark into.
  const screens: readonly (readonly [MoneyView, HTMLElement])[] = [['money-made', made], ...(perf ? [['performance', perf] as const] : []), ['progress', progress]];
  const name = () => {
    frame = 0;
    const top = scroller.scrollTop;
    let shown: MoneyView = 'money-made';
    screens.forEach(([screen, section], index) => {
      const before = index === 0 ? 0 : screens[index - 1]![1].offsetTop;
      if (index > 0 && top >= before + (section.offsetTop - before) / 2) shown = screen;
    });
    onView(shown);
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(name); };
  scroller.addEventListener('scroll', onScroll, { passive: true });

  // Each plays once its part is well into view, so the bars and rows are seen arriving.
  const arrival = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      reveals.find(({ target }) => target === entry.target)?.reveal?.play();
      arrival?.unobserve(entry.target);
    });
  }, { root: scroller, threshold: 0.45 });
  reveals.forEach(({ target }) => arrival?.observe(target));

  // The tasks run past the window's foot once More Tasks has opened them; down there the page rests wherever it's left.
  const tasksEnd = () => tasks.offsetTop + tasks.offsetHeight - scroller.clientHeight;
  const tasksSpan = () => (tasksEnd() - tasks.offsetTop > 2 ? [[tasks.offsetTop, tasksEnd()] as const] : []);
  // Not the sections menu: a scroll closes it and carries on (FounderHomeFilter).
  const menuOpen = () => Boolean(scroller.querySelector('.home-menu, .home-filter-anchor:not(.home-filter-anchor--dock)'));
  const stopSettling = settleOnto(scroller, {
    stops: () => [0, ...(perf ? [perf.offsetTop] : []), progress.offsetTop, tasks.offsetTop, ...tasksSpan().map(([, end]) => end), ...(raised ? [raised.offsetTop] : [])],
    free: tasksSpan,
    paused: () => !wide?.matches || menuOpen(),
  });
  const holdForMenu = (event: WheelEvent) => {
    if (menuOpen() && !(event.target as Element).closest('.home-menu, .home-filter-anchor')) event.preventDefault();
  };
  scroller.addEventListener('wheel', holdForMenu, { passive: false });

  return () => {
    cancelAnimationFrame(frame);
    scroller.removeEventListener('scroll', onScroll);
    scroller.removeEventListener('wheel', holdForMenu);
    arrival?.disconnect();
    stopSettling();
    reveals.forEach(({ reveal }) => reveal?.kill());
  };
}

/**
 * The screen arrives in one sweep, paused until it's in view: the total counts
 * up, the card rises and tips flat with a glint crossing it, the cut counts up
 * after it, and the split fills in left to right with each share counting to
 * its percent.
 */
function enterMoney(root: HTMLElement): { play: () => unknown; kill: () => void } | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const scope = root.querySelector<HTMLElement>('.home-money--made') ?? root;
  const all = (selector: string) => Array.from(scope.querySelectorAll<HTMLElement>(selector));
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  const countUp = (node: HTMLElement, at: number, duration: number, write: (value: number) => string) => {
    const to = Number(node.dataset.to);
    const state = { value: 0 };
    node.textContent = write(0);
    timeline.fromTo(state, { value: 0 }, { value: to, duration, ease: 'power3.out', onUpdate: () => { node.textContent = write(state.value); } }, at);
  };

  timeline
    .fromTo(all('.home-money__raised-label, .home-money__raised'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.07 }, 0)
    .fromTo(all('.home-money__day'), { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0, duration: 0.8 }, 0.12)
    .fromTo(all('.home-money__card'), { autoAlpha: 0, y: 90, rotateX: 32, scale: 0.9, transformPerspective: 1600 }, { autoAlpha: 1, y: 0, rotateX: 0, scale: 1, duration: 1.3 }, 0.08)
    .fromTo(all('.home-money__shine'), { '--glint': '-30%' }, { '--glint': '130%', duration: 1.2, ease: 'power2.inOut' }, 0.55)
    .fromTo(all('.home-money__cut'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.9 }, 0.42)
    .fromTo(all('.home-money__withdraw'), { autoAlpha: 0, x: -14 }, { autoAlpha: 1, x: 0, duration: 0.8 }, 0.62)
    .fromTo(all('.home-money__who, .home-money__pct'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.05 }, 0.78)
    .fromTo(all('.home-money__face'), { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.6, stagger: 0.06, ease: 'back.out(1.8)' }, 0.84)
    .fromTo(all('.home-money__seg'), { scaleX: 0 }, { scaleX: 1, duration: 0.75, stagger: 0.16, ease: 'power3.inOut' }, 0.92);

  all('.home-money__count').forEach((node, index) => countUp(node, index === 0 ? 0.05 : 0.5, index === 0 ? 1.2 : 1.4, value => dollarsAndCents(value).dollars));
  // A share a gifted bonus has moved can end on a decimal ("55.4%").
  all('.home-money__pct').forEach(node => countUp(node, 0.92, 1.1, value => shareWords(value, Number(node.dataset.to))));
  return timeline;
}
