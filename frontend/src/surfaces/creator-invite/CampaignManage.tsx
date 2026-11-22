import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { supportMailto } from '../../features/public/states.js';
import { PerformanceChart } from '../founder/FounderHome.js';
import { Podium, buildLeaderboardReveal } from '../founder/FounderHomeLeaderboard.js';
import { RaisedChart } from '../founder/FounderHomeRaised.js';
import { PlayMark } from '../founder/FounderHomePosts.js';
import { MEET_APPS, TIMES } from '../founder/FounderHomeRelationship.js';
import { formatTick, type ArtCrop, type LeaderboardCreator } from '../founder/founder-home-data.js';
import { HomeKitProvider, useHomeKit } from '../founder/home-kit.js';
import { CheckIcon, CopyIcon, LinkIcon, PostForm, startingPlatform } from './CampaignCard.js';
import {
  PLATFORM_NAME,
  YOU,
  assetContents,
  assetFiles,
  campaignBoard,
  campaignPosts,
  campaignRaised,
  scriptText,
  scriptsFor,
  shortDate,
  sizeLabel,
  slugOf,
  hooksText,
  socialKitFiles,
  standingLine,
  type CampaignPost,
  type KitFile,
} from './campaign-manage-data.js';
import { onScreen } from './card-reveal.js';
import { CampaignCalendar } from './ContentCalendar.js';
import { affiliateLink, creatorSeriesFor, linkCounting, linkText } from './creator-home-data.js';
import { CalendarMark, PlatformIcon, inviteGsap } from './InviteChrome.js';
import type { Invite } from './invite.js';
import { FounderFace } from './PitchStep.js';
import { canHandInPosts, handInPost, statusWord, type Pitch, type PostPlatform } from './pitches.js';
import { tourNote } from '../tour/tour.js';
import { kitBytes, kitSize, saveFile, zipBlob } from './zip.js';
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

      {!real && <Section title="Your performance" line={`What your posts for ${pitch.product} have done, through your link.`}>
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

      <Section title="Campaign assets" line="Everything to post with, in one zip, and a script for every length of video.">
        <Downloads invite={invite} pitch={pitch} />
      </Section>

      <Kits invite={invite} pitch={pitch} />

      <button type="button" className="ci-manage__more" onClick={onResources}>
        <span className="ci-manage__more-words"><span>Need more?</span>{' '}<span>Scripts, hooks, email templates, copy and conversion guides</span></span>
        <span className="ci-manage__more-go" aria-hidden="true"><ArrowIcon /></span>
      </button>
    </div>
  </div>;
}

function Section({ title, line, className, children }: { title: string; line: string; className?: string; children: ReactNode }) {
  const id = useId();
  return <section className={`ci-manage__section${className ? ` ${className}` : ''}`} aria-labelledby={id}>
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
          {posts.map(post => <Post key={`${post.at}-${post.url}`} post={post} pitch={pitch} />)}
        </ol>
      : <p className="ci-manage__none">Nothing handed in yet. Paste the link to your first post above once it’s up.</p>}
  </div>;
}

/**
 * A post as it looks: its still with the platform on it and how it's doing
 * across its foot, then what it is and when it was handed in, and what the
 * founder said about it. One just handed in waits for its still and figures.
 */
/** Where Proovd's check of an account's post stands (§17), in the Creator's words. */
const POST_CHECK: Record<string, string> = {
  submitted: 'Proovd will check it soon',
  passed: 'Checked by Proovd',
  correction_needed: 'Proovd asked for a change',
  rejected: 'Not accepted by Proovd',
  // Accepted, then taken off by Admin (2026-11-20): it stays in their list, saying so.
  removed: 'Removed by Proovd',
};

function Post({ post, pitch }: { post: CampaignPost; pitch: Pitch }) {
  const founder = pitch.founder ?? 'The founder';
  const name = post.platform === 'other' ? 'Your post' : `${PLATFORM_NAME[post.platform]} post`;
  const mark = post.platform === 'other' ? <LinkIcon /> : <PlatformIcon platform={post.platform} />;
  return <li className="ci-manage__post">
    <div className={`ci-manage__post-thumb${post.thumb ? '' : ' is-waiting'}`}>
      {post.thumb
        ? <a href={post.url} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true"><img src={post.thumb} alt="" loading="lazy" /><PlayMark /></a>
        : <span className="ci-manage__post-wait">{mark}<span>{post.status ? POST_CHECK[post.status] ?? 'Handed in' : 'Its views and clicks show here soon'}</span></span>}
      {post.thumb && <span className="ci-manage__post-badge" aria-hidden="true">{mark}</span>}
      {post.views !== null && post.clicks !== null && <dl className="ci-manage__post-figures">
        <div><dt>Views</dt><dd>{formatTick(post.views)}</dd></div>
        <div><dt>Link clicks</dt><dd>{post.clicks.toLocaleString('en-US')}</dd></div>
      </dl>}
    </div>
    <div className="ci-manage__post-info">
      <a className="ci-manage__post-link" href={post.url} target="_blank" rel="noreferrer">{name}<OutIcon /><span className="sr-only"> (opens in a new tab)</span></a>
      <span className="ci-manage__post-date">Handed in {shortDate(post.at)}</span>
    </div>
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
      : <p className="ci-manage__no-notes">No comments from {founder} yet.</p>}
  </li>;
}

/* ── What to post with ───────────────────────────────────────────────────── */

