import { useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { motionLive } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { PITCH_DEMO } from '../founder-flow/referenceWalkthrough.js';
import { fetchWorkspace } from './api.js';
import { FounderDashboard } from './FounderDashboard.js';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { FounderHomeMenu } from './FounderHomeMenu.js';
import { DiscordMark, LivePosts, buildLiveReveal } from './FounderHomeLivePosts.js';
import { QuickFacts, buildQuickFactsReveal } from './FounderHomeQuickFacts.js';
import { watchScreens } from './FounderHomeScreens.js';
import {
  HOME_CHANNELS,
  HOME_CREATORS,
  HOME_POSTS,
  HOME_POST_SOURCES,
  HOME_TABS,
  METRIC_LABEL,
  RANGE_LABEL,
  channelPartsFor,
  creatorPartsFor,
  formatPartTotal,
  formatShare,
  formatTick,
  formatTip,
  formatTotal,
  inkOn,
  labelColor,
  partsFor,
  seriesFor,
  tabLabel,
  type HomePart,
  type HomePostId,
  type HomeSeries,
  type HomeSource,
  type HomeTab,
  type Metric,
  type Range,
  type TabMetric,
} from './founder-home-data.js';
import './founder-home.css';

/**
 * `/campaigns/:id/home`. The analytics here are sample data, so a real founder
 * keeps the working dashboard, and every `?chapter=` / `?entry=` link in the
 * product's emails still opens it.
 */
export function FounderHome() {
  const { campaignId = '' } = useParams();
  const [searchParams] = useSearchParams();
  if (!PITCH_DEMO || searchParams.has('chapter') || searchParams.has('entry')) return <FounderDashboard />;
  return <FounderHomeLoader campaignId={campaignId} />;
}

function FounderHomeLoader({ campaignId }: { campaignId: string }) {
  const sample = campaignId === 'reference';
  const [company, setCompany] = useState<string | null>(sample ? 'Data link' : null);
  const [loaded, setLoaded] = useState(sample);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    fetchWorkspace(campaignId)
      .then(({ workspace }) => { if (!cancelled) setCompany(workspace.businessName?.trim() || null); })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  if (!loaded) return <SurfaceLoading subject="your homepage" reference="Your campaign" />;
  return <FounderHomeScreen campaignId={campaignId} shopName={company ? `${company}’s Shop` : 'Your Shop'} />;
}

/* Bar positions, axis labels and tick positions are reference pixels from the design. */
const BAR_LEFT = [94, 212, 342, 462, 590, 718, 838];
const X_LABEL_CENTER = [139, 262, 384.5, 507.5, 634.5, 762, 889];
const Y_TICK_CENTER = [44, 116.5, 189, 262, 335, 408];
/** Figma units of bar height for one axis step. */
const BAR_UNITS_PER_STEP = 175.75;
const BAR_WIDTH = 90.24;
const CHART_WIDTH = 940;
const BASELINE = 468;
/** Where the tooltip sits against the hovered bar's top-left corner, from the design. */
const TIP_PAST_BAR_LEFT = 27.6;
const TIP_PAST_BAR_TOP = 34.3;
/** Tooltips that would cover the y axis open to the bar's right instead. */
const AXIS_RIGHT = 84;
const DIMMED_BAR_OPACITY = 0.35;
const BAR_GAP_GRACE_MS = 140;
/** How far from the end of the posts list its bottom fade starts to clear. */
const LIST_FADE_CLEAR_PX = 48;
/* Row baselines come from the design; the metric menu's rows are not evenly spaced. */
const METRIC_ROWS: readonly FilterRow<Metric>[] = [
  { value: 'views', label: METRIC_LABEL.views, baseline: 126 },
  { value: 'clicks', label: METRIC_LABEL.clicks, baseline: 294 },
  { value: 'sales', label: METRIC_LABEL.sales, baseline: 454.5 },
];
const RANGE_ROWS: readonly FilterRow<Range>[] = [
  { value: 'week', label: RANGE_LABEL.week, baseline: 145.5 },
  { value: 'today', label: RANGE_LABEL.today, baseline: 317.9 },
  { value: '3day', label: RANGE_LABEL['3day'], baseline: 490.2 },
];
type PostsView = 'posts' | 'creators' | 'channel';
const POSTS_VIEW_ROWS: readonly FilterRow<PostsView>[] = [
  { value: 'posts', label: 'Active posts', baseline: 106.5 },
  { value: 'creators', label: 'Creators', baseline: 286.6 },
  { value: 'channel', label: 'Channel', baseline: 486.4 },
];
type DockView = 'views-clicks' | 'quick-facts' | 'live-posts' | 'leaderboard' | 'management';
const DOCK_ROWS: readonly FilterRow<DockView>[] = [
  { value: 'views-clicks', label: 'Views and Clicks', baseline: 191.7 },
  { value: 'quick-facts', label: 'Quick Facts', baseline: 355.6 },
  { value: 'live-posts', label: 'Live Posts', baseline: 516 },
  { value: 'leaderboard', label: 'Creator Leaderboard', baseline: 678 },
  { value: 'management', label: 'Creator Management', baseline: 840 },
];
const VIEW_SOURCES: Record<PostsView, readonly HomeSource[]> = { posts: HOME_POST_SOURCES, creators: HOME_CREATORS, channel: HOME_CHANNELS };
const VIEW_PARTS = { posts: partsFor, creators: creatorPartsFor, channel: channelPartsFor };
const VIEW_HINT: Record<PostsView, string> = {
  posts: 'Click any post or multiple to see posts performance',
  creators: 'Click any creator or multiple to see performance',
  channel: 'Click any channel or multiple to see channel performance',
};
const VIEW_SELECTION_LABEL: Record<PostsView, string> = { posts: 'Selected posts', creators: 'Selected creators', channel: 'Selected channels' };

function OpenIcon() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 2.8H4.2a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V9.2M9.6 2.2h4.2v4.2M13.6 2.4 7.6 8.4" /></svg>;
}

