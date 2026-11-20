import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useCampaignAcceptance, useFounderPageContent } from './pageContent.js';

const campaignId = '15151515-1515-4515-8515-151515151515';
const answer = (body: unknown) => vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body } as Response);

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the Founder’s campaign page, behind Admin’s approval (2026-11-15)', () => {
  it('holds the page back while Proovd is still writing it', async () => {
    vi.stubGlobal('fetch', answer({ approved: false, content: null }));
    const { result } = renderHook(() => useFounderPageContent(campaignId));
    expect(result.current.approved).toBeUndefined();
    await waitFor(() => expect(result.current.approved).toBe(false));
    expect(result.current.content).toBeUndefined();
  });

  it('passes the page through once it is approved', async () => {
    const content = { campaignId, name: 'Clipline' };
    vi.stubGlobal('fetch', answer({ approved: true, content }));
    const { result } = renderHook(() => useFounderPageContent(campaignId));
    await waitFor(() => expect(result.current.approved).toBe(true));
    expect(result.current.content).toEqual(content);
  });

  it('says when it could not check, and asks again on retry', async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ approved: false, content: null }) } as Response);
    vi.stubGlobal('fetch', fetch);
    const { result } = renderHook(() => useFounderPageContent(campaignId));
    await waitFor(() => expect(result.current.failed).toBe(true));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.approved).toBe(false));
    expect(result.current.failed).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('asks again by itself where a page asks for that, before saying it could not check', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fetch = vi.fn()
        .mockRejectedValueOnce(new TypeError('offline'))
        .mockRejectedValueOnce(new TypeError('offline'))
        .mockResolvedValue({ ok: true, status: 200, json: async () => ({ approved: true, content: { campaignId, name: 'Clipline' } }) } as Response);
      vi.stubGlobal('fetch', fetch);
      const { result } = renderHook(() => useFounderPageContent(campaignId, { again: 2 }));
      await act(async () => { await vi.advanceTimersByTimeAsync(50); });
      // Not known yet, and not given up on.
      expect(result.current).toMatchObject({ approved: undefined, failed: false });
      await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
      await waitFor(() => expect(result.current.approved).toBe(true));
      expect(fetch).toHaveBeenCalledTimes(3);

      // No more than it was told to: the third miss in a row is said.
      const never = vi.fn().mockRejectedValue(new TypeError('offline'));
      vi.stubGlobal('fetch', never);
      const second = renderHook(() => useFounderPageContent(campaignId, { again: 2 }));
      await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
      await waitFor(() => expect(second.result.current.failed).toBe(true));
      expect(never).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the sample campaign without asking, since no record stands behind it', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const { result } = renderHook(() => useFounderPageContent('reference'));
    expect(result.current.approved).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

// 2026-11-16: the Founder waits on their page step for Admin to accept the
// campaign ("Approve campaign"), and is moved on when it happens.
describe('watching for the campaign to be accepted', () => {
  it('keeps looking until it is accepted, and says it arrived while watching', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fetch = vi.fn()
        .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ approved: true, accepted: false }) } as Response)
        .mockResolvedValue({ ok: true, status: 200, json: async () => ({ approved: true, accepted: true }) } as Response);
      vi.stubGlobal('fetch', fetch);
      const { result } = renderHook(() => useCampaignAcceptance(campaignId, true));
      await waitFor(() => expect(result.current.accepted).toBe(false));
      expect(fetch.mock.calls[0]![0]).toBe(`/api/founder/campaigns/${campaignId}/page-status`);

      await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
      await waitFor(() => expect(result.current).toEqual({ accepted: true, arrived: true }));

      // Once accepted it stops looking.
      const calls = fetch.mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(12000); });
      expect(fetch.mock.calls.length).toBe(calls);
    } finally {
      vi.useRealTimers();
    }
  });

  it('an acceptance already made on arrival is not one to move on from by itself', async () => {
    vi.stubGlobal('fetch', answer({ approved: true, accepted: true }));
    const { result } = renderHook(() => useCampaignAcceptance(campaignId, true));
    await waitFor(() => expect(result.current).toEqual({ accepted: true, arrived: false }));
  });

  it('does not look before the page is there', async () => {
    const fetch = answer({ approved: true, accepted: true });
    vi.stubGlobal('fetch', fetch);
    renderHook(() => useCampaignAcceptance(campaignId, false));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).not.toHaveBeenCalled();
  });
});
