import { useRef, useState } from 'react';
import { POST_FILE_LIMIT, POST_FILE_TYPES, postFileExtension } from '@proovd/shared';
import { FilePreview } from './PostContent.js';

export function postFileProblem(file: File) {
  if (!postFileExtension(file.name)) return 'Choose an image, MP4 or MOV video, MP3, M4A or WAV audio, PDF, or text file.';
  return file.size < 1 || file.size > POST_FILE_LIMIT ? 'Choose a nonempty file up to 25 MB.' : null;
}

const ACCEPT = ['.jpeg', ...Object.keys(POST_FILE_TYPES).map(ext => '.' + ext)].join(',');
const size = (bytes: number) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * The post itself as a file, for a post with no public link (2026-11-29). It
 * is drawn like the founder flow's upload (`founder-flow/visuals.css`): a
 * dashed mint box with the upload arrow that opens the file picker or takes a
 * file dropped on it, and once a file is in, the founder's pale-blue file
 * card with its name and a round button that takes it out, the file shown
 * underneath. The browser's own file input stays hidden behind the box.
 */
export function PostFilePicker({ file, onChange, disabled, label = 'No link? Add the post as a file', preview = true }: { file: File | null; onChange: (file: File | null) => void; disabled: boolean; label?: string; /** Shows the file under its card; off where the screen shows it another way (framing a picture, 2026-12-01). */ preview?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return <div className="post-file">
    <input ref={input} className="post-file__input" aria-label="Choose a post file" type="file" accept={ACCEPT} disabled={disabled} tabIndex={-1} aria-hidden="true"
      onChange={event => { onChange(event.target.files?.[0] ?? null); event.target.value = ''; }} />
    {file
      ? <div className="post-file__card">
          <span className="post-file__name" title={file.name}>{file.name}</span>
          <span className="post-file__size">{size(file.size)}</span>
          <button type="button" className="post-file__remove" aria-label={`Remove ${file.name}`} disabled={disabled} onClick={() => onChange(null)}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>
          </button>
        </div>
      : <button type="button" className="post-file__drop" data-over={over || undefined} disabled={disabled}
          onClick={() => input.current?.click()}
          onDragOver={event => { event.preventDefault(); if (!disabled) setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={event => { event.preventDefault(); setOver(false); const dropped = event.dataTransfer.files?.[0]; if (dropped && !disabled) onChange(dropped); }}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.6 3.6 11h4.6v6.2h7.6V11h4.6z" /><rect x="6.4" y="19.1" width="11.2" height="2.5" /></svg>
          <span className="post-file__words">
            <span className="post-file__label">{label}</span>
            <span className="post-file__types">Image, video, audio, PDF or text, up to 25 MB</span>
          </span>
        </button>}
    {preview && file && !postFileProblem(file) && <FilePreview key={file.name + file.lastModified} file={file} />}
  </div>;
}
