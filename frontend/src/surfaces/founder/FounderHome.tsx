import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { avatarSource, directPostType, founderDashboardPath, postUploadRef, type ThumbnailCrop } from '@proovd/shared';
import { motionLive } from '../../components/anim.js';
import { SurfaceLoading } from '../../features/public/states.js';
import { invalidateSession } from '../../lib/session.js';
import { signOut } from '../auth/api.js';
import { PITCH_DEMO } from '../founder-flow/referenceWalkthrough.js';
import { answerCreatorRequest, fetchBuild, fetchCreatorPosts, fetchFounderDetails, fetchMatches, fetchWorkspace, giftMatchBonus, listCampaigns, postArticlePath, type CreatorPostView, type CreatorRequestView, type FounderMatch, type MatchHistoryItem } from './api.js';
import { anyProductFeedback } from './founder-feedback-data.js';
import { BACKERS_ASK_AGAIN_MS, realFeedbackKit, useCampaignBackers } from './real-backers.js';
import { FOUNDER_KIT, HomeGiftsProvider, HomeKitProvider, kitOnDay, useHomeDay, useHomeKit, useOwnCreators, useRealPosts, type HomeKit } from './home-kit.js';
import { HomeAccountProvider, useFounderAccount, useSampleAccount } from './home-account.js';
import { HomePageNav } from './FounderHomeNotifications.js';
import { PreviewMoment } from './FounderPreviewMoment.js';
import type { PreviewRecap } from './FounderPreviewRecap.js';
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
import { DEMO_PAGE_SCOPE, FounderShopScreen } from './FounderHomeShop.js';
import { DiscordMark, LivePosts, PlayTriangle, buildLiveReveal, realStageItem, sampleFace } from './FounderHomeLivePosts.js';
import { realTileParts } from './FounderHomeCards.js';
import { QuickFacts, buildQuickFactsReveal } from './FounderHomeQuickFacts.js';
import { watchScreens } from './FounderHomeScreens.js';
import {
  ALL_TABS,
  DEFAULT_TAB_ROW,
  HOME_CHANNELS,
  HOME_CREATORS,
  HOME_POSTS,
  HOME_POST_SOURCES,
  LEADERBOARD,
  METRIC_LABEL,
  PREVIEW_RECAP,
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
  postName,
  placeShare,
  postOwner,
  seriesFor,
  SOURCE_COLORS,
  wholePartsFor,
  leaderboardWith,
  type CreatorPlatform,
  type HomeChannel,
  type HomeListSource,
  type HomePart,
  type HomePostId,
  type HomeSeries,
  type HomeSource,
  type HomeTab,
  type RealArticle,
  type Metric,
  type OwnCreator,
  type Range,
  type RealPost,
  type TabRow,
} from './founder-home-data.js';
import { BAR_HEAD_START_S, TourLayer, TourOffer } from '../tour/TourLayer.js';
import { LaptopAdvice, onPhone } from '../tour/LaptopAdvice.js';
import { beginPractice, clearKept, tourNote } from '../tour/tour.js';
import { FOUNDER_DEMO, founderPracticePath, founderPreview } from '../tour/tours.js';
import './founder-home.css';
import { SAMPLE_CLUB_ABOUT, SAMPLE_EPISODE, SAMPLE_WRITTEN, SAMPLE_X_THREAD, formatOf, type ChosenVideoView, type EpisodeView, type XPostView } from './founder-home-data.js';
import { XFace, XTile } from './FounderHomeX.js';
import { WrittenTile } from './FounderHomeWritten.js';
import { DiscTile } from './FounderHomeDisc.js';
import { PostStage, type StageItem } from './FounderHomeStage.js';
import { PageRail } from './FounderHomePageRail.js';
import { initialPicture } from '../../lib/initialPicture.js';

/**
 * `/campaigns/:id/home`. The analytics here are sample data, so a real founder
 * keeps the working dashboard, and every `?chapter=` / `?entry=` link in the
 * product's emails still opens it.
 */
export function FounderHome() {
  const { campaignId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const chapterDashboard = !PITCH_DEMO || searchParams.has('chapter') || searchParams.has('entry');
  return <>
    {chapterDashboard ? <FounderDashboard /> : <FounderHomeLoader campaignId={campaignId} />}
    <LaptopAdvice campaignId={campaignId} about="dashboard" />
  </>;
}

/** What each kind of affiliate is doing while there is nothing to count yet, by their channel or type. */
const ACTIVITIES: readonly { word: string; tone: WaitingTone; channels: readonly string[] }[] = [
  { word: 'Posting', tone: 'mint', channels: ['youtube', 'tiktok', 'instagram', 'x', 'social_creator'] },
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

/** Signs the Founder out and takes them to the sign-in page, whether or not Proovd could be reached to say so. */
function useSignOut(): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    void signOut().catch(() => undefined).finally(() => {
      invalidateSession();
      void navigate('/signin', { replace: true });
    });
  }, [navigate]);
}

/** How often an open homepage asks whether a post has been accepted or the sim's day moved. */
const SIM_ASK_AGAIN_MS = 8000;

/** The posts Proovd has accepted, oldest first as they were handed in. */
const acceptedOf = (posts: readonly CreatorPostView[], campaignId: string): AcceptedPost[] => posts
  .filter(post => post.status === 'passed')
  .map(post => ({
    id: post.submissionId,
    associationId: post.associationId,
    handle: post.publicHandle?.trim() || null,
    channel: post.channel,
    url: post.postUrl,
    still: post.still ?? null,
    // Where Proovd slid the still to, left or right, so a frame that crops it keeps the person in it; none is the centre.
    stillX: post.stillX ?? null,
    // How its affiliate and Admin framed its picture (2026-12-01).
    stillCrop: post.stillCrop ?? null,
    stillCropTile: post.stillCropTile ?? null,
    // A blog post is opened and read where it is: its words come from the post's own route.
    article: post.article ? { ...post.article, from: postArticlePath(campaignId, post.submissionId) } : null,
    // What the affiliate wrote about it, for a club's or a community's post (2026-11-30).
    caption: post.caption ?? null,
    description: post.description ?? null,
    at: post.submittedAt,
    // A post on X as X handed it over (2026-12-02).
    xPost: post.xPost ?? null,
    // A podcast episode as Spotify and Apple say it (2026-12-02).
    episode: post.episode ?? null,
    // The video from its page a community's post is shown by (2026-12-02).
    chosenVideo: post.chosenVideo ?? null,
  }));
/**
 * What an open page compares to tell whether its posts have changed: which they are, which have their still or
 * their writing, and where each still has been slid to. So a picture Proovd moves shows without a reload.
 */
const postsMark = (posts: readonly AcceptedPost[]): string => posts.map(post => `${post.id}:${post.still ?? ''}:${post.stillX ?? ''}:${JSON.stringify(post.stillCrop ?? null)}:${JSON.stringify(post.stillCropTile ?? null)}:${post.article?.title ?? ''}:${post.caption ?? ''}:${post.description ?? ''}:${post.xPost ? 'x' : ''}:${post.episode ? 'e' : ''}:${post.chosenVideo?.url ?? ''}`).join();

/** Each affiliate's picture by their match, for the notifications that are about them. */
const facesOf = (matches: readonly FounderMatch[]): Record<string, string> =>
  Object.fromEntries(matches.filter(match => match.photo).map(match => [match.associationId, match.photo!]));

