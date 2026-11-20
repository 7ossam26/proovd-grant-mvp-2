import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { POINT_AT_ONE, PasteNote, takes, usePastedPictures } from './pastedPictures.js';
import { FounderPictureSuggestion } from './founders/stages/founderPicture.js';

// jsdom draws no canvas: the square picture the browser would make is stood in for.
const SQUARED = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
vi.mock('../../lib/squareImage.js', () => ({ squareImage: async () => SQUARED }));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

const picture = (name = 'image.png', type = 'image/png') => new File([new Uint8Array([137, 80, 78, 71])], name, { type });

/** A paste as the browser raises it: what is on the clipboard, at whatever has the keyboard. */
function paste(at: Element, { files = [], text = '' }: { files?: File[]; text?: string } = {}): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files, items: [], getData: (type: string) => (type === 'text/plain' ? text : '') } });
  fireEvent(at, event);
  return event;
}

/** The panel's frame, as far as pasting goes: the listener, and what it has to say. */
function Panel({ children }: { children: ReactNode }) {
  const note = usePastedPictures();
  return <main>{children}<PasteNote message={note} /></main>;
}

/** A picture field as the panel dresses them, noting what it is handed. */
function Field({ label, took, accept = 'image/png,image/jpeg,image/webp', ...rest }: { label: string; took: (names: string[]) => void; accept?: string; disabled?: boolean; multiple?: boolean }) {
  return <section aria-label={`${label} section`}>
    <p>{label} goes here.</p>
    <label className="file-button">
      <span>{label}</span>
      <input type="file" accept={accept} aria-label={label} {...rest} onChange={(event) => { took(Array.from(event.target.files ?? [], (file) => file.name)); event.target.value = ''; }} />
    </label>
  </section>;
}

describe('pasting a picture into the Admin panel (2026-11-19)', () => {
  it('puts a pasted picture into the only picture field, as choosing it would, and shows where it went', () => {
    const took = vi.fn();
    render(<Panel><Field label="Profile picture" took={took} /></Panel>);

    const event = paste(document.body, { files: [picture()] });
    expect(took).toHaveBeenCalledWith(['image.png']);
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByLabelText('Profile picture').closest('label')).toHaveAttribute('data-pasted-here');
    expect(screen.queryByRole('status')).toBeNull();

    // Nothing with a picture in it is not this listener's: the paste goes on as it was.
    const words = paste(document.body, { text: 'just words' });
    expect(words.defaultPrevented).toBe(false);
    expect(took).toHaveBeenCalledTimes(1);
  });

  it('asks which field when there are several, and takes the one pointed at', () => {
    const logo = vi.fn();
    const face = vi.fn();
    render(<Panel><Field label="Logo" took={logo} /><Field label="Profile picture" took={face} /></Panel>);

    // Nothing pointed at: nothing is guessed, and the panel says what to do.
    const lost = paste(document.body, { files: [picture()] });
    expect(lost.defaultPrevented).toBe(true);
    expect(logo).not.toHaveBeenCalled();
    expect(face).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(POINT_AT_ONE);

    // Pointing anywhere in a field's part of the page is pointing at the field.
    fireEvent.pointerMove(screen.getByText('Profile picture goes here.'));
    paste(document.body, { files: [picture()] });
    expect(face).toHaveBeenCalledWith(['image.png']);
    expect(logo).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();

    // The keyboard on a field says more than the pointer does.
    screen.getByLabelText('Logo').focus();
    paste(screen.getByLabelText('Logo'), { files: [picture('logo.png')] });
    expect(logo).toHaveBeenCalledWith(['logo.png']);
    expect(face).toHaveBeenCalledTimes(1);
  });

  it('leaves a paste of words to the text box it is for, and takes a picture from one', () => {
    const took = vi.fn();
    render(<Panel><label>Name<input type="text" /></label><Field label="Profile picture" took={took} /></Panel>);
    const name = screen.getByLabelText('Name');
    name.focus();

    // A spreadsheet's cells come with a picture of themselves: the words are what was meant.
    const cells = paste(name, { files: [picture()], text: 'Maya Okafor' });
    expect(cells.defaultPrevented).toBe(false);
    expect(took).not.toHaveBeenCalled();

    // A picture alone has nowhere to go in a text box.
    paste(name, { files: [picture()] });
    expect(took).toHaveBeenCalledWith(['image.png']);
  });

  it('never puts a picture in a field that is off, or that takes something else', () => {
    const off = vi.fn();
    const recording = vi.fn();
    const face = vi.fn();
    const { rerender } = render(<Panel>
      <Field label="Saving" took={off} disabled />
      <Field label="Recording" took={recording} accept="audio/mpeg,audio/wav" />
    </Panel>);
    // No field for it at all: the paste is left as it was.
    expect(paste(document.body, { files: [picture()] }).defaultPrevented).toBe(false);

    rerender(<Panel>
      <Field label="Saving" took={off} disabled />
      <Field label="Recording" took={recording} accept="audio/mpeg,audio/wav" />
      <Field label="Profile picture" took={face} />
    </Panel>);
    paste(document.body, { files: [picture()] });
    expect(face).toHaveBeenCalledWith(['image.png']);
    expect(off).not.toHaveBeenCalled();
    expect(recording).not.toHaveBeenCalled();
  });

  it('counts only an open dialog’s fields, and gives a field for several all of them', () => {
    const behind = vi.fn();
    const shots = vi.fn();
    render(<Panel>
      <Field label="Profile picture" took={behind} />
      <section role="dialog" aria-modal="true" aria-label="Product shots"><Field label="Shots" took={shots} multiple /></section>
    </Panel>);

    paste(document.body, { files: [picture('one.png'), picture('two.jpg', 'image/jpeg'), new File(['x'], 'notes.txt', { type: 'text/plain' })] });
    expect(shots).toHaveBeenCalledWith(['one.png', 'two.jpg']);
    expect(behind).not.toHaveBeenCalled();
  });

  it('reads a field’s own list of what it takes', () => {
    const field = (accept: string) => Object.assign(document.createElement('input'), { type: 'file', accept });
    expect(takes(field('image/png,image/jpeg'), picture())).toBe(true);
    expect(takes(field('image/*,video/mp4'), picture('shot.gif', 'image/gif'))).toBe(true);
    expect(takes(field('.png'), picture())).toBe(true);
    expect(takes(field('image/jpeg'), picture())).toBe(false);
    expect(takes(field('.txt,.srt,text/plain'), picture())).toBe(false);
    // A field that names nothing is not taken for a picture field.
    expect(takes(field(''), picture())).toBe(false);
  });

  it('runs the field’s own saving: the Founder’s picture is squared and sent', async () => {
    const draftId = '61616161-6161-4616-8616-616161616161';
    const reply = (body: unknown): Response => ({ ok: true, status: 200, json: async () => body }) as Response;
    const fetch = vi.fn().mockResolvedValueOnce(reply({ avatarSuggestion: null })).mockResolvedValueOnce(reply({ avatarSuggestion: SQUARED }));
    vi.stubGlobal('fetch', fetch);
    render(<Panel><FounderPictureSuggestion draftId={draftId} founderName="Maya Okafor" /></Panel>);
    expect(await screen.findByText('None yet')).toBeInTheDocument();

    paste(document.body, { files: [picture()] });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls[1]![1].method).toBe('PUT');
    expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({ image: SQUARED });
    expect(await screen.findByText('Saved. Maya sees it first after “Upload your own”.')).toBeInTheDocument();
  });
});