/** The label a selected card shows under its content. The whole card is the toggle, so this is decoration. */
function PostView({ children }: { children: React.ReactNode }) {
  return <span className="home-post__view" aria-hidden="true"><span className="home-post__view-text">{children}</span><OpenIcon /></span>;
}

/**
 * The selected sources' dashed slices of one bar and, above it, what each is
 * worth. Every source keeps a slice, empty until selected, so they grow in place.
 */
function BarParts({ slot, series, sources, parts, onEnterPart, onLeavePart }: {
  slot: number;
  series: HomeSeries;
  sources: readonly HomeSource[];
  parts: readonly HomePart[];
  onEnterPart: (slot: number, id: string) => void;
  onLeavePart: (slot: number) => void;
}) {
  const index = series.slots.indexOf(slot);
  const barTotal = series.values[index] ?? 0;
  const valueOf = (id: string) => parts.find(part => part.id === id)?.values[index] ?? 0;
  let start = 0;
  return <>
    <span className="home-bar__stack">
      {sources.map(source => {
        const share = barTotal > 0 ? (valueOf(source.id) / barTotal) * 100 : 0;
        const segment = <span
          key={source.id}
          className="home-bar__seg"
          data-seg={source.id}
          style={{ '--post': source.color, bottom: `${start}%`, height: `${share}%` } as React.CSSProperties}
          onPointerEnter={() => onEnterPart(slot, source.id)}
          onPointerLeave={() => onLeavePart(slot)}
        />;
        start += share;
        return segment;
      })}
    </span>
    <span className="home-bar__values">
      {[...parts].reverse().filter(part => valueOf(part.id) > 0).map(part => <span
        key={part.id}
        className="home-bar__value"
        data-value={part.id}
        style={{ '--post': part.color } as React.CSSProperties}
      >{formatTip(valueOf(part.id))}</span>)}
    </span>
  </>;
}

function toggled(current: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(current);
  if (!next.delete(id)) next.add(id);
  return next;
}

interface ListProps {
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
}

function ChannelList({ selected, onToggle, onScroll }: ListProps) {
  return <div className="home__list home__list--channels" onScroll={onScroll}>
    {HOME_CHANNELS.map(channel => <button
      key={channel.id}
      type="button"
      className="home-channel"
      aria-pressed={selected.has(channel.id)}
      style={{ '--post': channel.color, '--post-label': labelColor(channel.color) } as React.CSSProperties}
      onClick={() => onToggle(channel.id)}
      onPointerEnter={hoverPost}
      onPointerLeave={unhoverPost}
    >
      <span className="home-channel__art">
        <img src={channel.image} alt="" />
        <svg className="home-channel__frame" viewBox="0 0 335 158" preserveAspectRatio="none" aria-hidden="true">
          <rect className="home-channel__wash" width="335" height="158" rx="15.2" />
          <rect className="home-channel__dash" x="2" y="2" width="331" height="154" rx="13.2" />
        </svg>
      </span>
      <span className="home-channel__label">{channel.label}</span>
    </button>)}
  </div>;
}

function CreatorList({ selected, onToggle, onScroll }: ListProps) {
  return <div className="home__list home__list--creators" onScroll={onScroll}>
    {HOME_CREATORS.map(creator => <button
      key={creator.id}
      type="button"
      className="home-creator"
      aria-label={creator.name}
      aria-pressed={selected.has(creator.id)}
      style={{ '--post': creator.color } as React.CSSProperties}
      onClick={() => onToggle(creator.id)}
      onPointerEnter={hoverPost}
      onPointerLeave={unhoverPost}
    ><img src={creator.image} alt="" /><span className="home-creator__view" aria-hidden="true"><span>{creator.name}</span><OpenIcon /></span></button>)}
  </div>;
}