function FounderHomeLoader({ campaignId }: { campaignId: string }) {
  const navigate = useNavigate();
  const sample = campaignId === 'reference';
  const [company, setCompany] = useState<string | null>(sample ? 'Data link' : null);
  const [avatar, setAvatar] = useState<string | null>(null);
  // Their first name: whose part of the money is theirs, where the sample says its own founder's.
  const [firstName, setFirstName] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<readonly WaitingGroup[] | null>(null);
  // Who is at work, as read with the page: what an open page goes back to saying when no accepted post is left.
  const atWork = useRef<readonly WaitingGroup[]>([]);
  // The day the campaign's sim is on: Proovd starts it at 1 by accepting a post, and Admin moves it (2026-11-19).
  const [simDay, setSimDay] = useState<number | null>(null);
  // Their affiliates still at work, in their order, and the posts Proovd has accepted: the only creators and posts
  // their own homepage shows (`realKit`).
  const [affiliates, setAffiliates] = useState<readonly HomeAffiliate[]>([]);
  const [accepted, setAccepted] = useState<readonly AcceptedPost[]>([]);
  // Whether the campaign is live: its page is then at its public address, for anybody.
  const [live, setLive] = useState(false);
  const [faces, setFaces] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(sample);
  // The bell and the settings behind their picture (2026-11-19): a Founder's own from Proovd, the sample campaign's
  // made up and kept for the visit.
  const onSignOut = useSignOut();
  const own = useFounderAccount(campaignId, { enabled: !sample, faces, onAvatar: useCallback((source: string | null) => setAvatar(source ?? '/assets/avatar.webp'), []), onSignOut });
  const example = useSampleAccount(campaignId, { enabled: sample, onAvatar: setAvatar, onSignOut });
  // Their own backers, as the campaign page's checkout took them (2026-11-29): Backers Feedback's, in place of its example.
  const backers = useCampaignBackers(campaignId, !sample);

  useEffect(() => {
    if (sample) return;
    let cancelled = false;
    void Promise.all([
      fetchWorkspace(campaignId).then(({ workspace }) => workspace.businessName?.trim() || null, () => null),
      // Their own picture beside their shop's name, never the sample's (2026-11-17).
      fetchFounderDetails(campaignId).then(({ details }) => ({ picture: avatarSource(details.avatar), firstName: details.name?.trim().split(/\s+/)[0] || null }), () => ({ picture: null, firstName: null })),
      // Nothing to count until Proovd has approved an affiliate's first post (owner, 2026-11-19; a post handed in is
      // still Proovd's to check). Until then the pages that count things say who is at work, and what opens them.
      fetchCreatorPosts(campaignId).then(({ posts, simDay: day }) => ({ passed: acceptedOf(posts, campaignId), day: day ?? null }), () => null),
      fetchMatches(campaignId).then(({ matches }) => matches, () => [] as FounderMatch[]),
      listCampaigns().then(({ campaigns }) => campaigns.find(campaign => campaign.campaignId === campaignId)?.status === 'live', () => false),
    ]).then(([name, founder, posts, matches, isLive]) => {
      if (cancelled) return;
      setCompany(name);
      setLive(isLive);
      setAvatar(founder.picture ?? '/assets/avatar.webp');
      setFirstName(founder.firstName);
      const groups = waitingGroups(matches);
      atWork.current = groups;
      setWaiting(posts?.passed.length === 0 ? groups : null);
      setSimDay(posts?.day ?? null);
      setAccepted(posts?.passed ?? []);
      // Not a passed one: nobody the Founder or the affiliate said no to is one of theirs (2026-11-29).
      const postsOf = (id: string) => (posts?.passed ?? []).filter(post => post.associationId === id).length;
      setAffiliates(byPerformance(matches.filter(match => match.state !== 'ended' && match.state !== 'passed'), postsOf).map(match => ({
        id: match.associationId, handle: match.handle?.trim() || null, photo: match.photo || null, platform: match.platform, percent: match.percent,
        bonus: match.bonus ?? null, requests: match.requests ?? [], history: match.history ?? [],
      })));
      setFaces(facesOf(matches));
    }).finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [campaignId, sample]);

  // Admin accepts posts and moves the sim's day while this page may be open, so it asks again every few seconds
  // while it is being looked at: an accepted post ends the waiting, and a moved day shows, without a reload. Admin
  // can also remove a post it had accepted (2026-11-20): with none left there is nothing to count again, so the
  // page says who is at work, as it would on a reload.
  useEffect(() => {
    if (sample || !loaded) return;
    const again = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void fetchCreatorPosts(campaignId).then(({ posts, simDay: day }) => {
        const passed = acceptedOf(posts, campaignId);
        setWaiting(passed.length > 0 ? null : atWork.current);
        setSimDay(day ?? null);
        // A post accepted since joins the page, and a still read since shows; the same again changes nothing (the
        // page is not redrawn).
        setAccepted(current => (postsMark(current) === postsMark(passed) ? current : passed));
      }, () => undefined);
    }, SIM_ASK_AGAIN_MS);
    return () => window.clearInterval(again);
  }, [campaignId, sample, loaded]);

  const kit = useMemo(() => {
    // No picture chosen: their initial, in the header and beside their share of the money.
    const face = avatar ?? (sample ? null : initialPicture(firstName ?? company));
    const pictured = face ? { ...FOUNDER_KIT, avatar: face, money: { ...FOUNDER_KIT.money, founderFace: face } } : FOUNDER_KIT;
    // The Founder's part of the money is said to be theirs, by their own name or their company's: on a real
    // campaign's homepage the sample founder's name is nobody's (their preview says it the same way, `previewKit`).
    const whose = sample ? null : firstName ?? company;
    const theirs = whose ? { ...pictured, money: { ...pictured.money, shares: pictured.money.shares.map(share => (share.id === 'founder' ? { ...share, label: whose } : share)) } } : pictured;
    // Their own creators and accepted posts, and nobody else's. On a day of the sim every figure is that day's
    // (home-kit, founder-home-data); with no sim they are the sample's as drawn.
    const real = sample ? theirs : realKit(theirs, affiliates, accepted, campaignId);
    // Live, its page is at the address any backer opens, and the link under the shop's name opens that.
    const addressed = live ? { ...real, publicPage: `/campaign/${encodeURIComponent(campaignId)}` } : real;
    const backed = backers ? { ...addressed, feedback: realFeedbackKit(backers, campaignId, company) } : addressed;
    return simDay === null ? backed : kitOnDay(backed, simDay);
  }, [avatar, firstName, company, simDay, affiliates, accepted, sample, live, campaignId, backers]);
  if (!loaded) return <SurfaceLoading subject="your homepage" reference="Your campaign" />;
  return <HomeKitProvider value={kit}>
    <HomeAccountProvider value={sample ? example : own}>
      {/* A new day is a new page: its screens come in again on that day's figures, on the section they were left on. */}
      <FounderHomePages key={simDay ?? 'drawn'} campaignId={campaignId} shopName={company ? `${company}’s Shop` : 'Your Shop'} waiting={waiting} />
    </HomeAccountProvider>
    {/* The demo: offered once; skipped, it stays as a small tab that can be removed; watched, it is gone. */}
    <TourOffer plan={FOUNDER_DEMO} who={campaignId} onStart={() => void navigate(founderPracticePath(campaignId))} />
  </HomeKitProvider>;
}

