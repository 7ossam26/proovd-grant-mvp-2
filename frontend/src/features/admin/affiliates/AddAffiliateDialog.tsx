/**
 * Add affiliate — puts one person on Proovd's list (2026-11-16).
 *
 * Name, handle and email are needed; the rest is what the affiliate sees
 * prefilled on "How we have you on file" and can correct there. Adding someone
 * sets them for no Founder: that happens on a Founder's Application review, or
 * from the affiliate's own record.
 *
 * What they have to show a Founder is set here too (2026-11-19): three of their
 * videos read from their channel link, pictures where there is nothing to link,
 * and their numbers (`ShowcaseEditor`). It is saved straight after the
 * affiliate is made, as its own write; if only that one fails, the affiliate is
 * still on the list and their record is where to finish.
 *
 * Reading their channel also fills what was left empty (2026-11-19): the
 * handle, the channel it is on, the audience it states, and its picture, which
 * becomes their profile picture unless Admin says not to use it.
 *
 * ── The link comes first ───────────────────────────────────────────────────
 * The form is longer than its sheet, and what a Founder sees of them lay wholly
 * below its fold with nothing to say so ("I can't find them in admin?", the
 * user, 2026-11-19). So the form opens with the link everything else is read
 * from; reading it brings what it found into view; and while there is more
 * below, the sheet says so on its bottom edge.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CREATOR_CHANNEL_TILES, EMPTY_SHOWCASE, hasShowcase, type AffiliateShowcase } from '@proovd/shared';
import { AdminRequestError } from '../api.js';
import { Overlay } from '../founders/dialogs/Overlay.js';
import { photoDataUrl, photoFromDataUrl } from '../photo.js';
import { createAffiliate, readChannelPicture, setAffiliatePhoto, setAffiliateShowcase, type ChannelLookup, type NewAffiliate } from './api.js';
import { ChannelFind, ShowcaseEditor, halfFilledStat, starterStats, trimmedShowcase, useChannelReading } from './ShowcaseEditor.js';

const EMAIL = /^\S+@\S+\.\S+$/;

interface Props {
  /** Called with the new affiliate's id once the server has recorded them. */
  onCreated: (prospectId: string, name: string) => void;
  onClose: () => void;
}