export function FounderHomeScreen({ campaignId, shopName }: { campaignId: string; shopName: string }) {
  const root = useRef<HTMLDivElement>(null);
  const firstScreen = useRef<HTMLDivElement>(null);
  const quickFacts = useRef<HTMLElement>(null);
  const livePosts = useRef<HTMLElement>(null);
  const liveRows = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tabMetric, setTabMetric] = useState<TabMetric>('views');
  const [showSales, setShowSales] = useState(false);
  const metric: Metric = showSales ? 'sales' : tabMetric;
  const [range, setRange] = useState<Range>('week');
  const [dockView, setDockView] = useState<DockView>('views-clicks');
  const [onLivePosts, setOnLivePosts] = useState(false);
  const [postsView, setPostsView] = useState<PostsView>('posts');
  // Each view remembers its own selection while another is showing.
  const [selections, setSelections] = useState<Record<PostsView, ReadonlySet<string>>>(() => ({ posts: new Set(), creators: new Set(), channel: new Set() }));
  const selected = selections[postsView];
  const toggleSelected = (id: string) => setSelections(current => ({ ...current, [postsView]: toggled(current[postsView], id) }));
  const clearSelected = () => setSelections(current => ({ ...current, [postsView]: new Set() }));
  const series = useMemo(() => seriesFor(metric, range), [metric, range]);
  const parts = useMemo(() => VIEW_PARTS[postsView](metric, range, selected), [postsView, metric, range, selected]);
  const split = parts.length > 0 ? ' is-split' : '';
  const activeTab = HOME_TABS.find(tab => tab.metric === tabMetric && tab.range === range) ?? HOME_TABS[0]!;
  const activeLabel = tabLabel(activeTab, metric);

  const drawn = useRef<HomeSeries | null>(null);
  const shownTotal = useRef({ value: 0 });
  const previousTab = useRef(activeTab);
  const travel = useRef(0);

  useLayoutEffect(() => {
    if (!root.current) return;
    drawn.current = series;
    return enterHome(root.current, series, shownTotal.current);
    // The entrance plays once; later data goes through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Before the series effect, so the chart knows which way the tab is travelling.
  useLayoutEffect(() => {
    if (!root.current || previousTab.current === activeTab) return;
    travel.current = Math.sign(activeTab.left - previousTab.current.left);
    previousTab.current = activeTab;
    moveActiveTab(root.current, activeTab);
  }, [activeTab]);

  useLayoutEffect(() => {
    if (!root.current || drawn.current === series) return;
    drawn.current = series;
    changeSeries(root.current, series, shownTotal.current, travel.current);
    travel.current = 0;
  }, [series]);

  const previousList = useRef(postsView);
  useLayoutEffect(() => {
    if (!root.current || previousList.current === postsView) return;
    previousList.current = postsView;
    liveGsap()?.fromTo(
      within(root.current, '.home-post, .home-creator, .home-channel'),
      { autoAlpha: 0, y: 18, scale: 0.95 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, stagger: 0.045, ease: 'expo.out' },
    );
  }, [postsView]);

  useEffect(() => {
    if (!root.current || !firstScreen.current || !quickFacts.current || !livePosts.current || !liveRows.current || !dock.current) return;
    return watchScreens({
      scroller: root.current,
      firstScreen: firstScreen.current,
      screens: [
        { section: quickFacts.current, view: 'quick-facts', reveal: buildQuickFactsReveal(quickFacts.current) },
        { section: livePosts.current, view: 'live-posts', reveal: buildLiveReveal(livePosts.current) },
      ],
      list: liveRows.current,
      dock: dock.current,
      onView: view => {
        setDockView(view);
        setOnLivePosts(view === 'live-posts');
      },
    });
  }, []);

  // The tab reissues itself from the dock when the section it names changes,
  // unless it is out on its trip round the frame.
  const previousDock = useRef(dockView);
  useLayoutEffect(() => {
    if (previousDock.current === dockView) return;
    previousDock.current = dockView;
    const tab = root.current?.querySelector<HTMLElement>('.home__dock-tab');
    if (tab && tab.dataset.state !== 'open' && !tab.closest('.is-up, .is-orbiting')) liveGsap()?.fromTo(tab, { yPercent: 45 }, { yPercent: 0, duration: 0.5, ease: 'expo.out' });
  }, [dockView]);

  const pickDock = (next: DockView) => {
    setDockView(next);
    const section = next === 'views-clicks' ? firstScreen.current : next === 'quick-facts' ? quickFacts.current : next === 'live-posts' ? livePosts.current : null;
    if (section) root.current?.scrollTo?.({ top: section.offsetTop, behavior: 'smooth' });
  };

  const tipTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(tipTimer.current), []);
  const enterBar = (slot: number) => {
    window.clearTimeout(tipTimer.current);
    if (root.current && drawn.current) showBarTip(root.current, slot, drawn.current);
  };
  // A short grace period lets the pointer cross the gap to the next bar without the tooltip dropping.
  const leaveBar = () => {
    window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => { if (root.current) hideBarTip(root.current); }, BAR_GAP_GRACE_MS);
  };
  const enterPart = (slot: number, id: string) => {
    window.clearTimeout(tipTimer.current);
    if (root.current && drawn.current) showBarTip(root.current, slot, drawn.current, parts.find(part => part.id === id));
  };
  const leavePart = (slot: number) => {
    if (root.current && drawn.current) showBarTip(root.current, slot, drawn.current);
  };

  const pickTab = (next: HomeTab) => { setShowSales(false); setTabMetric(next.metric); setRange(next.range); };
  const pickMetric = (next: Metric) => {
    setShowSales(next === 'sales');
    if (next !== 'sales') setTabMetric(next);
  };
  const onPostsScroll = (event: UIEvent<HTMLDivElement>) => {
    const list = event.currentTarget;
    const remaining = list.scrollHeight - list.clientHeight - list.scrollTop;
    list.style.setProperty('--fade', String(Math.min(1, Math.max(0, remaining / LIST_FADE_CLEAR_PX))));
    const rail = thumb.current?.parentElement;
    if (!thumb.current || !rail) return;
    const room = list.scrollHeight - list.clientHeight;
    const travel = rail.clientHeight - thumb.current.offsetHeight - 2 * thumb.current.offsetTop;
    thumb.current.style.transform = `translateY(${room > 0 ? (list.scrollTop / room) * travel : 0}px)`;
  };
  const postProps = (id: HomePostId) => ({
    'aria-pressed': selected.has(id),
    'data-post': id,
    onClick: () => toggleSelected(id),
    onPointerEnter: hoverPost,
    onPointerLeave: unhoverPost,
    style: { '--post': HOME_POSTS[id].color, '--post-ink': inkOn(HOME_POSTS[id].color) } as React.CSSProperties,
    type: 'button' as const,
  });

  return <div className="home" ref={root}>
    <div className="home__stage">
      <span className="home__snap" aria-hidden="true" />
      <span className="home__snap home__snap--second" aria-hidden="true" />
      <span className="home__snap home__snap--third" aria-hidden="true" />
      <div className={`home__pins${onLivePosts ? ' is-on-live-posts' : ''}`}>
      <header className="home__head">
        <button type="button" className="home__toggle" ref={menuButton} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
          <img src="/assets/founder-home/sidebar-toggle.svg" alt="" />
        </button>
        <div className="home__shop">
          <p className="home__shop-name">{shopName}</p>
          <a className="home__shop-link" href={`/campaign/${encodeURIComponent(campaignId)}`} target="_blank" rel="noreferrer" aria-label="Open your campaign page">
            <span>https://proovd.co</span>
            <OpenIcon />
          </a>
        </div>
        <img className="home__avatar" src="/assets/founder-home/shop-avatar.webp" alt="" />
      </header>
      <div className="home__dock" ref={dock}>
        <FounderHomeFilter kind="dock" pillClass={`home__dock-tab home__dock-tab--${dockView}`} align="end" label="Sections" value={dockView} rows={DOCK_ROWS} onPick={pickDock} />
        <a className="home__help" href="/support" aria-label="Get help"><span>?</span></a>
      </div>
      <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} />
      </div>

      <div className="home__first" ref={firstScreen}>
      <section className="home__posts" aria-label="Active posts">
        <FounderHomeFilter kind="posts" pillClass="home__posts-menu" label="Posts view" value={postsView} rows={POSTS_VIEW_ROWS} onPick={setPostsView} />
        <p className="home__hint">{VIEW_HINT[postsView]}</p>
        {postsView === 'creators' && <CreatorList selected={selected} onToggle={toggleSelected} onScroll={onPostsScroll} />}
        {postsView === 'channel' && <ChannelList selected={selected} onToggle={toggleSelected} onScroll={onPostsScroll} />}
        {postsView === 'posts' && <div className="home__list" onScroll={onPostsScroll}>
          <button className="home-post home-post--tall" aria-label="Wallet video" {...postProps('wallet')}>
            <span className="home-post__inner"><img src="/assets/founder-home/post-wallet.webp" alt="" /></span>
            <PostView>View @Alans’s Tiktok</PostView>
          </button>
          <button className="home-post home-post--tall" aria-label="Consulting checklist video" {...postProps('consulting')}>
            <span className="home-post__inner"><img src="/assets/founder-home/post-consulting.webp" alt="" /></span>
            <PostView>View <span className="home-post__view-fade">@Markov</span>’s Tiktok</PostView>
          </button>
          <button className="home-post home-post--full home-post--discord" aria-label="Discord announcement" {...postProps('discord')}>
            <span className="home-post__inner">
            <span className="home-post__band">
              <img src="/assets/founder-home/discord-avatar.webp" alt="" />
              <DiscordMark />
            </span>
            <span className="home-post__quote">“@all new finance tool just released and ya’ll have an exclusive disc…”</span>
            </span>
            <PostView>View Theanine’s Message</PostView>
          </button>
          <button className="home-post home-post--full home-post--club" aria-label="NYU Finance Club first meeting" {...postProps('club')}>
            <span className="home-post__inner">
              <img src="/assets/founder-home/post-club.webp" alt="" />
              <span className="home-post__shade" />
              <span className="home-post__title">The NYU<br />Fincance Club’s<br />1st meeting</span>
            </span>
            <PostView>View NYU Finance Club’s Post</PostView>
          </button>
          <button className="home-post home-post--wide" aria-label="Blog feature" {...postProps('blog')}>
            <span className="home-post__inner"><img src="/assets/founder-home/post-blog.webp" alt="" /></span>
            <PostView>View the Blog Feature</PostView>
          </button>
          <button className="home-post home-post--full home-post--course" aria-label="Intermediate Financial Accounting course" {...postProps('course')}>
            <span className="home-post__inner"><span className="home-post__fit">
              <span className="home-post__course-title">Course: Intermediate<br />Financial Accounting</span>
              <span className="home-post__course-school">NYIM Training</span>
              <img className="home-post__sticker" src="/assets/founder-home/post-course-sticker.webp" alt="" />
            </span></span>
            <PostView>View NYIM’s Course</PostView>
          </button>
          <button className="home-post home-post--full home-post--thread" aria-label="Ksenia Moskalenko’s thread" {...postProps('thread')}>
            <span className="home-post__inner"><span className="home-post__fit">
              <img className="home-post__thread-head" src="/assets/founder-home/post-thread-header.png" alt="" />
              <span className="home-post__thread-tag">Thread</span>
              <span className="home-post__thread-body">One tool helped me stick to my budget this month, so I deleted all other finance apps</span>
            </span></span>
            <PostView>View @Ksenia’s Thread</PostView>
          </button>
          <button className="home-post home-post--full home-post--article" aria-label="What You Need to Know About the Fed article" {...postProps('article')}>
            <span className="home-post__inner"><span className="home-post__fit">
              <span className="home-post__article-title">What You Need to Know<br />About the Fed</span>
              <span className="home-post__article-date">Jun 23, 2026</span>
              <img className="home-post__squiggle" src="/assets/founder-home/post-article-squiggle.svg" alt="" />
            </span></span>
            <PostView>View the Article</PostView>
          </button>
          <button className="home-post home-post--full home-post--podcast" aria-label="Financial Audit podcast" {...postProps('podcast')}>
            <span className="home-post__inner"><span className="home-post__fit">
            <img className="home-post__cover" src="/assets/founder-home/post-podcast-cover.webp" alt="" />
            <svg className="home-post__controls" viewBox="0 0 570 107" aria-hidden="true">
              <rect x=".4" y="9.6" width="569.2" height="9.3" rx="4.65" fill="#dcdcdc" />
              <rect x=".4" y="9.6" width="120" height="9.3" rx="4.65" />
              <circle cx="120.5" cy="12.75" r="11.4" fill="#fff" stroke="#000" strokeWidth="2.7" />
              <path transform="translate(5 65)" d="M2.17 7.92H10.08C15.5 7.92 19.5 12.08 19.92 17.5C20.33 23.33 24.67 27.25 30.5 27.25H37.17M2.17 27.25H9.67C12.17 27.25 14.25 26.5 15.67 25.42M23.17 9.83C25.08 8.5 27.17 7.92 29.67 7.92H37.17M31.08 2.08 37.17 7.92 31.08 13.75M31.08 21.67 37.17 27.25 31.08 33.33" fill="none" stroke="#000" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M265 56.5v46l40-23z" stroke="#000" strokeWidth="9" strokeLinejoin="round" />
              <circle cx="551.25" cy="83.75" r="16.25" />
              <path d="M542.5 83.75H561.25M551.9 74.5V93" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            </span></span>
            <PostView>View the Podcast</PostView>
          </button>
        </div>}
        <span key={postsView} className="home__rail" aria-hidden="true"><span className="home__thumb" ref={thumb} /></span>
        {postsView !== 'posts' && selected.size > 0 && <div className={`home__list-actions home__list-actions--${postsView}`}>
          {postsView === 'creators' && <button type="button" aria-disabled="true">Creator Leaderboard</button>}
          <button type="button" onClick={clearSelected}>Deselect All</button>
        </div>}
      </section>

      <section className="home__main" aria-label="Performance">
        <div className="home__tabs" role="tablist" aria-label="Charts">
          {HOME_TABS.map(tab => <span
            key={tab.id}
            className={`home-tab__off${tab.id === activeTab.id ? ' is-hidden' : ''}`}
            data-off={tab.id}
            style={{ '--left': tab.left } as React.CSSProperties}
          />)}
          <span className="home-tab__slider" />
          {HOME_TABS.map(tab => <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeTab.id}
            className={`home-tab${tab.id === activeTab.id ? ' is-active' : ''}`}
            data-tab={tab.id}
            style={{ '--left': tab.left } as React.CSSProperties}
            onClick={() => { if (tab.id !== activeTab.id) pickTab(tab); }}
          >
            <span className="home-tab__label" style={{ '--tx': tab.textLeft, '--ty': tab.textTop } as React.CSSProperties}>{tab.id === activeTab.id ? activeLabel : tab.label}</span>
          </button>)}
          <button type="button" className="home__add" aria-disabled="true">+ Add Chart</button>
        </div>

        <div className="home__panel">
          <div className={`home-chart${split}`} role="img" aria-label={`${activeLabel}: ${formatTotal(series.total)} ${series.word}`} style={{ '--n': parts.length } as React.CSSProperties}>
            <div aria-hidden="true">
              {Y_TICK_CENTER.map(center => <span key={center} className="home-chart__y" data-y style={{ '--y': center } as React.CSSProperties} />)}
              <span className="home-chart__y home-chart__y--zero">0</span>
              <span className="home-chart__axis" />
              <span className="home-chart__base" />
              {BAR_LEFT.map((left, slot) => <span
                key={left}
                className="home-bar"
                style={{ '--x': left } as React.CSSProperties}
                onPointerEnter={() => enterBar(slot)}
                onPointerLeave={leaveBar}
              ><span className="home-bar__fill" /><BarParts slot={slot} series={series} sources={VIEW_SOURCES[postsView]} parts={parts} onEnterPart={enterPart} onLeavePart={leavePart} /></span>)}
              {X_LABEL_CENTER.map(center => <span key={center} className="home-chart__x" data-x style={{ '--x': center } as React.CSSProperties} />)}
              <span className="home-tip">
                <span className="home-tip__date" />
                <span className="home-tip__value" />
                <span className="home-tip__part"><span className="home-tip__swatch" /><span className="home-tip__name" /><span className="home-tip__amount" /></span>
              </span>
            </div>
          </div>

          <div className={`home-stat${split}`} style={{ '--n': parts.length } as React.CSSProperties}>
            {parts.length > 0 && <ul className="home-legend" aria-label={VIEW_SELECTION_LABEL[postsView]}>
              {parts.map(part => <li key={part.id} className="home-legend__row" style={{ '--post': part.color } as React.CSSProperties}>
                <span className="home-legend__swatch" />
                <span className="home-legend__name">{part.name}</span>
                <span className="home-legend__value">{`${formatPartTotal(part.total)} ${METRIC_LABEL[series.metric]} - ${formatShare(part.total / series.total)}`}</span>
              </li>)}
            </ul>}
            <p className="home-stat__total" aria-hidden="true" />
            <p className="home-stat__word" aria-hidden="true" />
            <div className="home-stat__filters">
              <FounderHomeFilter kind="metric" label="Metric" value={metric} rows={METRIC_ROWS} onPick={pickMetric} />
              <FounderHomeFilter kind="range" label="Time range" value={range} rows={RANGE_ROWS} onPick={setRange} />
            </div>
          </div>
        </div>
      </section>

      </div>

      <QuickFacts sectionRef={quickFacts} />
      <LivePosts sectionRef={livePosts} listRef={liveRows} />
    </div>
  </div>;
}