/** Clears a demo's own copy of the Founder's campaign page and anything edited on it (FounderHomeShop, DEMO_PAGE_SCOPE). */
function forgetDemoPage() {
  const prefix = `proovd:campaign-reference:${DEMO_PAGE_SCOPE}:`;
  for (const storage of [() => window.sessionStorage, () => window.localStorage]) {
    try {
      const kept = storage();
      Object.keys(kept).filter(key => key.startsWith(prefix)).forEach(key => kept.removeItem(key));
    } catch { /* storage switched off: nothing was kept */ }
  }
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
  /** Their affiliates still at work, as the homepage itself counts them (`waitingGroups`); `platform` is where each posts. */
  creators: readonly { handle: string | null; photo: string | null; platform?: string | null }[];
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
      fetchMatches(campaignId).then(({ matches }) => matches.filter(match => match.state !== 'ended').map(match => ({ handle: match.handle?.trim() || null, photo: match.photo || null, platform: match.platform })), () => []),
      fetchBuild(campaignId).then(({ faqs }) => faqs.map(faq => ({ question: faq.question, answer: faq.answer })), () => []),
    ]).then(([company, founder, creators, faqs]) => settle({ company, ...founder, creators, faqs }), () => settle(NOBODY));
    return () => {
      settled = true;
      window.clearTimeout(timer);
    };
  }, [campaignId, sample, wanted]);
  return cast;
}

/**
 * What an affiliate is called by where they post, in the invitation's own words (creator-invite/invite.ts,
 * INVITE_PLATFORMS); what a post's foot calls the place; and which of Creator Management's four marks is its.
 */
/**
 * …and, for a real campaign's own homepage: which of Reach's channels that is (`group`, one of HOME_CHANNELS'
 * ids), what a post made there is called after its maker's name (`post`), and whether it is a video.
 */
interface Role { word: string; where: string; mark: CreatorPlatform | null; channels: readonly string[]; group: string; post: string; video: boolean }
const ROLES: readonly Role[] = [
  { word: 'Youtuber', where: 'YouTube', mark: 'youtube', channels: ['youtube'], group: 'social', post: 'Video', video: true },
  { word: 'TikToker', where: 'TikTok', mark: 'tiktok', channels: ['tiktok'], group: 'social', post: 'Tiktok', video: true },
  { word: 'X creator', where: 'X', mark: null, channels: ['x'], group: 'social', post: 'Post', video: false },
  { word: 'Instagrammer', where: 'Instagram', mark: null, channels: ['instagram'], group: 'social', post: 'Post', video: true },
  { word: 'Writer', where: 'Newsletter', mark: 'blog', channels: ['newsletter', 'newsletter_blog_operator'], group: 'blogs', post: 'Newsletter', video: false },
  { word: 'Podcaster', where: 'Podcast', mark: 'podcast', channels: ['podcast', 'podcast_host'], group: 'podcasts', post: 'Episode', video: false },
  { word: 'Community host', where: 'Community', mark: null, channels: ['community', 'community_owner'], group: 'communities', post: 'Message', video: false },
  { word: 'Course creator', where: 'Course', mark: null, channels: ['course', 'course_instructor'], group: 'courses', post: 'Course', video: false },
  { word: 'Student creator', where: 'Student Club', mark: null, channels: ['student', 'student_affiliate'], group: 'promoters', post: 'Post', video: false },
  { word: 'Niche marketer', where: 'Social', mark: null, channels: ['niche_marketer'], group: 'social', post: 'Post', video: false },
];
/** Somewhere Proovd has no word for. */
const ANY_ROLE: Role = { word: 'Creator', where: 'Social', mark: null, channels: [], group: 'social', post: 'Post', video: false };
const roleOf = (platform: string | null | undefined): Role => ROLES.find(entry => entry.channels.includes(platform ?? '')) ?? ANY_ROLE;

/**
 * The Founder's own affiliates as their preview shows them, in their order: by handle and their own profile
 * picture (the user, 2026-11-19: "the affiliates own profile pic"), with where they post. No more of them than
 * the sample's longest list has places for.
 */
export function ownCreators(cast: PreviewCast, limit: number = LEADERBOARD.length): OwnCreator[] {
  return cast.creators.slice(0, limit).map((creator, index) => {
    const role = roleOf(creator.platform);
    return { handle: creator.handle ?? `Creator ${index + 1}`, image: creator.photo ?? NO_PHOTO, role: role.word, where: role.where, mark: role.mark, channel: role.group };
  });
}

/** One of a campaign's affiliates still at work, as its own homepage needs them. */
export interface HomeAffiliate {
  id: string; handle: string | null; photo: string | null; platform: string | null; percent: number; bonus?: number | null;
  requests?: readonly CreatorRequestView[]; history?: readonly MatchHistoryItem[];
}

/**
 * The Founder's affiliates best performing first (2026-11-29, the owner: "arranged by highest performing affiliate
 * to lowest"): what they have sold through their own link, then how many sales, then clicks. Before anybody has
 * sold, the ones at work come first (the owner: one who had not even accepted was ranked over one with posts up):
 * partners before those still to answer, and of those, the most posts Proovd has accepted. A tie keeps the order
 * Admin set them in. Each takes the place on the homepage their rank gives them.
 */
export function byPerformance<T extends Pick<FounderMatch, 'performance'> & Partial<Pick<FounderMatch, 'associationId' | 'state'>>>(
  matches: readonly T[],
  postsOf: (associationId: string) => number = () => 0,
): T[] {
  const score = (match: T) => match.performance ?? { salesCents: 0, orders: 0, clicks: 0 };
  const partnered = (match: T) => (match.state === undefined || match.state === 'matched' ? 1 : 0);
  const posts = (match: T) => (match.associationId ? postsOf(match.associationId) : 0);
  return matches
    .map((match, index) => ({ match, index }))
    .sort((a, b) => score(b.match).salesCents - score(a.match).salesCents
      || score(b.match).orders - score(a.match).orders
      || score(b.match).clicks - score(a.match).clicks
      || partnered(b.match) - partnered(a.match)
      || posts(b.match) - posts(a.match)
      || a.index - b.index)
    .map(entry => entry.match);
}
/** One of a campaign's posts that Proovd has accepted. */
export interface AcceptedPost { id: string; associationId: string; handle: string | null; channel: string | null; url: string; still: string | null; stillX?: number | null; stillCrop?: ThumbnailCrop | null; stillCropTile?: ThumbnailCrop | null; article?: RealArticle | null; caption?: string | null; description?: string | null; at?: string | null; xPost?: XPostView | null; episode?: EpisodeView | null; chosenVideo?: ChosenVideoView | null }

/**
 * One post as a homepage draws it (`RealPost`), from what Proovd holds of it and of who made it: by the channel it
 * went out on, or where its maker mostly posts when they did not say. Its card follows from that (`formatOf`), so the
 * Admin's look at a post before it is accepted (`FounderHomePreview`) is drawn by this same rule.
 */
