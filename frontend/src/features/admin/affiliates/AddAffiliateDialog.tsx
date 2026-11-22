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
 * videos, episodes, posts or pictures to choose from; one list is on offer at
 * a time, the latest reading's, and what was already chosen stays chosen. A
 * link never changes where they post: where it is plainly for another place
 * than the one it was typed under, one line says so.
 *
 * ── Nothing twice ──────────────────────────────────────────────────────────
 * A number that says their audience again, and the same link under two places,
 * are refused where they are typed and hold "Add affiliate" until put right
 * (`showcaseRepeats.ts`).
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
import { FounderView } from './FounderView.js';
import { ChannelFind, ReadingNotes, SOCIAL, ShowcaseEditor, halfFilledStat, refusalWords, starterStats, trimmedShowcase, type ChannelReading, type ShowcasePartName } from './ShowcaseEditor.js';
import { sameLink, showcaseRepeat } from './showcaseRepeats.js';

const EMAIL = /^\S+@\S+\.\S+$/;

/** Their main place and as many others as what they show a Founder has rows for. */
const MOST_TYPES = 1 + SHOWCASE_LIMITS.channels;

const labelOf = (type: string): string => CREATOR_CHANNEL_TILES.find((tile) => tile.id === type)?.label ?? type;

/** What each place they post has to show a Founder. Their numbers go with every one. */
const TYPE_PARTS: Record<string, readonly ShowcasePartName[]> = {
  youtube: ['videos', 'numbers'],
  tiktok: ['videos', 'numbers'],
  instagram: ['videos', 'numbers'],
  podcast: ['videos', 'numbers'],
  newsletter: ['posts', 'numbers'],
  community: ['messages', 'numbers'],
  course: ['pictures', 'numbers'],
  student: ['pictures', 'numbers'],
  niche_marketer: ['pictures', 'numbers'],
};

/** The parts this sheet can draw, in the order they are drawn. Their other platforms are the places ticked in step 1. */
const PARTS: readonly ShowcasePartName[] = ['videos', 'posts', 'messages', 'pictures', 'numbers'];
const PART_WORDS: Record<ShowcasePartName, string> = {
  videos: 'Videos or episodes',
  posts: 'Posts',
  messages: 'Community messages',
  pictures: 'Pictures',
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
  community: { link: 'https://discord.gg/…', audience: '2,400 members', find: 'Read their site' },
  course: { link: 'https://their-course.com', audience: '900 students', find: 'Read their site' },
  student: { link: 'https://their-club.com', audience: '240 members', find: 'Read their site' },
  niche_marketer: { link: 'https://their-site.com', audience: '5K readers', find: 'Read their site' },
};
const FIELDS_ELSE = { link: 'https://…', audience: '250K subscribers', find: 'Read their site' };

/** The places a link can plainly be for, as they are said in a sentence. */
const PLACE_WORDS: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', podcast: 'a podcast', newsletter: 'a blog' };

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
  return on === 'youtube' || on === 'tiktok' || on === 'instagram' || on === 'podcast' ? on : null;
}

/** The numbers as they start, with nothing typed in them: safe to set afresh for the places ticked. */
const untouched = (stats: readonly ShowcaseStat[]): boolean =>
  stats.every((stat) => !stat.value.trim() && (!stat.label.trim() || (SOCIAL_STAT_LABELS as readonly string[]).includes(stat.label)));

interface Block {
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
  // What the server said of the last try. What is in the way before anything is sent is worked out as it stands
  // (`inTheWay`), and said once "Add affiliate" has been pressed on it.
  const [problem, setProblem] = useState<string | null>(null);
  const [pressed, setPressed] = useState(false);

  // Where they post: the places ticked, their main one first. Each place's link and audience is kept by the place,
  // ticked or not, so unticking one and ticking it again brings back what was typed.
  const [types, setTypes] = useState<string[]>([]);
  const [blocks, setBlocks] = useState<Record<string, Block>>({});
  const blockOf = (type: string): Block => blocks[type] ?? BLANK;
  const setBlock = (type: string, part: Partial<Block>) => setBlocks((now) => ({ ...now, [type]: { ...(now[type] ?? BLANK), ...part } }));

  const [about, setAbout] = useState({ name: '', email: '', handle: '', niche: '', bio: '' });
  const [showcase, setShowcase] = useState<AffiliateShowcase>({ ...EMPTY_SHOWCASE, stats: starterStats('') });
  // Parts brought in beside the ones the places call for: by "Add something else", or by a reading that found some.
  const [extra, setExtra] = useState<readonly ShowcasePartName[]>([]);
  const [offering, setOffering] = useState(false);

  // One reading at a time, and one list on offer: the latest one read, with the place it was read under.
  const [reading, setReading] = useState<string | null>(null);
  const [read, setRead] = useState<{ type: string; link: string; found: ChannelLookup } | null>(null);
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
  const showing = useRef<HTMLElement>(null);

  /* ── Step 1: where they post ──────────────────────────────────────────── */