/** Builds a zip of the files and hands it over. Says it's busy while the files come down. */
function useZipDownload(files: readonly KitFile[], name: string) {
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      saveFile(name, zipBlob(await kitBytes(files)));
    } finally {
      setBusy(false);
    }
  };
  return { busy, start: () => void start() };
}

function Downloads({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const files = useMemo(() => assetFiles(invite, pitch), [invite, pitch]);
  const scripts = useMemo(() => scriptsFor(pitch), [pitch]);
  const link = linkText(invite, pitch);
  const [size, setSize] = useState<number | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const zip = useZipDownload(files, `${slugOf(pitch.product)}-campaign-assets.zip`);
  const scriptsTitle = useId();

  useEffect(() => {
    let live = true;
    void kitSize(files).then(bytes => { if (live) setSize(bytes); });
    return () => { live = false; };
  }, [files]);
  useEffect(() => {
    if (copied === null) return;
    const timer = window.setTimeout(() => setCopied(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyScript = async (seconds: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(seconds);
    } catch { /* Download script has the same text */ }
  };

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

    <h3 className="ci-manage__subtitle" id={scriptsTitle}>Download scripts</h3>
    <ul className="ci-manage__scripts" aria-labelledby={scriptsTitle}>
      {scripts.map(script => {
        const text = scriptText(pitch, script, link);
        const length = `${script.seconds} second script`;
        return <li key={script.seconds}>
          <article className="ci-manage__script">
            <p className="ci-manage__secs">{script.seconds}s</p>
            <h4 className="ci-manage__script-name">{script.name}</h4>
            <p className="ci-manage__script-blurb">{script.blurb}</p>
            <div className="ci-manage__script-actions">
              <button type="button" className={`ci-manage__script-copy${copied === script.seconds ? ' is-copied' : ''}`} onClick={() => void copyScript(script.seconds, text)}>
                {copied === script.seconds ? <CheckIcon /> : <CopyIcon />}
                <span>{copied === script.seconds ? 'Copied' : 'Copy script'}</span><span className="sr-only">, the {length}</span>
              </button>
              <button type="button" className="ci-manage__script-get" onClick={() => saveFile(`${slugOf(pitch.product)}-${script.seconds}s-script.txt`, new Blob([`${text}\n`], { type: 'text/plain;charset=utf-8' }))}>
                <DownloadIcon /><span>Download script</span><span className="sr-only">, the {length}</span>
              </button>
            </div>
          </article>
        </li>;
      })}
    </ul>
  </>;
}

/** One of the downloads under the scripts: its picture, what it is, and the round button; the whole card presses it. */
function KitCard({ tone, icon, title, line, label, busy = false, onGet }: {
  tone: 'hooks' | 'social';
  icon: ReactNode;
  title: string;
  line: string;
  label: string;
  busy?: boolean;
  onGet: () => void;
}) {
  return <div className={`ci-manage__kit ci-manage__kit--${tone}`}>
    <span className="ci-manage__kit-icon" aria-hidden="true">{icon}</span>
    <div className="ci-manage__kit-words">
      <h3>{title}</h3>
      <p>{line}</p>
    </div>
    <button type="button" className="ci-manage__kit-get" onClick={onGet} aria-busy={busy || undefined} aria-label={label}><DownloadIcon /></button>
  </div>;
}

/** The hooks, as a page of text, beside the social media kit, zipped. */
function Kits({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const files = useMemo(() => socialKitFiles(invite, pitch), [invite, pitch]);
  const kit = useZipDownload(files, `${slugOf(pitch.product)}-social-media-kit.zip`);
  const saveHooks = () => saveFile(`${slugOf(pitch.product)}-hooks.txt`, new Blob([hooksText(pitch, linkText(invite, pitch))], { type: 'text/plain;charset=utf-8' }));
  return <div className="ci-manage__kits">
    <KitCard tone="hooks" icon={<HookIcon />} title="Hooks" line="Openers that grab them in the first three seconds." label="Download the hooks" onGet={saveHooks} />
    <KitCard
      tone="social"
      icon={<InstagramIcon />}
      title="Social media kit"
      line="Scroll-stopping posts & stories, no design degree needed."
      label={kit.busy ? 'Packing the social media kit' : 'Download the social media kit'}
      busy={kit.busy}
      onGet={kit.start}
    />
  </div>;
}

/* ── Pinned on the right ─────────────────────────────────────────────────── */

/** The link in an outlined field; the field is the copy button, and says when it's copied. */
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
    return <div className="ci-manage__link">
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
  return <div className="ci-manage__link">
    <p className="ci-manage__link-label">Your link</p>
    <button type="button" className={`ci-manage__field${copied ? ' is-copied' : ''}`} onClick={() => void copy()} aria-label={`Copy your link, ${link}`}>
      {/* Without its https://, so all of it fits; the copy is the whole link. */}
      <span className="ci-manage__field-url" ref={url}>{link.replace(/^https?:\/\//, '')}</span>
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
    <span className="sr-only" role="status">{copied ? `Your ${pitch.product} link is copied` : ''}</span>
    {!counting && <p className="ci-manage__link-note">Not counting clicks yet: Proovd switches it on when {pitch.product} goes live.</p>}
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
function DownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
}
function HookIcon() {
  return <svg className="ci-manage__hook" viewBox="3.5 1 16 21.5" aria-hidden="true"><path d="M16 2.2v2.6" /><circle cx="16" cy="7" r="2.2" /><path d="M16 9.2v6.3a5 5 0 0 1-10 0v-4.2l3.2 3.1" /></svg>;
}
function InstagramIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17" cy="7" r=".6" /></svg>;
}