type Vars = Record<string, unknown>;
interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
  kill: () => void;
}
interface Gsap {
  set: (target: unknown, vars: Vars) => void;
  to: (target: unknown, vars: Vars) => unknown;
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  timeline: (vars: Vars) => Timeline;
  killTweensOf: (target: unknown) => void;
  getProperty: (target: unknown, property: string) => unknown;
}

function liveGsap(): Gsap | null {
  return motionLive() ? (window as unknown as { gsap: Gsap }).gsap : null;
}
const within = <T extends Element = HTMLElement>(root: Element, selector: string) => Array.from(root.querySelectorAll<T>(selector));

function chartTargets(root: HTMLElement, series: HomeSeries) {
  const heights = BAR_LEFT.map(() => 0);
  const xText = BAR_LEFT.map(() => '');
  series.slots.forEach((slot, index) => {
    heights[slot] = ((series.values[index] ?? 0) / series.step) * BAR_UNITS_PER_STEP;
    xText[slot] = series.labels[index] ?? '';
  });
  return {
    bars: within(root, '.home-bar'),
    heights,
    xLabels: within(root, '[data-x]'),
    xText,
    yLabels: within(root, '[data-y]'),
    yText: Y_TICK_CENTER.map((_, index) => formatTick(series.step * (6 - index))),
    number: root.querySelector<HTMLElement>('.home-stat__total')!,
    word: root.querySelector<HTMLElement>('.home-stat__word')!,
  };
}