  const full = types.length >= MOST_TYPES;
  const toggle = (type: string) =>
    setTypes((now) => (now.includes(type) ? now.filter((one) => one !== type) : now.length >= MOST_TYPES ? now : [...now, type]));
  const makeMain = (type: string) => setTypes((now) => [type, ...now.filter((one) => one !== type)]);

  function next() {
    if (types.length === 0) return;
    // The numbers start as the rows the places ask for, until one of them has been typed in.
    setShowcase((now) => (untouched(now.stats) ? { ...now, stats: starterStats(types.find((type) => SOCIAL.has(type)) ?? '') } : now));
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
  function channelFound(type: string, found: ChannelLookup, main: boolean) {
    const audience = found.audience;
    if (audience) setBlocks((now) => ((now[type] ?? BLANK).audience.trim() ? now : { ...now, [type]: { ...(now[type] ?? BLANK), audience } }));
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
    if (found.sitePictures.length > 0) more.push('pictures');
    if (more.length > 0) setExtra((now) => [...new Set([...now, ...more])]);
  }

  async function find(type: string) {
    const link = blockOf(type).link.trim();
    if (reading || !link) return;
    setReading(type);
    setReadProblem(null);
    try {
      const found = await lookupChannel(link);
      // The latest reading is the list on offer. One that fails leaves the list before it where it was.
      setRead({ type, link, found });
      channelFound(type, found, types[0] === type);
    } catch (caught: unknown) {
      setReadProblem({ type, words: refusalWords(caught) });
    } finally {
      setReading(null);
    }
  }

  // What a reading found to choose from is brought into view: it is below the links.
  useEffect(() => {
    const found = read?.found;
    if (found && (found.listed || (found.posts ?? []).length > 0 || found.sitePictures.length > 0)) {
      showing.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }, [read]);

  /** The reading as one place's own link draws it: its own problem, and its own button busy. */
  const lookupFor = (type: string): ChannelReading => ({
    reading: reading === type,
    found: read?.type === type ? read.found : null,
    problem: readProblem?.type === type ? readProblem.words : null,
    find: () => find(type),
  });
  /** The reading as what they have to show draws it: the list on offer, whichever link it came from. */
  const lookup: ChannelReading = { reading: reading !== null, found: read?.found ?? null, problem: null, find: async () => undefined };

  /** Why this place's link cannot stay: it is the link of a place above it. Said where it is typed. */
  function linkRepeated(at: number): string | null {
    const type = types[at]!;
    const earlier = types.slice(0, at).find((other) => sameLink(blockOf(other).link, blockOf(type).link));
    return earlier ? `This is the same link as ${labelOf(earlier)} above. Change it, or clear it.` : null;
  }

  /** What a link plainly says of itself, where that is not the place it was typed under. It changes nothing. */
  function linkElsewhere(type: string): string | null {
    if (!(type in PLACE_WORDS)) return null;
    const { link } = blockOf(type);
    const says = placeOf(link, read?.type === type && read.link === link.trim() ? read.found : null);
    return says && says !== type ? `This link looks like ${PLACE_WORDS[says]}, not ${labelOf(type)}. Check the link, or go back and change where they post.` : null;
  }

  /* ── Step 2: what they have to show, and the Founder's view ───────────── */

  const shownParts = useMemo(() => {
    const want = new Set<ShowcasePartName>(extra);
    for (const type of types) for (const part of TYPE_PARTS[type] ?? []) want.add(part);
    // Something already chosen is never hidden with its part.
    if (showcase.videos.length > 0) want.add('videos');
    if ((showcase.posts ?? []).length > 0) want.add('posts');
    if ((showcase.messages ?? []).length > 0) want.add('messages');
    if (showcase.pictures.length > 0) want.add('pictures');
    want.add('numbers');
    return PARTS.filter((part) => want.has(part));
  }, [extra, types, showcase]);
  const hiddenParts = PARTS.filter((part) => !shownParts.includes(part));

  const main = types[0] ?? null;
  const mainBlock = main ? blockOf(main) : BLANK;
  /** What they show, as it would be saved: every place but their main one is a row of their other platforms. */
  const shown = useMemo(() => {
    const channels: ShowcaseChannel[] = types.slice(1).map((type) => {
      const block = blocks[type] ?? BLANK;
      return { platform: channelPlatformOf(block.link) ?? 'website', url: block.link, handle: null, audience: block.audience };
    });
    return trimmedShowcase({ ...showcase, channels });
  }, [types, blocks, showcase]);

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
    // Nothing twice: a number that says their audience again, or one link under two places.
    const repeat = showcaseRepeat({ ...showcase, channels: [] }) ?? types.map((_, at) => linkRepeated(at)).find(Boolean) ?? null;
    if (repeat) return { words: repeat, at: '[aria-invalid="true"]' };
    // A place beside their main one reaches a Founder as its link, with their audience there on it.
    for (const type of types.slice(1)) {
      const block = blockOf(type);
      const at = `[data-place="${type}"] input`;
      if (block.link.trim() && channelPlatformOf(block.link) === null) return { words: `The ${labelOf(type)} link is not a web address. Check it, or clear it.`, at };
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
    if (busy || step !== 2 || !main) return;
    if (blocked) {
      setPressed(true);
      // The sheet is long: the field it is about is brought into view and given the cursor.
      const field = blocked.at ? event.currentTarget.querySelector<HTMLElement>(blocked.at) : null;
      field?.scrollIntoView?.({ block: 'center' });
      field?.focus({ preventScroll: true });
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
      if (hasShowcase(shown)) await setAffiliateShowcase(prospectId, shown);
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

        {/* Step 1: where they post, and nothing else. */}
        <div className="add-affiliate-body add-affiliate-where" hidden={step !== 1} ref={where}>
          <div className="add-affiliate-types" role="group" aria-labelledby="add-affiliate-types-title">
            <div className="showcase-block__head">
              <h3 id="add-affiliate-types-title">Where do they post?</h3>
              <p>Tick every place they post. The first one you tick is their main one: a Founder sees it first.</p>
            </div>
            <ul className="add-affiliate-tiles">
              {CREATOR_CHANNEL_TILES.map((tile) => {
                const on = types.includes(tile.id);
                const isMain = main === tile.id;
                return (
                  <li key={tile.id} data-on={on || undefined} data-main={isMain || undefined}>
                    <label>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && full}
                        aria-describedby={isMain ? `add-affiliate-main-${tile.id}` : undefined}
                        onChange={() => toggle(tile.id)}
                      />
                      <span>{tile.label}</span>
                    </label>
                    {isMain ? (
                      <span className="add-affiliate-main" id={`add-affiliate-main-${tile.id}`}>Main</span>
                    ) : on ? (
                      <button type="button" className="add-affiliate-make-main" aria-label={`Make ${tile.label} their main one`} onClick={() => makeMain(tile.id)}>
                        Make main
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {full ? <p className="showcase-note" role="status">That is the most a Founder is shown: their main one and four others.</p> : null}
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
                    Their link and their audience on each place they post. Reading a link fills in what it can, and
                    finds their videos, episodes, posts or pictures for you to choose from.
                  </p>
                </div>
                {types.map((type, at) => {
                  const label = labelOf(type);
                  const block = blockOf(type);
                  const fields = TYPE_FIELDS[type] ?? FIELDS_ELSE;
                  const repeat = linkRepeated(at);
                  const elsewhere = linkElsewhere(type);
                  return (
                    <div className="add-affiliate-place showcase-editor" role="group" aria-label={label} data-place={type} data-main={at === 0 || undefined} key={type}>
                      <h4>
                        {label}
                        {at === 0 ? <span className="add-affiliate-main">Main</span> : null}
                      </h4>
                      <ChannelFind
                        lookup={lookupFor(type)}
                        channel={block.link}
                        onChannel={(link) => setBlock(type, { link })}
                        label={at === 0 ? 'Channel link' : `${label} link`}
                        placeholder={fields.link}
                        emptyWords={fields.find}
                        waiting={reading !== null && reading !== type}
                        invalid={repeat !== null}
                        disabled={busy}
                      />
                      {repeat ? <p className="showcase-note showcase-repeat" role="alert">{repeat}</p> : null}
                      {elsewhere ? <p className="showcase-note" role="status">{elsewhere}</p> : null}
                      <ReadingNotes found={read?.type === type ? read.found : null} />
                      <label className="add-affiliate-audience">
                        <span>{at === 0 ? 'Audience size' : `${label} audience`}</span>
                        <input
                          placeholder={fields.audience}
                          autoComplete="off"
                          maxLength={at === 0 ? undefined : SHOWCASE_LIMITS.audience}
                          value={block.audience}
                          disabled={busy}
                          onChange={(event) => setBlock(type, { audience: event.target.value })}
                        />
                      </label>
                    </div>
                  );
                })}
              </section>

              {/* 2. What they have to show: the parts those places call for, and the rest one press away. */}
              <section className="showcase-block" aria-labelledby="add-affiliate-showing-title" ref={showing}>
                <div className="showcase-block__head">
                  <h3 id="add-affiliate-showing-title">What they have to show</h3>
                  <p>Their work and their numbers, shown while a Founder accepts or passes.</p>
                </div>
                <ShowcaseEditor
                  value={showcase}
                  onChange={setShowcase}
                  channel={mainBlock.link}
                  onChannel={(link) => (main ? setBlock(main, { link }) : undefined)}
                  disabled={busy}
                  lookup={lookup}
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
            <FounderView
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
            <button key="next" className="primary" type="button" disabled={types.length === 0} onClick={next}>
              Next
            </button>
          ) : (
            <button key="add" className="primary" type="submit" disabled={busy}>
              {busy ? (made ? 'Saving…' : 'Adding…') : made ? 'Try saving again' : 'Add affiliate'}
            </button>
          )}
        </div>
      </form>
    </Overlay>
  );
}
