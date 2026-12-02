import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { PostFace, PostPreviewButton } from '../../components/PostContent.js';
import { PostFilePicker, postFileProblem } from '../../components/PostFilePicker.js';
import { LayoutCrop, pictureFramesOf, type LayoutCrops } from '../../components/PictureCrop.js';
import { directPostType } from '@proovd/shared';
import { AdminRequestError } from '../../features/admin/api.js';
import { uploadAffiliatePost } from '../creator/api.js';
import { supportMailto } from '../../features/public/states.js';
import { PerformanceChart } from '../founder/FounderHome.js';
import { Podium, buildLeaderboardReveal } from '../founder/FounderHomeLeaderboard.js';
import { RaisedChart } from '../founder/FounderHomeRaised.js';
import { PlayMark } from '../founder/FounderHomePosts.js';
import { MEET_APPS, TIMES } from '../founder/FounderHomeRelationship.js';
import { formatTick, type ArtCrop, type LeaderboardCreator } from '../founder/founder-home-data.js';
import { HomeKitProvider, useHomeKit } from '../founder/home-kit.js';
import { CheckIcon, CopyIcon, LinkIcon, PostForm, PostWords } from './CampaignCard.js';
import { useScrollToHash } from './scroll-to-hash.js';
import { AFFILIATE_PLACES } from './PostPicturePicker.js';
import { AskFounder } from './AskFounder.js';
import { Kits, ScriptCards, useZipDownload } from './ProovdReady.js';
import {
  PLATFORM_NAME,
  YOU,
  assetContents,
  assetFiles,
  campaignBoard,
  campaignPosts,
  campaignRaised,
  shortDate,
  sizeLabel,
  slugOf,
  standingLine,
  type CampaignPost,
} from './campaign-manage-data.js';
import { onScreen } from './card-reveal.js';
import { CampaignCalendar } from './ContentCalendar.js';
import { affiliateLink, creatorSeriesFor, linkCounting } from './creator-home-data.js';
import { CalendarMark, PlatformIcon, inviteGsap } from './InviteChrome.js';
import type { Invite } from './invite.js';
import { FounderFace } from './PitchStep.js';
import { startingPlatform, canChangePost, canHandInPosts, cutOf, editPost, handInPost, platformOfLink, postKey, removePost, statusWord, type Pitch, type PostPlatform } from './pitches.js';
import { tourNote } from '../tour/tour.js';
import { kitSize } from './zip.js';
import './campaign-card.css';
import './campaign-manage.css';

/*
 * One campaign the Creator is running, opened from its Management card:
 * where they stand among its creators, how their link is doing, their posts
 * and what the founder said, what the campaign has raised, and what to post
 * with, down the page in that order. Their link, a 1-1 with the founder and ending
 * the partnership stay pinned on the right as the page scrolls (above it, on
 * a phone). The leaderboard, the money chart and the performance chart are
 * the founder dash's own.
 *
 * A real account's page (2026-11-16) shows only what the server knows: its
 * link, its own figures on the Management card, and how much the campaign has
 * raised, in words. The leaderboard, the performance and money charts and the
 * meeting booker are the sample's — nothing ranks a real account's creators or
 * books a call yet — so they are left off rather than drawn from made-up days.
 */

