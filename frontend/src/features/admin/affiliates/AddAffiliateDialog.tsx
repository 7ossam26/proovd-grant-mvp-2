/**
 * Add affiliate — puts one person on Proovd's list (2026-11-16).
 *
 * Name, handle and email are needed; the rest is what the affiliate sees
 * prefilled on "How we have you on file" and can correct there. Adding someone
 * sets them for no Founder: that happens on a Founder's Application review, or
 * from the affiliate's own record.
 *
 * ── Two steps (2026-11-20) ─────────────────────────────────────────────────
 * It had grown into one long sheet that asked everything of everyone: videos
 * of a newsletter writer, community messages of a YouTuber ("making the creator
 * from admin has become a bit too confusing", the user). So it asks one thing
 * first, and then only what that answer calls for.
 *
 *  1. Where do they post? Any of the nine places, several at once. The first
 *     one ticked is their main one; any other ticked one can be made it.
 *  2. For each place ticked, its link and their audience there. Then what they
 *     have to show, only the parts those places call for (`TYPE_PARTS`), with
 *     the rest one press away under "Add something else". Then who they are.
 *     Beside it all, the Founder's own view of them, as it is being made.
 *
 * Going back to step 1 loses nothing: step 2 stays as it was left, and a place
 * unticked and ticked again still has its link.
 *
 * ── What is sent ───────────────────────────────────────────────────────────
 * The same three requests as before, in the same order. Their main place is
 * the affiliate's own `platform`, with its link and audience. Every other
 * place is a row of what they show a Founder (`showcase.channels`), the rows
 * "Their other platforms" makes on their record. What they show is its own
 * write straight after the affiliate is made, and their picture another; if
 * only those fail, the affiliate is still on the list and their record is
 * where to finish.
 *
 * ── Reading a link ─────────────────────────────────────────────────────────
 * Any place's link can be read. What it says fills what was left empty: that
 * place's audience, their handle, and their picture, which becomes their
 * profile picture unless Admin chose one or says not to use it. It lists their
 * videos, episodes, posts or pictures alongside the other links already read. A
 * link never changes where they post: where it is plainly for another place
 * than the one it was typed under, one line says so.
 *
 * ── Nothing twice ──────────────────────────────────────────────────────────
 * Repeated platform links are flagged where they are typed.
 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CREATOR_CHANNEL_TILES,
  EMPTY_SHOWCASE,
  SHOWCASE_LIMITS,
  SOCIAL_STAT_LABELS,
  channelPlatformOf,
  hasShowcase,
  type AffiliateShowcase,
  type ShowcaseChannel,
  type ShowcaseStat,
} from '@proovd/shared';
import { AdminRequestError } from '../api.js';
import { Overlay } from '../founders/dialogs/Overlay.js';
import { photoDataUrl, photoFromDataUrl } from '../photo.js';
import { createAffiliate, lookupChannel, readChannelPicture, setAffiliatePhoto, setAffiliateShowcase, type ChannelLookup, type NewAffiliate } from './api.js';
import { FounderView, withStatOrder, withStatVisibility } from './FounderView.js';
import { profileTarget, type Capture } from './profileReader.js';
import { SpotifyListenerField } from './SpotifyListenerField.js';
import { isSpotifyShow } from '../../../lib/spotifyAudience.js';
import { LifetimeViewsField } from '../../../components/ChannelTotals.js';
import { ChannelLogo } from '../../../components/ChannelLogo.js';
import { ChannelFind, ReadingNotes, SOCIAL, ShowcaseEditor, channelSourceKey, halfFilledStat, refusalWords, starterStats, trimmedShowcase, useChannelSources, type ChannelReading, type ShowcasePartName } from './ShowcaseEditor.js';
import { sameLink } from './showcaseRepeats.js';

const EMAIL = /^\S+@\S+\.\S+$/;

const platformChoices = [...CREATOR_CHANNEL_TILES, { id: 'website', label: 'Other platform' }];
const labelOf = (type: string): string => platformChoices.find(tile => tile.id === type)?.label ?? type;
interface Place { id: string; type: string }

/** What each place they post has to show a Founder. Their numbers go with every one. */
const TYPE_PARTS: Record<string, readonly ShowcasePartName[]> = {
  youtube: ['videos', 'numbers'],
  tiktok: ['videos', 'numbers'],
  x: ['x', 'numbers'],
  instagram: ['videos', 'numbers'],
  podcast: ['videos', 'numbers'],
  newsletter: ['posts', 'numbers'],
  community: ['messages', 'videos', 'numbers'],
  course: ['course', 'videos', 'pictures', 'numbers'],
  student: ['pictures', 'videos', 'numbers'],
  niche_marketer: ['pictures', 'videos', 'numbers'],
};

/** The parts this sheet can draw, in the order they are drawn. Their other platforms are the places ticked in step 1. */
const PARTS: readonly ShowcasePartName[] = ['videos', 'posts', 'x', 'messages', 'course', 'pictures', 'numbers'];
const PART_WORDS: Record<ShowcasePartName, string> = {
  videos: 'Videos or episodes',
  posts: 'Posts',
  x: 'X posts',
  messages: 'Community messages',
  pictures: 'Pictures',
  course: 'Course cover',
  numbers: 'Numbers',
  channels: 'Other platforms',
};

