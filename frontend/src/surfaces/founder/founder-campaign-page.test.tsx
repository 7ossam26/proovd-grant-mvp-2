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
 *  - Preorder on the page opens the checkout form as a preview (2026-11-20): the Founder's own questions, read
 *    through their session; the sample's made in the browser. Nothing is saved, and it says it is a preview.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { buildCheckoutForm } from '@proovd/shared';
import { fetchFounderCheckoutForm, fetchPageContent } from './api.js';
import { FounderCampaignPage } from './FounderCampaignPage.js';

vi.mock('./api.js', async original => ({ ...(await original<Record<string, unknown>>()), fetchPageContent: vi.fn(), fetchFounderCheckoutForm: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.mocked(fetchPageContent).mockReset();
  vi.mocked(fetchFounderCheckoutForm).mockReset();
  document.title = '';
});

const OWN = '2f68e1bb-8e63-4163-89ae-042d5df4d4c9';
// Framed with host=preview, which has the page say which plan's Preorder was pressed (`Main.dc.html`).
const OWN_PAGE = `/campaign-reference/Main.dc.html?campaign=${encodeURIComponent(`backer:${OWN}`)}&host=preview`;
const SAMPLE_PAGE = '/campaign-reference/Main.dc.html?campaign=reference&host=preview';
const open = (path: string) => {
  const router = createMemoryRouter([{ path: 'campaigns/:campaignId/page', element: <FounderCampaignPage /> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
};
const page = () => screen.findByTitle<HTMLIFrameElement>('Your campaign page, as a backer sees it');
/** The page saying something to the tab that holds it. */
const says = (frame: HTMLIFrameElement, type: string, more: Record<string, unknown> = {}) =>
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type, ...more }, origin: window.location.origin, source: frame.contentWindow })); });

describe('the campaign page as a backer sees it', () => {
  it('opens the Founder’s own page with no editor, feeds it their content and names the tab for it', async () => {
    const content = { name: 'Lumen' };
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content } as never);
    open(`/campaigns/${OWN}/page`);
    const frame = await page();
    // Under a name of its own: what the Founder changed in the editor in this browser is kept under the campaign's.
    expect(frame.getAttribute('src')).toBe(OWN_PAGE);
    // The iframe commits before the passive effect that names the tab.
    await waitFor(() => expect(document.title).toBe('Lumen'));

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
    expect(frame.getAttribute('src')).toBe(SAMPLE_PAGE);
    expect(screen.queryByText('Your campaign page opens once you’re approved.')).toBeNull();
    const sent = vi.spyOn(frame.contentWindow!, 'postMessage');
    says(frame, 'proovd:page:hello');
    expect(sent).not.toHaveBeenCalled();
  });

  it('shows the sample campaign its own sample page, asking Proovd for nothing', async () => {
    open('/campaigns/reference/page');
    expect((await page()).getAttribute('src')).toBe(SAMPLE_PAGE);
    expect(vi.mocked(fetchPageContent)).not.toHaveBeenCalled();
  });
});