export function CampaignManage({ invite, pitch, running, onBack, onResources, onEnd }: {
  invite: Invite;
  pitch: Pitch;
  /** Every campaign being run, so the performance chart shows this one's share as Money made does. */
  running: readonly Pitch[];
  onBack: () => void;
  onResources: () => void;
  /** Ends the partnership; rejects when it was not ended, which the page then says. */
  onEnd: () => Promise<void>;
}) {
  const run = pitch.running;
  const real = Boolean(invite.account);
  const counting = linkCounting(invite, pitch);
  const root = useRef<HTMLDivElement>(null);
  const board = useMemo(() => campaignBoard(invite, pitch), [invite, pitch]);
  const raised = useMemo(() => campaignRaised(pitch, board), [pitch, board]);
  // The founder dash's money chart reads its figures from the homepage's kit: here, this campaign's.
  const kit = useHomeKit();
  const raisedKit = useMemo(() => ({ ...kit, money: { ...kit.money, series: raised, seriesWord: 'total raised', seriesVerb: 'raised' } }), [kit, raised]);
  const seriesOf = useMemo(() => creatorSeriesFor(run ? running : [pitch], pitch.id), [run, running, pitch]);

  useLayoutEffect(() => (root.current ? arrive(root.current) : undefined), [pitch.id]);
  // A task on Money made opens the part of this page it is about (2026-11-29): its assets, its link, its hooks.
  useScrollToHash();

  return <div className="ci-manage" ref={root}>
    <header className="ci-manage__head">
      <button type="button" className="ci-manage__back" onClick={onBack}><BackIcon /><span><span className="sr-only">Back to </span>Management</span></button>
      <div className="ci-manage__id">
        <span className={`ci-manage__mark${pitch.logo ? ' is-logo' : ''}`}>{pitch.logo ? <img src={pitch.logo} alt="" /> : <FounderFace pitch={pitch} />}</span>
        {/* Beside the name: whether it's live, how far in, and whose campaign it is. */}
        <div className="ci-manage__title-row">
          <h1 className="ci-manage__name">{pitch.product}</h1>
          <p className="ci-manage__meta">
            <span className={`ci-manage__live${run ? ' ci-manage__live--on' : ''}`}>{statusWord(invite, pitch)}</span>
            {run && <><span className="sr-only">, </span><span className="ci-manage__day">Day {run.day} of {run.days}</span></>}
            <span className="sr-only">, </span>
            <span className="ci-manage__whose"><span className="ci-manage__whose-face"><FounderFace pitch={pitch} /></span>{pitch.founder ?? 'The founder'}’s campaign</span>
          </p>
        </div>
      </div>
    </header>

    <aside className="ci-manage__rail" aria-label="Your link and partnership">
      <Share pitch={pitch} />
      <LinkField invite={invite} pitch={pitch} />
      {real ? <AskForCall pitch={pitch} /> : <Meeting pitch={pitch} />}
      <Terminate pitch={pitch} onEnd={onEnd} />
    </aside>

    <div className="ci-manage__main">
      {!real && <Section title="Creator leaderboard" line={standingLine(board, pitch)} className="ci-manage__board">
        <div className="ci-manage__board-body">
          <div className="ci-manage__podium"><Podium creators={board ?? []} /></div>
          {board
            ? <Ranks board={board} product={pitch.product} />
            : <p className="ci-manage__early">Everyone posting for {pitch.product} shows up here, best seller first.</p>}
        </div>
      </Section>}

      {/* The founder dash's performance chart, for this one campaign and this creator alone; a real account's once
          the campaign is running (2026-11-29), its days the campaign's own, as their Money made counts them. */}
      {(!real || pitch.running) && <Section title="Your performance" line={`What your posts for ${pitch.product} have done, through your link.`}>
        <div className="ci-manage__perf"><PerformanceChart title={`Your performance on ${pitch.product}`} seriesOf={seriesOf} /></div>
      </Section>}

      {real && !canHandInPosts(invite, pitch)
        ? <Section title="Your posts" line={`Hand in your posts here once ${pitch.founder ?? 'the founder'} accepts too.`}>{null}</Section>
        : <Section title="Your posts" line={real
            ? `Hand in each post as it goes up, so Proovd can see it and check it.`
            : `Hand in each post as it goes up, so it’s counted, and see what ${pitch.founder ?? 'the founder'} thinks of it.`}>
            <Posts invite={invite} pitch={pitch} />
          </Section>}

      <Section
        title="Content calendar"
        line={pitch.running ? `Plan your posts for ${pitch.product} on the days it has left, in your own words.` : `Plan your first posts for ${pitch.product}. Its run shows here once it starts.`}
        className="ci-manage__cal"
      >
        <CampaignCalendar invite={invite} pitch={pitch} />
      </Section>

      <Section title="Total raised" line={raisedLine(pitch)}>
        {!real && <div className="ci-manage__raised"><HomeKitProvider value={raisedKit}><RaisedChart /></HomeKitProvider></div>}
      </Section>

      <Section id="assets" title="Campaign assets" line="Everything to post with, in one zip, and a script for every length of video.">
        <Downloads invite={invite} pitch={pitch} />
      </Section>

      <Kits invite={invite} pitch={pitch} />

      <button type="button" className="ci-manage__more" onClick={onResources}>
        <span className="ci-manage__more-words"><span>Need more?</span>{' '}<span>Scripts, hooks, email templates, copy and conversion guides</span></span>
        <span className="ci-manage__more-go" aria-hidden="true"><ArrowIcon /></span>
      </button>

      {/* At the foot of the page: write to the founder (2026-11-29). */}
      <AskFounder invite={invite} pitch={pitch} />
    </div>
  </div>;
}