/** What each place's fields show while empty, and what its link is read for. */
const TYPE_FIELDS: Record<string, { link: string; audience: string; find: string }> = {
  youtube: { link: 'https://youtube.com/@mayaspeaks', audience: '250K subscribers', find: 'Find their videos' },
  tiktok: { link: 'https://tiktok.com/@mayaspeaks', audience: '120K followers', find: 'Find their videos' },
  instagram: { link: 'https://instagram.com/mayaspeaks', audience: '80K followers', find: 'Find their videos' },
  newsletter: { link: 'https://mayaspeaks.com', audience: '8K readers', find: 'Read their site' },
  podcast: { link: 'https://open.spotify.com/show/…', audience: '15K listeners', find: 'Find their episodes' },
  x: { link: 'https://x.com/mayaspeaks', audience: '20K followers', find: '' },
  community: { link: 'https://discord.gg/…', audience: '2,400 members', find: 'Read their site' },
  course: { link: 'https://their-course.com', audience: '900 students', find: 'Read their site' },
  student: { link: 'https://their-club.com', audience: '240 members', find: 'Read their site' },
  niche_marketer: { link: 'https://their-site.com', audience: '5K people', find: 'Read their site' },
};
const FIELDS_ELSE = { link: 'https://…', audience: '250K subscribers', find: 'Read their site' };

/** The places a link can plainly be for, as they are said in a sentence. */
const PLACE_WORDS: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', x: 'X', podcast: 'a podcast', newsletter: 'a blog' };

/**
 * Which place a link is for, where the link or its reading says: a show on Spotify or Apple is a podcast, a site
 * with posts a blog. Null for a link that could be for anything, like a club's own website.
 */
function placeOf(link: string, found: ChannelLookup | null): string | null {
  if (found) {
    if (found.platform === 'spotify' || found.platform === 'apple') return 'podcast';
    if ((found.posts ?? []).length > 0) return 'newsletter';
    if (found.platform !== 'other') return found.platform;
  }
  const on = channelPlatformOf(link);
  return on === 'youtube' || on === 'tiktok' || on === 'instagram' || on === 'x' || on === 'podcast' ? on : null;
}

/** The numbers as they start, with nothing typed in them: safe to set afresh for the places ticked. */
const untouched = (stats: readonly ShowcaseStat[]): boolean =>
  stats.every((stat) => !stat.value.trim() && (!stat.label.trim() || (SOCIAL_STAT_LABELS as readonly string[]).includes(stat.label)));

interface Block {
  postViews?: Record<string, number>;
  importedAudience?: string;
  importedViews?: number;
  lifetimeViews?: number;
  link: string;
  audience: string;
}
const BLANK: Block = { link: '', audience: '' };

interface Props {
  /** Called with the new affiliate's id once the server has recorded them. */
  onCreated: (prospectId: string, name: string) => void;
  onClose: () => void;
}

