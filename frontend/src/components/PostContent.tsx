import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { directPostType, POST_FILE_TYPES, postFileExtension, postUploadRef, readVideoAddress, type ShowcaseMessage, type ShowcaseVideo, type PostBlock } from '@proovd/shared';
import { PostBody } from './PostBody.js';
import './post-content.css';

type Preview = { message?: ShowcaseMessage; video?: ShowcaseVideo; post?: { title: string; body: PostBlock[]; cover?: string | null } };

function safeLink(url: string) {
  try { return /^https?:$/.test(new URL(url).protocol); } catch { return false; }
}

function remoteImage(url: string) {
  return '/api/post-preview/image?url=' + encodeURIComponent(url);
}

function TextPost({ src, file }: { src: string; file?: File }) {
  const [words, setWords] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        if (file) {
          const text = await file.text();
          if (!controller.signal.aborted) setWords(text);
          return;
        }
        const reply = await fetch(src, { signal: controller.signal });
        if (!reply.ok) throw new Error();
        const text = await reply.text();
        if (!controller.signal.aborted) setWords(text);
      } catch { if (!controller.signal.aborted) setWords('This file could not be loaded.'); }
    })();
    return () => controller.abort();
  }, [src, file]);
  return <article><p className="submitted-post__words">{words ?? 'Loading text…'}</p></article>;
}

function NativePost({ src, type, label }: { src: string; type: string; label: string }) {
  if (type.startsWith('image/')) return <img src={safeLink(src) ? remoteImage(src) : src} alt={label} />;
  if (type.startsWith('video/')) return <video controls playsInline preload="metadata" src={src} aria-label={label} />;
  if (type.startsWith('audio/')) return <audio controls preload="metadata" src={src} aria-label={label} />;
  const documentUrl = safeLink(src) ? '/api/post-preview/document?url=' + encodeURIComponent(src) : src;
  if (type === 'text/plain') return <TextPost key={documentUrl} src={documentUrl} />;
  if (!src.startsWith('blob:')) return <iframe src={documentUrl} title={label} />;
  return <a href={src} target="_blank" rel="noopener noreferrer">Open document</a>;
}

export function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  const extension = postFileExtension(file.name);
  const type = extension && POST_FILE_TYPES[extension];
  useEffect(() => {
    if (!type || type === 'text/plain') return;
    const src = URL.createObjectURL(file.slice(0, file.size, type));
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file, type]);
  if (type === 'text/plain') return <div className="submitted-post"><TextPost src="" file={file} /></div>;
  return type && url ? <div className="submitted-post"><NativePost src={url} type={type} label={file.name} /></div> : null;
}

function Player({ src, label }: { src: string; label: string }) {
  return <iframe loading="lazy" src={src} title={label} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
}

function LinkedContent({ url, label, onReading }: { url: string; label: string; onReading?: ((reading: boolean) => void) | undefined }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  // Whoever shows it can wait on it while it is read: a form's Submit, say (2026-12-02).
  const reading = preview === null;
  const said = useRef(onReading);
  said.current = onReading;
  useEffect(() => { said.current?.(reading); }, [reading]);
  useEffect(() => () => said.current?.(false), []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const reply = await fetch('/api/post-preview?url=' + encodeURIComponent(url), { signal: controller.signal, credentials: 'same-origin' });
        const result: Preview = reply.ok ? await reply.json() : {};
        if (!controller.signal.aborted) setPreview(result);
      } catch { if (!controller.signal.aborted) setPreview({}); }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url]);
  if (!preview) return <p role="status">Loading post…</p>;
  if (preview.message) {
    const message = preview.message;
    return <article><strong>{message.username}</strong><p className="submitted-post__words">{message.text}</p>
      {message.media?.map(item => item.type === 'photo' ? <img key={item.url} src={item.url} alt={item.alt ?? 'Post photo'} />
        : <video key={item.url} src={item.url} controls playsInline poster={item.poster} aria-label={item.alt ?? label} />)}</article>;
  }
  if (preview.video) {
    const embed = readVideoAddress(preview.video.url)?.embed;
    if (embed) return <Player src={embed} label={label} />;
    if (preview.video.thumbnail || preview.video.title) return <article>{preview.video.thumbnail && <img src={preview.video.thumbnail} alt={label} />}<p>{preview.video.title}</p></article>;
  }
  if (preview.post?.title) return <article><h3>{preview.post.title}</h3>
    {preview.post.cover && <img src={remoteImage(preview.post.cover)} loading="lazy" alt="" />}
    {preview.post.body.length ? <PostBody body={preview.post.body} /> : <p>Open the original post to read more.</p>}
  </article>;
  return <p>This site doesn't provide a preview. Open the original to view the post.</p>;
}

