import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactElement } from 'react';
import { uploadAffiliatePost, type PageVideo } from '../creator/api.js';
import { PostContent } from '../../components/PostContent.js';
import { PostFilePicker, postFileProblem } from '../../components/PostFilePicker.js';
import { PLACES, glintData, shimmer, shine } from '../founder/FounderHomeLeaderboard.js';
import { dollars } from '../founder/founder-payouts-data.js';
import { revealCards } from './card-reveal.js';
import { campaignPosts } from './campaign-manage-data.js';
import { affiliateLink, linkCounting } from './creator-home-data.js';
import { PlatformIcon, inviteGsap } from './InviteChrome.js';
import type { Invite } from './invite.js';
import { FounderFace } from './PitchStep.js';
import { AdminRequestError } from '../../features/admin/api.js';
import { POST_CAPTION_MAX, POST_CHANNEL_NAMES, POST_DESCRIPTION_MAX, POST_PLATFORMS, startingPlatform, canHandInPosts, earnedFrom, handInPost, platformOfLink, statusWord, writesAbout, type Pitch, type PostPlatform } from './pitches.js';
import { tourNote } from '../tour/tour.js';
import { PagePicturePicker, isPictureChoice, type PictureChoice } from './PostPicturePicker.js';
import { FilePreview } from '../../components/PostContent.js';
import { POST_FILE_TYPES, postFileExtension, type ThumbnailCrop } from '@proovd/shared';
import { revealBelow } from './reveal-below.js';
import './campaign-card.css';
import { CheckMark } from '../../components/CheckMark.js';

/*
 * A campaign on Management, everything the Creator needs from the outside:
 * whose campaign it is at a glance (its logo, or else the founder's picture),
 * that it's live, the clicks, sales and earnings through their link, the link
 * itself to copy, the way into the campaign, and a quick way to hand in a post
 * and say where it went up. The same quiet card as the Pitches page's.
 */


/*
 * The creator rankings' medals, for where the Creator stands on a campaign's
 * leaderboard: the podium's gold and silver rings and pills for first and
 * second, and its bronze for third and every place after. On a pill this
 * small the podium's pale gold and silver lettering wouldn't read, so it's
 * darker here.
 */
/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
const ordinal = (n: number) => {
  const ends = ['th', 'st', 'nd', 'rd'];
  const last = n % 100;
  return `${n}${ends[(last - 20) % 10] ?? ends[last] ?? ends[0]}`;
};
const MEDAL_INK: readonly { ink: string; shimmer: string }[] = [
  { ink: '#7a7431', shimmer: '#aaa451' },
  { ink: '#5f5e5c', shimmer: '#8d8c8a' },
  { ink: '#e7cdb8', shimmer: '#fff3e9' },
];
const HOW_LONG_THE_THANKS_STAYS = 3200;

type Phase = 'idle' | 'composing' | 'thanks';
/** How the row moves when the post form opens and closes: one curve for the push, a quick fade for the words. */
const PUSH = { duration: 0.55, ease: 'power3.inOut' };