// The owner, of their own approved campaign: "the preorder doesn't open the checkout form".
describe('Preorder on the Founder’s own page opens the checkout form, as a preview (2026-11-20)', () => {
  const TEAM = '7c1d2e3f-0a1b-4c2d-8e3f-4a5b6c7d8e9f';
  const content = {
    name: 'Lumen',
    logo: { src: `/api/founder/campaigns/${OWN}/uploads/logo/view`, alt: 'Lumen logo' },
    plans: [
      { id: '4a93215e-fd8c-48de-9971-8fcdf141dc19', title: 'Solo plan', priceCents: '3000' },
      { id: TEAM, title: 'Team plan', priceCents: '9000' },
    ],
  };
  const FORM = buildCheckoutForm({
    model: 'product',
    product: 'Lumen',
    company: 'Lumen Labs',
    founder: 'Dana',
    settings: { job: 'plan a release', alternatives: ['Linear', 'A spreadsheet'], segments: ['Engineer', 'Designer'] },
  });

  /** Anything sent anywhere but through the mocked reads would go through here. */
  const network = () => {
    const sent = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', sent);
    return sent;
  };

  it('opens it for the plan pressed, with the Founder’s own questions, in their page’s brand, and saves nothing', async () => {
    const user = userEvent.setup();
    const sent = network();
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content } as never);
    vi.mocked(fetchFounderCheckoutForm).mockResolvedValue({ form: FORM });
    const router = open(`/campaigns/${OWN}/page`);
    const frame = await page();
    // The page's own brand, on its root, as `brand-theme.js` sets it.
    const framed = frame.contentDocument!;
    const root = framed.documentElement ?? framed.appendChild(framed.createElement('html'));
    root.style.setProperty('--brand-solid', '#9147FF');
    root.style.setProperty('--brand-surface', '#FFFFFF');
    root.dataset['brandTheme'] = 'true';
    says(frame, 'clipzy:edit:pageReady');
    expect(screen.queryByRole('dialog')).toBeNull();

    says(frame, 'proovd:page:preorder', { planId: TEAM });
    const preview = await screen.findByRole('dialog', { name: 'Preview: pre-order Team plan' });
    expect(preview.style.getPropertyValue('--brand-solid')).toBe('#9147FF');
    expect(within(preview).getByAltText('Lumen logo')).toBeTruthy();
    expect(within(preview).getByRole('button', { name: 'Back to Lumen' })).toBeTruthy();
    // Their own form, read through their own session for their own campaign.
    expect(vi.mocked(fetchFounderCheckoutForm)).toHaveBeenCalledWith(OWN);
    expect(await within(preview).findByText('Preview · Step 1 of 3')).toBeTruthy();
    expect(within(preview).getByText('Help Dana out with building Lumen Labs the way you want it')).toBeTruthy();
    expect(within(preview).getByText('Team plan', { selector: 'strong' })).toBeTruthy();

    // The same steps a backer walks, with what Admin set for the questions.
    await user.type(within(preview).getByLabelText('Name'), 'Dana Rivera');
    await user.type(within(preview).getByLabelText('Email'), 'dana@example.com');
    await user.type(within(preview).getByLabelText('Billing postal code'), '10001');
    await user.click(within(preview).getByRole('checkbox', { name: /18 or older/ }));
    await user.click(within(preview).getByRole('button', { name: 'Continue' }));
    expect(within(preview).getByRole('group', { name: 'What do you mostly use today to plan a release?' })).toBeTruthy();
    await user.click(within(preview).getByRole('radio', { name: 'Linear' }));
    await user.click(within(preview).getByRole('radio', { name: 'Very disappointed — I need this' }));
    await user.type(within(preview).getByLabelText('In a sentence, what do you want Lumen to help you do?'), 'Ship on Fridays.');
    await user.click(within(preview).getByRole('radio', { name: 'Engineer' }));
    await user.click(within(preview).getByRole('button', { name: 'Continue' }));

    // Where a backer would pay: one plain line, no total, no card, nothing to authorize.
    expect(within(preview).getByText('This is a preview. Backers pay here once your campaign is live.')).toBeTruthy();
    expect(preview.querySelector('.co-card, .co-amounts')).toBeNull();
    expect(within(preview).queryByRole('button', { name: 'Authorize pre-order' })).toBeNull();
    // Nothing was sent anywhere: no total asked for, no pre-order placed.
    expect(sent).not.toHaveBeenCalled();
    expect(vi.mocked(fetchFounderCheckoutForm)).toHaveBeenCalledTimes(1);

    // Back to their page: the quiet way back at the top, and the last step's own button under its line. (The
    // browser's Back button does the same: opening the preview added an entry to its history.)
    expect(router.state.historyAction).toBe('PUSH');
    const ways = within(preview).getAllByRole('button', { name: 'Back to Lumen' });
    expect(ways).toHaveLength(2);
    await user.click(ways[1]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(frame.isConnected).toBe(true);
  });

  it('opens nothing for a plan that is not theirs, before the page has drawn, or for a window that is not the page', async () => {
    network();
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content } as never);
    vi.mocked(fetchFounderCheckoutForm).mockResolvedValue({ form: FORM });
    open(`/campaigns/${OWN}/page`);
    const frame = await page();
    says(frame, 'clipzy:edit:pageReady');
    says(frame, 'proovd:page:preorder', { planId: 'sample-founding' });
    says(frame, 'proovd:page:preorder', {});
    act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'proovd:page:preorder', planId: TEAM }, origin: window.location.origin, source: window })); });
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(vi.mocked(fetchFounderCheckoutForm)).not.toHaveBeenCalled();
  });

  it('says so when their form cannot be read, and reads it again when asked', async () => {
    const user = userEvent.setup();
    network();
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: true, content } as never);
    vi.mocked(fetchFounderCheckoutForm).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ form: FORM });
    open(`/campaigns/${OWN}/page`);
    const frame = await page();
    says(frame, 'clipzy:edit:pageReady');
    says(frame, 'proovd:page:preorder', { planId: TEAM });
    const preview = await screen.findByRole('dialog', { name: 'Preview: pre-order Team plan' });
    expect(await within(preview).findByRole('alert')).toHaveTextContent('The form couldn’t open.');
    await user.click(within(preview).getByRole('button', { name: 'Try again' }));
    expect(await within(preview).findByText('Preview · Step 1 of 3')).toBeTruthy();
  });

  it('in a demo of the sample page, makes the sample’s form in the browser and asks Proovd for nothing', async () => {
    const sent = network();
    open('/campaigns/reference/page');
    const frame = await page();
    says(frame, 'clipzy:edit:pageReady');
    // The sample's own plans say which was pressed (`Main.dc.html`, `sampleCreatorPreorder`).
    says(frame, 'proovd:page:preorder', { planId: 'sample-creator' });
    const preview = await screen.findByRole('dialog', { name: 'Preview: pre-order Creator plan' });
    expect(await within(preview).findByText('Preview · Step 1 of 3')).toBeTruthy();
    // The sample campaign's own names, its text logo as its page sets it, and the template's own colours.
    expect(within(preview).getByText('Help FrOzair out with building Clipzy the way you want it')).toBeTruthy();
    expect(preview.querySelector('.co-logo--text')).toHaveTextContent('clipzy.');
    expect(within(preview).getByRole('button', { name: 'Back to Clipzy' })).toBeTruthy();
    expect(preview.style.getPropertyValue('--brand-ink')).toBe('#121212');
    expect(sent).not.toHaveBeenCalled();
    expect(vi.mocked(fetchFounderCheckoutForm)).not.toHaveBeenCalled();
    expect(vi.mocked(fetchPageContent)).not.toHaveBeenCalled();
  });

  it('for a Founder with no page yet, a demo previews the sample’s form, never asking for theirs', async () => {
    const sent = network();
    vi.mocked(fetchPageContent).mockResolvedValue({ approved: false, content: null } as never);
    open(`/campaigns/${OWN}/page?demo`);
    const frame = await page();
    says(frame, 'clipzy:edit:pageReady');
    says(frame, 'proovd:page:preorder', { planId: 'sample-plus' });
    const preview = await screen.findByRole('dialog', { name: 'Preview: pre-order Backer plus' });
    expect(await within(preview).findByText('Help FrOzair out with building Clipzy the way you want it')).toBeTruthy();
    expect(vi.mocked(fetchFounderCheckoutForm)).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
  });
});
