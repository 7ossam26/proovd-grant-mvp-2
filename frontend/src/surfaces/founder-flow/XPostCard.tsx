import { useEffect, useState } from 'react';
import type { ShowcaseMessage } from '@proovd/shared';

type Attachments = Pick<ShowcaseMessage, 'photo' | 'media'>;

export function XPostCard({ message, fallbackAuthor, onPlaying }: {
  message: ShowcaseMessage;
  fallbackAuthor: string;
  onPlaying: (playing: boolean) => void;
}) {
  const { text, url } = message;
  const [loaded, setLoaded] = useState<Attachments | null>(null);
  useEffect(() => {
    if (!url || message.media !== undefined) return;
    const endpoint = '/api/affiliate-channel/x-post?url=' + encodeURIComponent(url);
    const controller = new AbortController();
    async function load() {
      const response = await fetch(endpoint, {
        credentials: 'same-origin', signal: controller.signal,
      });
      if (!response.ok) return;
      const attachments: Attachments = await response.json();
      if (!controller.signal.aborted) setLoaded(attachments);
    }
    void load().catch(() => { /* The saved post can still open on X. */ });
    return () => controller.abort();
  }, [url, message.media]);

  const author = message.username || fallbackAuthor;
  const photo = message.photo || loaded?.photo;
  const media = message.media ?? loaded?.media ?? [];
  return <div className="creator-matches__card home-live__media creator-matches__x-post" data-kind="x" role="group" aria-label="Post on X">
    <div className="creator-matches__x-byline">
      {photo ? <img src={photo} alt="" /> : <span className="creator-matches__x-initial">{author.replace(/^@/, '').slice(0, 1).toUpperCase()}</span>}
      <strong>{author}</strong><img src="/assets/community/x.svg" alt="X" />
    </div>
    {text && <div className="creator-matches__x-body" tabIndex={0}><p>{text}</p></div>}
    {media.length > 0 && <div className="creator-matches__x-media" data-count={media.length}
      onPlay={event => {
        for (const video of event.currentTarget.querySelectorAll('video')) {
          if (video !== event.target && !video.paused) video.pause();
        }
        onPlaying(true);
      }}
      onPause={event => onPlaying(Array.from(event.currentTarget.querySelectorAll('video')).some(video => !video.paused))}
      onEnded={() => onPlaying(false)}>
      {media.map((item, index) => item.type === 'photo'
        ? <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer">
            <img src={item.url} alt={item.alt || `Photo ${index + 1} from ${author}`} />
          </a>
        : <video key={item.url} src={item.url} poster={item.poster} controls playsInline preload={item.poster ? 'none' : 'metadata'}
            muted={item.type === 'gif'} loop={item.type === 'gif'} aria-label={item.alt || `${item.type === 'gif' ? 'GIF' : 'Video'} ${index + 1} from ${author}`} />)}
    </div>}
    {url && <a className="creator-matches__x-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`${author} post on X, opens in a new tab`}>View on X <span aria-hidden="true">↗</span></a>}
  </div>;
}