export function realPostOf(post: AcceptedPost, maker: { place: number | null; handle: string | null; platform: string | null; photo?: string | null }): RealPost {
  // Where the post itself went out, which need not be where its maker mostly posts.
  const role = roleOf(post.channel && post.channel !== 'other' ? post.channel : maker.platform);
  const type = directPostType(post.url);
  const image = type?.startsWith('image/') ? (postUploadRef(post.url) ? post.url : '/api/post-preview/image?url=' + encodeURIComponent(post.url)) : null;
  return {
    id: post.id,
    place: maker.place,
    handle: maker.handle ?? post.handle ?? 'A creator',
    still: post.still ?? image,
    stillX: post.stillX ?? null,
    stillCrop: post.stillCrop ?? null,
    stillCropTile: post.stillCropTile ?? null,
    article: post.article ?? null,
    where: role.where,
    kind: role.post,
    video: type ? type.startsWith('video/') : role.video,
    mark: role.mark,
    channel: role.group,
    url: post.url,
    caption: post.caption ?? null,
    description: post.description ?? null,
    at: post.at ?? null,
    xPost: post.xPost ?? null,
    episode: post.episode ?? null,
    chosenVideo: post.chosenVideo ?? null,
    photo: maker.photo ?? null,
  };
}

/**
 * A real campaign's own homepage: only who and what is real (2026-11-20, the owner: "In the actual dashboard sim
 * you should only have creators and posts that are real"). Its creators are the Founder's own affiliates and
 * nobody else, its posts the ones Proovd has accepted, its channels the ones those are on; none of the sample's
 * creators or posts fills the rest of a list, as they do in a demo. The figures are the sim's: each creator has
 * their place's, as their own homepage shows them (creator-invite, `simRunning`). Nothing else of the kit changes.
 *
 * A campaign with no affiliate left at work has nobody to show, and keeps the sample as it is.
 */
export function realKit(kit: HomeKit, creators: readonly HomeAffiliate[], accepted: readonly AcceptedPost[], campaignId?: string): HomeKit {
  if (creators.length === 0) return kit;
  const own = ownCreators({ ...NOBODY, creators }, creators.length).map((creator, place) => ({
    ...creator,
    cut: creators[place]!.percent,
    posts: accepted.filter(post => post.associationId === creators[place]!.id).length,
  }));
  const listed: HomeListSource[] = own.map((theirs, place) => ({
    id: HOME_CREATORS[place]?.id ?? `creator-${place + 1}`,
    color: HOME_CREATORS[place]?.color ?? SOURCE_COLORS[place % SOURCE_COLORS.length]!,
    name: theirs.handle,
    image: theirs.image,
    share: placeShare(place),
  }));
  const posts: RealPost[] = accepted.map(post => {
    const place = creators.findIndex(creator => creator.id === post.associationId);
    return realPostOf(post, { place: place < 0 ? null : place, handle: own[place]?.handle ?? null, platform: creators[place]?.platform ?? null, photo: creators[place]?.photo ?? null });
  });
  const faces = [...new Set(creators.map(creator => creator.photo).filter((photo): photo is string => !!photo))].slice(0, 3);
  // A gifted bonus is Proovd's to keep (2026-11-29), so the affiliate's own Money made counts it: each creator on
  // this homepage is the affiliate in their place, and their leaderboard id is that place's.
  const placeIds = leaderboardWith(own, undefined, true).map(creator => creator.id);
  const gifting: HomeKit['gifting'] = campaignId ? {
    saved: Object.fromEntries(creators.flatMap((creator, place) => (creator.bonus && placeIds[place] ? [[placeIds[place]!, creator.bonus]] : []))),
    save: async (creatorId, percent) => {
      const who = creators[placeIds.indexOf(creatorId)];
      if (!who) throw new Error('No affiliate in that place.');
      await giftMatchBonus(campaignId, who.id, percent);
    },
  } : undefined;
  // What each affiliate asked and what has happened between them, by their place's id, and the Founder's answer.
  const at = (place: number) => placeIds[place];
  const talk: HomeKit['talk'] = campaignId ? {
    requests: Object.fromEntries(creators.flatMap((creator, place) => (at(place) ? [[at(place)!, creator.requests ?? []]] : []))),
    history: Object.fromEntries(creators.flatMap((creator, place) => (at(place) ? [[at(place)!, creator.history ?? []]] : []))),
    answer: async (creatorId, requestId, answer, reply) => {
      const who = creators[placeIds.indexOf(creatorId)];
      if (!who) throw new Error('No affiliate in that place.');
      return (await answerCreatorRequest(campaignId, who.id, requestId, answer, reply)).request;
    },
  } : undefined;
  return {
    ...kit,
    own,
    ...(gifting && { gifting }),
    ...(talk && { talk }),
    real: { posts },
    reach: { ...kit.reach, creators: listed },
    money: { ...kit.money, creatorFaces: faces.length > 0 ? faces : [NO_PHOTO] },
  };
}

/**
 * The sample homepage as this Founder's own: their picture, their name on the money, and their affiliates
 * wherever it shows creators (2026-11-19, the user: "during the demo you should use affiliates that the user
 * has"). Theirs take the first places and the sample's keep the rest, so every list stays as full as it is
 * drawn (their choice: "Theirs first, then samples"). A Founder with nobody yet sees the sample as it stands.
 */