function writeLabels(targets: ReturnType<typeof chartTargets>, series: HomeSeries) {
  targets.xLabels.forEach((label, index) => { label.textContent = targets.xText[index] ?? ''; });
  targets.yLabels.forEach((label, index) => { label.textContent = targets.yText[index] ?? ''; });
  targets.word.textContent = series.word;
}

/** The first paint: panel, then axes, then the bars grow out of the baseline as the total counts up. */
function enterHome(root: HTMLElement, series: HomeSeries, shown: { value: number }): () => void {
  const targets = chartTargets(root, series);
  writeLabels(targets, series);
  const gsap = liveGsap();
  if (!gsap) {
    targets.bars.forEach((bar, index) => bar.style.setProperty('--h', String(targets.heights[index] ?? 0)));
    targets.number.textContent = formatTotal(series.total);
    shown.value = series.total;
    return () => undefined;
  }

  const count = { value: 0 };
  targets.number.textContent = formatTotal(0);
  const headItems = within(root, '.home__head > *');
  const leftItems = within(root, '.home__posts-menu, .home__hint');
  const posts = within(root, '.home-post');
  const panel = within(root, '.home__panel');
  const tabs = within(root, '.home-tab, .home__add');
  const tabShapes = within(root, '.home-tab__off');
  const tabSlider = within(root, '.home-tab__slider');
  const axis = within(root, '.home-chart__axis');
  const base = within(root, '.home-chart__base');
  const axisLabels = [...targets.yLabels, ...within(root, '.home-chart__y--zero'), ...targets.xLabels];
  const statItems = [targets.word, ...within(root, '.home-pill')];
  const rail = within(root, '.home__rail');
  const dock = within(root, '.home__dock > *');

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.fromTo(headItems, { autoAlpha: 0, y: -14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.07 }, 0)
    .fromTo(leftItems, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07 }, 0.05)
    .fromTo(posts, { autoAlpha: 0, y: 26, scale: 0.94 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, stagger: 0.07, ease: 'expo.out' }, 0.14)
    .fromTo(rail, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.6)
    .fromTo(panel, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.95, ease: 'expo.out' }, 0.12)
    .fromTo(tabShapes, { yPercent: 105 }, { yPercent: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out' }, 0.42)
    .fromTo(tabSlider, { yPercent: 105 }, { yPercent: 0, duration: 0.7, ease: 'expo.out' }, 0.42)
    .fromTo(tabs, { yPercent: 105 }, { yPercent: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out' }, 0.42)
    .fromTo(axis, { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.7, ease: 'power2.inOut' }, 0.5)
    .fromTo(base, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.8, ease: 'power2.inOut' }, 0.55)
    .fromTo(axisLabels, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, stagger: 0.025 }, 0.72);
  targets.bars.forEach((bar, index) => {
    tl.fromTo(bar, { '--h': 0 }, { '--h': targets.heights[index] ?? 0, duration: 1.15, ease: 'expo.out' }, 0.8 + index * 0.075);
  });
  tl.fromTo(targets.number, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.82)
    .to(count, {
      value: series.total,
      duration: 1.5,
      ease: 'power2.out',
      onUpdate: () => { targets.number.textContent = formatTotal(count.value); shown.value = count.value; },
    }, 0.82)
    .fromTo(statItems, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.65, stagger: 0.08 }, 1)
    .fromTo(dock, { yPercent: 110 }, { yPercent: 0, duration: 0.7, stagger: 0.08, ease: 'expo.out' }, 1.25);

  return () => {
    tl.kill();
    gsap.killTweensOf([...targets.bars, targets.number, count]);
  };
}