export function CampaignCard({ invite, pitch, onManage }: { invite: Invite; pitch: Pitch; onManage: () => void }) {
  const run = pitch.running;
  // Where they stand on this campaign's creator leaderboard: a medal once ranked (bronze from third down), a dash while it's too early.
  const rank = run?.rank && run.rank >= 1 ? run.rank : null;
  const place = rank === null ? null : Math.min(rank, 3) - 1;
  const podium = place === null ? null : PLACES[place] ?? null;
  const lettering = place === null ? undefined : MEDAL_INK[place];
  // An account's link is Proovd's, made once both sides accepted; there is none before that.
  const link = affiliateLink(invite, pitch);
  const counting = linkCounting(invite, pitch);
  const founder = pitch.founder ?? 'the founder';
  const [posts, setPosts] = useState(() => campaignPosts(invite, pitch).length);
  const [copied, setCopied] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [handedIn, setHandedIn] = useState<PostPlatform | null>(null);
  const url = useRef<HTMLSpanElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const manageButton = useRef<HTMLButtonElement>(null);
  const postButton = useRef<HTMLButtonElement>(null);
  const moving = useRef(false);
  const shownPhase = useRef<Phase>('idle');
  const stats = [
    { label: 'Link clicks', value: run?.clicks ?? 0, text: (run?.clicks ?? 0).toLocaleString('en-US'), money: false },
    { label: 'Sales', value: run?.orders ?? 0, text: (run?.orders ?? 0).toLocaleString('en-US'), money: false },
    { label: 'Earnings', value: Math.round(earnedFrom(pitch)), text: dollars(Math.round(earnedFrom(pitch))), money: true },
  ];

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (phase !== 'thanks') return;
    const timer = window.setTimeout(() => setPhase('idle'), HOW_LONG_THE_THANKS_STAYS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const copy = async () => {
    if (!link) return;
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

  /*
   * Submit a post grows across the row, pushing Manage campaign out of its
   * way, and opens into the form, which is the same white bar. (Stacked on a
   * phone, Manage campaign folds away above it instead.)
   */
  const openPostForm = () => {
    if (moving.current) return;
    const gsap = inviteGsap();
    const row = actions.current;
    const manage = manageButton.current;
    const post = postButton.current;
    if (!gsap || !row || !manage || !post) { setPhase('composing'); return; }
    moving.current = true;
    const { across, gap } = rowShape(row);
    const push = gsap.timeline({ defaults: PUSH, onComplete: () => { moving.current = false; setPhase('composing'); } })
      .to(post.querySelectorAll(':scope > :not(.sr-only)'), { autoAlpha: 0, duration: 0.2, ease: 'power2.out' }, 0);
    if (across) {
      gsap.set(manage, { flex: 'none', width: manage.offsetWidth });
      gsap.set(post, { flex: 'none', width: post.offsetWidth });
      // It turns white as it grows (from its hover tint), the white of the form it becomes.
      push.to(manage, { width: 0, marginRight: -gap, autoAlpha: 0 }, 0).to(post, { width: row.clientWidth, backgroundColor: '#ffffff' }, 0);
    } else {
      gsap.set(manage, { height: manage.offsetHeight });
      push.to(manage, { height: 0, marginBottom: -gap, autoAlpha: 0 }, 0);
    }
  };

  // Back from the form, or from saying a post is in: the bar gives Manage campaign its room back and settles to its own size.
  useLayoutEffect(() => {
    const was = shownPhase.current;
    shownPhase.current = phase;
    if (phase !== 'idle' || was === 'idle') return;
    const gsap = inviteGsap();
    const row = actions.current;
    const manage = manageButton.current;
    const post = postButton.current;
    if (!gsap || !row || !manage || !post) return;
    moving.current = true;
    const { across, gap } = rowShape(row);
    const words = Array.from(post.querySelectorAll(':scope > :not(.sr-only)'));
    const settle = gsap.timeline({
      defaults: PUSH,
      onComplete: () => {
        moving.current = false;
        gsap.set([manage, post, ...words], { clearProps: 'flex,width,height,marginRight,marginBottom,opacity,visibility,backgroundColor' });
      },
    });
    if (across) {
      const natural = { manage: manage.offsetWidth, post: post.offsetWidth, row: row.clientWidth };
      gsap.set([manage, post], { flex: 'none' });
      settle
        .fromTo(manage, { width: 0, marginRight: -gap, autoAlpha: 0 }, { width: natural.manage, marginRight: 0, autoAlpha: 1 }, 0)
        .fromTo(post, { width: natural.row, backgroundColor: was === 'thanks' ? '#e3fbe9' : '#ffffff' }, { width: natural.post, backgroundColor: '#ffffff' }, 0);
    } else {
      settle.fromTo(manage, { height: 0, marginBottom: -gap, autoAlpha: 0 }, { height: manage.offsetHeight, marginBottom: 0, autoAlpha: 1 }, 0);
    }
    settle.fromTo(words, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, ease: 'power2.out' }, 0.35);
    return () => settle.kill();
  }, [phase]);

  return <article className="ci-ccard">
    <div className="ci-ccard__top">
      <div className="ci-ccard__who">
        {/* A medal's ring round the picture when it places, its highlight in its pill's colour; otherwise the green ring the Pitches page uses. */}
        <span
          className={`ci-ccard__mark${podium ? ' ci-ccard__mark--medal' : ''}`}
          {...(podium ? glintData(podium.ring.stops) : {})}
          style={podium ? { background: shine(podium.ring.angle, podium.ring.stops, podium.ring.color, onPage(podium.ring.color, podium.pill.glow)), '--medal-edge': podium.ring.color } as CSSProperties : undefined}
        >
          <span className={`ci-ccard__face${pitch.logo ? ' ci-ccard__face--logo' : ''}`}>
            {pitch.logo ? <img src={pitch.logo} alt="" /> : <FounderFace pitch={pitch} />}
          </span>
        </span>
        <div>
          {/* That it's live sits beside the name; where they stand has the line under it to itself. */}
          <div className="ci-ccard__title">
            <h2 className="ci-ccard__name">{pitch.product}</h2>
            <p className="ci-ccard__live">
              {statusWord(invite, pitch)}
              {posts > 0 && <span className="ci-ccard__posts"> · {posts} {posts === 1 ? 'post' : 'posts'}</span>}
            </p>
          </div>
          <div className="ci-ccard__state">
            {podium && lettering && rank !== null
              ? <span
                  className="ci-ccard__rank ci-ccard__rank--medal"
                  data-land
                  {...glintData(podium.pill.stops)}
                  style={{ background: shine(podium.pill.angle, podium.pill.stops, podium.pill.color, onPage(podium.pill.color, podium.pill.glow)), '--medal-edge': podium.pill.color, color: lettering.ink } as CSSProperties}
                  title={`Where you stand among ${pitch.product}’s creators, by sales`}
                >
                  <span className="ci-ccard__rank-ink" style={{ backgroundImage: shimmer(podium.pill.angle, podium.pill.stops, lettering.ink, lettering.shimmer) }}>
                    {ordinal(rank)} on the creator leaderboard<span className="sr-only"> for {pitch.product}</span>
                  </span>
                </span>
              // Too early in the campaign to rank its creators: the place is a dash.
              : <span className="ci-ccard__rank" data-land title={`Too early in ${pitch.product}’s campaign to rank its creators`}>
                  <span className="ci-ccard__rank-ink"><span aria-hidden="true">–st on the creator leaderboard</span><span className="sr-only">Not on {pitch.product}’s creator leaderboard yet</span></span>
                </span>}
          </div>
        </div>
      </div>
      <dl className="ci-ccard__stats">
        {stats.map(stat => <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd data-count={stat.value} data-money={stat.money ? '' : undefined} data-text={stat.text}>{stat.text}</dd>
        </div>)}
      </dl>
    </div>

    {link
      ? <div className="ci-ccard__link">
          <span className="ci-ccard__link-label">Your affiliate link</span>
          <span className="ci-ccard__link-url" ref={url}>{link.replace(/^https?:\/\//, '')}</span>
          <button type="button" className={`ci-ccard__copy${copied ? ' is-copied' : ''}`} onClick={() => void copy()} aria-label={copied ? `Copied your ${pitch.product} link` : `Copy your ${pitch.product} link`}>
            {copied ? <CheckIcon /> : <CopyIcon />}<span aria-hidden="true">{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      : <p className="ci-ccard__pending">Your affiliate link arrives once {founder} accepts too.</p>}

    {phase === 'composing'
      ? <PostForm
          pitch={pitch}
          allowUpload={Boolean(invite.account)}
          initial={startingPlatform(invite.profile.platform)}
          opened
          onCancel={() => setPhase('idle')}
          onHandIn={async post => {
            await handInPost(invite, pitch, post);
            // Counted again rather than added to: the same link twice is one post.
            setPosts(campaignPosts(invite, pitch).length);
            setHandedIn(post.platform);
            setPhase('thanks');
          }}
        />
      : phase === 'thanks' && handedIn
        ? <p className="ci-ccard__thanks" role="status"><CheckIcon />Your {handedIn === 'other' ? '' : `${POST_CHANNEL_NAMES[handedIn]} `}post is in. We’ll track how it does.</p>
        : <div className="ci-ccard__actions" ref={actions}>
            <button type="button" className="ci-ccard__manage" ref={manageButton} onClick={onManage}>Manage campaign<span className="sr-only">, {pitch.product}</span></button>
            {/* An account hands posts in once both sides have accepted (2026-11-16). */}
            {canHandInPosts(invite, pitch) && <button type="button" className="ci-ccard__post" ref={postButton} onClick={openPostForm}><PlusIcon /><span>Submit a post</span><span className="sr-only"> for {pitch.product}</span></button>}
          </div>}
  </article>;
}

/** Whether the row runs across (desktop) or stacks (phone), and the gap between its two buttons. */
function rowShape(row: HTMLElement) {
  const style = getComputedStyle(row);
  const across = style.flexDirection !== 'column';
  return { across, gap: parseFloat(across ? style.columnGap : style.rowGap) || 0 };
}

/** Where a post usually goes up for this Creator: their own platform, when it's one a post can be on. */

/**
 * What the Creator writes about a post that isn't a link to a public post (2026-11-30, the owner: student clubs,
 * communities): a caption, and where and how it went out. The Founder sees both with the post. Each is optional.
 */
export function PostWords({ caption, description, founder, disabled, onCaption, onDescription }: {
  caption: string;
  description: string;
  founder: string | null;
  disabled: boolean;
  onCaption: (value: string) => void;
  onDescription: (value: string) => void;
}) {
  return <div className="ci-post-words">
    <label className="ci-post-words__field">
      <span>Caption</span>
      <input type="text" maxLength={POST_CAPTION_MAX} value={caption} disabled={disabled} placeholder="What the post says, in a line" onChange={event => onCaption(event.target.value)} />
    </label>
    <label className="ci-post-words__field">
      <span>Description</span>
      <textarea rows={3} maxLength={POST_DESCRIPTION_MAX} value={description} disabled={disabled}
        placeholder="Where it went out and who saw it, like “Pinned in our 300-member coding club’s group chat”" onChange={event => onDescription(event.target.value)} />
    </label>
    <p className="ci-post-words__note">Both optional. {founder ?? 'The founder'} sees them with your post.</p>
  </div>;
}

/**
 * One white bar, the one Submit a post grew into: where it went up, the link,
 * and hand it in. Pasting a link picks the platform from it. Opened from the
 * card its parts come in, the link takes the cursor, and they go before it
 * closes; on a campaign's own page it's simply there, with nothing to close.
 */
export function PostForm({ pitch, initial, opened = false, allowUpload = false, onCancel, onHandIn }: {
  pitch: Pitch;
  initial: PostPlatform;
  opened?: boolean;
  allowUpload?: boolean;
  onCancel?: () => void;
  /** May be async: while it runs the form waits, and if it rejects the form says why and keeps the link. */
  onHandIn: (post: { url: string; platform: PostPlatform; at: string; caption?: string; description?: string; picture?: string | null; pictureCrop?: ThumbnailCrop; pictureCropTile?: ThumbnailCrop; video?: PageVideo }) => void | Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  // A newsletter's picture, as they choose it from its page (2026-12-01). Nothing is framed here since 2026-12-03.
  const [pictureChoice, setPictureChoice] = useState<PictureChoice | null>(null);
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [platform, setPlatform] = useState(initial);
  const [link, setLink] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  /*
   * While the link is being read (its preview, or a newsletter's pictures), Submit is grey and waits (2026-12-02, the
   * owner: "if the link is being fetched make the submit button grey so the user doesn't keep clicking it"). So it does
   * while the post is being handed in, which reads the link too.
   */
  const [readingPreview, setReadingPreview] = useState(false);
  const [readingPictures, setReadingPictures] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const leaving = useRef(false);
  const id = useId();
  const parts = () => form.current?.querySelectorAll('.ci-ccard__bar > *') ?? [];
  /*
   * What a post brings in, shown (2026-12-02, the owner: "when a user uploads a pic or video or the link pulls anything
   * scroll the screen down"): a file chosen, a picture uploaded for a newsletter or a community, a link's preview read
   * (or its player shown), a page's pictures read. The dash moves down to it, never up: to Submit where it fits, and
   * never past the top of what just showed (`keep`, reveal-below.ts).
   */
  const following = useRef<(() => void) | null>(null);
  // On the next frame, once what showed is laid out.
  const reveal = useCallback((keep: string) => {
    following.current?.();
    const frame = requestAnimationFrame(() => { if (form.current) following.current = revealBelow(form.current, keep); });
    following.current = () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => () => following.current?.(), []);
  const previewReading = useRef(false);
  const picturesReading = useRef(false);
  // A link's preview once it has been read; a new link's preview says it is reading in the same moment the last one
  // says it stopped, so the reveal waits a tick to see which is so. Its Submit is beside the link, so the link stays.
  const revealPreview = useCallback(() => {
    window.setTimeout(() => {
      if (!previewReading.current && form.current?.querySelector('.submitted-post')) reveal('.ci-ccard__bar');
    }, 0);
  }, [reveal]);
  const onPreviewReading = (reading: boolean) => {
    const was = previewReading.current;
    previewReading.current = reading;
    setReadingPreview(reading);
    if (was && !reading) revealPreview();
  };
  const onPicturesReading = (reading: boolean) => {
    const was = picturesReading.current;
    picturesReading.current = reading;
    setReadingPictures(reading);
    if (was && !reading) reveal('.ci-picture');
  };

  useLayoutEffect(() => {
    if (!opened) return;
    inviteGsap()?.fromTo(parts(), { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.35, stagger: 0.04, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (opened) input.current?.focus(); }, [opened]);

  const close = () => {
    if (sending || leaving.current || !onCancel) return;
    leaving.current = true;
    const gsap = inviteGsap();
    if (!gsap) { onCancel(); return; }
    gsap.to(parts(), { autoAlpha: 0, duration: 0.15, ease: 'power2.in', onComplete: onCancel });
  };
  const change = (value: string) => {
    setLink(value);
    setProblem(null);
    const found = platformOfLink(value.trim());
    if (!found) return;
    const basic = (value: PostPlatform) => POST_PLATFORMS.some(option => option.id === value);
    if (!allowUpload && !basic(found)) setPlatform('other');
    else setPlatform(current => found === 'other' && !basic(current) ? current : found);
  };
  // A newsletter's link chooses its picture from its page (2026-12-01); an account's only, which can read it. So does a
  // community's, a picture or a video (2026-12-02, the owner: "for communities make it so they aren't like blogs or
  // newsletters but they make you choose a pic or video on the page and put captions on them or videos no caption").
  const community = platform === 'community';
  const pagePicture = allowUpload && (platform === 'newsletter' || community) && !file && platformOfLink(link.trim()) !== null;
  // An uploaded picture or video is shown whole beside what they write about it (2026-12-03, the owner: "remove the
  // crop editor, just show the user their image or video and the caption description fields beside it").
  const fileExtension = file ? postFileExtension(file.name) : null;
  const fileMedia = !!file && !postFileProblem(file) && !!fileExtension && /^(image|video)\//.test(POST_FILE_TYPES[fileExtension]);
  const showsPreview = !file && !!platformOfLink(link.trim()) && platform !== 'newsletter';
  const reading = (showsPreview && readingPreview) || (pagePicture && readingPictures);
  // A file, as soon as it is chosen; a link whose preview needs no reading (a player, a file), as soon as it shows.
  useEffect(() => { if (file) reveal('.post-file'); }, [file, reveal]);
  const previewAddress = !file && platformOfLink(link.trim()) && platform !== 'newsletter' && platform !== 'community' ? link.trim() : '';
  useEffect(() => { if (previewAddress) revealPreview(); }, [previewAddress, revealPreview]);
  const handIn = async (event: FormEvent) => {
    event.preventDefault();
    if (sending || reading) return;
    const address = link.trim();
    if (file && postFileProblem(file)) { setProblem(postFileProblem(file)); return; }
    if (!file && !platformOfLink(address)) {
      setProblem('Paste the whole link to your post, starting with https://');
      input.current?.focus();
      return;
    }
    setSending(true);
    try {
      const url = file ? await uploadAffiliatePost(pitch.id, file, 'matches') : address;
      // What they wrote about it, for a post that is a file or went out with no post of its own to link (2026-11-30).
      const words = writesAbout(platform, !!file) ? { ...(caption.trim() ? { caption: caption.trim() } : {}), ...(description.trim() ? { description: description.trim() } : {}) }
        // A community's picture is captioned where it is chosen; its video is not.
        : community && pagePicture && isPictureChoice(pictureChoice) && caption.trim() ? { caption: caption.trim() } : {};
      // A newsletter's picture as they chose it: one of its page's, one of their own (uploaded now), or none.
      const picture = !pagePicture
        ? undefined
        : pictureChoice?.kind === 'page' ? pictureChoice.url
        : pictureChoice?.kind === 'upload' ? await uploadAffiliatePost(pitch.id, pictureChoice.file, 'matches')
        // A video is shown by its own still until it plays.
        : pictureChoice?.kind === 'video' ? pictureChoice.video.poster
        // A community's page with nothing chosen is read as any page is.
        : community && !pictureChoice ? undefined
        : null;
      const video = pagePicture && pictureChoice?.kind === 'video' ? pictureChoice.video : undefined;
      await onHandIn({ url, platform, at: new Date().toISOString(), ...words, ...(picture !== undefined ? { picture } : {}), ...(video ? { video } : {}) });
    } catch (caught: unknown) {
      const detail = caught instanceof AdminRequestError ? caught.detail : null;
      setProblem([detail?.whatHappened, detail?.next].filter(Boolean).join(' ') || (caught instanceof Error ? caught.message : 'Your post was not handed in. Try again.'));
      input.current?.focus();
    } finally {
      setSending(false);
    }
  };

  // Where there is a picture to choose, or a file's picture or video to see, Submit waits under it at its width (2026-12-02,
  // the owner: "put it middle down under the crop editor and make it the width of the thing").
  const pictureSection = fileMedia || pagePicture;
  const submit = (wide: boolean) => <button type="submit" className={`ci-ccard__send${wide ? ' ci-ccard__send--wide' : ''}`} disabled={sending || reading}>
    {sending ? 'Submitting…' : wide ? 'Submit post' : 'Submit'}{wide ? null : <span className="sr-only"> post</span>}
  </button>;
  const actions = <>
    {pictureSection ? null : submit(false)}
    {onCancel && <button type="button" className="ci-ccard__cancel" disabled={sending} onClick={close} aria-label="Cancel"><CrossIcon /></button>}
  </>;
  /*
   * Where it went up, as the platforms' own icons (2026-11-29: the owner
   * preferred these to the drop-down a signed-in Creator had been given). An
   * account's own kind of channel (a newsletter, a community…) comes first
   * when it isn't one of the four, and so does one a pasted link names (X, a
   * podcast), so whatever is picked is always one of the icons.
   */
  const basics: readonly PostPlatform[] = POST_PLATFORMS.map(option => option.id);
  const extras = allowUpload ? [...new Set([initial, platform])].filter(channel => !basics.includes(channel)) : [];
  const options = [...extras.map(channel => ({ id: channel, label: POST_CHANNEL_NAMES[channel] })), ...POST_PLATFORMS];
  // `data-ready` once the link is one that can be handed in: a practice run's hint then points at Submit.
  return <form className="ci-ccard__compose" data-ready={file || platformOfLink(link.trim()) ? '' : undefined} aria-busy={sending || undefined} ref={form} onSubmit={event => void handIn(event)} onKeyDown={event => { if (event.key === 'Escape') close(); }} noValidate aria-label={`Submit a post for ${pitch.product}`}>
    <div className="ci-ccard__bar">
      <fieldset className="ci-ccard__platforms" disabled={sending}>
        <legend className="sr-only">Where it went up</legend>
        {options.map(option => <label key={option.id} className="ci-ccard__platform" title={option.label}>
          <input type="radio" name={`${id}-platform`} value={option.id} checked={platform === option.id} onChange={() => setPlatform(option.id)} />
          <ChannelIcon platform={option.id} />
          <span className="sr-only">{option.label}</span>
        </label>)}
      </fieldset>
      <input
        ref={input}
        disabled={sending || !!file}
        className="ci-ccard__input"
        type="url"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        placeholder={file ? 'Your file goes in instead of a link' : 'Paste the link to your post'}
        value={link}
        onChange={event => change(event.target.value)}
        aria-label="Link to your post"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
      />
      {actions}
    </div>
    {allowUpload && <PostFilePicker file={file} preview={!fileMedia} disabled={sending} onChange={next => { setFile(next); setProblem(next && postFileProblem(next)); }} />}
    {/* Their picture or video on the left, what they write about it on the right, Submit under both (2026-12-03). */}
    {fileMedia && file ? <section className="ci-post-media" aria-label="Your post">
      <div className="ci-post-media__file"><FilePreview key={file.name + file.lastModified} file={file} /></div>
      {writesAbout(platform, true) ? <PostWords caption={caption} description={description} founder={pitch.founder} disabled={sending} onCaption={setCaption} onDescription={setDescription} /> : null}
      <div className="ci-post-media__foot">{submit(true)}</div>
    </section>
      // What they write about any other post comes before Submit (2026-12-02, the owner: "move this above the submit button").
      : writesAbout(platform, !!file) && <PostWords caption={caption} description={description} founder={pitch.founder} disabled={sending} onCaption={setCaption} onDescription={setDescription} />}
    {pagePicture && <PagePicturePicker
      associationId={pitch.id}
      link={link.trim()}
      founder={pitch.founder}
      choice={pictureChoice}
      disabled={sending}
      onChoice={setPictureChoice}
      onReading={onPicturesReading}
      community={community}
      caption={community ? <label className="ci-post-words__field">
        <span>Caption</span>
        <input type="text" maxLength={POST_CAPTION_MAX} value={caption} disabled={sending} placeholder="What the picture says, in a line" onChange={event => setCaption(event.target.value)} />
      </label> : null}
      footer={submit(true)}
    />}
    {/* A newsletter shows no preview of its page (2026-12-02, the owner): its picture card has the way to it. */}
    {!file && platformOfLink(link.trim()) && (platform !== 'newsletter' && platform !== 'community'
      ? <PostContent url={link.trim()} onReading={onPreviewReading} />
      : !pagePicture && <a className="ci-picture__original" href={link.trim()} target="_blank" rel="noopener noreferrer">Open original post</a>)}
    {problem && <p className="ci-ccard__problem" id={`${id}-problem`} role="alert">{problem}</p>}
  </form>;
}

/* ── Arriving ─────────────────────────────────────────────────────────── */

/**
 * A medal's highlight on the dashboard's pale page (2026-12-01, the owner: "the gradients glitch on these in the aff
 * dashboards"). The podium's pure white glint reads against its sky, but here it met the page's own near-white as it
 * passed the ring's and the pill's edges, and the shapes seemed to break up. So here the highlight is a pale tint of
 * the medal, and each keeps an edge in its own colour (`--medal-edge`, campaign-card.css) the whole way round.
 */
const onPage = (color: string, glow: string) => `color-mix(in srgb, ${glow} 68%, ${color})`;

/**
 * The campaigns arrive as every homepage card does (`card-reveal.ts`), and as
 * each lands its numbers count up and its medal pops on, as on the founder
 * dash's podium. Returns what undoes it.
 */
export const revealCampaigns = (list: HTMLElement) => revealCards(list, '.ci-ccard', {
  land: (arrival, card) => {
    const medal = card.querySelector('.ci-ccard__rank');
    if (medal) arrival.fromTo(medal, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'back.out(2)' }, 0.35);
    card.querySelectorAll<HTMLElement>('[data-count]').forEach(figure => {
      const to = Number(figure.dataset.count);
      const write = (value: number) => {
        const whole = Math.round(value);
        figure.textContent = figure.dataset.money !== undefined ? dollars(whole) : whole.toLocaleString('en-US');
      };
      const tally = { value: 0 };
      write(0);
      arrival.fromTo(tally, { value: 0 }, {
        value: to,
        duration: 1.2,
        ease: 'power2.out',
        onUpdate: () => write(tally.value),
        onComplete: () => { figure.textContent = figure.dataset.text ?? ''; },
      }, 0.35);
    });
  },
  // Cut short, the figures still read in full.
  settle: card => card.querySelectorAll<HTMLElement>('[data-count]').forEach(figure => { figure.textContent = figure.dataset.text ?? ''; }),
});

/* ── Icons ─────────────────────────────────────────────────────────────── */

export function CopyIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>;
}
/** Proovd's check (components/CheckMark.tsx), in the colour of what it sits in. */
export function CheckIcon() {
  return <CheckMark />;
}
function PlusIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
}
function CrossIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>;
}
export function LinkIcon() {
  return <svg className="ci-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" fill="none" stroke="#013f17" strokeWidth="2" strokeLinecap="round" /></svg>;
}
/** Line marks, in the link icon's green and weight, for the kinds of channel that have no logo of their own. */
const CHANNEL_LINES: Partial<Record<PostPlatform, ReactElement>> = {
  newsletter: <><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="m4 7.5 8 6 8-6" /></>,
  community: <><circle cx="9" cy="9" r="3.2" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="16.6" cy="8.6" r="2.5" /><path d="M15.8 13.7c2.5-.2 4.4 1.5 4.8 4.3" /></>,
  course: <><path d="M12 6.6C10 5.2 7.4 4.6 4 4.6v13c3.4 0 6 .6 8 2 2-1.4 4.6-2 8-2v-13c-3.4 0-6 .6-8 2z" /><path d="M12 6.6v13" /></>,
  student: <><path d="m2.5 9.2 9.5-4.6 9.5 4.6-9.5 4.6z" /><path d="M6.5 11.3v4.4c1.5 1.4 3.4 2.1 5.5 2.1s4-.7 5.5-2.1v-4.4M21.5 9.2v5.3" /></>,
  niche_marketer: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.6" /><circle cx="12" cy="12" r="1" fill="#013f17" /></>,
};
/** A channel's mark in the post bar: its logo, a line mark for a kind of channel, or the link for anywhere else. */
function ChannelIcon({ platform }: { platform: PostPlatform }) {
  if (platform === 'other') return <LinkIcon />;
  if (platform === 'x') return <svg className="ci-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" fill="#111" /></svg>;
  const line = CHANNEL_LINES[platform];
  if (line) return <svg className="ci-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#013f17" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{line}</svg>;
  return <PlatformIcon platform={platform} />;
}