export function AddAffiliateDialog({ onCreated, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [channel, setChannel] = useState('');
  const [showcase, setShowcase] = useState<AffiliateShowcase>({ ...EMPTY_SHOWCASE, stats: starterStats('') });
  const audience = useRef<HTMLInputElement>(null);
  const handle = useRef<HTMLInputElement>(null);
  const platform = useRef<HTMLSelectElement>(null);
  // Their channel's own picture, to be their profile picture; null where there is none or Admin said not to use it.
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoSmall, setPhotoSmall] = useState(false);
  // A full-size picture by its own address, where the channel only gave a small one (TikTok) or none (Instagram).
  const [pictureLink, setPictureLink] = useState('');
  const [readingPicture, setReadingPicture] = useState(false);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);

  /** Their picture from a file, or from the address of the one on their page: cropped and shrunk either way. */
  async function takePicture(from: File | string) {
    setPictureProblem(null);
    setReadingPicture(true);
    try {
      const next = typeof from === 'string' ? await photoFromDataUrl((await readChannelPicture(from)).picture) : await photoDataUrl(from);
      setPhotoSmall(false);
      setPhoto(next);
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
  // Made, with only what they show left unsaved: the dialog says so and hands over to their record.
  const [made, setMade] = useState<{ prospectId: string; name: string } | null>(null);

  /** The numbers start as the rows the chosen channel asks for, until one of them has a figure in it. */
  function platformChosen(platform: string) {
    setShowcase((current) => (current.stats.some((stat) => stat.value.trim()) ? current : { ...current, stats: starterStats(platform) }));
  }

  /** A channel was read: what it says fills what Admin left empty, and never writes over what they typed. */
  function channelFound(found: ChannelLookup) {
    if (found.audience && audience.current && !audience.current.value.trim()) audience.current.value = found.audience;
    if (found.profile.handle && handle.current && !handle.current.value.trim()) handle.current.value = found.profile.handle;
    // The link says which channel they are on: a show on Spotify or Apple is a podcast, a site with posts a blog.
    const tile = found.platform === 'spotify' || found.platform === 'apple' ? 'podcast' : (found.posts ?? []).length > 0 ? 'newsletter' : found.platform;
    if (platform.current && !platform.current.value && CREATOR_CHANNEL_TILES.some((entry) => entry.id === tile)) {
      platform.current.value = tile;
      platformChosen(tile);
    }
    setPhotoSmall(false);
    setPhoto(found.profile.photo);
  }

  const lookup = useChannelReading(channel, channelFound);
  // The sheet's scrolling body, and where what a Founder sees of them begins in it.
  const body = useRef<HTMLDivElement>(null);
  const block = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const measure = useCallback(() => {
    const node = body.current;
    const start = block.current;
    // More is below while the start of that part has not come up into the top half of what shows.
    setMoreBelow(!!node && !!start && start.getBoundingClientRect().top > node.getBoundingClientRect().top + node.clientHeight * 0.6);
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  const toBlock = useCallback(() => block.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), []);
  // What a link was read into is brought into view: it is below the fields it also filled.
  const found = lookup.found;
  useEffect(() => {
    if (found) toBlock();
  }, [found, toBlock]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? '').trim();

    const input: NewAffiliate = {
      legalName: read('name'),
      publicHandle: read('handle'),
      email: read('email'),
    };
    if (!input.legalName || !input.publicHandle || !EMAIL.test(input.email)) {
      setProblem('Name, handle and a valid email are needed.');
      // The sheet is long: the first one missing is brought into view and given the cursor.
      const missing = !input.legalName ? 'name' : !EMAIL.test(input.email) ? 'email' : 'handle';
      const field = event.currentTarget.querySelector<HTMLInputElement>(`[name="${missing}"]`);
      field?.scrollIntoView?.({ block: 'center' });
      field?.focus({ preventScroll: true });
      return;
    }
    if (halfFilledStat(showcase)) {
      setProblem('One of their numbers has no word for what it counts. Name it, or clear the row.');
      return;
    }
    const platform = read('platform');
    const channelReference = channel.trim();
    const audienceSize = read('audience');
    const audienceNiche = read('niche');
    const bio = read('bio');
    if (platform) input.platform = platform;
    if (channelReference) input.channelReference = channelReference;
    if (audienceSize) input.audienceSize = audienceSize;
    if (audienceNiche) input.audienceNiche = audienceNiche;
    if (bio) input.bio = bio;

    setBusy(true);
    setProblem(null);
    const words = (caught: AdminRequestError) => {
      const { title, whatHappened, next } = caught.detail;
      return [title, whatHappened, next].filter(Boolean).join(' — ');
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
    const shown = trimmedShowcase(showcase);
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
      <form className="create-founder-form add-affiliate-form" onSubmit={submit} noValidate>
        <p className="dialog-kicker">New affiliate</p>
        <h2>Add affiliate</h2>

        {/* One body that scrolls: the fields, then what a Founder sees. The sheet's actions stay on its edge. */}
        <div className="add-affiliate-body" ref={body} onScroll={measure}>
        {/* First, the link the rest is read from. */}
        <div className="add-affiliate-start showcase-editor">
          <div className="showcase-part__head">
            <h3>Start with their link</h3>
            <p>
              Their YouTube or TikTok channel, their podcast on Spotify or Apple Podcasts, their blog, or their own
              website. It fills in what it can and finds their videos, episodes, posts or pictures for you to choose
              from.
            </p>
          </div>
          <ChannelFind lookup={lookup} channel={channel} onChannel={setChannel} disabled={busy} />
        </div>
        <div className="form-grid">
          <label>
            <span>Name</span>
            <input required placeholder="Maya Lin" name="name" autoComplete="off" />
          </label>
          <label>
            <span>Email</span>
            <input required placeholder="maya@example.com" type="email" name="email" autoComplete="off" />
          </label>
          <label>
            <span>Handle</span>
            <input required placeholder="@mayaspeaks" name="handle" autoComplete="off" ref={handle} />
          </label>
          <label>
            <span>Channel</span>
            <select name="platform" defaultValue="" ref={platform} onChange={(event) => platformChosen(event.target.value)}>
              <option value="">Not recorded</option>
              {CREATOR_CHANNEL_TILES.map((tile) => (
                <option key={tile.id} value={tile.id}>
                  {tile.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Audience size</span>
            <input placeholder="250K subscribers" name="audience" autoComplete="off" ref={audience} />
          </label>
          <label>
            <span>Audience niche</span>
            <input placeholder="Finance for students" name="niche" autoComplete="off" />
          </label>
          <label>
            <span>Bio</span>
            <textarea rows={3} placeholder="What they make, in a line or two" name="bio" />
          </label>
        </div>

        <div className="showcase-block" ref={block}>
          <div className="showcase-block__head">
            <h3>What a Founder sees of them</h3>
            <p>Their work and their numbers, shown while a Founder accepts or passes.</p>
          </div>
          <ShowcaseEditor
            value={showcase}
            onChange={setShowcase}
            channel={channel}
            onChannel={setChannel}
            disabled={busy}
            lookup={lookup}
            onPhoto={(next) => {
              setPhotoSmall(false);
              setPhoto(next);
            }}
          />
          {/* Their profile picture: read with their channel, or uploaded, or read from the picture's own address. */}
          <div className="showcase-editor">
            <section className="showcase-part" aria-labelledby="add-affiliate-picture-title">
              <div className="showcase-part__head">
                <h3 id="add-affiliate-picture-title">Profile picture</h3>
                <p>Founders see it beside their handle. Reading their channel above fills it in.</p>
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
                      <button type="button" disabled={busy} onClick={() => setPhoto(null)}>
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
        </div>
        {/* While that part is still out of sight, the sheet says it is there and takes them to it. */}
        {moreBelow ? (
          <button type="button" className="add-affiliate-more" onClick={toBlock}>
            Their videos, posts, pictures and numbers are further down
          </button>
        ) : null}
        </div>

        <p className="form-note">
          Adding an affiliate sets them for no Founder yet. Set them for one on that Founder’s
          Application review, or from the affiliate’s own record.
        </p>

        {problem ? (
          <p className="form-note" role="alert">
            <strong>{problem}</strong>
          </p>
        ) : null}

        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          {made ? (
            <button type="button" disabled={busy} onClick={() => onCreated(made.prospectId, made.name)}>
              Open their record
            </button>
          ) : null}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? (made ? 'Saving…' : 'Adding…') : made ? 'Try saving again' : 'Add affiliate'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}
