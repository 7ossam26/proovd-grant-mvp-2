/**
 * Asking the founder, at the foot of a campaign's own page (2026-11-29): sent
 * to Proovd for an account, answered in the Founder's Review, and each answer
 * shown back here.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AskFounder } from './AskFounder.js';
import { SAMPLE_RUNNING, type Pitch } from './pitches.js';
import type { Invite } from './invite.js';
import { byPerformance } from '../founder/FounderHome.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const pitch: Pitch = {
  ...SAMPLE_RUNNING[0]!,
  id: 'assoc-1',
  founder: 'Ada',
  match: { decision: 'accept', founderDecision: 'accept', state: 'matched', link: null, posts: [] },
  requests: [{ id: 'req-0', kind: 'meeting', detail: null, message: 'A call next week?', status: 'replied', reply: 'Tuesday works.', createdAt: '2026-11-20T10:00:00.000Z', answeredAt: '2026-11-21T10:00:00.000Z' }],
} as Pitch;
const account = { token: 'me', sample: false, practice: false, account: { pitches: [] }, profile: { firstName: 'Wren', handle: '@wren' } } as unknown as Invite;

describe('asking the founder', () => {
  it('sends an account’s request to Proovd, and shows it waiting under the form', async () => {
    const sent = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      request: { id: 'req-1', kind: 'tone', detail: 'witty', message: 'Wit converts.', status: 'open', reply: null, createdAt: '2026-11-29T10:00:00.000Z', answeredAt: null },
    }), { status: 201, headers: { 'content-type': 'application/json' } }));
    render(<AskFounder invite={account} pitch={pitch} />);
    // What was asked before, with the founder's answer.
    fireEvent.click(screen.getByRole('button', { name: /You asked Ada for a meeting/ }));
    expect(screen.getByText('Tuesday works.')).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Change the brand tone' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to Ada' }));
    expect(screen.getByRole('alert').textContent).toBe('Say the tone you have in mind, in a word or two.');
    fireEvent.change(screen.getByRole('textbox', { name: 'The tone you have in mind' }), { target: { value: 'witty' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Your message to Ada' }), { target: { value: 'Wit converts.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send to Ada' }));
    const list = await screen.findByRole('list', { name: 'What you asked Ada' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    expect(within(list).getAllByRole('listitem')[0]!.textContent).toContain('You asked to change the brand tone to witty');
    expect(within(list).getAllByRole('listitem')[0]!.textContent).toContain('Waiting for Ada');
    const [url, init] = sent.mock.calls[0]!;
    expect(String(url)).toBe('/api/creator/matches/assoc-1/requests');
    expect(JSON.parse(String(init?.body))).toEqual({ kind: 'tone', message: 'Wit converts.', detail: 'witty' });
  });

  it('waits for the founder to accept before there is anyone to write to', () => {
    render(<AskFounder invite={account} pitch={{ ...pitch, match: { ...pitch.match!, founderDecision: null, state: 'waiting' } } as Pitch} />);
    expect(screen.getByText('You can write to Ada once they accept too.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send to Ada' })).toBeNull();
  });
});

describe('the Founder’s creators, best performing first', () => {
  it('orders by sales through their link, then sales, then clicks, keeping Admin’s order on a tie', () => {
    const match = (id: string, salesCents: number, orders: number, clicks: number) => ({ id, performance: { salesCents, orders, clicks } });
    expect(byPerformance([match('a', 0, 0, 3), match('b', 5000, 2, 1), match('c', 5000, 3, 0), match('d', 0, 0, 3), match('e', 0, 0, 9)]).map(each => each.id))
      .toEqual(['c', 'b', 'e', 'a', 'd']);
  });

  it('before anybody has sold, puts partners first, then the most accepted posts (2026-11-29)', () => {
    const none = { salesCents: 0, orders: 0, clicks: 0 };
    const posts: Record<string, number> = { sergey: 2, first: 0, phoebe: 0 };
    const list = [
      { associationId: 'phoebe', state: 'waiting' as const, performance: none },
      { associationId: 'first', state: 'matched' as const, performance: none },
      { associationId: 'sergey', state: 'matched' as const, performance: none },
    ];
    expect(byPerformance(list, id => posts[id] ?? 0).map(each => each.associationId)).toEqual(['sergey', 'first', 'phoebe']);
    // A sale still beats everything.
    const sold = [...list, { associationId: 'late', state: 'waiting' as const, performance: { salesCents: 900, orders: 1, clicks: 4 } }];
    expect(byPerformance(sold, id => posts[id] ?? 0)[0]?.associationId).toBe('late');
  });
});
