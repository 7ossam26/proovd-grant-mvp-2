/**
 * Two more parts of what an affiliate shows a Founder (2026-11-19), set by
 * Admin beside their videos, posts, pictures and numbers.
 *
 * ── Community messages ─────────────────────────────────────────────────────
 * Something they posted in a community: a Discord announcement, a Reddit post,
 * a post on X. Admin chooses the community by its mark (the same eight a
 * Founder names their own community among), pastes the message's words and the
 * name it was posted under, and uploads their picture there. A post on X can
 * be read from its link instead: X hands over its words and who posted it, and
 * no picture. Up to three; a Founder sees each as the dashboard's message card.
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
  type AffiliateShowcase,
  type ChannelPlatform,
  type ShowcaseChannel,
  type ShowcaseCommunity,
  type ShowcaseMessage,
} from '@proovd/shared';
import { AdminRequestError } from '../api.js';
import { photoDataUrl } from '../photo.js';
import { readXMessage } from './api.js';
import { linkRepeat } from './showcaseRepeats.js';

export const CHANNEL_PLATFORM_NAMES: Record<ChannelPlatform, string> = {
  youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', x: 'X', twitch: 'Twitch', kick: 'Kick', reddit: 'Reddit', discord: 'Discord', podcast: 'Podcast', website: 'Website',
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

const BLANK = { community: 'discord' as ShowcaseCommunity, text: '', username: '', photo: null as string | null, url: '' };

/** A community's own mark. */
export function CommunityMark({ community }: { community: ShowcaseCommunity }) {
  return <img className="showcase-community-mark" src={`/assets/community/${community}.svg`} alt="" draggable="false" />;
}

