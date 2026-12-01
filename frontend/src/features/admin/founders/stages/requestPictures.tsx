/**
 * Pictures for a change request's email (2026-12-01).
 *
 * The owner: "the request change button should send an email the email should include the change the admin requested
 * alsoo the admin can paste or upload pics to attach to that email and send when he clicks the request change button".
 *
 * Pasted (Ctrl+V anywhere in the dialog: the panel's own paste listener, `pastedPictures.tsx`, hands a pasted picture
 * to the one picture field in an open dialog, which is this one), dropped, or chosen. Each is shown as it will be
 * sent, and can be taken out again. A large one is made smaller here first (at most 2000 px on its long side), so a
 * full-screen screenshot goes as a few hundred KB rather than many MB. The server checks them again
 * (`backend/src/campaign/change-request-pictures.ts`), within the same limits.
 */

import { useEffect, useRef, useState } from 'react';

/** As it is sent: base64 `data`, with its name and type. */
export interface RequestPicture {
  filename: string;
  contentType: string;
  data: string;
}

interface Shown extends RequestPicture {
  id: string;
  preview: string;
  bytes: number;
}

export const MAX_REQUEST_PICTURES = 6;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 15 * 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
/** Longer than this on either side, or bigger than `SHRINK_OVER`, and it is made smaller before it is sent. */
const LONG_SIDE = 2000;
const SHRINK_OVER = 3 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

const base64Of = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(new Error('That picture could not be read.'));
    reader.readAsDataURL(blob);
  });

/** The picture as it will go: checked, made smaller where it is large, and read. Throws what is wrong with it. */
async function prepare(file: File): Promise<Shown> {
  const type = file.type.toLowerCase();
  if (!TYPES.includes(type)) throw new Error('Attach PNG, JPEG, GIF or WebP pictures.');
  let blob: Blob = file;
  let sentType = type;
  // A GIF keeps its frames; a browser without the means to redraw one (a test's) sends it as it is.
  if (type !== 'image/gif' && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) throw new Error('That picture could not be opened.');
    const long = Math.max(bitmap.width, bitmap.height);
    if (long > LONG_SIDE || file.size > SHRINK_OVER) {
      const scale = Math.min(1, LONG_SIDE / long);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (context) {
        // A JPEG has no see-through parts: what was see-through goes white, as on a page.
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const smaller = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
        if (smaller) {
          blob = smaller;
          sentType = 'image/jpeg';
        }
      }
    }
    bitmap.close?.();
  }
  if (blob.size > MAX_BYTES) throw new Error('Each picture must be 5 MB or smaller.');
  const stem = file.name.replace(/\.[A-Za-z0-9]{1,5}$/, '').trim() || 'picture';
  return {
    id: crypto.randomUUID(),
    filename: `${stem}.${EXT[sentType] ?? 'png'}`,
    contentType: sentType,
    data: await base64Of(blob),
    bytes: blob.size,
    preview: URL.createObjectURL(blob),
  };
}

export function RequestPictures({
  founderName,
  disabled,
  onChange,
}: {
  founderName: string;
  disabled?: boolean;
  /** What would be sent now, and whether any is still being made ready. */
  onChange: (pictures: RequestPicture[], preparing: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<Shown[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const report = useRef(onChange);
  report.current = onChange;

  useEffect(() => {
    report.current(shown.map(({ filename, contentType, data }) => ({ filename, contentType, data })), preparing > 0);
  }, [shown, preparing]);

  // The previews are let go with the dialog.
  const previews = useRef<string[]>([]);
  previews.current = shown.map((item) => item.preview);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  async function add(files: readonly File[]) {
    if (disabled || files.length === 0) return;
    setNote(null);
    const room = MAX_REQUEST_PICTURES - shown.length;
    if (room <= 0) {
      setNote(`Attach at most ${MAX_REQUEST_PICTURES} pictures.`);
      return;
    }
    const taking = files.slice(0, room);
    if (files.length > room) setNote(`Only ${MAX_REQUEST_PICTURES} pictures can go with one request; the rest were left out.`);
    setPreparing((count) => count + taking.length);
    for (const file of taking) {
      try {
        const picture = await prepare(file);
        setShown((current) => {
          const total = current.reduce((sum, item) => sum + item.bytes, 0) + picture.bytes;
          if (total > MAX_TOTAL_BYTES) {
            URL.revokeObjectURL(picture.preview);
            setNote('The pictures together must be 15 MB or smaller.');
            return current;
          }
          return [...current, picture];
        });
      } catch (error) {
        setNote(error instanceof Error ? error.message : 'That picture could not be attached.');
      } finally {
        setPreparing((count) => count - 1);
      }
    }
  }

  function remove(id: string) {
    setShown((current) => {
      const gone = current.find((item) => item.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((item) => item.id !== id);
    });
  }

  return (
    <div
      className={`request-pictures${over ? ' is-over' : ''}`}
      onDragOver={(event) => {
        if (disabled || !Array.from(event.dataTransfer.types).includes('Files')) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        if (disabled) return;
        event.preventDefault();
        void add(Array.from(event.dataTransfer.files));
      }}
    >
      <span className="request-pictures__label">Pictures for the email <small>Optional</small></span>
      <p className="request-pictures__hint">
        Paste a screenshot (Ctrl+V), drop pictures here, or choose them: up to {MAX_REQUEST_PICTURES} PNG, JPEG, GIF or
        WebP. They are attached to the email {founderName} gets with this request.
      </p>
      {shown.length > 0 ? (
        <ul className="request-pictures__list" aria-label="Pictures to attach">
          {shown.map((item) => (
            <li key={item.id}>
              <img src={item.preview} alt={item.filename} />
              <button type="button" disabled={disabled} aria-label={`Remove ${item.filename}`} onClick={() => remove(item.id)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={input}
        type="file"
        accept={TYPES.join(',')}
        multiple
        hidden
        disabled={disabled}
        aria-label="Pictures to attach to the email"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void add(files);
        }}
      />
      <div className="request-pictures__row">
        <button type="button" disabled={disabled || shown.length >= MAX_REQUEST_PICTURES} onClick={() => input.current?.click()}>
          {preparing > 0 ? 'Preparing…' : shown.length ? 'Add more pictures' : 'Choose pictures'}
        </button>
        {note ? <small role="status">{note}</small> : null}
      </div>
    </div>
  );
}