export function PostContent({ url, label = 'Post preview', onReading }: {
  url: string;
  label?: string;
  /** Told while a link's preview is being read from where it was posted, and when it is done. */
  onReading?: (reading: boolean) => void;
}) {
  const address = readVideoAddress(url);
  const type = directPostType(url) ?? (address?.native ? 'video/mp4' : null);
  if (!safeLink(url) && !postUploadRef(url)) return null;
  return <div className="submitted-post">
    {type ? <NativePost src={url} type={type} label={label} /> : address?.embed ? <Player src={address.embed} label={label} /> : <LinkedContent key={url} url={url} label={label} onReading={onReading} />}
    <a className="submitted-post__original" href={url} target="_blank" rel="noopener noreferrer">{postUploadRef(url) ? 'Open uploaded file' : 'Open original post'}</a>
  </div>;
}

/**
 * The post itself, filling a card's frame (2026-11-30, the owner: "I also need to be able to see it even if proovd
 * will check it not just see the sentence"): a picture or a video as it is, audio with its player, a PDF or a text
 * file to scroll, and a link as its platform's player or the preview the post sheet shows. The card's own frame
 * sizes it (`.post-face`).
 */
export function PostFace({ url, label }: { url: string; label: string }) {
  const address = readVideoAddress(url);
  const type = directPostType(url) ?? (address?.native ? 'video/mp4' : null);
  if (!safeLink(url) && !postUploadRef(url)) return null;
  const kind = type?.split('/')[0];
  return <div className="post-face" data-kind={type ? (type === 'application/pdf' ? 'pdf' : type === 'text/plain' ? 'text' : kind) : address?.embed ? 'player' : 'link'}>
    {type ? <NativePost src={url} type={type} label={label} /> : address?.embed ? <Player src={address.embed} label={label} /> : <LinkedContent key={url} url={url} label={label} />}
  </div>;
}

/** What its Creator wrote about a post (2026-11-30): its caption, and where and how it went out. */
export interface PostAbout { caption?: string | null; description?: string | null }
function AboutPost({ about }: { about?: PostAbout | undefined }) {
  if (!about?.caption && !about?.description) return null;
  return <div className="submitted-post__about">
    {about.caption && <p className="submitted-post__caption">{about.caption}</p>}
    {about.description && <p className="submitted-post__description">{about.description}</p>}
  </div>;
}

/** Mount the player only while the post is being viewed. With `about`, what its Creator wrote about it is shown above it. */
export function PostPreviewButton({ url, label = 'View post', className, children, about }: { url: string; label?: string; className?: string; children?: ReactNode; about?: PostAbout | undefined }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  return <><button type="button" className={className} aria-label={label} onClick={() => setOpen(true)}>{children ?? label}</button>
    {open && createPortal(<dialog className="submitted-post-dialog" aria-labelledby={title} ref={dialog} onClose={() => setOpen(false)}>
      <header><strong id={title}>{label}</strong><button type="button" onClick={() => dialog.current?.close()}>Close</button></header>
      <AboutPost about={about} />
      <PostContent url={url} label={label} />
    </dialog>, document.body)}</>;
}

