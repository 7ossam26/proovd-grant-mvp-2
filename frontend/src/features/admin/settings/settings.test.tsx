import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as api from '../api.js';
import { ApifyCard } from './SettingsPanel.js';

afterEach(() => vi.restoreAllMocks());

const server: api.ApifyStatus = { source: 'server', last4: 'QRST', account: 'server-account', savedAt: null, savedBy: null, serverToken: true, unreadable: false };
const saved: api.ApifyStatus = { source: 'admin', last4: 'WXYZ', account: 'proovd-team', savedAt: '2026-11-30T10:00:00Z', savedBy: 'Ada', serverToken: true, unreadable: false };

// The owner (2026-11-30): an Apify "link changer" in Admin, for the token.
describe('Admin’s Apify token', () => {
  it('says which token is in use, saves a new one once Apify knows it, and goes back to the server’s', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchApifyStatus').mockResolvedValue({ apify: server });
    const save = vi.spyOn(api, 'saveApifyToken').mockResolvedValue({ apify: saved });
    const clear = vi.spyOn(api, 'clearApifyToken').mockResolvedValue({ apify: server });
    render(<ApifyCard />);

    expect(await screen.findByText('The server’s own token, ending QRST')).toBeInTheDocument();
    expect(screen.getByText('server-account')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use the server’s token' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Check and save' }));
    expect(screen.getByRole('status')).toHaveTextContent('Paste the new token first.');
    expect(save).not.toHaveBeenCalled();

    const field = screen.getByLabelText('New token');
    expect(field).toHaveAttribute('type', 'password');
    await user.type(field, 'apify_api_GOODtoken0123456789abcdWXYZ');
    await user.click(screen.getByRole('button', { name: 'Check and save' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('apify_api_GOODtoken0123456789abcdWXYZ'));
    expect(await screen.findByText('The token saved here, ending WXYZ')).toBeInTheDocument();
    expect(screen.getByText('30 Nov 2026, by Ada')).toBeInTheDocument();
    // The field is emptied: the token is never shown again.
    expect(field).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Use the server’s token' }));
    await waitFor(() => expect(clear).toHaveBeenCalled());
    expect(await screen.findByText('The server’s own token, ending QRST')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Back on the server’s own token.');
  });

  it('says what Apify answered when it refuses a token, and keeps the one in use', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchApifyStatus').mockResolvedValue({ apify: server });
    vi.spyOn(api, 'saveApifyToken').mockRejectedValue(new api.AdminRequestError({
      title: 'The token wasn’t saved', whatHappened: 'Apify didn’t accept that token.', next: 'Nothing has changed.', status: 422,
    } as never));
    render(<ApifyCard />);
    await user.type(await screen.findByLabelText('New token'), 'apify_api_unknown0123456789abcdefgh');
    await user.click(screen.getByRole('button', { name: 'Check and save' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Apify didn’t accept that token. Nothing has changed.');
    expect(screen.getByText('The server’s own token, ending QRST')).toBeInTheDocument();
  });
});