function Section({ id: anchor, title, line, className, children }: { id?: string; title: string; line: string; className?: string; children: ReactNode }) {
  const id = useId();
  return <section className={`ci-manage__section${className ? ` ${className}` : ''}`} aria-labelledby={id} id={anchor}>
    <h2 className="ci-manage__title" id={id}>{title}</h2>
    <p className="ci-manage__line">{line}</p>
    {children}
  </section>;
}

/** How many places the list beside the podium shows at first: the Creator's and those either side. */
const AROUND = 5;

/** The list beside the podium: the places around the Creator's own, roomy, with everyone a press away. */
function Ranks({ board, product }: { board: readonly LeaderboardCreator[]; product: string }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const shownAll = useRef(all);
  const at = board.findIndex(creator => creator.id === YOU);
  const start = all || board.length <= AROUND ? 0 : Math.max(0, Math.min(at - Math.floor(AROUND / 2), board.length - AROUND));
  const shown = all ? board : board.slice(start, start + AROUND);

  // Opened or closed, the rows settle into their new places.
  useLayoutEffect(() => {
    if (shownAll.current === all) return;
    shownAll.current = all;
    const rows = list.current ? Array.from(list.current.children) : [];
    inviteGsap()?.fromTo(rows, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.03, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
  }, [all]);

  return <div className="ci-manage__ranks-wrap">
    <ol className={`ci-manage__ranks${all ? ' is-all' : ''}`} ref={list} aria-label={`${product}’s creators, by sales`}>
      {shown.map((creator, index) => <li key={creator.id} className={`ci-manage__rank${creator.id === YOU ? ' is-you' : ''}`} aria-current={creator.id === YOU ? 'true' : undefined}>
        <span className="ci-manage__place">{start + index + 1}</span>
        <span className={`ci-manage__avatar${creator.crop ? ' is-art' : ''}`} style={cropStyle(creator.crop?.row)}><img src={creator.image} alt="" /></span>
        <span className="ci-manage__person">
          <span className="ci-manage__handle">{creator.handle}</span>
          <span className="ci-manage__role">{creator.role}</span>
        </span>
        <span className="ci-manage__sold">{creator.sold}<span> sold</span></span>
      </li>)}
    </ol>
    {board.length > AROUND && <button type="button" className="ci-manage__ranks-more" aria-expanded={all} onClick={() => setAll(value => !value)}>
      {all ? 'Show fewer' : `Show all ${board.length}`}
    </button>}
  </div>;
}

const cropStyle = (crop?: ArtCrop) => (crop ? { '--aw': crop.width, '--al': crop.left, '--at': crop.top } : {}) as CSSProperties;
const daysWord = (days: number) => (days === 1 ? '1 day' : `${days} days`);

function raisedLine(pitch: Pitch): string {
  const run = pitch.running;
  if (!run) return `${pitch.product} hasn’t started raising yet. Its money shows up here once it does.`;
  const left = daysWord(Math.max(0, run.days - run.day));
  return run.raised >= 100 ? `${pitch.product} is past its goal, with ${left} to go.` : `${pitch.product} has raised ${run.raised}% of its goal, with ${left} to go.`;
}

/* ── How the page arrives ─────────────────────────────────────────────────── */

/**
 * The head and the rail settle in, and the podium arrives the way it does on
 * the founder dash, as the page opens. Nothing further down animates in or
 * waits hidden to be scrolled to. (The performance chart draws its bars when
 * it's reached.) Returns what undoes it.
 */
function arrive(root: HTMLElement): () => void {
  const gsap = inviteGsap();
  if (!gsap) return () => undefined;
  gsap.fromTo(root.querySelectorAll('.ci-manage__head > *, .ci-manage__rail > *'), { autoAlpha: 0, y: 22 }, {
    autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out', clearProps: 'transform,opacity,visibility',
  });
  const board = root.querySelector<HTMLElement>('.ci-manage__board');
  const boardIn = board && onScreen(board) ? buildLeaderboardReveal(board) : null;
  if (board && boardIn) {
    boardIn.fromTo(Array.from(board.querySelectorAll('.ci-manage__rank, .ci-manage__ranks-more, .ci-manage__early')), { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.05, ease: 'expo.out' }, 0.4);
    boardIn.play();
  }
  return () => boardIn?.kill();
}

/* ── Posts ───────────────────────────────────────────────────────────────── */

/** Handing in a post, and every post handed in, newest first, each with what the founder said about it. */
function Posts({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const [posts, setPosts] = useState(() => campaignPosts(invite, pitch));
  const [handedIn, setHandedIn] = useState<PostPlatform | null>(null);
  const [round, setRound] = useState(0);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!handedIn) return;
    const timer = window.setTimeout(() => setHandedIn(null), 4000);
    return () => window.clearTimeout(timer);
  }, [handedIn]);
  // A post just handed in drops in at the top.
  useLayoutEffect(() => {
    if (round === 0) return;
    const fresh = list.current?.firstElementChild;
    if (fresh) inviteGsap()?.fromTo(fresh, { autoAlpha: 0, y: -18 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
  }, [round]);

  return <div className="ci-manage__posts">
    <PostForm
      key={round}
      pitch={pitch}
      allowUpload={Boolean(invite.account)}
      initial={startingPlatform(invite.profile.platform)}
      onHandIn={async post => {
        await handInPost(invite, pitch, post);
        setPosts(campaignPosts(invite, pitch));
        setHandedIn(post.platform);
        setRound(count => count + 1);
      }}
    />
    <p className="ci-manage__handed" role="status">
      {handedIn ? <><CheckIcon />Your {handedIn === 'other' ? '' : `${PLATFORM_NAME[handedIn]} `}post is in. We’ll track how it does.</> : null}
    </p>
    {posts.length > 0
      ? <ol className="ci-manage__post-list" ref={list} aria-label="Posts you’ve handed in">
          {posts.map(post => <Post key={`${post.at}-${post.url}`} invite={invite} post={post} pitch={pitch} onChanged={() => setPosts(campaignPosts(invite, pitch))} />)}
        </ol>
      : <p className="ci-manage__none">Nothing handed in yet. Submit your first post above.</p>}
  </div>;
}

/**
 * A post as it looks: its still with the platform on it and how it's doing
 * across its foot, then what it is and when it was handed in, and what the
 * founder said about it. One just handed in waits for its still and figures.
 */
/**
 * Where Proovd's check of an account's post stands (§17), in the Creator's words (2026-12-02, the owner: "make the
 * status' awaiting approval, approved & live, and change requested: [The change]"), and the colour it is said in.
 */
// `approved`, not `live`: the site's own `.is-live` rings whatever carries it.
const POST_CHECK: Record<string, { word: string; tone: 'waiting' | 'approved' | 'change' | 'off' }> = {
  submitted: { word: 'Awaiting approval', tone: 'waiting' },
  passed: { word: 'Approved & live', tone: 'approved' },
  correction_needed: { word: 'Change requested', tone: 'change' },
  rejected: { word: 'Not approved', tone: 'off' },
  // Accepted, then taken off by Admin (2026-11-20): it stays in their list, saying so.
  removed: { word: 'Removed by Proovd', tone: 'off' },
};

function Post({ invite, post, pitch, onChanged }: { invite: Invite; post: CampaignPost; pitch: Pitch; onChanged: () => void }) {
  const founder = pitch.founder ?? 'The founder';
  const name = post.platform === 'other' ? 'Your post' : `${PLATFORM_NAME[post.platform]} post`;
  const mark = post.platform === 'other' ? <LinkIcon /> : <PlatformIcon platform={post.platform} />;
  const [mode, setMode] = useState<'view' | 'edit' | 'remove'>('view');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const changeable = Boolean(post.own) && canChangePost(post);
  const check = post.status ? POST_CHECK[post.status] ?? { word: 'Handed in', tone: 'waiting' as const } : null;
  const failed = (caught: unknown, fallback: string) => {
    const detail = caught instanceof AdminRequestError ? caught.detail : null;
    setProblem([detail?.whatHappened, detail?.next].filter(Boolean).join(' ') || fallback);
  };
  const remove = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await removePost(invite, pitch, postKey(post));
      onChanged();
    } catch (caught: unknown) {
      failed(caught, 'Your post was not removed. Try again.');
      setBusy(false);
    }
  };
  return <li className="ci-manage__post" data-mode={mode === 'view' ? undefined : mode}>
    {/* Where Proovd's check stands, in a row of its own above the post, never laid over it (2026-12-02, the owner:
        "make the pills not be ontop of something"). A change asked for says what it is, wrapping as long as it is. */}
    {check
      ? <p className={`ci-manage__post-status is-${check.tone}`}>
          <span className="ci-manage__post-status-word">{check.word}{check.tone === 'change' && post.correction ? ':' : ''}</span>
          {check.tone === 'change' && post.correction ? <span className="ci-manage__post-status-change"> {post.correction}</span> : null}
        </p>
      : !post.thumb ? <p className="ci-manage__post-status is-quiet"><span className="ci-manage__post-status-word">Its views and clicks show here soon</span></p> : null}
    <div className={`ci-manage__post-thumb${post.thumb ? '' : ' is-own'}`}>
      {post.thumb
        ? <a href={post.url} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true"><img src={post.thumb} alt="" loading="lazy" /><PlayMark /></a>
        // The post itself, while it waits for its still and figures (2026-11-30, the owner: "I also need to be able to
        // see it even if proovd will check it"). Where Proovd's check stands is said above it.
        : <PostFace url={post.url} label={name} />}
      {post.thumb && <span className="ci-manage__post-badge" aria-hidden="true">{mark}</span>}
      {post.views !== null && post.clicks !== null && <dl className="ci-manage__post-figures">
        <div><dt>Views</dt><dd>{formatTick(post.views)}</dd></div>
        <div><dt>Link clicks</dt><dd>{post.clicks.toLocaleString('en-US')}</dd></div>
      </dl>}
    </div>
    {mode === 'edit'
      ? <PostEdit invite={invite} pitch={pitch} post={post} onCancel={() => setMode('view')} onSaved={() => { setMode('view'); onChanged(); }} />
      : <>
          <div className="ci-manage__post-info">
            {!post.thumb && <PostPreviewButton url={post.url} about={post} className="ci-manage__post-act ci-manage__post-view" />}
            <a className="ci-manage__post-link" href={post.url} target="_blank" rel="noreferrer">{name}<OutIcon /><span className="sr-only"> (opens in a new tab)</span></a>
            <span className="ci-manage__post-date">Handed in {shortDate(post.at)}</span>
            {/* What they wrote about it, as the Founder reads it (2026-11-30). */}
            {post.caption && <p className="ci-manage__post-caption">{post.caption}</p>}
            {post.description && <p className="ci-manage__post-description">{post.description}</p>}
          </div>
          {changeable && (mode === 'remove'
            ? <div className="ci-manage__post-ask" role="group" aria-label="Remove this post?">
                <p>Remove this post? It stops counting, and {founder} won’t see it.</p>
                <div className="ci-manage__post-actions">
                  <button type="button" className="ci-manage__post-act is-danger" disabled={busy} onClick={() => void remove()}>{busy ? 'Removing…' : 'Remove post'}</button>
                  <button type="button" className="ci-manage__post-act" disabled={busy} onClick={() => { setMode('view'); setProblem(null); }}>Keep it</button>
                </div>
              </div>
            : <div className="ci-manage__post-actions">
                {/* Edit with its pencil, Remove in the dashboard's red (2026-12-02, the owner: "add an edit icon to the edit
                    and the remove make it red"). */}
                <button type="button" className="ci-manage__post-act" onClick={() => { setMode('edit'); setProblem(null); }}><PencilIcon />Edit<span className="sr-only"> {name}</span></button>
                <button type="button" className="ci-manage__post-act is-danger" onClick={() => { setMode('remove'); setProblem(null); }}>Remove<span className="sr-only"> {name}</span></button>
              </div>)}
          {problem && <p className="ci-manage__post-problem" role="alert">{problem}</p>}
        </>}
    {/* Only comments there are: none says nothing (2026-12-02, the owner, of "No comments from … yet": "remove these"). */}
    {post.notes.length > 0
      ? <ul className="ci-manage__notes" aria-label={`${founder}’s comments`}>
          {post.notes.map(note => <li key={note.at} className="ci-manage__note">
            <span className="ci-manage__note-face"><FounderFace pitch={pitch} /></span>
            <div className="ci-manage__note-body">
              <p className="ci-manage__note-who"><strong>{founder}</strong><span>{shortDate(note.at)}</span></p>
              <p className="ci-manage__note-text">{note.text}</p>
            </div>
          </li>)}
        </ul>
      : null}
  </li>;
}