/**
 * Bars and the total move as one, sweeping the way the tab travelled;
 * labels only swap where their text actually changed.
 */
function changeSeries(root: HTMLElement, series: HomeSeries, shown: { value: number }, direction: number) {
  hideBarTip(root);
  const targets = chartTargets(root, series);
  const gsap = liveGsap();
  if (!gsap) {
    writeLabels(targets, series);
    targets.bars.forEach((bar, index) => bar.style.setProperty('--h', String(targets.heights[index] ?? 0)));
    targets.number.textContent = formatTotal(series.total);
    shown.value = series.total;
    return;
  }

  const lastBar = targets.bars.length - 1;
  targets.bars.forEach((bar, index) => {
    const order = direction < 0 ? lastBar - index : index;
    gsap.to(bar, { '--h': targets.heights[index] ?? 0, opacity: 1, duration: 0.84, delay: order * 0.036, ease: 'power3.inOut', overwrite: true });
  });
  gsap.killTweensOf(shown);
  gsap.to(shown, {
    value: series.total,
    duration: 0.96,
    ease: 'power3.inOut',
    onUpdate: () => { targets.number.textContent = formatTotal(shown.value); },
    onComplete: () => { targets.number.textContent = formatTotal(series.total); },
  });

  const swap = (labels: HTMLElement[], text: string[], along: 'x' | 'y') => {
    const changed = labels.filter((label, index) => label.textContent !== text[index]);
    if (!changed.length) return;
    const sideways = along === 'x' && direction !== 0;
    const leave: Vars = sideways ? { x: -18 * direction } : { y: -9 };
    const arrive: Vars = sideways ? { x: 18 * direction } : { y: 11 };
    gsap.to(changed, {
      ...leave, autoAlpha: 0, duration: 0.24, ease: 'power2.in', overwrite: true,
      onComplete: () => {
        labels.forEach((label, index) => { label.textContent = text[index] ?? ''; });
        gsap.fromTo(changed, arrive, { x: 0, y: 0, autoAlpha: 1, duration: 0.48, stagger: 0.024, ease: 'power3.out', overwrite: true });
      },
    });
  };
  swap(targets.xLabels, targets.xText, 'x');
  swap(targets.yLabels, targets.yText, 'y');
  swap([targets.word], [series.word], 'y');
}

