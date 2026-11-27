import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FounderPictureSuggestion } from './founderPicture.js';

// jsdom draws no canvas: the square picture the browser would make is stood in for.
const SQUARED = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const squareImage = vi.fn(async (_file: Blob) => SQUARED);
vi.mock('../../../../lib/squareImage.js', () => ({ squareImage: (file: Blob) => squareImage(file) }));

const draftId = '61616161-6161-4616-8616-616161616161';
const path = `/api/admin/founders/${draftId}/avatar-suggestion`;

function reply(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const section = () => within(screen.getByRole('heading', { name: 'Profile picture for the Founder', level: 2 }).closest('section') as HTMLElement);
const photo = (name = 'maya.png', type = 'image/png') => new File([new Uint8Array([137, 80, 78, 71])], name, { type });

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('Profile picture for the Founder (2026-11-16)', () => {
  it('uploads a squared picture, shows it round, replaces it and removes it', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply({ avatarSuggestion: null }))
      .mockResolvedValueOnce(reply({ avatarSuggestion: SQUARED }))
      .mockResolvedValueOnce(reply({ avatarSuggestion: SQUARED }))
      .mockResolvedValueOnce(reply({ avatarSuggestion: null }));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<FounderPictureSuggestion draftId={draftId} founderName="Maya Okafor" />);

    expect(await section().findByText('None yet')).toBeInTheDocument();
    expect(fetch.mock.calls[0]![0]).toBe(path);
    expect(section().getByText(/Maya sees this on “Pick your profile picture” as the first choice after “Upload your own”/)).toBeInTheDocument();
    expect(section().getByText('MO')).toBeInTheDocument();
    expect(section().queryByRole('button', { name: 'Remove picture' })).toBeNull();

    const file = photo();
    fireEvent.change(section().getByLabelText('Picture file for the Founder'), { target: { files: [file] } });
    expect(await section().findByText('Saved. Maya sees it first after “Upload your own”.')).toBeInTheDocument();
    expect(squareImage).toHaveBeenCalledWith(file);
    expect(fetch.mock.calls[1]![0]).toBe(path);
    expect(fetch.mock.calls[1]![1].method).toBe('PUT');
    expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({ image: SQUARED });
    expect(section().getByRole('img', { name: 'The picture prepared for Maya' })).toHaveAttribute('src', SQUARED);
    expect(section().getByText('Ready for the Founder')).toBeInTheDocument();

    fireEvent.change(section().getByLabelText('Picture file for the Founder'), { target: { files: [photo('maya-2.jpg', 'image/jpeg')] } });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    expect(section().getByRole('button', { name: 'Replace picture' })).toBeEnabled();

    await user.click(section().getByRole('button', { name: 'Remove picture' }));
    expect(await section().findByText('Removed. Maya sees only their own upload and Proovd’s avatars.')).toBeInTheDocument();
    expect(fetch.mock.calls[3]![0]).toBe(path);
    expect(fetch.mock.calls[3]![1].method).toBe('DELETE');
    expect(section().queryByRole('img')).toBeNull();
    expect(section().getByRole('button', { name: 'Upload picture' })).toBeEnabled();
  });

  it('reads a pasted image address using the affiliate lookup and saves the cropped copy', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn()
      .mockResolvedValueOnce(reply({ avatarSuggestion: null }))
      .mockResolvedValueOnce(reply({ picture: 'data:image/png;base64,iVBORw==' }))
      .mockResolvedValueOnce(reply({ avatarSuggestion: SQUARED }));
    vi.stubGlobal('fetch', fetch);
    render(<FounderPictureSuggestion draftId={draftId} founderName="Maya Okafor" />);
    await section().findByText('None yet');
    const field = section().getByRole('textbox', { name: 'Paste a picture or image link' });
    const url = 'https://yt3.ggpht.com/profile';
    await user.click(field);
    await user.paste(url);
    await user.click(section().getByRole('button', { name: 'Use this picture' }));
    expect(await section().findByRole('img')).toHaveAttribute('src', SQUARED);
    expect(fetch.mock.calls[1]?.[0]).toBe('/api/admin/affiliate-channel/picture');
    expect(JSON.parse(fetch.mock.calls[1]?.[1].body)).toEqual({ url });
    expect(squareImage).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/png', size: 4 }));
    expect(JSON.parse(fetch.mock.calls[2]?.[1].body)).toEqual({ image: SQUARED });
    expect(field).toHaveValue('');
  });

  it('turns away a file that is not a photo, and says what the server refused', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply({ avatarSuggestion: null }))
      .mockResolvedValueOnce(
        reply({ error: 'reauthentication_required', title: 'Confirm it is you to continue', whatHappened: 'This action needs a recent sign-in.', next: 'Sign in again.' }, 403),
      );
    vi.stubGlobal('fetch', fetch);
    render(<FounderPictureSuggestion draftId={draftId} founderName="Maya Okafor" />);
    await section().findByText('None yet');

    fireEvent.change(section().getByLabelText('Picture file for the Founder'), { target: { files: [photo('notes.pdf', 'application/pdf')] } });
    expect(await section().findByText('Choose a JPG, PNG or WebP photo.')).toBeInTheDocument();
    expect(squareImage).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);

    squareImage.mockRejectedValueOnce(new Error('unreadable'));
    fireEvent.change(section().getByLabelText('Picture file for the Founder'), { target: { files: [photo()] } });
    expect(await section().findByText('That file could not be opened as a photo. Try a JPG, PNG or WebP.')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);

    fireEvent.change(section().getByLabelText('Picture file for the Founder'), { target: { files: [photo()] } });
    expect(await section().findByText(/needs a recent sign-in/)).toBeInTheDocument();
    expect(section().getByText('None yet')).toBeInTheDocument();
  });

  it('shows a picture already prepared, and nothing without an invitation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply({ avatarSuggestion: SQUARED })));
    const { unmount } = render(<FounderPictureSuggestion draftId={draftId} founderName="Maya Okafor" />);
    expect(await section().findByRole('img', { name: 'The picture prepared for Maya' })).toHaveAttribute('src', SQUARED);
    expect(section().getByRole('button', { name: 'Replace picture' })).toBeEnabled();
    unmount();

    render(<FounderPictureSuggestion draftId={null} founderName="Maya Okafor" />);
    expect(screen.queryByRole('heading', { name: 'Profile picture for the Founder' })).toBeNull();
  });
});
