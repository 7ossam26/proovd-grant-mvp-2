import { useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { avatarSource, founderDashboardPath } from '@proovd/shared';
import { motionLive } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { PITCH_DEMO } from '../founder-flow/referenceWalkthrough.js';
import { fetchBuild, fetchCreatorPosts, fetchFounderDetails, fetchMatches, fetchWorkspace, type FounderMatch } from './api.js';
import { anyProductFeedback } from './founder-feedback-data.js';
import { FOUNDER_KIT, HomeKitProvider, useHomeKit, type HomeKit } from './home-kit.js';
import { PreviewMoment } from './FounderPreviewMoment.js';
import { HomeWaiting, type WaitingGroup, type WaitingTone } from './FounderHomeWaiting.js';
import { FounderDashboard } from './FounderDashboard.js';
import { AddChartMenu, ChartTabMenu, PinMark } from './FounderHomeAddChart.js';
import { FounderHomeFilter, METRIC_ROWS, RANGE_ROWS, type FilterRow } from './FounderHomeFilter.js';
import { Leaderboard, buildLeaderboardReveal } from './FounderHomeLeaderboard.js';
import { CreatorManagement, buildManagementReveal } from './FounderHomeManagement.js';
import { HomeHead, OpenIcon } from './FounderHomeHead.js';
import { FounderFeedbackScreen } from './FounderHomeFeedback.js';
import { FounderHomeMenu, HOME_PAGES, type HomePage } from './FounderHomeMenu.js';
import { FounderMoneyScreen, type ReachSection } from './FounderHomeMoney.js';
import { FounderPayoutsScreen } from './FounderHomePayouts.js';
import { FounderShopScreen } from './FounderHomeShop.js';
import { DiscordMark, LivePosts, buildLiveReveal } from './FounderHomeLivePosts.js';
import { QuickFacts, buildQuickFactsReveal } from './FounderHomeQuickFacts.js';
import { watchScreens } from './FounderHomeScreens.js';
import {
  ALL_TABS,
  DEFAULT_TAB_ROW,
  HOME_CHANNELS,
  HOME_CREATORS,
  HOME_POSTS,
  HOME_POST_SOURCES,
  METRIC_LABEL,
  TAB_SLOTS,
  chartLabel,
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
  layoutTabs,
  partsFor,
  seriesFor,
  type HomeListSource,
  type HomePart,
  type HomePostId,
  type HomeSeries,
  type HomeSource,
  type HomeTab,
  type Metric,
  type Range,
  type TabRow,
} from './founder-home-data.js';
import { BAR_HEAD_START_S, TourLayer, TourOffer } from '../tour/TourLayer.js';
import { beginPractice, clearKept, tourNote } from '../tour/tour.js';
import { FOUNDER_DEMO, founderPracticePath, founderPreview } from '../tour/tours.js';
import './founder-home.css';
import { PageRail } from './FounderHomePageRail.js';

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

/** What each kind of affiliate is doing while there is nothing to count yet, by their channel or type. */
const ACTIVITIES: readonly { word: string; tone: WaitingTone; channels: readonly string[] }[] = [
  { word: 'Posting', tone: 'mint', channels: ['youtube', 'tiktok', 'instagram', 'social_creator'] },
  { word: 'Writing', tone: 'sun', channels: ['newsletter', 'newsletter_blog_operator'] },
  { word: 'Recording', tone: 'sky', channels: ['podcast', 'podcast_host'] },
  { word: 'Sharing', tone: 'lilac', channels: ['community', 'community_owner', 'course', 'course_instructor', 'student', 'student_affiliate', 'niche_marketer'] },
];

/** The campaign's affiliates, grouped by what they are doing; their own picture where Proovd has one. */
export function waitingGroups(matches: readonly FounderMatch[]): WaitingGroup[] {
  const working = matches.filter(match => match.state !== 'ended');
  const groups = ACTIVITIES
    .map(({ word, tone, channels }) => ({
      word,
      tone,
      photos: working.filter(match => channels.includes(match.platform ?? '')).map(match => ({ src: match.photo || '/assets/avatar.webp', alt: match.handle ?? '' })),
    }))
    .filter(group => group.photos.length > 0);
  return groups.length ? groups : ACTIVITIES.slice(0, 2).map(({ word, tone }) => ({ word, tone, photos: [] }));
}

function FounderHomeLoader({ campaignId }: { campaignId: string }) {
  const navigate = useNavigate();
  const sample = campaignId === 'reference';
  const [company, setCompany] = useState<string | null>(sample ? 'Data link' : null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<readonly WaitingGroup[] | null>(null);
  const [loaded, setLoaded] = useState(sample);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    void Promise.all([
      fetchWorkspace(campaignId).then(({ workspace }) => workspace.businessName?.trim() || null, () => null),
      // Their own picture beside their shop's name, never the sample's (2026-11-17).
      fetchFounderDetails(campaignId).then(({ details }) => avatarSource(details.avatar), () => null),
      // Nothing to count until Proovd has approved an affiliate's first post (owner, 2026-11-19; a post handed in is
      // still Proovd's to check). Until then the pages that count things say who is at work, and what opens them.
      fetchCreatorPosts(campaignId).then(({ posts }) => posts.filter(post => post.status === 'passed').length, () => null),
      fetchMatches(campaignId).then(({ matches }) => matches, () => [] as FounderMatch[]),
    ]).then(([name, picture, posts, matches]) => {
      if (cancelled) return;
      setCompany(name);
      setAvatar(picture ?? '/assets/avatar.webp');
      setWaiting(posts === 0 ? waitingGroups(matches) : null);
    }).finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  const kit = useMemo(() => (avatar ? { ...FOUNDER_KIT, avatar, money: { ...FOUNDER_KIT.money, founderFace: avatar } } : FOUNDER_KIT), [avatar]);
  if (!loaded) return <SurfaceLoading subject="your homepage" reference="Your campaign" />;
  return <HomeKitProvider value={kit}>
    <FounderHomePages campaignId={campaignId} shopName={company ? `${company}’s Shop` : 'Your Shop'} waiting={waiting} />
    {/* The demo: offered once; skipped, it stays as a small tab that can be removed; watched, it is gone. */}
    <TourOffer plan={FOUNDER_DEMO} who={campaignId} onStart={() => void navigate(founderPracticePath(campaignId))} />
  </HomeKitProvider>;
}

/** The sample campaign a practice run happens on: the homepage's own sample data, apart from anything real. */
const PRACTICE_CAMPAIGN = 'reference';

/**
 * Who a preview is for: what Proovd already knows of the Founder, read once as
 * it opens. Everything is optional; whatever is missing falls back to the sample.
 */
export interface PreviewCast {
  firstName: string | null;
  company: string | null;
  avatar: string | null;
  /** Their affiliates still at work, as the homepage itself counts them (`waitingGroups`). */
  creators: readonly { handle: string | null; photo: string | null }[];
  /** Their own FAQ, which is what backers go on to ask (Backers Feedback). */
  faqs: readonly { question: string; answer: string }[];
  /** The reference campaign's own preview: the sample is its, as it stands (a budgeting app's backers and all). */
  reference?: boolean;
}
const NOBODY: PreviewCast = { firstName: null, company: null, avatar: null, creators: [], faqs: [] };
/** The preview does not wait on a slow answer: past this it opens on the sample. */
const CAST_WAIT_MS = 1500;
const NO_PHOTO = '/assets/avatar.webp';

/** Reads the cast; null while it is being read. */
function usePreviewCast(campaignId: string, wanted: boolean): PreviewCast | null {
  const sample = campaignId === PRACTICE_CAMPAIGN;
  const [cast, setCast] = useState<PreviewCast | null>(sample ? { ...NOBODY, company: 'Data link', reference: true } : null);
  useEffect(() => {
    if (!wanted || sample) return;
    let settled = false;
    const settle = (next: PreviewCast) => {
      if (settled) return;
      settled = true;
      setCast(next);
    };
    const timer = window.setTimeout(() => settle(NOBODY), CAST_WAIT_MS);
    void Promise.all([
      fetchWorkspace(campaignId).then(({ workspace }) => workspace.businessName?.trim() || null, () => null),
      fetchFounderDetails(campaignId).then(({ details }) => ({ firstName: details.name?.trim().split(/\s+/)[0] || null, avatar: avatarSource(details.avatar) }), () => ({ firstName: null, avatar: null })),
      fetchMatches(campaignId).then(({ matches }) => matches.filter(match => match.state !== 'ended').map(match => ({ handle: match.handle?.trim() || null, photo: match.photo || null })), () => []),
      fetchBuild(campaignId).then(({ faqs }) => faqs.map(faq => ({ question: faq.question, answer: faq.answer })), () => []),
    ]).then(([company, founder, creators, faqs]) => settle({ company, ...founder, creators, faqs }), () => settle(NOBODY));
    return () => {
      settled = true;
      window.clearTimeout(timer);
    };
  }, [campaignId, sample, wanted]);
  return cast;
}

/** The sample homepage as this Founder's own: their picture, their name on the money, their creators in the list. */
export function previewKit(cast: PreviewCast): HomeKit {
  // Two or more of their own, or the comparing has nobody to compare; fewer keeps the sample's.
  const own = cast.creators.length >= 2
    ? cast.creators.slice(0, HOME_CREATORS.length).map((creator, index) => ({ ...HOME_CREATORS[index]!, name: creator.handle ?? `Creator ${index + 1}`, image: creator.photo ?? NO_PHOTO }))
    : null;
  const faces = [...new Set(cast.creators.map(creator => creator.photo).filter((photo): photo is string => !!photo))].slice(0, 3);
  const whose = cast.firstName ?? cast.company;
  return {
    ...FOUNDER_KIT,
    ...(cast.avatar ? { avatar: cast.avatar } : {}),
    // It opens on what a Founder asks first: who is selling.
    reach: { view: 'creators', metric: 'sales', ...(own ? { creators: own } : {}) },
    money: {
      ...FOUNDER_KIT.money,
      ...(cast.avatar ? { founderFace: cast.avatar } : {}),
      ...(faces.length > 0 ? { creatorFaces: faces } : {}),
      shares: whose ? FOUNDER_KIT.money.shares.map(share => (share.id === 'founder' ? { ...share, label: whose } : share)) : FOUNDER_KIT.money.shares,
    },
    // What backers say cannot be theirs yet, and the page's own example is about somebody else's product: so
    // answers true of any product, with their affiliates and their own FAQ in them, said of their company.
    ...(cast.reference ? {} : {
      feedback: {
        content: anyProductFeedback({ creators: cast.creators.map(creator => creator.handle).filter((handle): handle is string => !!handle), faqs: cast.faqs }),
        ...(cast.company ? { company: cast.company } : {}),
        label: 'Example answers',
        // The user's point (2026-11-18): the page should say that this is a demo, and not as detailed or as personal
        // as the real thing. Short enough to stand on one line of the demo's bar, which says it from the top.
        note: { title: 'This is a demo.', line: 'Yours will be more detailed and personal.' },
      },
    }),
  };
}

/** What the intro says beside its sticker (the user's words, 2026-11-18): whose two weeks these are, and what the demo is for. */
const introOf = (cast: PreviewCast): string => `This demo shows how ${cast.company ?? 'your campaign'} could look in two weeks and helps you get comfortable using Proovd.`;

/**
 * `/campaigns/:id/home/practice` — the Founder's preview (2026-11-18; a
 * practice run before that, 2026-11-16).
 *
 * Their own campaign as it could look two weeks in. It opens on an intro that
 * "loads" the demo and says so in their company's name (FounderPreviewMoment); then the homepage
 * itself, on its sample campaign, with their picture, their name and their
 * creators in it (`previewKit`) and four things to do (`surfaces/tour`);
 * then it is theirs to look round. Leaving, or skipping at any point, goes
 * straight to their own homepage: there is no page between (one that said none
 * of it had happened yet was taken out the day it was added).
 *
 * Nothing pressed here touches the Founder's own campaign: the pages are given
 * the sample campaign, so what they keep (the page showing, the chart tabs,
 * ticked tasks) is the sample's. The run starts fresh each time the address
 * opens. The homepage keeps what is selected in memory, so a half-done run
 * carried over a reload would be asking for things the screen no longer shows.
 */
export function FounderHomePractice() {
  const { campaignId = '' } = useParams();
  const navigate = useNavigate();
  const cast = usePreviewCast(campaignId, PITCH_DEMO);
  const [opened, setOpened] = useState(false);
  const kit = useMemo(() => (cast ? previewKit(cast) : FOUNDER_KIT), [cast]);
  const plan = useMemo(() => founderPreview({ own: !!kit.reach?.creators, ...(kit.feedback?.note ? { feedbackNote: kit.feedback.note } : {}) }), [kit]);
  // The designed homepage is the pitch build's; anywhere else the Founder has the working dashboard.
  if (!PITCH_DEMO) return <Navigate to={founderDashboardPath(campaignId)} replace />;
  if (!cast) return null;
  if (!opened) {
    return <PreviewMoment
      label="Your campaign, two weeks from now"
      sentence={introOf(cast)}
      onGone={() => {
        // Before the homepage mounts and starts saying what is on its screen.
        clearKept(`proovd:founder-home:${PRACTICE_CAMPAIGN}:`);
        beginPractice(plan);
        setOpened(true);
      }}
    />;
  }
  // The preview's bar arrives first, with a moment to itself before the page comes in behind it.
  return <HomeKitProvider value={kit}>
    <FounderHomePages campaignId={PRACTICE_CAMPAIGN} shopName={cast.company ? `${cast.company}’s Shop` : 'Your Shop'} enterAfter={BAR_HEAD_START_S} />
    <TourLayer plan={plan} who={campaignId} onLeave={() => void navigate(founderDashboardPath(campaignId), { replace: true })} />
  </HomeKitProvider>;
}

/* The page picked from the side menu, kept for the session so a reload stays on it. */
const pageKey = (campaignId: string) => `proovd:founder-home:${campaignId}:page`;

function rememberedPage(campaignId: string): HomePage {
  try {
    const saved = window.sessionStorage.getItem(pageKey(campaignId));
    return HOME_PAGES.find(page => page === saved) ?? 'reach';
  } catch {
    return 'reach';
  }
}

function rememberPage(campaignId: string, page: HomePage) {
  try {
    window.sessionStorage.setItem(pageKey(campaignId), page);
  } catch {
    // Nothing to keep it in; a reload opens on Reach.
  }
}

/**
 * The homepage's pages, one at a time, as the side menu picks them. With
 * nothing to count yet (`waiting`), Reach is the screen that says who is at
 * work on it (2026-11-17), and Money Raised and Backers Feedback each say what
 * opens them (2026-11-19). Manage Shop and Payouts have work to do before any
 * numbers, so they are themselves throughout.
 */
export function FounderHomePages({ campaignId, shopName, waiting = null, enterAfter = 0 }: {
  campaignId: string; shopName: string;
  waiting?: readonly WaitingGroup[] | null;
  /** Seconds Reach's first paint waits while something else arrives first; only the first time it opens. */
  enterAfter?: number;
}) {
  const [page, setPage] = useState<HomePage>(() => rememberedPage(campaignId));
  const firstEnterAfter = useRef(enterAfter);
  useEffect(() => { firstEnterAfter.current = 0; }, []);
  // Where Payouts' Back returns to: the page before it, or Reach after a reload straight onto it.
  const before = useRef<HomePage>('reach');
  // A quick link opens Reach at the section it names, which Reach reads as it opens.
  const pick = (next: HomePage, section?: ReachSection) => {
    if (section) rememberSection(campaignId, section);
    if (next !== page) {
      before.current = page;
      tourNote('page', next);
    }
    setPage(next);
    rememberPage(campaignId, next);
  };
  if (page === 'shop') return <FounderShopScreen campaignId={campaignId} onPage={pick} />;
  if (page === 'payouts') return <FounderPayoutsScreen campaignId={campaignId} shopName={shopName} onPage={pick} onBack={() => pick(before.current === 'payouts' ? 'reach' : before.current)} />;
  // Keyed by page, so each one's sentence arrives afresh.
  if (waiting) return <FounderWaitingScreen key={page} campaignId={campaignId} shopName={shopName} page={page} groups={waiting} onPage={pick} />;
  if (page === 'money') return <FounderMoneyScreen campaignId={campaignId} shopName={shopName} onPage={pick} />;
  if (page === 'feedback') return <FounderFeedbackScreen campaignId={campaignId} shopName={shopName} onPage={pick} />;
  return <FounderHomeScreen campaignId={campaignId} shopName={shopName} onPage={pick} enterAfter={firstEnterAfter.current} />;
}

/**
 * What Money Raised and Backers Feedback say before there is anything to count
 * on them (2026-11-19): of the page itself, never of backers nobody has yet.
 * Each word is joined to one of Proovd's own stickers.
 */
const sticker = (name: string) => ({ src: `/assets/${name}.webp`, alt: '', sticker: true });
const WAITING_PAGES: Record<'money' | 'feedback', { lead: string; line: string; groups: readonly WaitingGroup[] }> = {
  money: {
    lead: 'Your money is',
    line: 'once a post is approved and your first backer comes in, the money you’ve raised will show here',
    groups: [
      { word: 'Warming up', tone: 'mint', photos: [sticker('piggy'), sticker('cash-hand')] },
      { word: 'On its way', tone: 'sun', photos: [sticker('cash-hand'), sticker('piggy')] },
    ],
  },
  feedback: {
    lead: 'Your feedback is',
    line: 'once your backers answer your questions, what they say will show here',
    groups: [
      { word: 'Brewing', tone: 'lilac', photos: [sticker('sticker-idea'), sticker('sticker-solution')] },
      { word: 'On its way', tone: 'sky', photos: [sticker('sticker-solution'), sticker('sticker-idea')] },
    ],
  },
};

/** A page before there is anything to count on it: Reach says who is at work; the others, what opens them. */
function FounderWaitingScreen({ campaignId, shopName, page, groups, onPage }: {
  campaignId: string; shopName: string; page: HomePage; groups: readonly WaitingGroup[]; onPage: (page: HomePage) => void;
}) {
  const own = page === 'money' || page === 'feedback' ? WAITING_PAGES[page] : null;
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="home home--waiting">
    <PageRail />
    <div className="home__stage home__stage--waiting">
      <div className="home__pins">
        <HomeHead campaignId={campaignId} shopName={shopName} menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
        <div className="home__dock">
          <a className="home__help" href="/support" aria-label="Get help"><span>?</span></a>
        </div>
        <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page={own ? page : 'reach'} onPage={onPage} />
      </div>
      {own ? <HomeWaiting groups={own.groups} lead={own.lead} line={own.line} /> : <HomeWaiting groups={groups} />}
    </div>
  </div>;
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

function CreatorList({ creators, selected, onToggle, onScroll }: ListProps & { creators: readonly HomeListSource[] }) {
  return <div className="home__list home__list--creators" onScroll={onScroll}>
    {creators.map(creator => <button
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

/*
 * Which section the founder was on, kept for this browser tab so a reload
 * opens there again. Storage can be unavailable (private windows, blocked
 * site data); the page then simply starts at the top.
 */
const sectionKey = (campaignId: string) => `proovd:founder-home:${campaignId}:section`;

function rememberedSection(campaignId: string): DockView {
  try {
    const saved = window.sessionStorage.getItem(sectionKey(campaignId));
    return DOCK_ROWS.find(row => row.value === saved)?.value ?? 'views-clicks';
  } catch {
    return 'views-clicks';
  }
}

function rememberSection(campaignId: string, view: DockView) {
  try {
    window.sessionStorage.setItem(sectionKey(campaignId), view);
  } catch {
    // Nothing to keep it in; a reload starts at the top.
  }
}

/* The chart tabs opened, closed and pinned, kept the same way so a reload shows the same row. */
const tabsKey = (campaignId: string) => `proovd:founder-home:${campaignId}:tabs`;
const isIdList = (value: unknown): value is string[] => Array.isArray(value) && value.every(id => typeof id === 'string');

function rememberedTabs(campaignId: string): TabRow {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(tabsKey(campaignId)) ?? 'null') as Partial<TabRow> | null;
    if (saved && isIdList(saved.open) && isIdList(saved.pinned)) {
      const row = { open: saved.open, pinned: saved.pinned };
      if (layoutTabs(row).length > 0) return row;
    }
  } catch {
    // Unreadable or unavailable; the design's six tabs it is.
  }
  return DEFAULT_TAB_ROW;
}

function rememberTabs(campaignId: string, row: TabRow) {
  try {
    window.sessionStorage.setItem(tabsKey(campaignId), JSON.stringify(row));
  } catch {
    // Nothing to keep it in; a reload shows the design's six tabs.
  }
}

/** Add Chart sits this far, in reference pixels, after the start of the last tab. */
const ADD_AFTER_TAB = 221;
/** How long a closed tab takes to drop out of the row before the others close up. */
const TAB_CLOSE_S = 0.24;

/** The company as the overview sentences name it: "Data link’s Shop" promotes "datalink", as the design writes it. */
function brandOf(shopName: string): string {
  const company = shopName.replace(/’s Shop$/, '');
  return company === shopName ? 'your campaign' : company.replace(/\s+/g, '').toLowerCase();
}

export function FounderHomeScreen({ campaignId, shopName, onPage, enterAfter = 0 }: {
  campaignId: string;
  shopName: string;
  /** Switches to another of the side menu's pages. */
  onPage?: (page: HomePage) => void;
  /** Seconds the first paint waits, everything still hidden, while something else arrives first (the demo's bar). */
  enterAfter?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const firstScreen = useRef<HTMLDivElement>(null);
  const quickFacts = useRef<HTMLElement>(null);
  const livePosts = useRef<HTMLElement>(null);
  const liveRows = useRef<HTMLDivElement>(null);
  const leaderboard = useRef<HTMLElement>(null);
  const management = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // How many rows Live Posts shows, which sets how far the page runs through it.
  const [liveRowCount, setLiveRowCount] = useState(2);
  // The chart tabs open, in their order, and which are pinned to the front.
  const [tabRow, setTabRow] = useState<TabRow>(() => rememberedTabs(campaignId));
  const tabs = useMemo(() => layoutTabs(tabRow), [tabRow]);
  // A Founder's preview opens Reach its own way (home-kit): their creators in the list, the list and the chart it starts on.
  const reach = useHomeKit().reach;
  const creators = reach?.creators ?? HOME_CREATORS;
  // The page opens on the chart of the first tab in the row.
  const [metric, setMetric] = useState<Metric>(() => reach?.metric ?? tabs[0]?.metric ?? 'views');
  const [range, setRange] = useState<Range>(() => tabs[0]?.range ?? 'week');
  // The tab last showing the chart, which a chart with no tab of its own stays on where it can.
  const [heldTabId, setHeldTabId] = useState(() => tabs[0]?.id ?? '');
  const [dockView, setDockView] = useState<DockView>(() => rememberedSection(campaignId));
  const [postsView, setPostsView] = useState<PostsView>(() => reach?.view ?? 'posts');
  // Each view remembers its own selection while another is showing.
  const [selections, setSelections] = useState<Record<PostsView, ReadonlySet<string>>>(() => ({ posts: new Set(), creators: new Set(), channel: new Set() }));
  const selected = selections[postsView];
  const toggleSelected = (id: string) => setSelections(current => ({ ...current, [postsView]: toggled(current[postsView], id) }));
  const clearSelected = () => setSelections(current => ({ ...current, [postsView]: new Set() }));
  const series = useMemo(() => seriesFor(metric, range), [metric, range]);
  const parts = useMemo(() => {
    const drawn = VIEW_PARTS[postsView](metric, range, selected);
    // A creator's slice is named as the list names them: the Founder's own, in their preview.
    return postsView === 'creators' ? drawn.map(part => ({ ...part, name: creators.find(creator => creator.id === part.id)?.name ?? part.name })) : drawn;
  }, [postsView, metric, range, selected, creators]);
  // What a practice run waits on: the chart's metric and time range, how the list is split, and whether a creator or a post is picked.
  useEffect(() => tourNote('metric', metric), [metric]);
  useEffect(() => tourNote('range', range), [range]);
  useEffect(() => tourNote('view', postsView), [postsView]);
  useEffect(() => tourNote('picked', postsView === 'creators' && selected.size > 0), [postsView, selected]);
  useEffect(() => tourNote('creatorsPicked', postsView === 'creators' ? selected.size : 0), [postsView, selected]);
  // A demo can walk them through every screen before it goes on (surfaces/tour): how many are still to be seen, and
  // which comes next. Seen is having been on it, whether they scrolled there or picked it from the dock.
  const seenViews = useRef(new Set<DockView>());
  useEffect(() => {
    seenViews.current.add(dockView);
    tourNote('at', dockView);
    tourNote('sectionsLeft', DOCK_ROWS.length - seenViews.current.size);
    tourNote('nextSection', DOCK_ROWS.find(row => !seenViews.current.has(row.value))?.value ?? '');
  }, [dockView]);
  useEffect(() => tourNote('postsPicked', postsView === 'posts' ? selected.size : 0), [postsView, selected]);
  const split = parts.length > 0 ? ' is-split' : '';
  const closedCharts = useMemo(() => ALL_TABS.filter(chart => !tabs.some(tab => tab.id === chart.id)), [tabs]);
  // A chart with a tab of its own shows on it. One without stays on the tab it was on if
  // that tab is for the same time range, or else goes to a tab for that range.
  const heldTab = tabs.find(tab => tab.id === heldTabId);
  const activeTab = tabs.find(tab => tab.metric === metric && tab.range === range)
    ?? (heldTab?.range === range ? heldTab : undefined)
    ?? tabs.find(tab => tab.range === range && tab.metric === heldTab?.metric)
    ?? tabs.find(tab => tab.range === range)
    ?? heldTab
    ?? tabs[0]!;
  const activeLabel = chartLabel(metric, range);

  const drawn = useRef<HomeSeries | null>(null);
  const shownTotal = useRef({ value: 0 });
  const previousTab = useRef({ id: activeTab.id, left: activeTab.left });
  const travel = useRef(0);

  useLayoutEffect(() => {
    if (!root.current) return;
    drawn.current = series;
    // A row restored with another tab first has the dark tab start under that one.
    placeActiveTab(root.current, activeTab);
    return enterHome(root.current, series, shownTotal.current, enterAfter);
    // The entrance plays once; later data goes through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => rememberTabs(campaignId, tabRow), [campaignId, tabRow]);

  // A tab opened from Add Chart rises into the row the way the first ones come in, and
  // tabs that pinning or closing moves along the row glide there with the dark tab.
  const tabLefts = useRef(new Map(tabs.map(tab => [tab.id, tab.left])));
  useLayoutEffect(() => {
    const before = tabLefts.current;
    tabLefts.current = new Map(tabs.map(tab => [tab.id, tab.left]));
    const gsap = liveGsap();
    if (!root.current || !gsap) return;
    const opened = tabs.filter(tab => !before.has(tab.id));
    if (opened.length > 0) gsap.fromTo(
      within(root.current, opened.map(tab => `[data-off="${tab.id}"], [data-tab="${tab.id}"]`).join(', ')),
      { yPercent: 105 },
      { yPercent: 0, duration: 0.55, stagger: 0.04, ease: 'expo.out' },
    );
    tabs.forEach(tab => {
      const was = before.get(tab.id);
      if (was === undefined || was === tab.left || !root.current) return;
      within(root.current, `[data-off="${tab.id}"], [data-tab="${tab.id}"]`).forEach(node => slideTab(gsap, node, was - tab.left));
    });
  }, [tabs]);

  // Before the series effect, so the chart knows which way the tab is travelling. The dark
  // tab also follows its tab when pinning or closing another moves it along the row.
  useLayoutEffect(() => {
    const before = previousTab.current;
    if (!root.current || (before.id === activeTab.id && before.left === activeTab.left)) return;
    if (before.id !== activeTab.id && drawn.current !== series) travel.current = Math.sign(activeTab.left - before.left);
    previousTab.current = { id: activeTab.id, left: activeTab.left };
    moveActiveTab(root.current, activeTab, tabs);
    // `tabs` is read for the labels' places, which only matter when the active tab moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab.id, activeTab.left]);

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

  const sectionFor = (view: DockView): HTMLElement | null => ({
    'views-clicks': firstScreen.current,
    'quick-facts': quickFacts.current,
    'live-posts': livePosts.current,
    leaderboard: leaderboard.current,
    management: management.current,
  })[view];

  // A reload opens on the section the founder was last on. The state above already names it.
  useLayoutEffect(() => {
    const section = dockView === 'views-clicks' ? null : sectionFor(dockView);
    if (root.current && section) root.current.scrollTop = section.offsetTop;
    // Only the first paint restores; after that the page follows the founder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The section last reported by scrolling, so only a move to another one counts as going through the page.
  const scrolledView = useRef(dockView);
  useEffect(() => {
    if (!root.current || !firstScreen.current || !quickFacts.current || !livePosts.current || !liveRows.current || !leaderboard.current || !management.current || !dock.current) return;
    return watchScreens({
      scroller: root.current,
      screens: [
        { section: quickFacts.current, view: 'quick-facts', reveal: buildQuickFactsReveal(quickFacts.current) },
        { section: livePosts.current, view: 'live-posts', reveal: buildLiveReveal(livePosts.current) },
        { section: leaderboard.current, view: 'leaderboard', reveal: buildLeaderboardReveal(leaderboard.current) },
        { section: management.current, view: 'management', reveal: buildManagementReveal(management.current) },
      ],
      list: liveRows.current,
      dock: dock.current,
      onView: view => {
        // The demo's "use this menu or scroll down" waits on this.
        if (view !== scrolledView.current) tourNote('scrolled', true);
        scrolledView.current = view;
        setDockView(view);
        rememberSection(campaignId, view);
      },
    });
    // The screens are set up once; campaignId is fixed for the page's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    rememberSection(campaignId, next);
    const section = sectionFor(next);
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

  const pickTab = (next: HomeTab) => {
    setMetric(next.metric);
    setRange(next.range);
    setHeldTabId(next.id);
  };
  // The filters change the chart and leave it on the tab it is on where they can.
  const pickMetric = (next: Metric) => {
    setHeldTabId(activeTab.id);
    setMetric(next);
  };
  const pickRange = (next: Range) => {
    setHeldTabId(activeTab.id);
    setRange(next);
  };
  const addChart = (chart: HomeTab) => {
    setTabRow(row => ({ ...row, open: [...row.open.filter(id => id !== chart.id), chart.id] }));
    pickTab(chart);
  };
  const togglePin = (tab: HomeTab) => setTabRow(row => ({
    ...row,
    pinned: row.pinned.includes(tab.id) ? row.pinned.filter(id => id !== tab.id) : [...row.pinned, tab.id],
  }));
  const closingTabs = useRef(new Set<string>());
  const closeTab = (tab: HomeTab) => {
    if (tabs.length <= 1 || closingTabs.current.has(tab.id)) return;
    const index = tabs.findIndex(candidate => candidate.id === tab.id);
    const wasActive = tab.id === activeTab.id;
    // Closing the open tab moves to the one before it, which stays put as the row closes up.
    // The first tab has none before it, so the next one slides in under the dark tab instead.
    const before = wasActive ? tabs[index - 1] : undefined;
    if (before) pickTab(before);
    const commit = () => {
      closingTabs.current.delete(tab.id);
      setTabRow(row => ({ open: row.open.filter(id => id !== tab.id), pinned: row.pinned.filter(id => id !== tab.id) }));
      const after = wasActive && !before ? tabs[index + 1] : undefined;
      if (after) pickTab(after);
    };
    const gsap = liveGsap();
    if (!gsap || !root.current) {
      commit();
      return;
    }
    closingTabs.current.add(tab.id);
    gsap.to(within(root.current, `[data-off="${tab.id}"], [data-tab="${tab.id}"]`), { yPercent: 105, duration: TAB_CLOSE_S, ease: 'power2.in', onComplete: commit });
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
    <PageRail />
    <div className="home__stage" style={{ '--live-rows': liveRowCount } as React.CSSProperties}>
      <div className="home__pins">
      <HomeHead campaignId={campaignId} shopName={shopName} menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
      <div className="home__dock" ref={dock}>
        <FounderHomeFilter kind="dock" pillClass={`home__dock-tab home__dock-tab--${dockView}`} align="end" label="Sections" value={dockView} rows={DOCK_ROWS} onPick={pickDock} />
        <a className="home__help" href="/support" aria-label="Get help"><span>?</span></a>
      </div>
      <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page="reach" onPage={onPage} />
      </div>

      <div className="home__first" ref={firstScreen}>
      <section className="home__posts" aria-label="Active posts">
        <FounderHomeFilter kind="posts" pillClass="home__posts-menu" label="Posts view" value={postsView} rows={POSTS_VIEW_ROWS} onPick={setPostsView} />
        <p className="home__hint">{VIEW_HINT[postsView]}</p>
        {postsView === 'creators' && <CreatorList creators={creators} selected={selected} onToggle={toggleSelected} onScroll={onPostsScroll} />}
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
        {selected.size > 0 && <div className={`home__list-actions home__list-actions--${postsView}`}>
          {postsView === 'creators' && <button type="button" onClick={() => pickDock('leaderboard')}>Creator Leaderboard</button>}
          <button type="button" onClick={clearSelected}>Deselect All</button>
        </div>}
      </section>

      <section className="home__main" aria-label="Performance">
        <ChartTabMenu tabs={tabs} onPin={togglePin} onClose={closeTab}>
          <div className="home__tabs" role="tablist" aria-label="Charts" style={{ '--add-left': (tabs.at(-1)?.left ?? 0) + ADD_AFTER_TAB } as React.CSSProperties}>
            {tabs.map(tab => <span
              key={tab.id}
              className={`home-tab__off${tab.id === activeTab.id ? ' is-hidden' : ''}`}
              data-off={tab.id}
              style={{ '--left': tab.left } as React.CSSProperties}
            />)}
            <span className="home-tab__slider" />
            {tabs.map(tab => <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={tab.id === activeTab.id}
              className={`home-tab${tab.id === activeTab.id ? ' is-active' : ''}${tab.pinned ? ' is-pinned' : ''}`}
              data-tab={tab.id}
              style={{ '--left': tab.left } as React.CSSProperties}
              onClick={() => { if (tab.id !== activeTab.id) pickTab(tab); }}
            >
              <span className="home-tab__label" style={{ '--tx': tab.textLeft, '--ty': tab.textTop } as React.CSSProperties}>
                {tab.pinned && <PinMark />}
                {tab.id === activeTab.id ? activeLabel : tab.label}
              </span>
            </button>)}
            {/* The row holds seven; past that a tab has to close before another opens. */}
            {tabs.length < TAB_SLOTS.length && closedCharts.length > 0 && <AddChartMenu options={closedCharts} onAdd={addChart} />}
          </div>
        </ChartTabMenu>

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
            {/* The menus come before the total they set, on screen and in reading order. */}
            <div className="home-stat__filters">
              <FounderHomeFilter kind="metric" label="Metric" value={metric} rows={METRIC_ROWS} onPick={pickMetric} />
              <FounderHomeFilter kind="range" label="Time range" value={range} rows={RANGE_ROWS} onPick={pickRange} />
            </div>
            <p className="home-stat__total" aria-hidden="true" />
            <p className="home-stat__word" aria-hidden="true" />
          </div>
        </div>
      </section>

      </div>

      <QuickFacts sectionRef={quickFacts} />
      <LivePosts sectionRef={livePosts} listRef={liveRows} onRows={setLiveRowCount} />
      <Leaderboard sectionRef={leaderboard} />
      <CreatorManagement sectionRef={management} brand={brandOf(shopName)} />
    </div>
  </div>;
}

type Vars = Record<string, unknown>;
interface Timeline {
  fromTo: (target: unknown, from: Vars, to: Vars, at?: number) => Timeline;
  to: (target: unknown, vars: Vars, at?: number) => Timeline;
  call: (callback: () => void, params?: unknown[], at?: number) => Timeline;
  play: () => void;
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

/**
 * Reach's bar chart on its own, for a page other than Reach: the same bars,
 * axes, hover tip, Metric and Time range menus and total, arriving and
 * changing the way they do on Reach. The series comes from the page, so a
 * Creator's performance reads their own numbers; a picker the page passes
 * (which campaign) sits above the two menus.
 */
export function PerformanceChart({ title, seriesOf, picker }: {
  title: string;
  seriesOf: (metric: Metric, range: Range) => HomeSeries;
  picker?: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [metric, setMetric] = useState<Metric>('sales');
  const [range, setRange] = useState<Range>('week');
  const series = useMemo(() => seriesOf(metric, range), [seriesOf, metric, range]);
  const shown = useRef({ value: 0 });
  const drawn = useRef(series);
  const entrance = useRef<{ play: () => void; kill: () => void; played: boolean } | null>(null);

  // The first paint, as Reach's, once the chart is scrolled to: a remount plays it again.
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    drawn.current = series;
    entrance.current = { ...buildEntrance(node, series, shown.current, true), played: false };
    const arrive = () => {
      const now = entrance.current;
      if (!now || now.played) return;
      now.played = true;
      now.play();
    };
    const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      arrive();
      seen?.disconnect();
    }, { threshold: 0.35 });
    if (seen) seen.observe(node);
    else arrive();
    return () => {
      seen?.disconnect();
      entrance.current?.kill();
    };
    // Only on arrival; later series are the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A new metric, range or campaign: the bars and total move to it. Before the
  // chart has been reached, its first paint is set up again for the new series.
  useLayoutEffect(() => {
    const node = root.current;
    if (!node || drawn.current === series) return;
    drawn.current = series;
    const waiting = entrance.current;
    if (waiting && !waiting.played) {
      waiting.kill();
      entrance.current = { ...buildEntrance(node, series, shown.current, true), played: false };
      return;
    }
    changeSeries(node, series, shown.current, 0);
  }, [series]);

  return <div className="home__main home-perf-chart" ref={root}>
    <p className="home-perf-chart__title">{title}</p>
    <div className="home__panel">
      <div className="home-chart" role="img" aria-label={`${title}, ${METRIC_LABEL[metric]} ${RANGE_LABEL[range]}: ${formatTotal(series.total)} ${series.word}`}>
        <div aria-hidden="true">
          {Y_TICK_CENTER.map(center => <span key={center} className="home-chart__y" data-y style={{ '--y': center } as React.CSSProperties} />)}
          <span className="home-chart__y home-chart__y--zero">0</span>
          <span className="home-chart__axis" />
          <span className="home-chart__base" />
          {BAR_LEFT.map((left, slot) => <span
            key={left}
            className="home-bar"
            style={{ '--x': left } as React.CSSProperties}
            onPointerEnter={() => { if (root.current) showBarTip(root.current, slot, series); }}
            onPointerLeave={() => { if (root.current) hideBarTip(root.current); }}
          ><span className="home-bar__fill" /></span>)}
          {X_LABEL_CENTER.map(center => <span key={center} className="home-chart__x" data-x style={{ '--x': center } as React.CSSProperties} />)}
          <span className="home-tip">
            <span className="home-tip__date" />
            <span className="home-tip__value" />
            <span className="home-tip__part"><span className="home-tip__swatch" /><span className="home-tip__name" /><span className="home-tip__amount" /></span>
          </span>
        </div>
      </div>
      <div className="home-stat">
        {picker}
        <div className="home-stat__filters">
          <FounderHomeFilter kind="metric" label="Metric" value={metric} rows={METRIC_ROWS} onPick={setMetric} />
          <FounderHomeFilter kind="range" label="Time range" value={range} rows={RANGE_ROWS} onPick={setRange} />
        </div>
        <p className="home-stat__total" aria-hidden="true" />
        <p className="home-stat__word" aria-hidden="true" />
      </div>
    </div>
  </div>;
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

/**
 * The first paint: panel, then axes, then the bars grow out of the baseline as the total counts up.
 * `after` holds it back (in seconds), with everything still hidden, while something else arrives first.
 */
function enterHome(root: HTMLElement, series: HomeSeries, shown: { value: number }, after = 0): () => void {
  return buildEntrance(root, series, shown, false, after).kill;
}

/** The first paint, playing now (or `after` seconds from now) or, paused, when it's played. */
function buildEntrance(root: HTMLElement, series: HomeSeries, shown: { value: number }, paused: boolean, after = 0): { play: () => void; kill: () => void } {
  const targets = chartTargets(root, series);
  writeLabels(targets, series);
  const gsap = liveGsap();
  if (!gsap) {
    targets.bars.forEach((bar, index) => bar.style.setProperty('--h', String(targets.heights[index] ?? 0)));
    targets.number.textContent = formatTotal(series.total);
    shown.value = series.total;
    // Standing still, it is on screen at once: a demo's first hint can come.
    tourNote('landed', true);
    return { play: () => undefined, kill: () => undefined };
  }

  const count = { value: 0 };
  targets.number.textContent = formatTotal(0);
  const headItems = within(root, '.home__head > *');
  const leftItems = within(root, '.home__posts-menu, .home__hint');
  // Whatever the list opens on: posts, or the creators or channels a preview starts with. They come in with the page.
  const posts = within(root, '.home-post, .home-creator, .home-channel');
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

  const tl = gsap.timeline({ paused, delay: after, defaults: { ease: 'power3.out' } });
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
    .fromTo(dock, { yPercent: 110 }, { yPercent: 0, duration: 0.7, stagger: 0.08, ease: 'expo.out' }, 1.25)
    // By now the chart's menus have landed and the page reads as arrived: a demo's first hint can come
    // (the run waits on this, so it never arrives over a page still coming in).
    .call(() => tourNote('landed', true), [], 1.35);

  return {
    play: () => tl.play(),
    kill: () => {
      tl.kill();
      gsap.killTweensOf([...targets.bars, targets.number, count]);
    },
  };
}

/**
 * Bars and the total move as one, sweeping the way the tab travelled;
 * labels only swap where their text actually changed.
 */
/**
 * Seconds for switching charts: the dark tab's slide (plus a little more the
 * further it goes), the bars sweeping one after another, the total counting,
 * and changed labels slipping out and back in. Brisk, with the same easing
 * and sweep as before.
 */
const SWITCH = { slide: 0.34, slideFar: 0.22, bar: 0.52, barStagger: 0.024, total: 0.6, labelOut: 0.15, labelIn: 0.32, labelStagger: 0.016 } as const;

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
    gsap.to(bar, { '--h': targets.heights[index] ?? 0, opacity: 1, duration: SWITCH.bar, delay: order * SWITCH.barStagger, ease: 'power3.inOut', overwrite: true });
  });
  gsap.killTweensOf(shown);
  gsap.to(shown, {
    value: series.total,
    duration: SWITCH.total,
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
      ...leave, autoAlpha: 0, duration: SWITCH.labelOut, ease: 'power2.in', overwrite: true,
      onComplete: () => {
        labels.forEach((label, index) => { label.textContent = text[index] ?? ''; });
        gsap.fromTo(changed, arrive, { x: 0, y: 0, autoAlpha: 1, duration: SWITCH.labelIn, stagger: SWITCH.labelStagger, ease: 'power3.out', overwrite: true });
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
/** The tab buttons' and grey tab shapes' widths, also from the stylesheet. */
const TAB_WIDTH = 200;
const TAB_SHAPE_WIDTH = 198;
/** How far from a tab, in reference pixels, the slider starts to brighten its label. */
const TAB_LABEL_REACH = 150;
const LABEL_RGB = { dim: [162, 175, 168], bright: [250, 250, 250] } as const;

/** How long the dark tab takes to cover a distance along the row, in reference pixels. */
const tabSlideSeconds = (distance: number) => SWITCH.slide + Math.min(1, Math.abs(distance) / 1023) * SWITCH.slideFar;

/**
 * A tab whose place in the row changed has already been laid out there; it starts
 * back where it was seen (`from` reference pixels away) and glides over, at the
 * dark tab's pace so the open tab and the dark one move as one. Percentages of its
 * own width keep that right at any window size.
 */
function slideTab(gsap: Gsap, node: HTMLElement, from: number) {
  const width = node.classList.contains('home-tab__off') ? TAB_SHAPE_WIDTH : TAB_WIDTH;
  const seen = Number(gsap.getProperty(node, 'xPercent')) || 0;
  gsap.fromTo(node, { xPercent: seen + (from / width) * 100 }, { xPercent: 0, duration: tabSlideSeconds(from), ease: 'power3.inOut', overwrite: 'auto' });
}

/** Puts the dark tab straight under a tab, with no travel. */
function placeActiveTab(root: HTMLElement, tab: HomeTab) {
  const slider = root.querySelector<HTMLElement>('.home-tab__slider');
  if (!slider) return;
  const percent = (tab.left / TAB_SLIDER_WIDTH) * 100;
  const gsap = liveGsap();
  if (gsap) gsap.set(slider, { xPercent: percent });
  else slider.style.transform = `translateX(${percent}%)`;
}

/** One dark tab physically travels the row; each label brightens only while it is underneath. */
function moveActiveTab(root: HTMLElement, tab: HomeTab, tabs: readonly HomeTab[]) {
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
      // Where the tab is seen, which differs from its place while it glides along the row.
      const gliding = (Number(gsap.getProperty(label.parentElement, 'xPercent')) || 0) / 100 * TAB_WIDTH;
      const near = Math.max(0, 1 - Math.abs(position - (tabs[index]?.left ?? 0) - gliding) / TAB_LABEL_REACH);
      const eased = near * near * (3 - 2 * near);
      const channel = (i: number) => Math.round((LABEL_RGB.dim[i] ?? 0) + ((LABEL_RGB.bright[i] ?? 0) - (LABEL_RGB.dim[i] ?? 0)) * eased);
      label.style.color = `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
    });
  };

  // Every grey tab stays in place underneath while the dark one travels over it.
  gsap.set(within(root, '.home-tab__off'), { opacity: 1 });
  gsap.to(slider, {
    xPercent: targetPercent,
    duration: tabSlideSeconds(tab.left - offset()),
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