export function previewKit(cast: PreviewCast): HomeKit {
  const own = ownCreators(cast);
  const listed = own.length > 0
    ? HOME_CREATORS.map((sample, place) => {
      const theirs = own[place];
      return theirs ? { ...sample, name: theirs.handle, image: theirs.image } : sample;
    })
    : null;
  const faces = [...new Set(cast.creators.map(creator => creator.photo).filter((photo): photo is string => !!photo))];
  const whose = cast.firstName ?? cast.company;
  return {
    ...FOUNDER_KIT,
    avatar: cast.avatar ?? initialPicture(whose),
    ...(own.length > 0 ? { own } : {}),
    // It opens on what a Founder asks first: who is selling.
    reach: { view: 'creators', metric: 'sales', ...(listed ? { creators: listed } : {}) },
    money: {
      ...FOUNDER_KIT.money,
      founderFace: cast.avatar ?? initialPicture(whose),
      // Their affiliates' faces first, and the sample's after them where they have fewer than the three it shows.
      ...(faces.length > 0 ? { creatorFaces: [...new Set([...faces, ...FOUNDER_KIT.money.creatorFaces])].slice(0, 3) } : {}),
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
 * What the intro's recap shows (2026-11-19): the sample's day, and who did best in it. That one is always the
 * sample's own best seller, by the sample's handle and picture, for every Founder (the user, 2026-11-20: "make
 * sure this affiliate is a sample affiliate not a real one"). It first showed the Founder's own first affiliate
 * with their real picture, which put made-up views, clicks and money beside a real person's name and face.
 */
export function recapOf(): PreviewRecap {
  const sample = LEADERBOARD[0]!;
  const who = { handle: sample.handle, role: sample.role, photo: sample.image };
  return { day: PREVIEW_RECAP.day, clicks: PREVIEW_RECAP.clicks, revenue: PREVIEW_RECAP.revenue, views: PREVIEW_RECAP.views, best: { ...who, ...PREVIEW_RECAP.best } };
}

/**
 * `/campaigns/:id/home/practice` — the Founder's preview (2026-11-18; a
 * practice run before that, 2026-11-16).
 *
 * Their own campaign as it could look two weeks in. It opens on an intro that
 * "loads" the demo and says so in their company's name, then recaps what happened "while you were gone"
 * with a sample affiliate as the best performer (FounderPreviewMoment, FounderPreviewRecap); then the homepage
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
  // On a phone the demo first says it is far better on a laptop (2026-11-20), on the dark field the loader then
  // arrives on; a wide window goes straight to the loader.
  const [advise] = useState(onPhone);
  const [advised, setAdvised] = useState(!advise);
  // Their own affiliates, picture and name in the sample's places, and their own campaign page in Manage Shop.
  const kit = useMemo(() => (cast ? { ...previewKit(cast), ...(campaignId !== PRACTICE_CAMPAIGN ? { pageOf: campaignId } : {}) } : FOUNDER_KIT), [cast, campaignId]);
  // The first hint rings the list's first two: it calls them theirs only when both are (one of their own beside
  // one of the sample's is not "your creators").
  const plan = useMemo(() => founderPreview({ own: (kit.own?.length ?? 0) >= 2, ...(kit.feedback?.note ? { feedbackNote: kit.feedback.note } : {}) }), [kit]);
  const recap = useMemo(() => recapOf(), []);
  // The designed homepage is the pitch build's; anywhere else the Founder has the working dashboard.
  if (!PITCH_DEMO) return <Navigate to={founderDashboardPath(campaignId)} replace />;
  if (!advised) return <LaptopAdvice campaignId={campaignId} about="demo" onContinue={() => setAdvised(true)} />;
  if (!cast) return advise ? <div className="fp-under" /> : null;
  if (!opened) {
    return <PreviewMoment
      label="Your campaign, two weeks from now"
      sentence={introOf(cast)}
      recap={recap}
      fromNight={advise}
      onGone={() => {
        // Before the homepage mounts and starts saying what is on its screen.
        clearKept(`proovd:founder-home:${PRACTICE_CAMPAIGN}:`);
        // …and what an earlier run tried on their own campaign page, which a demo keeps under a name of its own.
        forgetDemoPage();
        beginPractice(plan);
        setOpened(true);
      }}
    />;
  }
  // The preview's bar arrives first, with a moment to itself before the page comes in behind it.
  return <PreviewHome kit={kit} cast={cast}>
    <TourLayer plan={plan} who={campaignId} onLeave={() => void navigate(founderDashboardPath(campaignId), { replace: true })} />
  </PreviewHome>;
}

/**
 * The preview's homepage, once its intro has gone: the sample campaign with the Founder's own in it, and the
 * sample's notifications and settings (2026-11-19) said of their own creators. Mounted only then, so what an
 * earlier run kept has already been cleared by the time it is read.
 */
function PreviewHome({ kit, cast, children }: { kit: HomeKit; cast: PreviewCast; children: React.ReactNode }) {
  const [picture, setPicture] = useState<string | null>(null);
  const account = useSampleAccount(PRACTICE_CAMPAIGN, {
    enabled: true,
    cast: { creators: kit.reach?.creators, firstName: cast.firstName },
    onAvatar: setPicture,
    onSignOut: useSignOut(),
  });
  // A picture changed in the demo's settings shows for the rest of the demo, and goes no further.
  const shown = useMemo(() => (picture ? { ...kit, avatar: picture, money: { ...kit.money, founderFace: picture } } : kit), [kit, picture]);
  return <HomeKitProvider value={shown}>
    <HomeAccountProvider value={account}>
      <FounderHomePages campaignId={PRACTICE_CAMPAIGN} shopName={cast.company ? `${cast.company}’s Shop` : 'Your Shop'} enterAfter={BAR_HEAD_START_S} holdChart />
    </HomeAccountProvider>
    {children}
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
export function FounderHomePages({ campaignId, shopName, waiting = null, enterAfter = 0, holdChart = false }: {
  campaignId: string; shopName: string;
  waiting?: readonly WaitingGroup[] | null;
  /** Seconds Reach's first paint waits while something else arrives first; only the first time it opens. */
  enterAfter?: number;
  /** The demo's first paint: the creators first, the chart only once one is picked (FounderHomeScreen). */
  holdChart?: boolean;
}) {
  const [page, setPage] = useState<HomePage>(() => rememberedPage(campaignId));
  const firstEnterAfter = useRef(enterAfter);
  const firstHoldChart = useRef(holdChart);
  useEffect(() => { firstEnterAfter.current = 0; firstHoldChart.current = false; }, []);
  // Where Payouts' Back returns to: the page before it, or Reach after a reload straight onto it.
  const before = useRef<HomePage>('reach');
  // Real backers are something to show on Backers Feedback, whether or not a post has been accepted yet (2026-11-29).
  const real = useHomeKit().feedback?.real;
  const backed = (real?.rows.length ?? 0) > 0;
  // Nobody yet on a real campaign (2026-11-29, the owner: "when this is zero I want it to show the graphic of your
  // backers are x"): the page says so as the others do before there is anything to count, not as an empty table.
  const noBackers = !!real && real.state !== 'failed' && real.rows.length === 0;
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
  // A notification opens the page it is about, the same way the menu opens one. Bonuses gifted on Reach are kept
  // above the pages, so Money Raised and Payouts count them (home-kit, `HomeGiftsProvider`).
  return <HomeGiftsProvider homeId={campaignId}><HomePageNav.Provider value={pick}>{screen()}</HomePageNav.Provider></HomeGiftsProvider>;

  function screen() {
    if (page === 'shop') return <FounderShopScreen campaignId={campaignId} onPage={pick} />;
    if (page === 'payouts') return <FounderPayoutsScreen campaignId={campaignId} shopName={shopName} onPage={pick} onBack={() => pick(before.current === 'payouts' ? 'reach' : before.current)} />;
    // Keyed by page, so each one's sentence arrives afresh.
    if (page === 'feedback' && noBackers) return <FounderWaitingScreen key={page} campaignId={campaignId} shopName={shopName} page={page} groups={waiting ?? []} onPage={pick} askAgain={real.refresh} />;
    if (waiting && !(page === 'feedback' && backed)) return <FounderWaitingScreen key={page} campaignId={campaignId} shopName={shopName} page={page} groups={waiting} onPage={pick} />;
    if (page === 'money') return <FounderMoneyScreen campaignId={campaignId} shopName={shopName} onPage={pick} />;
    if (page === 'feedback') return <FounderFeedbackScreen campaignId={campaignId} shopName={shopName} onPage={pick} />;
    return <FounderHomeScreen campaignId={campaignId} shopName={shopName} onPage={pick} enterAfter={firstEnterAfter.current} holdChart={firstHoldChart.current} />;
  }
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
  // Before anybody has reserved (2026-11-29): what the backers are doing, as Reach says what the creators are.
  feedback: {
    lead: 'Your backers are',
    line: 'once someone reserves on your campaign page, they’ll show here with what they told you',
    groups: [
      { word: 'On their way', tone: 'sky', photos: [sticker('mail'), sticker('match-cupid')] },
      { word: 'Finding you', tone: 'mint', photos: [sticker('pie-cursor'), sticker('mail')] },
    ],
  },
};

/** A page before there is anything to count on it: Reach says who is at work; the others, what opens them. */
function FounderWaitingScreen({ campaignId, shopName, page, groups, onPage, askAgain }: {
  campaignId: string; shopName: string; page: HomePage; groups: readonly WaitingGroup[]; onPage: (page: HomePage) => void;
  /** Asks again every so often while it is open, so the first backer shows without a reload (Backers Feedback). */
  askAgain?: () => void;
}) {
  const own = page === 'money' || page === 'feedback' ? WAITING_PAGES[page] : null;
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!askAgain) return;
    const again = window.setInterval(() => { if (document.visibilityState === 'visible') askAgain(); }, BACKERS_ASK_AGAIN_MS);
    return () => window.clearInterval(again);
  }, [askAgain]);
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
const DIMMED_BAR_OPACITY = 0.35;
const BAR_GAP_GRACE_MS = 140;
/** How far from the end of the posts list its bottom fade starts to clear. */
const LIST_FADE_CLEAR_PX = 48;
type PostsView = 'posts' | 'creators' | 'channel';
// Spaced evenly down the menu, the same room above the first as below the last (2026-12-01, the owner: Active posts
// "isn't centered"; it sat closer to the top than Channel did to the bottom).
const POSTS_VIEW_ROWS: readonly FilterRow<PostsView>[] = [
  // Its words are longer than the other two, so they start further left and stay centred as theirs are (2026-12-01).
  { value: 'posts', label: 'Active posts', baseline: 118.1, text: 226.5, check: 164.3 },
  { value: 'creators', label: 'Creators', baseline: 314.3 },
  { value: 'channel', label: 'Channel', baseline: 512.8 },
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

/**
 * One post in Active posts. The card selects it for the chart. Once it is selected, the label under its content opens
 * the post, big, on the page (2026-12-01). It used to be part of the card, so pressing its arrow only unselected the
 * card; the owner found the arrow too small and the whole thing glitchy. The label is a button of its own now, the
 * whole of it, with a larger arrow.
 */
function PostTile({ id, color, shape, look = '', label, view, pressed, onToggle, onOpen, children }: {
  id: string;
  color: string;
  shape: 'tall' | 'full' | 'wide';
  /** The card's own look: `home-post--discord`, `home-post--written`… */
  look?: string;
  label: string;
  /** What the label says once the card is selected: "View @Alans’s Tiktok". */
  view: React.ReactNode;
  pressed: boolean;
  onToggle: () => void;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  return <div className={`home-post-slot home-post-slot--${shape}`} style={{ '--post': color, '--post-ink': inkOn(color) } as React.CSSProperties} onPointerEnter={hoverPost} onPointerLeave={unhoverPost}>
    <button type="button" className={`home-post home-post--${shape}${look ? ` ${look}` : ''}`} aria-label={label} aria-pressed={pressed} data-post={id} onClick={onToggle}>
      <span className="home-post__inner">{children}</span>
    </button>
    <button type="button" className="home-post__view" hidden={!pressed} aria-label={`Open ${label}`} onClick={onOpen}>
      <span className="home-post__view-text">{view}</span>
      <OpenIcon />
    </button>
  </div>;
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
  onLeavePart: (slot: number, event?: { pointerType?: string }) => void;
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
          onPointerLeave={event => onLeavePart(slot, event)}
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

function ChannelList({ channels, selected, onToggle, onScroll }: ListProps & { channels: readonly HomeChannel[] }) {
  return <div className="home__list home__list--channels" onScroll={onScroll}>
    {channels.map(channel => <button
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

export function FounderHomeScreen({ campaignId, shopName, onPage, enterAfter = 0, holdChart = false }: {
  campaignId: string;
  shopName: string;
  /** Switches to another of the side menu's pages. */
  onPage?: (page: HomePage) => void;
  /** Seconds the first paint waits, everything still hidden, while something else arrives first (the demo's bar). */
  enterAfter?: number;
  /**
   * The demo (2026-12-01, the owner: "show the affiliates tab first only until the user selects the first affiliate
   * then show the chart"): the first paint brings in the header and the creators, and holds the chart and everything
   * round it back until a creator is picked (or the list is switched), so the first thing asked is the only thing there.
   */
  holdChart?: boolean;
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
  // …and the posts that are one person's are their affiliates', by name (founder-home-data, `postOwner`).
  const own = useOwnCreators();
  // A real campaign's own homepage lists only what is real (home-kit, `real`): its accepted posts, its own creators
  // (the list above is already only theirs), and the channels those are on. Between them each list is then all
  // there is, so its slices make up the whole of every bar.
  const realPosts = useRealPosts();
  const realSources = useMemo(() => {
    if (!realPosts) return null;
    const posts: HomeListSource[] = realPosts.map((post, place) => ({ id: post.id, color: SOURCE_COLORS[place % SOURCE_COLORS.length]!, name: `${post.handle}’s ${post.kind}`, image: post.still ?? '', share: placeShare(place) }));
    // A channel counts for as much as is on it: its creators, and the posts that went out there.
    const on = (id: string) => own.filter(creator => creator.channel === id).length + realPosts.filter(post => post.channel === id).length;
    const channels: HomeChannel[] = HOME_CHANNELS.filter(channel => on(channel.id) > 0).map(channel => ({ ...channel, share: on(channel.id) }));
    return { posts, creators, channel: channels };
  }, [realPosts, own, creators]);
  const sources: Record<PostsView, readonly HomeSource[]> = realSources ?? VIEW_SOURCES;
  const channels = realSources?.channel ?? HOME_CHANNELS;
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
  // The chart and its slices are for the day the campaign's sim is on, where it has one (founder-home-data, "The sim").
  const day = useHomeDay();
  const series = useMemo(() => seriesFor(metric, range, day), [metric, range, day]);
  const parts = useMemo(() => {
    if (realSources) return wholePartsFor(realSources[postsView], metric, range, selected, day);
    const drawn = VIEW_PARTS[postsView](metric, range, selected, day);
    // A creator's slice is named as the list names them: the Founder's own, in their preview. So is a post's.
    if (postsView === 'creators') return drawn.map(part => ({ ...part, name: creators.find(creator => creator.id === part.id)?.name ?? part.name }));
    if (postsView === 'posts' && own.length > 0) return drawn.map(part => ({ ...part, name: postName(own, part.id as HomePostId) }));
    return drawn;
  }, [postsView, metric, range, selected, creators, own, day, realSources]);
  // What a practice run waits on: the chart's metric and time range, how the list is split, and whether a creator or a post is picked.
  useEffect(() => tourNote('metric', metric), [metric]);
  useEffect(() => tourNote('range', range), [range]);
  useEffect(() => tourNote('view', postsView), [postsView]);
  useEffect(() => tourNote('picked', postsView === 'creators' && selected.size > 0), [postsView, selected]);
  useEffect(() => tourNote('creatorsPicked', postsView === 'creators' ? selected.size : 0), [postsView, selected]);
  useEffect(() => {
    if (!releaseChart.current || (postsView === 'creators' && selected.size === 0)) return;
    releaseChart.current();
    releaseChart.current = null;
  }, [postsView, selected]);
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
  /** The held chart's way in (`holdChart`): once, when the first creator is picked or the list is switched. */
  const releaseChart = useRef<(() => void) | null>(null);
  const previousTab = useRef({ id: activeTab.id, left: activeTab.left });
  const travel = useRef(0);

  useLayoutEffect(() => {
    if (!root.current) return;
    drawn.current = series;
    // A row restored with another tab first has the dark tab start under that one.
    placeActiveTab(root.current, activeTab);
    const entrance = buildEntrance(root.current, series, shownTotal.current, false, enterAfter, holdChart);
    releaseChart.current = entrance.release;
    return entrance.kill;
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
  // A finger does not hover: it "leaves" a bar the moment it lifts. So on a touch screen the tooltip comes with the
  // tap and stays up, until a tap anywhere else puts it away (2026-11-20).
  const leaveBar = (event?: { pointerType?: string }) => {
    if (event?.pointerType === 'touch') return;
    window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => { if (root.current) hideBarTip(root.current); }, BAR_GAP_GRACE_MS);
  };
  useEffect(() => {
    const putAway = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || (event.target as Element | null)?.closest?.('.home-bar')) return;
      if (root.current) hideBarTip(root.current);
    };
    document.addEventListener('pointerdown', putAway);
    return () => document.removeEventListener('pointerdown', putAway);
  }, []);
  const enterPart = (slot: number, id: string) => {
    window.clearTimeout(tipTimer.current);
    if (root.current && drawn.current) showBarTip(root.current, slot, drawn.current, parts.find(part => part.id === id));
  };
  const leavePart = (slot: number, event?: { pointerType?: string }) => {
    if (event?.pointerType === 'touch') return;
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
  // Whose a person's post is, on its card: one of the Founder's own in their preview, by handle (a long one cut
  // short behind the design's own fade, as it cuts @Markovitch), or the sample's.
  const whose = (post: HomePostId, sample: React.ReactNode, room: number): React.ReactNode => {
    const who = postOwner(own, post);
    if (!who) return sample;
    return who.handle.length > room ? <span className="home-post__view-fade">{who.handle.slice(0, room)}</span> : who.handle;
  };
  // A post in Active posts selects for the chart; its label, once selected, opens it big (the post viewer).
  const [staged, setStaged] = useState<StageItem | null>(null);
  const sampleTile = (id: HomePostId) => ({ id, color: HOME_POSTS[id].color, pressed: selected.has(id), onToggle: () => toggleSelected(id), onOpen: () => openSample(id) });
  const owner = (id: HomePostId, sample: string) => postOwner(own, id)?.handle ?? sample;
  const SAMPLE_NAMES: Record<HomePostId, () => string> = {
    wallet: () => `${owner('wallet', '@Alans')}’s TikTok`,
    consulting: () => `${owner('consulting', '@Markovitch')}’s TikTok`,
    discord: () => `${owner('discord', '@Theanine')}’s Discord message`,
    club: () => 'NYU Finance Club’s first meeting',
    blog: () => 'The blog feature',
    course: () => `${SAMPLE_WRITTEN.course.from}’s course`,
    thread: () => `${owner('thread', '@Ksenia')}’s thread`,
    article: () => SAMPLE_WRITTEN.article.title,
    podcast: () => SAMPLE_EPISODE.title,
  };
  const openSample = (id: HomePostId) => {
    const name = SAMPLE_NAMES[id]();
    if (id === 'thread') {
      // An X post opens as X draws one (2026-12-02), as a real one does.
      setStaged({ name, frame: 'card', face: <XFace x={SAMPLE_X_THREAD} playing /> });
      return;
    }
    const found = sampleFace(id);
    if (found) setStaged({ name, frame: 'card', face: found.face, look: found.look, ...(id === 'club' ? { by: SAMPLE_CLUB_ABOUT.by, about: { description: SAMPLE_CLUB_ABOUT.description } } : {}) });
  };
  const openReal = (post: RealPost) => setStaged(realStageItem(post));
  // A handle too long for the label under a tile fades out, as the sample's own long one does.
  const fitted = (handle: string, room: number): React.ReactNode => (handle.length > room ? <span className="home-post__view-fade">{handle.slice(0, room)}</span> : handle);

  return <div className="home home--reach" ref={root}>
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
        {postsView === 'channel' && <ChannelList channels={channels} selected={selected} onToggle={toggleSelected} onScroll={onPostsScroll} />}
        {/* A real campaign's accepted posts, each drawn with its own still: the picture its platform shows for it,
            or, while there is none, a plain frame that says where the post is (founder-home-data, `RealPost`). */}
        {postsView === 'posts' && realPosts && realSources && <div className="home__list" onScroll={onPostsScroll}>
          {realPosts.map((post, place) => {
            const name = `${post.handle}’s ${post.kind}`;
            const tile = { id: post.id, color: realSources.posts[place]!.color, label: name, pressed: selected.has(post.id), onToggle: () => toggleSelected(post.id), onOpen: () => openReal(post) };
            // The sample's card for its kind (2026-12-01): a club's picture with its title, a course's or a blog's written
            // card, an episode's CD, a community's message, a video's tall or wide frame (FounderHomeCards).
            const parts = realTileParts(post, formatOf(post));
            return <PostTile key={post.id} {...tile} shape={parts.shape} look={parts.look} view={<>View {fitted(post.handle, parts.room)}’s {post.kind}</>}>{parts.content}</PostTile>;
          })}
        </div>}
        {postsView === 'posts' && !realPosts && <div className="home__list" onScroll={onPostsScroll}>
          <PostTile {...sampleTile('wallet')} shape="tall" label="Wallet video" view={<>View {whose('wallet', '@Alans', 7)}’s Tiktok</>}>
            <img src="/assets/founder-home/post-wallet.webp" alt="" />
            <PlayTriangle />
          </PostTile>
          <PostTile {...sampleTile('consulting')} shape="tall" label="Consulting checklist video" view={<>View {whose('consulting', <span className="home-post__view-fade">@Markov</span>, 7)}’s Tiktok</>}>
            <img src="/assets/founder-home/post-consulting.webp" alt="" />
            <PlayTriangle />
          </PostTile>
          <PostTile {...sampleTile('discord')} shape="full" look="home-post--discord" label="Discord announcement" view={<>View {whose('discord', 'Theanine', 14)}’s Message</>}>
            <span className="home-post__band">
              <img src="/assets/founder-home/discord-avatar.webp" alt="" />
              <DiscordMark />
            </span>
            <span className="home-post__quote">“@all new finance tool just released and ya’ll have an exclusive disc…”</span>
          </PostTile>
          <PostTile {...sampleTile('club')} shape="full" look="home-post--club" label="NYU Finance Club first meeting" view="View NYU Finance Club’s Post">
            <img src="/assets/founder-home/post-club.webp" alt="" />
            <span className="home-post__shade" />
            <span className="home-post__title">The NYU<br />Fincance Club’s<br />1st meeting</span>
          </PostTile>
          <PostTile {...sampleTile('blog')} shape="wide" label="Blog feature" view="View the Blog Feature">
            <img src="/assets/founder-home/post-blog.webp" alt="" />
            <PlayTriangle />
          </PostTile>
          <PostTile {...sampleTile('course')} shape="full" look="home-post--written is-course" label="Intermediate Financial Accounting course" view="View NYIM’s Course">
            <WrittenTile post={SAMPLE_WRITTEN.course} course />
          </PostTile>
          <PostTile {...sampleTile('thread')} shape="full" look="home-post--x" label={`${postOwner(own, 'thread')?.handle ?? 'Ksenia Moskalenko'}’s thread`} view={<>View {whose('thread', '@Ksenia', 14)}’s Thread</>}>
            <XTile x={SAMPLE_X_THREAD} />
          </PostTile>
          <PostTile {...sampleTile('article')} shape="full" look="home-post--written" label="What You Need to Know About the Fed article" view="View the Article">
            <WrittenTile post={SAMPLE_WRITTEN.article} />
          </PostTile>
          <PostTile {...sampleTile('podcast')} shape="full" look="home-post--disc" label="Financial Audit podcast" view="View the Podcast">
            <DiscTile episode={SAMPLE_EPISODE} />
          </PostTile>
        </div>}
        <span key={postsView} className="home__rail" aria-hidden="true"><span className="home__thumb" ref={thumb} /></span>
        {selected.size > 0 && <div className={`home__list-actions home__list-actions--${postsView}`}>
          {postsView === 'creators' && <button type="button" onClick={() => pickDock('leaderboard')}>Creator Leaderboard</button>}
          <button type="button" onClick={clearSelected}>Deselect All</button>
        </div>}
        <PostStage item={staged} onClose={() => setStaged(null)} />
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
          <div className={`home-chart${split}`} role="img" aria-label={`${activeLabel}: ${formatTotal(series.total)} ${series.word}`} style={{ '--n': parts.length, '--units-per-step': BAR_UNITS_PER_STEP } as React.CSSProperties}>
            <div aria-hidden="true">
              {Y_TICK_CENTER.map((center, index) => <span key={center} className="home-chart__y" data-y style={{ '--y': center, '--level': Y_TICK_CENTER.length - index } as React.CSSProperties} />)}
              <span className="home-chart__y home-chart__y--zero">0</span>
              <span className="home-chart__axis" />
              <span className="home-chart__base" />
              {BAR_LEFT.map((left, slot) => <span
                key={left}
                className="home-bar"
                style={{ '--x': left, '--slot': slot } as React.CSSProperties}
                onPointerEnter={() => enterBar(slot)}
                onPointerLeave={leaveBar}
              ><span className="home-bar__fill" /><BarParts slot={slot} series={series} sources={sources[postsView]} parts={parts} onEnterPart={enterPart} onLeavePart={leavePart} /></span>)}
              {X_LABEL_CENTER.map((center, slot) => <span key={center} className="home-chart__x" data-x style={{ '--x': center, '--slot': slot } as React.CSSProperties} />)}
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

/** The first paint, playing now (or `after` seconds from now) or, paused, when it's played. */
function buildEntrance(root: HTMLElement, series: HomeSeries, shown: { value: number }, paused: boolean, after = 0, holdChart = false): { play: () => void; kill: () => void; release: () => void } {
  const targets = chartTargets(root, series);
  writeLabels(targets, series);
  const gsap = liveGsap();
  if (!gsap) {
    targets.bars.forEach((bar, index) => bar.style.setProperty('--h', String(targets.heights[index] ?? 0)));
    targets.number.textContent = formatTotal(series.total);
    shown.value = series.total;
    // Standing still, it is on screen at once: a demo's first hint can come.
    tourNote('landed', true);
    return { play: () => undefined, kill: () => undefined, release: () => undefined };
  }

  const count = { value: 0 };
  targets.number.textContent = formatTotal(0);
  const headItems = within(root, '.home__head > *');
  const leftItems = within(root, '.home__posts-menu, .home__hint');
  // Whatever the list opens on: posts, or the creators or channels a preview starts with. They come in with the page.
  const posts = within(root, '.home-post, .home-creator, .home-channel');
  const panel = within(root, '.home__panel');
  const tabs = within(root, '.home-tab');
  // Add Chart slid up with the tabs but was never hidden, so a sliver of it showed while a demo's bar had the page
  // to itself (2026-11-30); now it is out of sight until its turn, as everything else is.
  const addChart = within(root, '.home__add');
  const tabShapes = within(root, '.home-tab__off');
  const tabSlider = within(root, '.home-tab__slider');
  const axis = within(root, '.home-chart__axis');
  const base = within(root, '.home-chart__base');
  const axisLabels = [...targets.yLabels, ...within(root, '.home-chart__y--zero'), ...targets.xLabels];
  const statItems = [targets.word, ...within(root, '.home-pill')];
  // The page's own scroll rail too: it stood at the edge before anything else had arrived.
  const rail = within(root, '.home__rail, .home__page-rail');
  const dock = within(root, '.home__dock > *');

  const tl = gsap.timeline({ paused, delay: after, defaults: { ease: 'power3.out' } });
  // The chart and everything round it: on the same timeline, or (the demo, `holdChart`) on its own, held until released.
  const chart = holdChart ? gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } }) : tl;
  tl.fromTo(headItems, { autoAlpha: 0, y: -14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.07 }, 0)
    .fromTo(leftItems, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07 }, 0.05)
    .fromTo(posts, { autoAlpha: 0, y: 26, scale: 0.94 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, stagger: 0.07, ease: 'expo.out' }, 0.14)
    .fromTo(rail, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.6);
  chart.fromTo(panel, { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.95, ease: 'expo.out' }, 0.12)
    .fromTo(tabShapes, { yPercent: 105 }, { yPercent: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out' }, 0.42)
    .fromTo(tabSlider, { yPercent: 105 }, { yPercent: 0, duration: 0.7, ease: 'expo.out' }, 0.42)
    .fromTo(tabs, { yPercent: 105 }, { yPercent: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out' }, 0.42)
    .fromTo(addChart, { autoAlpha: 0, yPercent: 105 }, { autoAlpha: 1, yPercent: 0, duration: 0.7, ease: 'expo.out' }, 0.5)
    .fromTo(axis, { scaleY: 0, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.7, ease: 'power2.inOut' }, 0.5)
    .fromTo(base, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.8, ease: 'power2.inOut' }, 0.55)
    .fromTo(axisLabels, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, stagger: 0.025 }, 0.72);
  targets.bars.forEach((bar, index) => {
    chart.fromTo(bar, { '--h': 0 }, { '--h': targets.heights[index] ?? 0, duration: 1.15, ease: 'expo.out' }, 0.8 + index * 0.075);
  });
  chart.fromTo(targets.number, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.82)
    .to(count, {
      value: series.total,
      duration: 1.5,
      ease: 'power2.out',
      onUpdate: () => { targets.number.textContent = formatTotal(count.value); shown.value = count.value; },
    }, 0.82)
    .fromTo(statItems, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.65, stagger: 0.08 }, 1)
    .fromTo(dock, { yPercent: 110 }, { yPercent: 0, duration: 0.7, stagger: 0.08, ease: 'expo.out' }, 1.25);
  // By now the page reads as arrived: a demo's first hint can come (the run waits on this, so it never arrives over a
  // page still coming in). With the chart held, that is once the creators have.
  tl.call(() => tourNote('landed', true), [], holdChart ? 0.95 : 1.35);

  return {
    play: () => tl.play(),
    kill: () => {
      tl.kill();
      if (chart !== tl) chart.kill();
      gsap.killTweensOf([...targets.bars, targets.number, count]);
    },
    release: () => { if (chart !== tl) chart.play(); },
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

  const bars = within(root, '.home-bar');
  const bar = bars[slot]!;
  // The phone plot has its own height and axis gutter. Anchor the tip to the rendered bar.
  const inset = bar.offsetWidth * 0.3;
  const before = bar.offsetLeft + inset - tip.offsetWidth;
  const axis = chart.querySelector<HTMLElement>('.home-chart__axis')!;
  const preferredX = before >= axis.offsetLeft ? before : bar.offsetLeft + bar.offsetWidth - inset;
  const x = Math.max(0, Math.min(preferredX, chart.clientWidth - tip.offsetWidth));
  const y = Math.max(8 - chart.offsetTop, bar.offsetTop + inset - tip.offsetHeight);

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
