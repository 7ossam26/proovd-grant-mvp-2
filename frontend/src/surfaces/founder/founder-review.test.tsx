/**
 * Creator Management's Review and History on a real campaign (2026-11-29, the
 * owner: "make these actually work"): what the affiliate asked, answered from
 * here, and what has happened between them, read from Proovd's records.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CreatorRequestView } from './api.js';
import { CreatorHistory } from './FounderHomeHistory.js';
import { ReviewRequests } from './FounderHomeReview.js';
import { FOUNDER_KIT, HomeKitProvider, type HomeKit } from './home-kit.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const asked: CreatorRequestView = {
  id: 'req-1', kind: 'tone', detail: 'witty', message: 'Every time I sneak in a little wit they convert more.',
  status: 'open', reply: null, createdAt: '2026-11-20T10:00:00.000Z', answeredAt: null,
};

function withTalk(talk: NonNullable<HomeKit['talk']>, children: React.ReactNode) {
  return render(<HomeKitProvider value={{ ...FOUNDER_KIT, talk }}>{children}</HomeKitProvider>);
}

describe('Review on a real campaign', () => {
  it('shows what the affiliate asked, and answers it with a reply', async () => {
    const answer = vi.fn(async (_creator: string, id: string, how: 'accept' | 'decline' | 'reply', reply?: string): Promise<CreatorRequestView> =>
      ({ ...asked, id, status: how === 'reply' ? 'replied' : how === 'accept' ? 'accepted' : 'declined', reply: reply ?? null, answeredAt: '2026-11-21T09:00:00.000Z' }));
    withTalk({ requests: { charles: [asked] }, history: {}, answer }, <ReviewRequests name="@maya" creatorId="charles" />);
    const card = screen.getByRole('region', { name: '@maya wants to change the brand tone to witty' });
    expect(within(card).getByText(asked.message)).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Reply' }));
    fireEvent.change(within(card).getByRole('textbox', { name: 'Your reply to @maya' }), { target: { value: 'Lean into it.' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(within(card).getByText(/You replied:/)).toBeTruthy());
    expect(answer).toHaveBeenCalledWith('charles', 'req-1', 'reply', 'Lean into it.');
    expect(within(card).getByText('Replied')).toBeTruthy();
    // Answered once: nothing left to press.
    expect(within(card).queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('says so when they have asked nothing, and keeps the design’s two on the sample', () => {
    withTalk({ requests: {}, history: {}, answer: vi.fn() }, <ReviewRequests name="@maya" creatorId="charles" />);
    expect(screen.getByText(/@maya hasn’t asked you anything yet/)).toBeTruthy();
    cleanup();
    render(<ReviewRequests name="Charles" />);
    expect(screen.getAllByRole('region').map(card => card.getAttribute('aria-label'))).toEqual([
      'Charles wants to change the brand tone to witty',
      'The Proovd team and Charles would like to request a meeting with you',
    ]);
  });
});

describe('History on a real campaign', () => {
  it('tells what Proovd has on record, oldest first', () => {
    withTalk({
      requests: {},
      history: {
        charles: [
          { id: 'match:a', at: '2026-11-12T10:00:00.000Z', type: 'match', detail: null },
          { id: 'post:p', at: '2026-11-13T10:00:00.000Z', type: 'post', detail: null },
          { id: 'sale:s', at: '2026-11-14T10:00:00.000Z', type: 'sale', detail: null },
          { id: 'bonus:b', at: '2026-11-15T10:00:00.000Z', type: 'bonus', detail: '5' },
          { id: 'request:r', at: '2026-11-16T10:00:00.000Z', type: 'request', detail: 'meeting' },
        ],
      },
      answer: vi.fn(),
    }, <CreatorHistory name="@maya" creatorId="charles" onShowPosts={() => undefined} />);
    expect(Array.from(document.querySelectorAll('.home-history__text'), node => node.textContent)).toEqual([
      'You and @maya accepted each others pitches',
      '@maya posted the first post of this campaign, you can check it out here',
      'You just made your first sale through @maya, more to come!',
      'You gifted @maya an extra 5% on every sale they bring in',
      '@maya asked for a meeting with you',
    ]);
  });

  it('says nothing has happened yet, rather than the design’s three', () => {
    withTalk({ requests: {}, history: {}, answer: vi.fn() }, <CreatorHistory name="@maya" creatorId="charles" onShowPosts={() => undefined} />);
    expect(screen.getByText(/Nothing has happened with @maya yet/)).toBeTruthy();
  });
});
