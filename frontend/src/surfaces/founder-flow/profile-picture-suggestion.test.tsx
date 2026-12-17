/**
 * The picture Admin uploaded for a Founder (2026-11-17): offered first after
 * the Founder's own upload, and saved as their `avatar` when chosen.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ProfilePictureStep } from './ProfilePictureStep.js';

const CAMPAIGN = '7183f882-d9d7-4808-b4c5-77cc7321d6a5';
const SUGGESTION = 'data:image/webp;base64,UklGRkAAAABXRUJQVlA4';

let avatar: string | null = null;
let suggestion: string | null = SUGGESTION;
let saved: Array<Record<string, unknown>> = [];

beforeEach(() => {
  avatar = null;
  suggestion = SUGGESTION;
  saved = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const answer = (status: number, body: unknown) =>
      ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
    const details = () => ({ details: { name: 'Maya', username: null, phone: null, dateOfBirth: null, avatar, avatarSuggestion: suggestion, affiliateMatches: null, affiliateType: null, affiliateTypes: null } });
    if (url.endsWith('/details') && method === 'GET') return answer(200, details());
    if (url.endsWith('/details') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      saved.push(body);
      if (typeof body['avatar'] === 'string') avatar = body['avatar'];
      return answer(200, details());
    }
    return answer(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderStep() {
  const router = createMemoryRouter(
    [
      { path: '/campaigns/:campaignId/setup/profile-picture', element: <ProfilePictureStep /> },
      { path: '/campaigns/:campaignId/setup/review', element: <p>Your details</p> },
    ],
    { initialEntries: [`/campaigns/${CAMPAIGN}/setup/profile-picture`] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const choices = () => within(screen.getByRole('radiogroup', { name: 'Profile pictures' })).getAllByRole('radio').map(r => r.getAttribute('aria-label'));

describe("the profile picture step offers Admin's picture", () => {
  it('second, right after the Founder\'s own upload, and saves it as the avatar', async () => {
    const user = userEvent.setup();
    const router = renderStep();
    await screen.findByRole('radio', { name: 'The picture Proovd chose for you' });
    // Then the avatars, a guy and a woman in turn: Avatar 2 is the first guy.
    expect(choices().slice(0, 3)).toEqual(['Upload your own photo', 'The picture Proovd chose for you', 'Avatar 2']);
    expect(choices()).toHaveLength(14);
    // Guy, woman, guy, woman… (02 03 04 05 06 are the guys); the women left over close the row.
    expect(choices().slice(2)).toEqual([2, 1, 3, 7, 4, 8, 5, 9, 6, 10, 11, 12].map(n => `Avatar ${n}`));

    await user.click(screen.getByRole('radio', { name: 'The picture Proovd chose for you' }));
    await user.click(screen.getByRole('button', { name: 'Confirm profile picture' }));
    await screen.findByText('Your details');
    expect(saved).toEqual([{ avatar: SUGGESTION }]);
    expect(router.state.location.pathname).toBe(`/campaigns/${CAMPAIGN}/setup/review`);
  });

  it('opens on it when it is already the avatar, and keeps the avatars numbered as before', async () => {
    avatar = SUGGESTION;
    renderStep();
    expect(await screen.findByRole('radio', { name: 'The picture Proovd chose for you' })).toHaveAttribute('aria-checked', 'true');
    cleanup();

    avatar = 'preset:03';
    renderStep();
    expect(await screen.findByRole('radio', { name: 'Avatar 3' })).toHaveAttribute('aria-checked', 'true');
  });

  it('is not there when Admin has not uploaded one', async () => {
    suggestion = null;
    renderStep();
    await screen.findByRole('radio', { name: 'Avatar 1' });
    expect(choices()).toHaveLength(13);
    expect(screen.queryByRole('radio', { name: 'The picture Proovd chose for you' })).toBeNull();
  });
});
