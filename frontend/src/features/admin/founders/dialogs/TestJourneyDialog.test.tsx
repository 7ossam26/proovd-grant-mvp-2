import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TestJourneyDialog } from './TestJourneyDialog.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('restarts only after confirmation and lets the admin open or copy the returned invitation', async () => {
  const user = userEvent.setup();
  const invitationUrl = 'http://localhost:3000/draft/new-test-invite';
  const affiliateUrl = 'http://localhost:3000/creator-invitation/new-affiliate-invite';
  const affiliates = [
    { prospectId: 'one', name: '@club', invitationUrl: affiliateUrl, shared: null },
    { prospectId: 'two', name: '@shared', invitationUrl: null, shared: 'account' },
  ];
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ invitationUrl, affiliates }) });
  vi.stubGlobal('fetch', fetch);
  const onRestart = vi.fn();
  render(<TestJourneyDialog prospectId="founder-1" campaignId="old-run" name="Braden" onClose={vi.fn()} onRestart={onRestart} />);
  expect(screen.getByRole('heading').textContent).toContain('Braden');
  expect(fetch).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Restart and get link' }));
  expect(fetch).toHaveBeenCalledWith('/api/admin/founders/founder-1/restart-test-journey',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ campaignId: 'old-run' }) }));
  expect(onRestart).toHaveBeenCalledOnce();
  expect(await screen.findByRole('link', { name: 'Open test invitation' })).toHaveAttribute('href', invitationUrl);
  await user.click(screen.getByRole('button', { name: 'Copy link' }));
  expect(await navigator.clipboard.readText()).toBe(invitationUrl);
  expect(screen.getByRole('link', { name: 'Open invitation for @club' })).toHaveAttribute('href', affiliateUrl);
  await user.click(screen.getByRole('button', { name: 'Copy link for @club' }));
  expect(await navigator.clipboard.readText()).toBe(affiliateUrl);
  expect(screen.getByText('Uses their existing login.')).toBeInTheDocument();
});
