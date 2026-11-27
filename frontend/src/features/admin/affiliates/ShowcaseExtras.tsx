/**
 * Two more parts of what an affiliate shows a Founder (2026-11-19), set by
 * Admin beside their videos, posts, pictures and numbers.
 *
 * ── Community messages ─────────────────────────────────────────────────────
 * Something they posted in a community: a Discord announcement, a Reddit post,
 * a post on X. Admin chooses the community by its mark (the same eight a
 * Founder names their own community among), pastes the message's words and the
 * name it was posted under, and uploads their picture there. A post on X can
 * be read from its link, including its author, text and native media.
 *
 * ── Their other platforms ──────────────────────────────────────────────────
 * Where else they are, beside their own channel: a link to their profile on
 * each, and their audience there. Which platform a link is on is read from the
 * link. A Founder sees each one's mark under their name, opening it.
 *
 * Each holds what is being edited and nothing else. Saving is the parent's.
 */

import { useState } from 'react';
import {
  COMMUNITY_NAMES,
  SHOWCASE_COMMUNITIES,
  SHOWCASE_LIMITS,
  channelPlatformOf,
  showcasePlatformCounts,
  type AffiliateShowcase,
  type ChannelPlatform,
  type ShowcaseChannel,
  type ShowcaseCommunity,
  type ShowcaseMessage,
} from '@proovd/shared';
import { AdminRequestError } from '../api.js';
import { photoDataUrl } from '../photo.js';
import { SpotifyListenerField } from './SpotifyListenerField.js';
import { isSpotifyShow } from '../../../lib/spotifyAudience.js';
import { LifetimeViewsField } from '../../../components/ChannelTotals.js';
import { readXMessage } from './api.js';
import { linkRepeat } from './showcaseRepeats.js';

export const CHANNEL_PLATFORM_NAMES: Record<ChannelPlatform, string> = {
  youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', x: 'X', twitch: 'Twitch', kick: 'Kick', reddit: 'Reddit', discord: 'Discord', facebook: 'Facebook', podcast: 'Podcast', website: 'Website',
};

const refusalWords = (caught: unknown): string => {
  if (!(caught instanceof AdminRequestError)) return caught instanceof Error && caught.message ? caught.message : 'That could not be read. Check your connection and try again.';
  const { whatHappened, title, next } = caught.detail;
  return [whatHappened ?? title, next].filter(Boolean).join(' ');
};

interface PartProps {
  value: AffiliateShowcase;
  onChange: (next: AffiliateShowcase) => void;
  disabled?: boolean;
}

const BLANK = { community: 'discord' as ShowcaseCommunity, text: '', username: '', photo: null as string | null, url: '', source: null as ShowcaseMessage | null };

/** A community's own mark. */
export function CommunityMark({ community }: { community: ShowcaseCommunity }) {
  return <img className="showcase-community-mark" src={`/assets/community/${community}.svg`} alt="" draggable="false" />;
}