/**
 * Changing a post they handed in (2026-11-30, the owner: "I need to also be able to remove or edit the post"): what
 * they wrote about it, and, if they like, a different link or file in its place. The post itself is what was handed
 * in and never changes, so a new link or file is handed in as a new post, and this one is taken back once it is in.
 */
function PostEdit({ invite, pitch, post, onCancel, onSaved }: { invite: Invite; pitch: Pitch; post: CampaignPost; onCancel: () => void; onSaved: () => void }) {
  const [caption, setCaption] = useState(post.caption ?? '');
  const [description, setDescription] = useState(post.description ?? '');
  // A picture handed in as the post itself is framed here too (2026-12-01): as Live Posts draws it.
  const picture = /^image\//.test(directPostType(post.url) ?? '') ? post.url : null;
  // In each of the dashboard's two places (2026-12-02): Live Posts, and Active posts.
  const [crops, setCrops] = useState<LayoutCrops>({ live: post.pictureCrop ?? null, tile: post.pictureCropTile ?? null });
  const [link, setLink] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const address = link.trim();
    if (file && postFileProblem(file)) { setProblem(postFileProblem(file)); return; }
    if (address && !platformOfLink(address)) { setProblem('Paste the whole link to your post, starting with https://'); return; }
    setBusy(true);
    setProblem(null);
    try {
      if (file || address) {
        const url = file ? await uploadAffiliatePost(pitch.id, file, 'matches') : address;
        const found = address ? platformOfLink(address) : null;
        const platform = found && found !== 'other' ? found : post.platform;
        await handInPost(invite, pitch, { url, platform, at: new Date().toISOString(), ...(caption.trim() ? { caption: caption.trim() } : {}), ...(description.trim() ? { description: description.trim() } : {}) });
        if (url !== post.url) await removePost(invite, pitch, postKey(post));
      } else {
        const reframed = picture ? {
          ...(JSON.stringify(crops.live) !== JSON.stringify(post.pictureCrop ?? null) ? { pictureCrop: crops.live } : {}),
          ...(JSON.stringify(crops.tile) !== JSON.stringify(post.pictureCropTile ?? null) ? { pictureCropTile: crops.tile } : {}),
        } : {};
        await editPost(invite, pitch, postKey(post), { caption: caption.trim(), description: description.trim(), platform: post.platform, ...reframed });
      }
      onSaved();
    } catch (caught: unknown) {
      const detail = caught instanceof AdminRequestError ? caught.detail : null;
      setProblem([detail?.whatHappened, detail?.next].filter(Boolean).join(' ') || 'Your post was not changed. Try again.');
      setBusy(false);
    }
  };
  return <form className="ci-manage__post-edit ci-ccard__compose" onSubmit={event => void save(event)} noValidate aria-label="Edit your post" aria-busy={busy || undefined}>
    {/* A newsletter has no caption or description: its picture stands for it (2026-12-01). */}
    {post.platform !== 'newsletter' && <PostWords caption={caption} description={description} founder={pitch.founder} disabled={busy} onCaption={setCaption} onDescription={setDescription} />}
    {picture && <div className="ci-picture">
      <p className="ci-picture__label">How it shows</p>
      <LayoutCrop src={picture} frames={pictureFramesOf(post.platform)} crops={crops} places={AFFILIATE_PLACES} label="Frame your picture" disabled={busy} onChange={(layout, crop) => setCrops(now => ({ ...now, [layout]: crop }))} />
    </div>}
    <label className="ci-post-words__field">
      <span>Swap in a different post</span>
      <input type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} value={link} disabled={busy || !!file}
        placeholder={file ? 'Your file goes in instead of a link' : 'Paste a new link, or leave it as it is'}
        onChange={event => { setLink(event.target.value); setProblem(null); }} aria-describedby={problem ? `${id}-problem` : undefined} />
    </label>
    {invite.account && <PostFilePicker file={file} disabled={busy} label="Or swap in a file" onChange={next => { setFile(next); setProblem(next && postFileProblem(next)); }} />}
    {problem && <p className="ci-manage__post-problem" id={`${id}-problem`} role="alert">{problem}</p>}
    <div className="ci-manage__post-actions">
      <button type="submit" className="ci-manage__post-act is-go" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      <button type="button" className="ci-manage__post-act" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