/** Singles out one slice of one bar, and its label above the bar. Without an id, clears any that is. */
function markHotPart(root: HTMLElement, slot?: number, id?: string) {
  within(root, '.home-bar.has-hot').forEach(bar => bar.classList.remove('has-hot'));
  within(root, '.home-bar .is-hot').forEach(node => node.classList.remove('is-hot'));
  if (slot === undefined || id === undefined) return;
  const bar = within(root, '.home-bar')[slot];
  bar?.classList.add('has-hot');
  bar?.querySelectorAll(`[data-seg="${id}"], [data-value="${id}"]`).forEach(node => node.classList.add('is-hot'));
}

/** The hovered slice's own line, under the bar's total. */
function writeTipPart(tip: HTMLElement, part: HomePart | undefined, value: number, metric: Metric) {
  tip.classList.toggle('has-part', Boolean(part));
  if (!part) return;
  const block = tip.children[2] as HTMLElement;
  block.style.setProperty('--post', part.color);
  block.style.setProperty('--post-label', labelColor(part.color));
  block.children[1]!.textContent = part.name;
  block.children[2]!.textContent = `${formatTip(value)} ${METRIC_LABEL[metric]}`;
}

/** The hovered bar keeps full strength; the tooltip glides there if it is already showing. */
function showBarTip(root: HTMLElement, slot: number, series: HomeSeries, part?: HomePart) {
  const index = series.slots.indexOf(slot);
  const chart = root.querySelector<HTMLElement>('.home-chart');
  const tip = root.querySelector<HTMLElement>('.home-tip');
  if (index < 0 || !chart || !tip) return;

  const date = series.labels[index] ?? '';
  tip.children[0]!.textContent = date.charAt(0).toUpperCase() + date.slice(1);
  tip.children[1]!.textContent = `${formatTip(series.tips[index] ?? 0)} ${METRIC_LABEL[series.metric]}`;
  const partValue = part?.values[index] ?? 0;
  const hotPart = partValue > 0 ? part : undefined;
  markHotPart(root, slot, hotPart?.id);
  writeTipPart(tip, hotPart, partValue, series.metric);

  const scale = chart.clientWidth / CHART_WIDTH;
  const barLeft = BAR_LEFT[slot] ?? 0;
  const barHeight = ((series.values[index] ?? 0) / series.step) * BAR_UNITS_PER_STEP * 0.4;
  let x = (barLeft + TIP_PAST_BAR_LEFT) * scale - tip.offsetWidth;
  if (x < AXIS_RIGHT * scale) x = (barLeft + BAR_WIDTH - TIP_PAST_BAR_LEFT) * scale;
  x = Math.min(x, chart.clientWidth - tip.offsetWidth);
  const panelTop = 8 - chart.offsetTop; // keeps a tall bar's tooltip inside the panel
  const y = Math.max(panelTop, (BASELINE - barHeight + TIP_PAST_BAR_TOP) * scale - tip.offsetHeight);

  const bars = within(root, '.home-bar');
  const gsap = liveGsap();
  if (!gsap) {
    bars.forEach((bar, bareIndex) => { bar.style.opacity = bareIndex === slot ? '1' : String(DIMMED_BAR_OPACITY); });
    tip.style.visibility = 'visible';
    tip.style.opacity = '1';
    tip.style.transform = `translate(${x}px, ${y}px)`;
    return;
  }
  bars.forEach((bar, barIndex) => {
    gsap.to(bar, { opacity: barIndex === slot ? 1 : DIMMED_BAR_OPACITY, duration: 0.26, ease: 'power2.out', overwrite: 'auto' });
  });
  if (Number(gsap.getProperty(tip, 'opacity')) > 0.05) {
    gsap.to(tip, { x, y, autoAlpha: 1, duration: 0.36, ease: 'power3.out', overwrite: 'auto' });
  } else {
    gsap.set(tip, { x, y: y + 8 });
    gsap.to(tip, { y, autoAlpha: 1, duration: 0.24, ease: 'power2.out', overwrite: 'auto' });
  }
}