export function MessagesPart({ value, onChange, disabled = false, xOnly = false }: PartProps & { xOnly?: boolean }) {
  const messages = value.messages ?? [];
  const chosenMessages = messages.filter(message => (message.community === 'x') === xOnly);
  const titleId = xOnly ? 'showcase-x-title' : 'showcase-messages-title';
  const [draft, setDraft] = useState(() => ({ ...BLANK, community: xOnly ? 'x' as const : BLANK.community }));
  const selected = showcasePlatformCounts(value).get(draft.community) ?? 0;
  const full = selected >= SHOWCASE_LIMITS.perPlatform;
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const onX = draft.community === 'x';
  const authorPhoto = draft.photo ?? draft.source?.photo ?? null;

  /** A post on X, read from its link: its words and who posted it fill the fields, for Admin to check. */
  async function readFromX(link = draft.url.trim()) {
    if (!link) {
      setProblem('Paste the link to the post first.');
      return;
    }
    setProblem(null);
    setReading(true);
    try {
      const { message } = await readXMessage(link);
      setDraft((now) => ({ ...now, community: 'x', text: message.text, username: message.username ?? '', url: message.url ?? link, source: message }));
    } catch (caught: unknown) {
      setProblem(refusalWords(caught));
    } finally {
      setReading(false);
    }
  }

  function changeLink(url: string) {
    setDraft(now => ({ ...now, url, source: null,
      text: now.source?.text === now.text ? '' : now.text,
      username: now.source?.username === now.username ? '' : now.username }));
  }

  async function takePhoto(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setProblem(null);
    try {
      const photo = await photoDataUrl(file);
      setDraft((now) => ({ ...now, photo }));
    } catch (caught: unknown) {
      setProblem(refusalWords(caught));
    }
  }

  function add() {
    if (full) return;
    const text = draft.text.trim();
    if (!text && !draft.source?.media?.length) {
      setProblem(onX ? 'Read the post from its link, or paste its words.' : 'Paste the message first.');
      return;
    }
    if (messages.some(message => message.community === draft.community && (onX && draft.url.trim() ? message.url === draft.url.trim() : message.text === text))) {
      setProblem('That one is added already.');
      return;
    }
    const message: ShowcaseMessage = { community: draft.community, text, username: draft.username.trim() || null, photo: authorPhoto,
      url: onX && draft.url.trim() ? draft.url.trim() : null, ...(onX && draft.source?.media && { media: draft.source.media }) };
    onChange({ ...value, messages: [...messages, message] });
    setDraft({ ...BLANK, community: draft.community });
    setProblem(null);
  }

  return (
    <section className="showcase-part" aria-labelledby={titleId}>
      <div className="showcase-part__head">
        <h3 id={titleId}>{xOnly ? 'X posts' : 'Community messages'}</h3>
        <p>{xOnly ? 'Paste a post link to import its text, author and media, or enter the post manually.' : 'Choose up to three messages per community platform.'}</p>
      </div>
      <div className="showcase-message">
        {!xOnly && <div className="showcase-communities" role="radiogroup" aria-label="Where it was posted">
          {SHOWCASE_COMMUNITIES.map((community) => (
            <button
              key={community}
              type="button"
              role="radio"
              aria-checked={draft.community === community}
              aria-label={COMMUNITY_NAMES[community]}
              title={COMMUNITY_NAMES[community]}
              disabled={disabled}
              onClick={() => { setDraft((now) => ({ ...now, community })); setProblem(null); }}
            >
              <CommunityMark community={community} />
            </button>
          ))}
        </div>}
        <p className="showcase-note" role="status">{selected} of {SHOWCASE_LIMITS.perPlatform} chosen on {COMMUNITY_NAMES[draft.community]}.</p>
        {onX ? (
          <div className="showcase-find">
            <label>
              <span>Link to the post on X</span>
              <input type="url" inputMode="url" placeholder="https://x.com/name/status/123" maxLength={SHOWCASE_LIMITS.url} autoComplete="off" value={draft.url} disabled={disabled || reading}
                onChange={event => changeLink(event.target.value)} onPaste={event => {
                  const url = event.clipboardData.getData('text/plain').trim();
                  if (!/^(?:https?:\/\/)?(?:(?:www|m|mobile)\.)?(?:x|twitter)\.com\/(?:i\/web|\w{1,15})\/status(?:es)?\/\d+(?:[/?#]|$)/i.test(url)) return;
                  event.preventDefault();
                  changeLink(url);
                  void readFromX(url);
                }} />
            </label>
            <button type="button" disabled={disabled || reading || !draft.url.trim()} onClick={() => void readFromX()}>{reading ? 'Reading…' : 'Read the post'}</button>
          </div>
        ) : null}
        <label className="showcase-message__field">
          <span>{onX ? 'Its words' : 'Message'}</span>
          <textarea rows={4} maxLength={SHOWCASE_LIMITS.message} placeholder={`Paste what they posted on ${COMMUNITY_NAMES[draft.community]}`} value={draft.text} disabled={disabled} onChange={(event) => setDraft((now) => ({ ...now, text: event.target.value }))} />
        </label>
        <label className="showcase-message__field">
          <span>{xOnly ? 'X username' : 'Username'}</span>
          <input placeholder="@maya" maxLength={SHOWCASE_LIMITS.username} autoComplete="off" value={draft.username} disabled={disabled} onChange={(event) => setDraft((now) => ({ ...now, username: event.target.value }))} />
        </label>
        <div className="inline-actions showcase-message__actions">
          {authorPhoto && <img className="showcase-message-photo" src={authorPhoto} alt="Their picture" />}
          <label className="file-button" aria-disabled={disabled || undefined}>
            <span>{authorPhoto ? 'Change their picture' : 'Upload their picture'}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} aria-label="Upload their picture" onChange={(event) => { const files = event.target.files; void takePhoto(files).then(() => { event.target.value = ''; }); }} />
          </label>
          <button type="button" className="showcase-message__add" disabled={disabled || reading || full || (!draft.text.trim() && !draft.source?.media?.length)} onClick={add}>{xOnly ? 'Add X post' : 'Add the message'}</button>
        </div>
        {!!draft.source?.media?.length && <div className="showcase-x-attachments" aria-label="Post attachments">
          {draft.source.media.map((item, i) => item.type === 'photo' || item.poster
            ? <img key={item.url} src={item.poster || item.url} alt={item.alt || `${item.type} attachment ${i + 1}`} />
            : <video key={item.url} src={item.url} controls playsInline preload="metadata" aria-label={`Video attachment ${i + 1}`} />)}
        </div>}
      </div>
      {problem ? <p className="showcase-note" role="alert">{problem}</p> : null}
      {chosenMessages.length > 0 ? (
        <ol className="showcase-chosen showcase-chosen--messages" aria-label={xOnly ? 'Chosen X posts' : 'Chosen messages'}>
          {chosenMessages.map((message, at) => (
            <li key={`${message.community}:${message.url || message.text}`}>
              <span className="showcase-message-who">
                {message.photo ? <img className="showcase-message-photo" src={message.photo} alt="" /> : null}
                <CommunityMark community={message.community} />
              </span>
              <div>
                <span className="showcase-chosen__facts">{[COMMUNITY_NAMES[message.community], message.username].filter(Boolean).join(' · ')}</span>
                <p className="showcase-message-text">{message.text}</p>
                <div className="inline-actions">
                  <button type="button" disabled={disabled} aria-label={`Take ${xOnly ? 'X post' : 'message'} ${at + 1} off`} onClick={() => onChange({ ...value, messages: messages.filter(item => item !== message) })}>
                    Take off
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

/**
 * `mainLink` is the link a Founder already has as their main one: a row that gives it again, or gives a link an
 * earlier row has, says so under itself (2026-11-20, `showcaseRepeats.ts`). Saving waits on it at the parent.
 */
export function ChannelsPart({ value, onChange, disabled = false, mainLink = null, readChannel, reading }: PartProps & {
  mainLink?: string | null; readChannel?: (url: string) => Promise<void>; reading?: boolean;
}) {
  const channels = value.channels ?? [];
  const set = (at: number, part: Partial<ShowcaseChannel>) =>
    onChange({
      ...value,
      channels: channels.map((channel, index) => {
        if (index !== at) return channel;
        const next = { ...channel, ...(part.url !== undefined && part.url !== channel.url ? { postViews: undefined,
          ...(channel.lifetimeViewsFromPosts ? { lifetimeViews: undefined, lifetimeViewsFromPosts: undefined } : {}) } : {}), ...part };
        // Which platform a link is on is the link's own to say.
        return { ...next, platform: channelPlatformOf(next.url) ?? 'website' };
      }),
    });

  return (
    <section className="showcase-part" aria-labelledby="showcase-channels-title">
      <div className="showcase-part__head">
        <h3 id="showcase-channels-title">Their other platforms</h3>
        <p>Add their other channels and each account’s figures. A Founder sees each one’s mark under their name, opening their profile there, with their audience on it.</p>
      </div>
      {channels.length > 0 ? (
        <ul className="showcase-stats showcase-channels">
          {channels.map((channel, at) => {
            const repeat = linkRepeat(channels, at, mainLink);
            return (
              <li key={at}>
                <span className="showcase-channels__platform">{channel.url.trim() ? CHANNEL_PLATFORM_NAMES[channel.platform] : 'Platform'}</span>
                <label>
                  <span className="sr-only">Link to platform {at + 1}</span>
                  <input type="url" inputMode="url" placeholder="https://tiktok.com/@name" maxLength={SHOWCASE_LIMITS.url} autoComplete="off" value={channel.url} disabled={disabled} aria-invalid={repeat ? true : undefined} onChange={(event) => set(at, { url: event.target.value })} />
                </label>
                {isSpotifyShow(channel.url) ? <SpotifyListenerField value={channel.audience} disabled={disabled}
                  onChange={audience => set(at, { audience })} /> : <label>
                  <span className="sr-only">Their audience on platform {at + 1}</span>
                  <input placeholder="120K followers" maxLength={SHOWCASE_LIMITS.audience} autoComplete="off" value={channel.audience ?? ''} disabled={disabled} onChange={(event) => set(at, { audience: event.target.value })} />
                </label>}
                <LifetimeViewsField label={`Lifetime views on platform ${at + 1}`} value={channel.lifetimeViews} fromPosts={channel.lifetimeViewsFromPosts} postViews={channel.postViews} onPostViews={postViews => set(at, { postViews })} channelUrl={channel.url} disabled={disabled}
                  onAutomatic={(lifetimeViews, counts) => set(at, { lifetimeViews, lifetimeViewsFromPosts: counts ? true : undefined, ...(counts && { postViews: counts }) })}
                  onChange={lifetimeViews => set(at, { lifetimeViews, lifetimeViewsFromPosts: undefined })} />
                <button type="button" disabled={disabled} aria-label={`Remove platform ${at + 1}`} onClick={() => onChange({ ...value, channels: channels.filter((_, index) => index !== at) })}>
                  Remove
                </button>
                {readChannel && !repeat && channel.url.trim() && (['youtube', 'tiktok', 'instagram'].includes(channel.platform) || isSpotifyShow(channel.url)) &&
                  <button type="button" disabled={disabled || reading} onClick={() => void readChannel(channel.url)}
                    aria-label={'Read ' + CHANNEL_PLATFORM_NAMES[channel.platform] + ' channel ' + (at + 1)}>Read channel</button>}
                {/* The same link twice is one platform shown twice: said here, where it was typed. */}
                {repeat ? <p className="showcase-note showcase-repeat" role="alert">{repeat}</p> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="inline-actions">
        <button type="button" disabled={disabled} onClick={() => onChange({ ...value, channels: [...channels, { platform: 'website', url: '', handle: null, audience: null }] })}>
          {channels.length === 0 ? 'Add another platform' : 'Add one more'}
        </button>
      </div>
    </section>
  );
}
