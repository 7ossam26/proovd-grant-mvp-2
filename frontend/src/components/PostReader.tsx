/**
 * A blog post, whole, to read and scroll through without leaving the page (2026-11-20).
 *
 * The Founder's matches screen reads an affiliate's blog posts this way before a match
 * (founder-flow/CreatorMatchesStep, 2026-11-19). The owner asked for the same on the
 * dashboard, for a post an affiliate handed in that is a blog post: "the blog should
 * show a readable scrollable blog format like we discussed". This is that sheet as a
 * part of its own, so a homepage can open it too: where the post is from and how long
 * it takes to read, its title, who wrote it, its picture, its words (`PostBody`: only
 * ever words), and the way to it on its own site.
 *
 * A post can be opened before its words have arrived: its title and what else is known
 * stand at once, and the words come in under them.
 */

import { Dialog } from 'radix-ui';
import { readingMinutes, type PostBlock } from '@proovd/shared';
import { PostBody } from './PostBody.js';
import './post-reader.css';

export interface ReadablePost {
  /** Where it is: its own web address, to open. */
  url: string;
  title: string;
  /** The blog's name. */
  site: string | null;
  publishedAt: string | null;
  /** How long it takes to read, where that is known before its words are. */
  minutes?: number | null;
  /** Its picture. */
  cover?: string | null;
  /** Its words; null while they are on their way. */
  body: readonly PostBlock[] | null;
  /** It ran on past what is kept: the rest is at its own address. */
  cut?: boolean;
}

/** `2026-06-23T…` → `Jun 23, 2026`; null for no date, or one that is not a date. */
export function postDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function OpenMark() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 2.8H4.2a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V9.2M9.6 2.2h4.2v4.2M13.6 2.4 7.6 8.4" /></svg>;
}

export function PostReader({ post, by, problem, onClose }: {
  /** The post being read; null keeps the sheet closed. */
  post: ReadablePost | null;
  /** Who wrote it, as the page names them. */
  by?: string | null;
  /** Why its words could not be brought, said in their place. */
  problem?: string | null;
  onClose: () => void;
}) {
  const minutes = post ? (post.body?.length ? readingMinutes(post.body) : post.minutes ?? null) : null;
  return <Dialog.Root open={post !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="post-reader__overlay" />
      <Dialog.Content className="post-reader" aria-describedby={undefined}>
        {post ? <>
          <div className="post-reader__top">
            <p>{[post.site, postDate(post.publishedAt), minutes ? `${minutes} min read` : null].filter(Boolean).join(' · ')}</p>
            <Dialog.Close className="post-reader__close">Close</Dialog.Close>
          </div>
          <Dialog.Title className="post-reader__title">{post.title}</Dialog.Title>
          {by ? <p className="post-reader__by">By {by}</p> : null}
          {post.cover ? <img className="post-reader__cover" src={post.cover} alt="" /> : null}
          {post.body
            ? <PostBody body={post.body} className="post-reader__body" />
            : <p className="post-reader__wait" role={problem ? 'alert' : 'status'}>{problem ?? 'Opening the post…'}</p>}
          <a className="post-reader__open" href={post.url} target="_blank" rel="noopener noreferrer">
            {post.cut ? 'Read the rest on their site' : 'Open it on their site'}<OpenMark />
          </a>
        </> : null}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