/* ── What to post with ───────────────────────────────────────────────────── */

function Downloads({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const files = useMemo(() => assetFiles(invite, pitch), [invite, pitch]);
  const [size, setSize] = useState<number | null>(null);
  const zip = useZipDownload(files, `${slugOf(pitch.product)}-campaign-assets.zip`);

  useEffect(() => {
    let live = true;
    void kitSize(files).then(bytes => { if (live) setSize(bytes); });
    return () => { live = false; };
  }, [files]);
  return <>
    <div className="ci-manage__zip">
      <div className="ci-manage__zip-art" aria-hidden="true">
        <span className="ci-manage__zip-size"><DownloadIcon />{size === null ? '' : sizeLabel(size)}</span>
        <span className="ci-manage__zip-word">ZIP</span>
      </div>
      <div className="ci-manage__zip-info">
        <ul className="ci-manage__zip-list">{assetContents(pitch).map(item => <li key={item}>{item}</li>)}</ul>
        <button type="button" className="ci-manage__zip-go" onClick={zip.start} aria-busy={zip.busy || undefined}>
          {zip.busy ? 'Packing your zip…' : 'Download campaign assets'}
          {size !== null && <span className="sr-only">, a {sizeLabel(size)} zip</span>}
        </button>
      </div>
    </div>

    <ScriptCards invite={invite} pitch={pitch} />
  </>;
}

/* ── Pinned on the right ─────────────────────────────────────────────────── */

/** The link in an outlined field; the field is the copy button, and says when it's copied. */
/**
 * The Creator's percentage, above their link (2026-11-29): the pitch's piece
 * of the cake, small, so what each sale through the link earns them is in
 * view beside it.
 */
function Share({ pitch }: { pitch: Pitch }) {
  if (pitch.commission == null) return null;
  // A bonus the Founder gifted is counted in, and said under it (2026-11-29).
  return <div className="ci-manage__share">
    <p className="ci-manage__link-label">Your share</p>
    <div className="ci-manage__share-row">
      <img src="/assets/founder-home/payout-cake-founder.webp" alt="" />
      <strong>{cutOf(pitch)}%</strong>
      <span>of each sale through your link</span>
    </div>
    {pitch.bonus ? <p className="ci-manage__link-note ci-manage__share-bonus">{pitch.commission}% + a {pitch.bonus}% bonus from {pitch.founder ?? 'the founder'}, until the campaign ends</p> : null}
    {pitch.reservationBonus != null && <p className="ci-manage__link-note">+ ${pitch.reservationBonus} on every reservation</p>}
  </div>;
}

function LinkField({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const link = affiliateLink(invite, pitch);
  const counting = linkCounting(invite, pitch);
  const [copied, setCopied] = useState(false);
  const url = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  // An account's link is made once both sides accepted.
  if (!link) {
    return <div className="ci-manage__link" id="link">
      <p className="ci-manage__link-label">Your link</p>
      <p className="ci-manage__link-note">It arrives once {pitch.founder ?? 'the founder'} accepts too.</p>
    </div>;
  }
  const copy = async () => {
    // A practice run waits on the press itself, whether or not this browser lets a page copy.
    if (invite.practice) tourNote('copied', true);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // No clipboard here: the link is selected instead, ready to copy by hand.
      const range = document.createRange();
      if (url.current) range.selectNodeContents(url.current);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
  };
  return <div className="ci-manage__link" id="link">
    <p className="ci-manage__link-label">Your link</p>
    <button type="button" className={`ci-manage__field${copied ? ' is-copied' : ''}`} onClick={() => void copy()} aria-label={`Copy your link, ${link}`}>
      {/* Without its https://, so all of it fits; the copy is the whole link. */}
      <span className="ci-manage__field-url" ref={url}>{link.replace(/^https?:\/\//, '')}</span>
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
    <span className="sr-only" role="status">{copied ? `Your ${pitch.product} link is copied` : ''}</span>
  </div>;
}

/**
 * A real account's 1-1: there is no booking to make from here yet, so it asks
 * Proovd, who set the partnership up, to arrange one.
 */
function AskForCall({ pitch }: { pitch: Pitch }) {
  const id = useId();
  const founder = pitch.founder ?? 'the founder';
  return <section className="ci-manage__meet" aria-labelledby={`${id}-title`}>
    <h2 className="ci-manage__rail-title" id={`${id}-title`}>Schedule a 1-1</h2>
    <div className="ci-manage__meet-row">
      <CalendarMark className="ci-manage__calendar" />
      <a className="ci-manage__schedule" href={supportMailto(`A call with ${founder} about ${pitch.product}`)}>Ask Proovd for a call</a>
    </div>
  </section>;
}

/** A 1-1 with the founder: the blue button opens which app and when under it, then it's booked. */
function Meeting({ pitch }: { pitch: Pitch }) {
  const founder = pitch.founder ?? 'the founder';
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [booked, setBooked] = useState<{ app: string; time: string } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    inviteGsap()?.fromTo(panel.current, { height: 0, autoAlpha: 0 }, { height: 'auto', autoAlpha: 1, duration: 0.5, ease: 'power3.out', clearProps: 'height,opacity,visibility' });
  }, [open]);
  useEffect(() => { if (booked) change.current?.focus(); }, [booked]);

  return <section className="ci-manage__meet" aria-labelledby={`${id}-title`}>
    <h2 className="ci-manage__rail-title" id={`${id}-title`}>Schedule a 1-1</h2>
    <div className="ci-manage__meet-row">
      <CalendarMark className="ci-manage__calendar" />
      {booked
        ? <div className="ci-manage__booked">
            <p role="status"><strong>Meeting booked</strong><span>{booked.time} on {MEET_APPS.find(option => option.id === booked.app)?.label} with {founder}</span></p>
            <button type="button" ref={change} onClick={() => { setBooked(null); setOpen(true); }}>Change<span className="sr-only"> the meeting</span></button>
          </div>
        : <button type="button" className="ci-manage__schedule" aria-expanded={open} aria-controls={open ? `${id}-picker` : undefined} onClick={() => setOpen(value => !value)}>Schedule Meeting</button>}
    </div>
    {open && !booked && <div className="ci-manage__picker" id={`${id}-picker`} ref={panel}>
      <p className="ci-manage__pick-label">Call {founder} on</p>
      <div className="ci-manage__apps" role="group" aria-label="Call with">
        {MEET_APPS.map(option => <button key={option.id} type="button" className="ci-manage__app" aria-pressed={app === option.id} onClick={() => setApp(option.id)}>
          <span className="ci-manage__app-icon" aria-hidden="true">{option.art}</span><span>{option.label}</span>
        </button>)}
      </div>
      <p className="ci-manage__pick-label">Pick a time</p>
      <div className="ci-manage__times" role="group" aria-label="Pick a time">
        {TIMES.map(option => <button key={option.label} type="button" className="ci-manage__time" aria-pressed={time === option.label} onClick={() => setTime(option.label)}>{option.label}</button>)}
      </div>
      <button type="button" className="ci-manage__book" disabled={!app || !time} onClick={() => { if (app && time) { setBooked({ app, time }); setOpen(false); } }}>Book meeting</button>
    </div>}
  </section>;
}

/** Ending the partnership, asked once more before it's done, with a way to report the founder instead. */
function Terminate({ pitch, onEnd }: { pitch: Pitch; onEnd: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [ending, setEnding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const end = async () => {
    if (ending) return;
    setEnding(true);
    setProblem(null);
    try {
      await onEnd();
    } catch {
      setProblem('The partnership wasn’t ended. Nothing changed; try again.');
      setEnding(false);
    }
  };
  const keep = useRef<HTMLButtonElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  const id = useId();
  useEffect(() => {
    if (asking) keep.current?.focus();
    else if (asked.current) start.current?.focus();
    asked.current = asking;
  }, [asking]);

  return <section className="ci-manage__ending" aria-labelledby={`${id}-title`}>
    <h2 className="ci-manage__rail-title" id={`${id}-title`}>Report / Terminate Founder</h2>
    {asking
      ? <div className="ci-manage__confirm" role="group" aria-labelledby={`${id}-ask`} onKeyDown={event => { if (event.key === 'Escape') setAsking(false); }}>
          <p className="ci-manage__confirm-title" id={`${id}-ask`}>End your partnership with {pitch.product}?</p>
          <p className="ci-manage__confirm-line">Your link stops earning and {pitch.founder ?? 'the founder'} is told.</p>
          <div className="ci-manage__confirm-actions">
            <button type="button" className="ci-manage__keep" ref={keep} onClick={() => setAsking(false)}>Keep it</button>
            <button type="button" className="ci-manage__terminate" disabled={ending} onClick={() => void end()}>End partnership</button>
          </div>
          {problem && <p className="ci-manage__confirm-line" role="alert">{problem}</p>}
          <a className="ci-manage__report" href={supportMailto(`Reporting ${pitch.founder ?? 'a founder'} (${pitch.product})`)}>Something wrong? Report it to Proovd</a>
        </div>
      : <button type="button" className="ci-manage__end" ref={start} onClick={() => setAsking(true)}>End partnership</button>}
  </section>;
}

/* ── Icons ─────────────────────────────────────────────────────────────── */

function BackIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>;
}
function ArrowIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
}
function OutIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M9 8h7v7" /></svg>;
}
function PencilIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4.2L19 9.2a2.1 2.1 0 0 0 0-3L17.8 5a2.1 2.1 0 0 0-3 0L4 15.8V20ZM13.5 6.5l4 4" /></svg>;
}
function DownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
}
