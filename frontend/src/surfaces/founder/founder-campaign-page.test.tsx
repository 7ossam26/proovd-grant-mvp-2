/**
 * The Founder's campaign page as a backer sees it (2026-11-20): what the link
 * under the shop's name opens. The page Manage Shop shows, with no editor.
 *
 *  - A Founder's own page, fed their content, under a name no editor saves to,
 *    so it is the page as Proovd approved it.
 *  - Not approved yet: it says so, and opens nothing.
 *  - A read that fails is asked again by itself, and the sample's page never
 *    stands in for theirs.
 *  - From a demo: their own page, or the sample's while they have none.
 *  - The sample campaign's is the sample page, and asks Proovd for nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { fetchPageContent } from './api.js';
import { FounderCampaignPage } from './FounderCampaignPage.js';

vi.mock('./api.js', async original => ({ ...(await original<Record<string, unknown>>()), fetchPageContent: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.mocked(fetchPageContent).mockReset();
  document.title = '';
});

const OWN = '2f68e1bb-8e63-4163-89ae-042d5df4d4c9';
const OWN_PAGE = `/campaign-reference/Main.dc.html?campaign=${encodeURIComponent(`backer:${OWN}`)}`;
const open = (path: string) => {
  const router = createMemoryRouter([{ path: 'campaigns/:campaignId/page', element: <FounderCampaignPage /> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
};
const page = () => screen.findByTitle<HTMLIFrameElement>('Your campaign page, as a backer sees it');
/** The page saying something to the tab that holds it. */
const says = (frame: HTMLIFrameElement, type: string) =>
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type }, origin: window.location.origin, source: frame.contentWindow })); });

describe('the campaign page as a backer sees it', () => {
  it('opens the Founder’s own page with no editor, feeds it their content and names the tab for it', async () => {
    const content = { name: 'Lumen' };
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content } as never);
    open(`/campaigns/${OWN}/page`);
    const frame = await page();
    // Under a name of its own: what the Founder changed in the editor in this browser is kept under the campaign's.
    expect(frame.getAttribute('src')).toBe(OWN_PAGE);
    expect(document.title).toBe('Lumen');

    // The page asks for its content as soon as it is listening, and is given it.
    const sent = vi.spyOn(frame.contentWindow!, 'postMessage');
    says(frame, 'proovd:page:hello');
    expect(sent).toHaveBeenCalledWith({ type: 'proovd:page:content', content }, window.location.origin);

    // Covered until it says it has drawn.
    expect(screen.getByText('Opening your campaign page…')).toBeTruthy();
    says(frame, 'clipzy:edit:pageReady');
    expect(screen.queryByText('Opening your campaign page…')).toBeNull();
  });

  it('says a page not approved yet opens once it is, and opens nothing', async () => {
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: false, content: null } as never);
    open(`/campaigns/${OWN}/page`);
    expect(await screen.findByText('Your campaign page opens once you’re approved.')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('asks again by itself when the read fails, and never shows the sample’s page in its place', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(fetchPageContent).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ approved: true, content: { name: 'Lumen' } } as never);
    open(`/campaigns/${OWN}/page`);
    await act(() => vi.advanceTimersByTimeAsync(50));
    // Nothing is opened while it is not known: no frame, and no word of a failure yet.
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.queryByText('Your campaign page couldn’t open.')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect((await page()).getAttribute('src')).toBe(OWN_PAGE);
    expect(vi.mocked(fetchPageContent)).toHaveBeenCalledTimes(2);
  });

  it('says so when it still could not be read, in a demo too, and Reload asks again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(fetchPageContent).mockRejectedValue(new Error('offline'));
    open(`/campaigns/${OWN}/page?demo`);
    await act(() => vi.advanceTimersByTimeAsync(2500));
    expect(await screen.findByText('Your campaign page couldn’t open.')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
    expect(vi.mocked(fetchPageContent)).toHaveBeenCalledTimes(3);

    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content: { name: 'Lumen' } } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect((await page()).getAttribute('src')).toBe(OWN_PAGE);
  });

  it('opens, from a demo, their own page, or the sample’s while they have none', async () => {
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content: { name: 'Lumen' } } as never);
    open(`/campaigns/${OWN}/page?demo`);
    expect((await page()).getAttribute('src')).toBe(OWN_PAGE);
    cleanup();

    // No page of their own yet: the sample's, as the demo's Manage Shop shows, and nothing of theirs sent to it.
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: false, content: null } as never);
    open(`/campaigns/${OWN}/page?demo`);
    const frame = await page();
    expect(frame.getAttribute('src')).toBe('/campaign-reference/Main.dc.html?campaign=reference');
    expect(screen.queryByText('Your campaign page opens once you’re approved.')).toBeNull();
    const sent = vi.spyOn(frame.contentWindow!, 'postMessage');
    says(frame, 'proovd:page:hello');
    expect(sent).not.toHaveBeenCalled();
  });

  it('shows the sample campaign its own sample page, asking Proovd for nothing', async () => {
    open('/campaigns/reference/page');
    expect((await page()).getAttribute('src')).toBe('/campaign-reference/Main.dc.html?campaign=reference');
    expect(vi.mocked(fetchPageContent)).not.toHaveBeenCalled();
  });
});