function hideBarTip(root: HTMLElement) {
  markHotPart(root);
  const tip = root.querySelector<HTMLElement>('.home-tip');
  const bars = within(root, '.home-bar');
  const gsap = liveGsap();
  if (!gsap) {
    bars.forEach(bar => { bar.style.opacity = '1'; });
    if (tip) { tip.style.visibility = 'hidden'; tip.style.opacity = '0'; }
    return;
  }
  gsap.to(bars, { opacity: 1, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
  if (tip) gsap.to(tip, { autoAlpha: 0, duration: 0.2, ease: 'power2.in', overwrite: 'auto' });
}

/** Reference-pixel width of the slider, matching the stylesheet. xPercent keeps it right at any window size. */
const TAB_SLIDER_WIDTH = 205;
/** How far from a tab, in reference pixels, the slider starts to brighten its label. */
const TAB_LABEL_REACH = 150;
const LABEL_RGB = { dim: [162, 175, 168], bright: [250, 250, 250] } as const;

/** One dark tab physically travels the row; each label brightens only while it is underneath. */
function moveActiveTab(root: HTMLElement, tab: HomeTab) {
  const slider = root.querySelector<HTMLElement>('.home-tab__slider')!;
  const targetPercent = (tab.left / TAB_SLIDER_WIDTH) * 100;
  const gsap = liveGsap();
  if (!gsap) {
    slider.style.transform = `translateX(${targetPercent}%)`;
    return;
  }

  const labels = within(root, '.home-tab__label');
  const offset = () => (Number(gsap.getProperty(slider, 'xPercent')) / 100) * TAB_SLIDER_WIDTH;
  const paintLabels = () => {
    const position = offset();
    labels.forEach((label, index) => {
      const near = Math.max(0, 1 - Math.abs(position - (HOME_TABS[index]?.left ?? 0)) / TAB_LABEL_REACH);
      const eased = near * near * (3 - 2 * near);
      const channel = (i: number) => Math.round((LABEL_RGB.dim[i] ?? 0) + ((LABEL_RGB.bright[i] ?? 0) - (LABEL_RGB.dim[i] ?? 0)) * eased);
      label.style.color = `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
    });
  };

  // Every grey tab stays in place underneath while the dark one travels over it.
  gsap.set(within(root, '.home-tab__off'), { opacity: 1 });
  const distance = Math.abs(tab.left - offset());
  gsap.to(slider, {
    xPercent: targetPercent,
    duration: 0.54 + Math.min(1, distance / 1023) * 0.34,
    ease: 'power3.inOut',
    overwrite: 'auto',
    onUpdate: paintLabels,
    onComplete: () => {
      paintLabels();
      gsap.set(root.querySelector(`[data-off="${tab.id}"]`), { opacity: 0 });
    },
  });
}

function hoverPost(event: { currentTarget: HTMLElement }) {
  liveGsap()?.to(event.currentTarget, { y: -3, scale: 1.015, duration: 0.3, ease: 'power2.out' });
}
function unhoverPost(event: { currentTarget: HTMLElement }) {
  liveGsap()?.to(event.currentTarget, { y: 0, scale: 1, duration: 0.35, ease: 'power2.out' });
}