export function MessagesPart({ value, onChange, disabled = false }: PartProps) {
  const messages = value.messages ?? [];
  const full = messages.length >= SHOWCASE_LIMITS.messages;
  const [draft, setDraft] = useState(BLANK);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const onX = draft.community === 'x';

  /** A post on X, read from its link: its words and who posted it fill the fields, for Admin to check. */
  async function readFromX() {
    const link = draft.url.trim();
    if (!link) {
      setProblem('Paste the link to the post first.');
      return;
    }
    setProblem(null);
    setReading(true);
    try {
      const { message } = await readXMessage(link);
      setDraft((now) => ({ ...now, community: 'x', text: message.text, username: message.username ?? '', url: message.url ?? link }));
    } catch (caught: unknown) {
      setProblem(refusalWords(caught));
    } finally {
      setReading(false);
    }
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
    const text = draft.text.trim();
    if (!text) {
      setProblem(onX ? 'Read the post from its link, or paste its words.' : 'Paste the message first.');
      return;
    }
    if (messages.some((message) => message.community === draft.community && message.text === text)) {
      setProblem('That one is added already.');
      return;
    }
    const message: ShowcaseMessage = { community: draft.community, text, username: draft.username.trim() || null, photo: draft.photo, url: onX && draft.url.trim() ? draft.url.trim() : null };
    onChange({ ...value, messages: [...messages, message] });
    setDraft({ ...BLANK, community: draft.community });
    setProblem(null);
  }

  return (
    <section className="showcase-part" aria-labelledby="showcase-messages-title">
      <div className="showcase-part__head">
        <h3 id="showcase-messages-title">Community messages</h3>
        <p>Something they posted in a community, up to three. Choose where, paste its words and the name it was posted under, and upload their picture there. For a post on X, its link is enough.</p>
      </div>
      {messages.length > 0 ? (
        <ol className="showcase-chosen showcase-chosen--messages" aria-label="Chosen messages">
          {messages.map((message, at) => (
            <li key={`${message.community}:${message.text.slice(0, 48)}`}>
              <span className="showcase-message-who">
                {message.photo ? <img className="showcase-message-photo" src={message.photo} alt="" /> : null}
                <CommunityMark community={message.community} />
              </span>
              <div>
                <span className="showcase-chosen__facts">{[COMMUNITY_NAMES[message.community], message.username].filter(Boolean).join(' · ')}</span>
                <p className="showcase-message-text">{message.text}</p>
                <div className="inline-actions">
                  <button type="button" disabled={disabled} aria-label={`Take message ${at + 1} off`} onClick={() => onChange({ ...value, messages: messages.filter((_, index) => index !== at) })}>
                    Take off
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {!full ? (
        <div className="showcase-message">
          <div className="showcase-communities" role="radiogroup" aria-label="Where it was posted">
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
          </div>
          {onX ? (
            <div className="showcase-find">
              <label>
                <span>Link to the post on X</span>
                <input type="url" inputMode="url" placeholder="https://x.com/name/status/123" maxLength={SHOWCASE_LIMITS.url} autoComplete="off" value={draft.url} disabled={disabled || reading} onChange={(event) => setDraft((now) => ({ ...now, url: event.target.value }))} />
              </label>
              <button type="button" disabled={disabled || reading || !draft.url.trim()} onClick={() => void readFromX()}>{reading ? 'Reading…' : 'Read the post'}</button>
            </div>
          ) : null}
          <label className="showcase-message__field">
            <span>{onX ? 'Its words' : 'Message'}</span>
            <textarea rows={4} maxLength={SHOWCASE_LIMITS.message} placeholder={`Paste what they posted on ${COMMUNITY_NAMES[draft.community]}`} value={draft.text} disabled={disabled} onChange={(event) => setDraft((now) => ({ ...now, text: event.target.value }))} />
          </label>
          <label className="showcase-message__field">
            <span>Username</span>
            <input placeholder="@maya" maxLength={SHOWCASE_LIMITS.username} autoComplete="off" value={draft.username} disabled={disabled} onChange={(event) => setDraft((now) => ({ ...now, username: event.target.value }))} />
          </label>
          <div className="inline-actions showcase-message__actions">
            {draft.photo ? <img className="showcase-message-photo" src={draft.photo} alt="Their picture" /> : null}
            <label className="file-button" aria-disabled={disabled || undefined}>
              <span>{draft.photo ? 'Change their picture' : 'Upload their picture'}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} aria-label="Upload their picture" onChange={(event) => { const files = event.target.files; void takePhoto(files).then(() => { event.target.value = ''; }); }} />
            </label>
            <button type="button" className="showcase-message__add" disabled={disabled || !draft.text.trim()} onClick={add}>Add the message</button>
          </div>
        </div>
      ) : null}
      {problem ? <p className="showcase-note" role="alert">{problem}</p> : null}
    </section>
  );
}

/**
 * `mainLink` is the link a Founder already has as their main one: a row that gives it again, or gives a link an
 * earlier row has, says so under itself (2026-11-20, `showcaseRepeats.ts`). Saving waits on it at the parent.
 */
export function ChannelsPart({ value, onChange, disabled = false, mainLink = null }: PartProps & { mainLink?: string | null }) {
  const channels = value.channels ?? [];
  const set = (at: number, part: Partial<ShowcaseChannel>) =>
    onChange({
      ...value,
      channels: channels.map((channel, index) => {
        if (index !== at) return channel;
        const next = { ...channel, ...part };
        // Which platform a link is on is the link's own to say.
        return { ...next, platform: channelPlatformOf(next.url) ?? 'website' };
      }),
    });

  return (
    <section className="showcase-part" aria-labelledby="showcase-channels-title">
      <div className="showcase-part__head">
        <h3 id="showcase-channels-title">Their other platforms</h3>
        <p>Where else they are, beside the link above, up to four. A Founder sees each one’s mark under their name, opening their profile there, with their audience on it.</p>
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
                <label>
                  <span className="sr-only">Their audience on platform {at + 1}</span>
                  <input placeholder="120K followers" maxLength={SHOWCASE_LIMITS.audience} autoComplete="off" value={channel.audience ?? ''} disabled={disabled} onChange={(event) => set(at, { audience: event.target.value })} />
                </label>
                <button type="button" disabled={disabled} aria-label={`Remove platform ${at + 1}`} onClick={() => onChange({ ...value, channels: channels.filter((_, index) => index !== at) })}>
                  Remove
                </button>
                {/* The same link twice is one platform shown twice: said here, where it was typed. */}
                {repeat ? <p className="showcase-note showcase-repeat" role="alert">{repeat}</p> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {channels.length < SHOWCASE_LIMITS.channels ? (
        <div className="inline-actions">
          <button type="button" disabled={disabled} onClick={() => onChange({ ...value, channels: [...channels, { platform: 'website', url: '', handle: null, audience: null }] })}>
            {channels.length === 0 ? 'Add another platform' : 'Add one more'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
