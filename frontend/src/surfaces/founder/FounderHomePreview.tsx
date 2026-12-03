/**
 * How a handed-in post will look on its Founder's dashboard once it is accepted (2026-12-01, the owner: "make sure the
 * admin can see how it will look like in the founder dashboard if accepted"). Admin opens it from the post's row: the
 * post as Live Posts draws it and as Active posts draws it, side by side on the post viewer's night, drawn by the
 * dashboard's own rule and parts (`realPostOf`, `formatOf`, FounderHomeCards), so what Admin sees is what the Founder
 * gets. The Live Posts card answers being pressed as it does there, and the bar opens the post as the Founder opens
 * it, with what its affiliate wrote beside it.
 */
import { useState } from 'react';
import { Dialog } from 'radix-ui';
import type { ThumbnailCrop } from '@proovd/shared';
import { realPostOf } from './FounderHome.js';
import { RealLiveMedia, realStageItem } from './FounderHomeLivePosts.js';
import { realTileParts } from './FounderHomeCards.js';
import { PostStage, type StageItem } from './FounderHomeStage.js';
import { formatOf, type ChosenVideoView, type EpisodeView, type XPostView } from './founder-home-data.js';
import './founder-home.css';
import './founder-home-stage.css';
import './founder-home-preview.css';

/** A handed-in post as Admin's lists hold it. */
export interface PreviewPost {
  id: string;
  url: string;
  channel: string | null;
  submittedAt: string;
  still?: string | null | undefined;
  stillX?: number | null | undefined;
  /** How its picture is framed (2026-12-01). */
  stillCrop?: ThumbnailCrop | null | undefined;
  stillCropTile?: ThumbnailCrop | null | undefined;
  caption?: string | null | undefined;
  description?: string | null | undefined;
  article?: { title: string; site: string | null; publishedAt: string | null; minutes: number } | null | undefined;
  /** A post on X as X handed it over (2026-12-02). */
  xPost?: XPostView | null | undefined;
  /** A podcast episode as Spotify and Apple say it (2026-12-02). */
  episode?: EpisodeView | null | undefined;
  /** The video from its page a community's post is shown by (2026-12-02). */
  chosenVideo?: ChosenVideoView | null | undefined;
  /** A community post's own icon (2026-12-03). */
  siteIcon?: string | null | undefined;
}

/** Who handed it in, as Admin's lists hold them. */
export interface PreviewMaker { name: string; handle: string | null; platform: string | null; photo: string | null }

export function DashboardPreview({ post, maker, note, onClose }: {
  post: PreviewPost;
  maker: PreviewMaker;
  /** A line under the cards about what the dashboard reads only once the post is accepted. */
  note?: string | null | undefined;
  onClose: () => void;
}) {
  const real = realPostOf({
    id: post.id,
    associationId: '',
    handle: maker.handle,
    channel: post.channel,
    url: post.url,
    still: post.still ?? null,
    stillX: post.stillX ?? null,
    stillCrop: post.stillCrop ?? null,
    stillCropTile: post.stillCropTile ?? null,
    // Its words are read from a route of the Founder's own, which Admin has none of: the card says the same, and it
    // opens big here instead of in the reader.
    article: post.article ? { ...post.article, from: '' } : null,
    caption: post.caption ?? null,
    description: post.description ?? null,
    at: post.submittedAt,
    xPost: post.xPost ?? null,
    episode: post.episode ?? null,
    chosenVideo: post.chosenVideo ?? null,
    siteIcon: post.siteIcon ?? null,
  }, { place: 0, handle: maker.handle?.trim() || maker.name, platform: maker.platform, photo: maker.photo });
  const format = formatOf(real);
  const tile = realTileParts(real, format);
  const [staged, setStaged] = useState<StageItem | null>(null);
  const name = `${real.handle}’s ${real.kind}`;

  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="home-preview__overlay" />
      <Dialog.Content className="home-preview" aria-describedby={undefined} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
        <div className="home-preview__set">
          <figure className="home-preview__part">
            <figcaption>Live Posts</figcaption>
            <div className="home-preview__card"><RealLiveMedia post={real} /></div>
          </figure>
          <figure className="home-preview__part">
            <figcaption>Active posts</figcaption>
            <div className="home-preview__list">
              <div className={`home-post home-post--${tile.shape} ${tile.look}`} role="img" aria-label={`${name}, as Active posts draws it`}>
                <span className="home-post__inner">{tile.content}</span>
              </div>
            </div>
            {note ? <p className="home-preview__note">{note}</p> : null}
          </figure>
        </div>
        <div className="home-stage__bar home-preview__bar">
          <Dialog.Title className="home-stage__name">{`${name} on the Founder’s dashboard`}</Dialog.Title>
          <button type="button" className="home-stage__action" onClick={() => setStaged(realStageItem(real, format))}>Open it as the Founder would</button>
          <Dialog.Close asChild>
            <button type="button" className="home-stage__close" aria-label="Close">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
            </button>
          </Dialog.Close>
        </div>
        <PostStage item={staged} onClose={() => setStaged(null)} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
