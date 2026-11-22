import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { PLACES, glintData, shimmer, shine } from '../founder/FounderHomeLeaderboard.js';
import { dollars } from '../founder/founder-payouts-data.js';
import { revealCards } from './card-reveal.js';
import { campaignPosts } from './campaign-manage-data.js';
import { affiliateLink, linkCounting } from './creator-home-data.js';
import { PlatformIcon, inviteGsap } from './InviteChrome.js';
import type { Invite } from './invite.js';
import { FounderFace } from './PitchStep.js';
import { AdminRequestError } from '../../features/admin/api.js';
import { POST_PLATFORMS, canHandInPosts, earnedFrom, handInPost, platformOfLink, statusWord, type Pitch, type PostPlatform } from './pitches.js';
import { tourNote } from '../tour/tour.js';
import './campaign-card.css';

/*
 * A campaign on Management, everything the Creator needs from the outside:
 * whose campaign it is at a glance (its logo, or else the founder's picture),
 * that it's live, the clicks, sales and earnings through their link, the link
 * itself to copy, the way into the campaign, and a quick way to hand in a post
 * and say where it went up. The same quiet card as the Pitches page's.
 */

const PLATFORM_WORD: Record<PostPlatform, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', other: '' };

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
          style={podium ? { background: shine(podium.ring.angle, podium.ring.stops, podium.ring.color, podium.pill.glow) } : undefined}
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
                  style={{ background: shine(podium.pill.angle, podium.pill.stops, podium.pill.color, podium.pill.glow), color: lettering.ink } as CSSProperties}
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
    {link && !counting && <p className="ci-ccard__pending ci-ccard__pending--note">Not counting clicks yet: Proovd switches it on when {pitch.product} goes live.</p>}

    {phase === 'composing'
      ? <PostForm
          pitch={pitch}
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
        ? <p className="ci-ccard__thanks" role="status"><CheckIcon />Your {PLATFORM_WORD[handedIn] ? `${PLATFORM_WORD[handedIn]} ` : ''}post is in. We’ll track how it does.</p>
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
export function startingPlatform(platform: string | null): PostPlatform {
  return POST_PLATFORMS.find(item => item.id === platform)?.id ?? 'tiktok';
}

/**
 * One white bar, the one Submit a post grew into: where it went up, the link,
 * and hand it in. Pasting a link picks the platform from it. Opened from the
 * card its parts come in, the link takes the cursor, and they go before it
 * closes; on a campaign's own page it's simply there, with nothing to close.
 */
export function PostForm({ pitch, initial, opened = false, onCancel, onHandIn }: {
  pitch: Pitch;
  initial: PostPlatform;
  opened?: boolean;
  onCancel?: () => void;
  /** May be async: while it runs the form waits, and if it rejects the form says why and keeps the link. */
  onHandIn: (post: { url: string; platform: PostPlatform; at: string }) => void | Promise<void>;
}) {
  const [platform, setPlatform] = useState(initial);
  const [link, setLink] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const leaving = useRef(false);
  const id = useId();
  const parts = () => form.current?.querySelectorAll('.ci-ccard__bar > *') ?? [];

  useLayoutEffect(() => {
    if (!opened) return;
    inviteGsap()?.fromTo(parts(), { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.35, stagger: 0.04, ease: 'power3.out', clearProps: 'transform,opacity,visibility' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (opened) input.current?.focus(); }, [opened]);

  const close = () => {
    if (leaving.current || !onCancel) return;
    leaving.current = true;
    const gsap = inviteGsap();
    if (!gsap) { onCancel(); return; }
    gsap.to(parts(), { autoAlpha: 0, duration: 0.15, ease: 'power2.in', onComplete: onCancel });
  };
  const change = (value: string) => {
    setLink(value);
    setProblem(null);
    const found = platformOfLink(value.trim());
    if (found) setPlatform(found);
  };
  const handIn = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const address = link.trim();
    if (!platformOfLink(address)) {
      setProblem('Paste the whole link to your post, starting with https://');
      input.current?.focus();
      return;
    }
    setSending(true);
    try {
      await onHandIn({ url: address, platform, at: new Date().toISOString() });
    } catch (caught: unknown) {
      const detail = caught instanceof AdminRequestError ? caught.detail : null;
      setProblem([detail?.whatHappened, detail?.next].filter(Boolean).join(' ') || 'Your post was not handed in. Try again.');
      input.current?.focus();
    } finally {
      setSending(false);
    }
  };

  // `data-ready` once the link is one that can be handed in: a practice run's hint then points at Submit.
  return <form className="ci-ccard__compose" data-ready={platformOfLink(link.trim()) ? '' : undefined} aria-busy={sending || undefined} ref={form} onSubmit={event => void handIn(event)} onKeyDown={event => { if (event.key === 'Escape') close(); }} noValidate aria-label={`Submit a post for ${pitch.product}`}>
    <div className="ci-ccard__bar">
      <fieldset className="ci-ccard__platforms">
        <legend className="sr-only">Where it went up</legend>
        {POST_PLATFORMS.map(option => <label key={option.id} className="ci-ccard__platform" title={option.label}>
          <input type="radio" name={`${id}-platform`} value={option.id} checked={platform === option.id} onChange={() => setPlatform(option.id)} />
          {option.id === 'other' ? <LinkIcon /> : <PlatformIcon platform={option.id} />}
          <span className="sr-only">{option.label}</span>
        </label>)}
      </fieldset>
      <input
        ref={input}
        className="ci-ccard__input"
        type="url"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        placeholder="Paste the link to your post"
        value={link}
        onChange={event => change(event.target.value)}
        aria-label="Link to your post"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
      />
      <button type="submit" className="ci-ccard__send" disabled={sending}>Submit<span className="sr-only"> post</span></button>
      {onCancel && <button type="button" className="ci-ccard__cancel" onClick={close} aria-label="Cancel"><CrossIcon /></button>}
    </div>
    {problem && <p className="ci-ccard__problem" id={`${id}-problem`} role="alert">{problem}</p>}
  </form>;
}

/* ── Arriving ─────────────────────────────────────────────────────────── */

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
export function CheckIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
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