export function AddAffiliateDialog({ onCreated, onClose }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  // Step 2 is drawn from the first time it is reached, and kept as it was left while step 1 is back in view.
  const [reached, setReached] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingCovers, setPendingCovers] = useState(0);
  // What the server said of the last try. What is in the way before anything is sent is worked out as it stands
  // (`inTheWay`), and said once "Add affiliate" has been pressed on it.
  const [problem, setProblem] = useState<string | null>(null);
  const [pressed, setPressed] = useState(false);

  // Where they post: the places ticked, their main one first. Each place's link and audience is kept by the place,
  // ticked or not, so unticking one and ticking it again brings back what was typed.
  const [places, setPlaces] = useState<Place[]>([]);
  const [choosingPlatform, setChoosingPlatform] = useState(false);
  const nextPlaceId = useRef(0);
  const uncheckedPlaces = useRef(new Map<string, Place[]>());
  const mainPlace = places.find(place => place.type !== 'website');
  const coursePlace = places.find(place => place.type === 'course');
  const [blocks, setBlocks] = useState<Record<string, Block>>({});
  const blockOf = (type: string): Block => blocks[type] ?? BLANK;
  const setBlock = (type: string, part: Partial<Block>) => setBlocks(now => {
    const block = now[type] ?? BLANK;
    const changedSource = part.link !== undefined && channelSourceKey(block.link) !== channelSourceKey(part.link);
    const changedTikTok = changedSource && profileTarget(block.link)?.platform === 'tiktok';
    const next = changedSource ? { ...block, audience: block.importedAudience === block.audience ? '' : block.audience,
      lifetimeViews: changedTikTok || block.importedViews === block.lifetimeViews ? undefined : block.lifetimeViews, importedAudience: undefined, importedViews: undefined, postViews: undefined } : { ...block };
    if ('audience' in part) next.importedAudience = undefined;
    if ('lifetimeViews' in part) next.importedViews = undefined;
    return { ...now, [type]: { ...next, ...part } };
  });

  const [about, setAbout] = useState({ name: '', email: '', handle: '', niche: '', bio: '' });
  const [showcase, setShowcase] = useState<AffiliateShowcase>({ ...EMPTY_SHOWCASE, stats: starterStats('') });
  // Parts brought in beside the ones the places call for: by "Add something else", or by a reading that found some.
  const [extra, setExtra] = useState<readonly ShowcasePartName[]>([]);
  const [offering, setOffering] = useState(false);

  // Keep the catalog from each link for the lifetime of this draft.
  const [reading, setReading] = useState<string | null>(null);
  const { sources, remember } = useChannelSources(({ type, link, found }) => {
    if (type && places.some(place => place.id === type) && channelSourceKey(blockOf(type).link) === channelSourceKey(link)) {
      channelFound(type, found, mainPlace?.id === type, link);
    }
  });
  const sourceFor = (type: string) => sources.find(source => source.type === type && channelSourceKey(source.link) === channelSourceKey(blockOf(type).link))?.found ?? null;
  const [readProblem, setReadProblem] = useState<{ type: string; words: string } | null>(null);

  // Their profile picture. `own` is one Admin chose (uploaded, pasted, or picked from their site): a later reading
  // leaves it alone. One read with a channel gives way to the next reading of their main link.
  const [picture, setPicture] = useState<{ src: string | null; own: boolean }>({ src: null, own: false });
  const photo = picture.src;
  const [photoSmall, setPhotoSmall] = useState(false);
  useEffect(() => setPhotoSmall(false), [photo]);
  // A full-size picture by its own address, where the channel only gave a small one (TikTok) or none (Instagram).
  const [pictureLink, setPictureLink] = useState('');
  const [readingPicture, setReadingPicture] = useState(false);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);

  // Made, with only what they show left unsaved: the dialog says so and hands over to their record.
  const [made, setMade] = useState<{ prospectId: string; name: string } | null>(null);

  // Step 1's tiles. Step 2's body, the form inside it (which scrolls by itself on a wide sheet), and where what
  // they show begins.
  const where = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const asked = useRef<HTMLDivElement>(null);
  function reveal(target: HTMLElement) {
    const column = asked.current;
    const pane = column?.contains(target) && column.scrollHeight > column.clientHeight && getComputedStyle(column).overflowY === 'auto'
      ? column : fill.current;
    if (pane) pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    target.focus({ preventScroll: true });
  }

  function jumpTo(selector: string, source?: string) {
    const heading = Array.from(fill.current?.querySelectorAll<HTMLElement>(selector) ?? [])
      .find(target => !source || channelSourceKey(target.dataset.resultSource ?? '') === channelSourceKey(source));
    if (!heading) return;
    heading.tabIndex = -1;
    reveal(heading);
  }

  /* ── Step 1: where they post ──────────────────────────────────────────── */

  function toggle(type: string) {
    const selected = places.filter(place => place.type === type);
    if (selected.length) {
      uncheckedPlaces.current.set(type, selected);
      setPlaces(places.filter(place => place.type !== type));
    } else {
      setPlaces([...places, ...(uncheckedPlaces.current.get(type) ?? [{ id: type, type }])]);
    }
  }
  function makeMain(place: Place) {
    setPlaces(now => [place, ...now.filter(other => other.id !== place.id)]);
  }
  function addPlatform(type: string) {
    const id = 'added-' + ++nextPlaceId.current;
    setPlaces(now => [...now, { id, type }]);
    setChoosingPlatform(false);
    if (SOCIAL.has(type)) setShowcase(now => untouched(now.stats) ? { ...now, stats: starterStats(type) } : now);
    requestAnimationFrame(() => {
      const input = fill.current?.querySelector<HTMLInputElement>(`[data-place-id="${id}"] input`);
      if (input) reveal(input);
    });
    return id;
  }

  function next() {
    if (!mainPlace) return;
    if (places[0] !== mainPlace) makeMain(mainPlace);
    // The numbers start as the rows the places ask for, until one of them has been typed in.
    setShowcase((now) => (untouched(now.stats) ? { ...now, stats: starterStats(places.find(place => SOCIAL.has(place.type))?.type ?? '') } : now));
    setProblem(null);
    setReached(true);
    setStep(2);
  }
  // Step 2 opens at its top, with the cursor in their main link: the first thing asked there. Back at step 1, the
  // cursor goes to a place already ticked rather than nowhere, the button that was pressed having gone.
  useEffect(() => {
    if (step === 1) {
      if (reached) (where.current?.querySelector<HTMLInputElement>('input:checked') ?? where.current?.querySelector<HTMLInputElement>('input'))?.focus({ preventScroll: true });
      return;
    }
    for (const node of [fill.current, asked.current]) if (node) node.scrollTop = 0;
    fill.current?.querySelector<HTMLInputElement>('input[name="channel"]')?.focus({ preventScroll: true });
  }, [step, reached]);

  /* ── Step 2: each place's link, read ──────────────────────────────────── */

  /** A link was read: what it says fills what Admin left empty, and never writes over what they typed. */
  function channelFound(type: string, found: ChannelLookup, main: boolean, link: string) {
    const audience = found.audienceCount == null ? found.audience : found.audienceCount.toLocaleString('en-US') + ' followers';
    setBlocks(now => {
      const block = now[type] ?? BLANK;
      if (channelSourceKey(link) !== channelSourceKey(block.link)) return now;
      const measured = found.publicPostViewsTotal !== undefined;
      const views = found.publicPostViewsTotal ?? found.lifetimeViews;
      return { ...now, [type]: { ...block,
        ...(found.postViews && (measured || block.importedViews === undefined)
          ? { postViews: measured ? found.postViews : { ...block.postViews, ...found.postViews } } : {}),
        ...((!block.audience.trim() || block.importedAudience === block.audience) && audience ? { audience, importedAudience: audience } : {}),
        ...((block.lifetimeViews === undefined || block.importedViews === block.lifetimeViews) && views !== undefined
          ? { lifetimeViews: views, importedViews: views } : {}) } };
    });
    const handle = found.profile.handle;
    if (handle) setAbout((now) => (now.handle.trim() ? now : { ...now, handle }));
    // Their main link's picture is their profile picture; another place's only where there is none yet.
    setPicture((now) => {
      if (now.own) return now;
      if (main) return { src: found.profile.photo, own: false };
      return now.src || !found.profile.photo ? now : { src: found.profile.photo, own: false };
    });
    // Whatever it found to choose from has its part drawn, called for by the places ticked or not.
    const more: ShowcasePartName[] = [];
    if (found.listed || found.videos.length > 0) more.push('videos');
    if ((found.posts ?? []).length > 0) more.push('posts');
    if (found.sitePictures.length > 0 && !found.posts?.length) more.push('pictures');
    if (more.length > 0) setExtra((now) => [...new Set([...now, ...more])]);
  }

  async function find(type: string, link = blockOf(type).link.trim(), pasted?: Capture, interactive = false) {
    if (reading || !link) return;
    setReading(type);
    setReadProblem(null);
    try {
      const found = await lookupChannel(link, pasted, interactive);
      remember({ type, link, found });
      channelFound(type, found, mainPlace?.id === type, link);
    } catch (caught: unknown) {
      setReadProblem({ type, words: refusalWords(caught) });
    } finally {
      setReading(null);
    }
  }

  /** The reading as one place's own link draws it: its own problem, and its own button busy. */
  const lookupFor = (type: string): ChannelReading => ({
    reading: reading === type,
    problem: readProblem?.type === type ? readProblem.words : null,
    find: (link, pasted, interactive) => find(type, link, pasted, interactive),
  });

  /** Why this place's link cannot stay: it is the link of a place above it. Said where it is typed. */
  function linkRepeated(at: number): string | null {
    const place = places[at]!;
    const earlier = places.slice(0, at).find(other => sameLink(blockOf(other.id).link, blockOf(place.id).link));
    return earlier ? `This is the same link as ${labelOf(earlier.type)} above. Change it, or clear it.` : null;
  }

  /** What a link plainly says of itself, where that is not the place it was typed under. It changes nothing. */
  function linkElsewhere({ id, type }: Place): string | null {
    if (!(type in PLACE_WORDS)) return null;
    const { link } = blockOf(id);
    const says = placeOf(link, sourceFor(id));
    return says && says !== type ? `This link looks like ${PLACE_WORDS[says]}, not ${labelOf(type)}. Check the link, or go back and change where they post.` : null;
  }

  /* ── Step 2: what they have to show, and the Founder's view ───────────── */

  const shownParts = useMemo(() => {
    const want = new Set<ShowcasePartName>(extra);
    for (const { type } of places) for (const part of TYPE_PARTS[type] ?? []) want.add(part);
    // Something already chosen is never hidden with its part.
    if (showcase.videos.length > 0) want.add('videos');
    if ((showcase.posts ?? []).length > 0) want.add('posts');
    for (const message of showcase.messages ?? []) want.add(message.community === 'x' ? 'x' : 'messages');
    if (want.has('videos') || showcase.pictures.length > 0) want.add('pictures');
    if (showcase.course) want.add('course');
    want.add('numbers');
    return PARTS.filter((part) => want.has(part));
  }, [extra, places, showcase]);
  const hiddenParts = PARTS.filter((part) => !shownParts.includes(part));

  const main = mainPlace?.type ?? null;
  const mainBlock = mainPlace ? blockOf(mainPlace.id) : BLANK;
  const youtubePlace = places.find(place => place.type === 'youtube');
  /** What they show, as it would be saved: every place but their main one is a row of their other platforms. */
  const shown = useMemo(() => {
    const channels: ShowcaseChannel[] = places.filter(place => place !== mainPlace).map(({ id, type }) => {
      const block = blocks[id] ?? BLANK;
      return { platform: channelPlatformOf(block.link) ?? 'website', url: block.link, handle: null, audience: block.audience,
        ...(block.postViews ? { postViews: block.postViews } : {}),
        ...(block.lifetimeViews !== undefined ? { lifetimeViews: block.lifetimeViews } : {}),
        ...(channelPlatformOf(block.link) === 'tiktok' && block.importedViews !== undefined ? { lifetimeViewsFromPosts: true } : {}),
        ...(type === 'course' || type === 'community' ? { kind: type } : {}) };
    });
    const course = showcase.course && coursePlace
      ? { ...showcase.course, url: blocks[coursePlace.id]?.link.trim() || null }
      : showcase.course;
    const first = blocks[mainPlace?.id ?? ''] ?? BLANK;
    const { lifetimeViews: views, postViews } = first;
    return trimmedShowcase({ ...showcase, ...(views === undefined && !postViews ? {} : { reach: { ...showcase.reach, lifetimeViews: views, postViews,
      ...(channelPlatformOf(first.link) === 'tiktok' && first.importedViews !== undefined ? { lifetimeViewsFromPosts: true } : {}) } }), course, channels });
  }, [places, mainPlace, coursePlace, blocks, showcase]);

  /** Their picture from a file, or from the address of the one on their page: cropped and shrunk either way. */
  async function takePicture(from: File | string) {
    setPictureProblem(null);
    setReadingPicture(true);
    try {
      const src = typeof from === 'string' ? await photoFromDataUrl((await readChannelPicture(from)).picture) : await photoDataUrl(from);
      setPicture({ src, own: true });
      setPictureLink('');
    } catch (caught: unknown) {
      setPictureProblem(
        caught instanceof AdminRequestError
          ? [caught.detail.whatHappened ?? caught.detail.title, caught.detail.next].filter(Boolean).join(' ')
          : caught instanceof Error ? caught.message : 'That picture could not be read. Try another.',
      );
    } finally {
      setReadingPicture(false);
    }
  }

  /* ── Adding them ──────────────────────────────────────────────────────── */

  /**
   * What is in the way of adding them, and the field it is about. Null when nothing is. Looked at afresh as things
   * change, so once "Add affiliate" has said it, it goes when it is put right.
   */
  function inTheWay(): { words: string; at?: string } | null {
    const name = about.name.trim();
    const email = about.email.trim();
    if (!name || !about.handle.trim() || !EMAIL.test(email)) {
      return { words: 'Name, handle and a valid email are needed.', at: `[name="${!name ? 'name' : !EMAIL.test(email) ? 'email' : 'handle'}"]` };
    }
    if (halfFilledStat(showcase)) return { words: 'One of their numbers has no word for what it counts. Name it, or clear the row.' };
    const repeat = places.map((_, at) => linkRepeated(at)).find(Boolean);
    if (repeat) return { words: repeat, at: '[aria-invalid="true"]' };
    // A place beside their main one reaches a Founder as its link, with their audience there on it.
    for (const { id, type } of places.slice(1)) {
      const block = blockOf(id);
      const at = `[data-place-id="${id}"] input`;
      if (block.link.trim() && channelPlatformOf(block.link) === null) return { words: `The ${labelOf(type)} link is not a web address. Check it, or clear it.`, at };
      if (!block.link.trim() && block.lifetimeViews !== undefined) return { words: `${labelOf(type)} needs a link for its lifetime views.`, at };
      if (!block.link.trim() && block.audience.trim()) {
        return { words: `${labelOf(type)} has an audience and no link. A Founder sees that audience on the link, so add the link or clear the audience.`, at };
      }
    }
    return null;
  }
  const blocked = step === 2 ? inTheWay() : null;
  // Said once "Add affiliate" has been pressed on it, in place of whatever the server last said.
  const saying = (pressed && blocked?.words) || problem;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pendingCovers > 0 || step !== 2 || !main) return;
    if (blocked) {
      setPressed(true);
      // The sheet is long: the field it is about is brought into view and given the cursor.
      const field = blocked.at ? event.currentTarget.querySelector<HTMLElement>(blocked.at) : null;
      if (field) reveal(field);
      return;
    }
    setPressed(false);

    // Their main place is the affiliate's own platform, with its link and their audience there.
    const input: NewAffiliate = {
      legalName: about.name.trim(),
      publicHandle: about.handle.trim(),
      email: about.email.trim(),
      platform: main,
    };
    const channelReference = mainBlock.link.trim();
    const audienceSize = mainBlock.audience.trim();
    const audienceNiche = about.niche.trim();
    const bio = about.bio.trim();
    if (channelReference) input.channelReference = channelReference;
    if (audienceSize) input.audienceSize = audienceSize;
    if (audienceNiche) input.audienceNiche = audienceNiche;
    if (bio) input.bio = bio;

    setBusy(true);
    setProblem(null);
    const words = (caught: AdminRequestError) => {
      const { title, whatHappened, next: then } = caught.detail;
      return [title, whatHappened, then].filter(Boolean).join(' — ');
    };
    let prospectId: string;
    try {
      prospectId = made?.prospectId ?? (await createAffiliate(input)).prospectId;
    } catch (caught: unknown) {
      if (!(caught instanceof AdminRequestError)) throw caught;
      setProblem(words(caught));
      setBusy(false);
      return;
    }
    try {
      if (made || hasShowcase(shown)) await setAffiliateShowcase(prospectId, shown);
      if (photo) await setAffiliatePhoto(prospectId, photo);
    } catch (caught: unknown) {
      if (!(caught instanceof AdminRequestError)) throw caught;
      // They are on the list; only what a Founder sees of them is not all saved yet.
      setMade({ prospectId, name: input.legalName });
      setProblem(`${input.legalName} is on the list, but their picture, videos and numbers were not all saved. ${words(caught)}`);
      setBusy(false);
      return;
    }
    onCreated(prospectId, input.legalName);
  }

  return (
    <Overlay label="Add affiliate" onClose={onClose}>
      <form className="create-founder-form add-affiliate-form" data-step={step} onSubmit={submit} noValidate>
        <p className="dialog-kicker">New affiliate · Step {step} of 2</p>
        <h2>Add affiliate</h2>
        {step === 2 && <nav className="affiliate-jumps" aria-label="Affiliate editor shortcuts">
          <button type="button" onClick={() => jumpTo('#add-affiliate-places-title')}>Links</button>
          <button type="button" onClick={() => jumpTo('.showcase-editor .showcase-part h3')}>Find content</button>
          <button type="button" onClick={() => jumpTo('#showcase-order-title')}>Post order ({shown.videos.length + shown.posts.length + shown.messages.length + shown.pictures.length + Number(Boolean(shown.course))})</button>
          <button type="button" onClick={() => jumpTo('#add-affiliate-about-title')}>Profile</button>
          <button type="button" className="affiliate-jumps__preview" onClick={() => jumpTo('.founder-view h3')}>Preview</button>
        </nav>}

        {/* Step 1: where they post, and nothing else. */}
        <div className="add-affiliate-body add-affiliate-where" hidden={step !== 1} ref={where}>
          <div className="add-affiliate-types" role="group" aria-labelledby="add-affiliate-types-title">
            <div className="showcase-block__head">
              <h3 id="add-affiliate-types-title">Where do they post?</h3>
              <p>Tick every place they post. The first one you tick is their main one: a Founder sees it first.</p>
            </div>
            <ul className="add-affiliate-tiles">
              {CREATOR_CHANNEL_TILES.map((tile) => {
                const selected = places.find(place => place.type === tile.id);
                const on = Boolean(selected);
                const isMain = main === tile.id;
                return (
                  <li key={tile.id} data-on={on || undefined} data-main={isMain || undefined}>
                    <label>
                      <input
                        type="checkbox"
                        checked={on}
                        aria-describedby={isMain ? `add-affiliate-main-${tile.id}` : undefined}
                        onChange={() => toggle(tile.id)}
                      />
                      <span>{tile.label}</span>
                    </label>
                    {isMain ? (
                      <span className="add-affiliate-main" id={`add-affiliate-main-${tile.id}`}>Main</span>
                    ) : selected ? (
                      <button type="button" className="add-affiliate-make-main" aria-label={`Make ${tile.label} their main one`} onClick={() => makeMain(selected)}>
                        Make main
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Step 2: only what those places need, with the Founder's view of it beside. */}
        {reached ? (
          <div className="add-affiliate-body add-affiliate-fill" hidden={step !== 2} ref={fill}>
            <div className="add-affiliate-asked" ref={asked}>
              {/* 1. One block for each place, their main one first. */}
              <section className="add-affiliate-places" aria-labelledby="add-affiliate-places-title">
                <div className="showcase-block__head">
                  <h3 id="add-affiliate-places-title">Their links</h3>
                  <p>
                    Read each link to import its posts and public figures. Enter lifetime views from channel analytics when the platform keeps them private.
                  </p>
                </div>
                <div className="add-affiliate-else">
                  <button type="button" className="add-affiliate-else__open" aria-expanded={choosingPlatform} disabled={busy}
                    onClick={() => setChoosingPlatform(open => !open)}>Add platform</button>
                  {choosingPlatform && <div className="inline-actions" role="group" aria-label="Choose a platform to add">
                    {platformChoices.map(choice => <button type="button" key={choice.id} disabled={busy}
                      onClick={() => addPlatform(choice.id)}>{choice.label}</button>)}
                  </div>}
                </div>
                {places.map((place, at) => {
                  const { id, type } = place;
                  const label = labelOf(type);
                  const block = blockOf(id);
                  const fields = TYPE_FIELDS[type] ?? FIELDS_ELSE;
                  const found = sourceFor(id);
                  const repeat = linkRepeated(at);
                  const elsewhere = linkElsewhere(place);
                  return (
                    <div className="add-affiliate-place showcase-editor" role="group" aria-label={label} data-place={type} data-place-id={id} data-main={at === 0 || undefined} key={id}>
                      <h4>
                        {(type === 'community' || type === 'course' || type === 'newsletter') && <span className="affiliate-site-mark" aria-hidden="true"><ChannelLogo platform={type} url={block.link} /></span>}
                        {label}
                        {at === 0 ? <span className="add-affiliate-main">Main</span> :
                          <button type="button" className="add-affiliate-make-main" aria-label={`Remove ${label}`} disabled={busy || reading === id}
                            onClick={() => setPlaces(now => now.filter(other => other.id !== id))}>Remove</button>}
                      </h4>
                      <ChannelFind
                        profileOnly={type === 'x'}
                        tikTok={type === 'tiktok'}
                        lookup={lookupFor(id)}
                        channel={block.link}
                        onChannel={(link) => setBlock(id, { link })}
                        label={at === 0 ? 'Channel link' : `${label} link`}
                        placeholder={fields.link}
                        emptyWords={fields.find}
                        waiting={reading !== null && reading !== id}
                        invalid={repeat !== null}
                        disabled={busy}
                      />
                      {repeat ? <p className="showcase-note showcase-repeat" role="alert">{repeat}</p> : null}
                      {elsewhere ? <p className="showcase-note" role="status">{elsewhere}</p> : null}
                      <ReadingNotes found={found} forCourse={type === 'course'} disabled={busy || reading !== null}
                        onContinue={() => jumpTo('#add-affiliate-about-title')}
                        onUseYoutube={!youtubePlace || !blockOf(youtubePlace.id).link.trim()
                          ? (url, result) => {
                            const youtubeId = youtubePlace?.id ?? addPlatform('youtube');
                            setBlock(youtubeId, { link: url });
                            remember({ type: youtubeId, link: url, found: result });
                            channelFound(youtubeId, result, youtubeId === mainPlace?.id, url);
                            requestAnimationFrame(() => jumpTo('[data-result-source]', url));
                          } : undefined} />
                      {found && found.videos.length > 0 && <div className="inline-actions">
                        <button type="button" onClick={() => jumpTo('[data-result-source]', block.link)}>
                          View {found.videos.length} {type === 'podcast' ? 'episode' : 'video'}{found.videos.length === 1 ? '' : 's'}
                        </button>
                      </div>}
                      {isSpotifyShow(block.link) ? <SpotifyListenerField value={block.audience} disabled={busy}
                        published={!!found?.audience && found.audience === block.audience} onChange={audience => setBlock(id, { audience })} /> :
                      <label className="add-affiliate-audience">
                        <span>{at === 0 ? 'Audience size' : `${label} audience`}</span>
                        <input
                          placeholder={fields.audience}
                          autoComplete="off"
                          maxLength={at === 0 ? undefined : SHOWCASE_LIMITS.audience}
                          value={block.audience}
                          disabled={busy}
                          onChange={(event) => setBlock(id, { audience: event.target.value })}
                        />
                      </label>}
                      <LifetimeViewsField label={`${label} lifetime views`} value={block.lifetimeViews} fromPosts={channelPlatformOf(block.link) === 'tiktok' && block.importedViews !== undefined} postViews={block.postViews} coverage={found} channelUrl={block.link} disabled={busy}
                        onPostViews={postViews => setBlock(id, { postViews })}
                        onAutomatic={(views, counts) => setBlock(id, { lifetimeViews: views, importedViews: views, ...(counts && { postViews: counts }) })}
                        onChange={lifetimeViews => setBlock(id, { lifetimeViews })} />
                    </div>
                  );
                })}
              </section>

              {/* 2. What they have to show: the parts those places call for, and the rest one press away. */}
              <section className="showcase-block" aria-labelledby="add-affiliate-showing-title">
                <div className="showcase-block__head">
                  <h3 id="add-affiliate-showing-title">What they have to show</h3>
                  <p>Their work and their numbers, shown while a Founder accepts or passes.</p>
                </div>
                <ShowcaseEditor
                  setPendingCovers={setPendingCovers}
                  courseLink={coursePlace ? blockOf(coursePlace.id).link : undefined}
                  value={showcase}
                  onChange={setShowcase}
                  channel={mainBlock.link}
                  onChannel={(link) => (mainPlace ? setBlock(mainPlace.id, { link }) : undefined)}
                  disabled={busy}
                  sources={sources.filter(source => source.type && places.some(place => place.id === source.type) && channelSourceKey(source.link) === channelSourceKey(blockOf(source.type).link))}
                  parts={shownParts}
                  onPhoto={(src) => setPicture({ src, own: true })}
                />
                {hiddenParts.length > 0 ? (
                  <div className="add-affiliate-else">
                    <button type="button" className="add-affiliate-else__open" aria-expanded={offering} disabled={busy} onClick={() => setOffering((now) => !now)}>
                      Add something else
                    </button>
                    {offering ? (
                      <div className="inline-actions" role="group" aria-label="Something else to add">
                        {hiddenParts.map((part) => (
                          <button
                            key={part}
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setExtra((now) => [...now, part]);
                              setOffering(false);
                            }}
                          >
                            {PART_WORDS[part]}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>

              {/* 3. Who they are. */}
              <section className="showcase-block" aria-labelledby="add-affiliate-about-title">
                <div className="showcase-block__head">
                  <h3 id="add-affiliate-about-title">About them</h3>
                  <p>Their name and email stay with Proovd. A Founder sees their handle, their niche, their bio and their picture.</p>
                </div>
                <div className="form-grid">
                  <label>
                    <span>Name</span>
                    <input required placeholder="Maya Lin" name="name" autoComplete="off" value={about.name} disabled={busy} onChange={(event) => setAbout((now) => ({ ...now, name: event.target.value }))} />
                  </label>
                  <label>
                    <span>Email</span>
                    <input required placeholder="maya@example.com" type="email" name="email" autoComplete="off" inputMode="email" autoCapitalize="none" spellCheck={false} value={about.email} disabled={busy} onChange={(event) => setAbout((now) => ({ ...now, email: event.target.value }))} />
                  </label>
                  <label>
                    <span>Handle</span>
                    <input required placeholder="@mayaspeaks" name="handle" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={about.handle} disabled={busy} onChange={(event) => setAbout((now) => ({ ...now, handle: event.target.value }))} />
                  </label>
                  <label>
                    <span>Audience niche</span>
                    <input placeholder="Finance for students" name="niche" autoComplete="off" value={about.niche} disabled={busy} onChange={(event) => setAbout((now) => ({ ...now, niche: event.target.value }))} />
                  </label>
                  <label>
                    <span>Bio</span>
                    <textarea rows={3} placeholder="What they make, in a line or two" name="bio" value={about.bio} disabled={busy} onChange={(event) => setAbout((now) => ({ ...now, bio: event.target.value }))} />
                  </label>
                </div>
                {/* Their profile picture: read with their link, or uploaded, or read from the picture's own address. */}
                <div className="showcase-editor">
                  <section className="showcase-part" aria-labelledby="add-affiliate-picture-title">
                    <div className="showcase-part__head">
                      <h3 id="add-affiliate-picture-title">Profile picture</h3>
                      <p>Founders see it beside their handle. Reading their link above fills it in.</p>
                    </div>
                    {photo ? (
                      <div className="showcase-photo">
                        <img src={photo} alt="Their profile picture" onLoad={(event) => setPhotoSmall(event.currentTarget.naturalWidth < 200)} />
                        <div>
                          <strong>{photoSmall ? 'This one is small' : 'Their profile picture'}</strong>
                          <p>
                            {photoSmall
                              ? 'TikTok only gives a small picture this way. For the full-size one, open their page, right-click their picture, copy the image’s address and paste it below. Or upload it.'
                              : 'Saved with them when you add them. You can change it on their record.'}
                          </p>
                          <div className="inline-actions">
                            <button type="button" disabled={busy} onClick={() => setPicture({ src: null, own: false })}>
                              Don’t use it
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                    <div className="inline-actions">
                      <label className="file-button" aria-disabled={busy || readingPicture || undefined}>
                        <span>{photo ? 'Upload a different picture' : 'Upload a picture'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={busy || readingPicture}
                          aria-label="Upload a profile picture"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            if (file) void takePicture(file);
                          }}
                        />
                      </label>
                    </div>
                    <div className="showcase-find showcase-find--link">
                      <label>
                        <span>Or paste the link of their picture</span>
                        <input
                          placeholder="Right-click their picture on their page, then “Copy image address”"
                          autoComplete="off"
                          value={pictureLink}
                          disabled={busy}
                          onChange={(event) => {
                            setPictureLink(event.target.value);
                            setPictureProblem(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              if (pictureLink.trim()) void takePicture(pictureLink.trim());
                            }
                          }}
                        />
                      </label>
                      <button type="button" disabled={busy || readingPicture || !pictureLink.trim()} onClick={() => void takePicture(pictureLink.trim())}>
                        {readingPicture ? 'Reading…' : 'Use this picture'}
                      </button>
                    </div>
                    {pictureProblem ? <p className="showcase-note" role="alert">{pictureProblem}</p> : null}
                  </section>
                </div>
              </section>

              {/* The last thing read before adding them, at the foot of what is asked: the sheet's own foot is
                  kept for what is in the way and the buttons, so the form has the room. */}
              <p className="form-note add-affiliate-after">
                Adding an affiliate sets them for no Founder yet. Set them for one on that Founder’s
                Application review, or from the affiliate’s own record.
              </p>
            </div>

            {/* 4. The Founder's own view of them, as it is being made: beside the form, or under it on a narrow sheet. */}
            <FounderView disabled={busy} onReorder={order => setShowcase(now => withStatOrder(now, order))}
              onToggle={(metric, visible) => setShowcase(now => withStatVisibility(now, metric, visible))}
              lead="As a Founder is shown them while accepting or passing. It changes as you type and choose."
              of={{ handle: about.handle, photo, platform: main, link: mainBlock.link, audience: mainBlock.audience, niche: about.niche, bio: about.bio, showcase: shown }}
            />
          </div>
        ) : null}

        {step === 2 && saying ? (
          <p className="form-note add-affiliate-problem" role="alert">
            <strong>{saying}</strong>
          </p>
        ) : null}

        <div className="dialog-actions">
          {step === 2 ? (
            // Once they are on the list, where they post is on their record: there is nothing left to go back and change.
            <button type="button" disabled={busy || made !== null} onClick={() => setStep(1)}>
              Back
            </button>
          ) : null}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          {step === 2 && made ? (
            <button type="button" disabled={busy} onClick={() => onCreated(made.prospectId, made.name)}>
              Open their record
            </button>
          ) : null}
          {/* Two buttons, each its own: one that turned from "Next" into the submit under a press would send the form. */}
          {step === 1 ? (
            <button key="next" className="primary" type="button" disabled={!mainPlace} onClick={next}>
              Next
            </button>
          ) : (
            <button key="add" className="primary" type="submit" disabled={busy || pendingCovers > 0}>
              {busy ? (made ? 'Saving…' : 'Adding…') : made ? 'Try saving again' : 'Add affiliate'}
            </button>
          )}
        </div>
      </form>
    </Overlay>
  );
}
