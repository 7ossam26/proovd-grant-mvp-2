/**
 * The campaign page a backer sees (2026-11-20): a live campaign's address is
 * the designed page, the one the Founder sees in Manage Shop and Admin
 * approves, with that campaign's own saved content.
 *
 * Rendered through the real route table, so what is proved is what
 * `/campaign/:campaignId` ships:
 *
 *  - the page is framed with no site shell, under a browser-storage name no
 *    editor writes to, and fed the public content;
 *  - it stays covered until the page says the campaign's content is on it;
 *  - the page's Preorder buttons open the real checkout, for the plan pressed, as a page of its own in the
 *    campaign page's brand, and the browser's Back button returns from it;
 *  - "You came through [handle]", the lost-link form and the noindex switch
 *    are still there;
 *  - an ended campaign keeps the older page, and an unknown address the
 *    not-found page, both inside the public shell.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { buildCheckoutForm, type CampaignPageContent } from '@proovd/shared';
import { appRoutes } from '../../../routes.js';
import { publicPageScope, publicPageSrc } from './DesignedCampaignPage.js';
import type { LiveCampaignResponse } from './api.js';

const ID = '2f68e1bb-8e63-4163-89ae-042d5df4d4c9';
const FIRST = '4a93215e-fd8c-48de-9971-8fcdf141dc19';
const SECOND = '7c1d2e3f-0a1b-4c2d-8e3f-4a5b6c7d8e9f';

type Reward = LiveCampaignResponse['campaign']['rewards'][number];

const reward = (overrides: Partial<Reward> = {}): Reward => ({
  id: FIRST,
  sku: 'SOLO',
  title: 'Solo plan',
  priceCents: '3000',
  contents: ['One seat'],
  delivery: 'March 2027',
  fulfillment: 'Access opens at launch.',
  badge: null,
  limitedQuantity: null,
  remaining: null,
  ...overrides,
});

function campaign(overrides: Partial<LiveCampaignResponse> = {}, rewards: Reward[] = [reward()]): LiveCampaignResponse {
  return {
    campaign: {
      campaignId: ID,
      model: 'idea',
      title: 'Budget Buddy',
      tagline: 'A planner for small teams.',
      founder: { legalName: 'Palmi Founder', entity: 'sole proprietor', country: 'United States', profile: '' },
      opensAt: '2026-11-19T17:50:39.144Z',
      closesAt: '2026-12-03T17:50:39.144Z',
      rewards,
      featuredRewardSku: rewards[0]?.sku ?? null,
      orderThreshold: 40,
      statementDescriptor: 'PROOVD BUDGET BUDDY',
      story: 'We built it for our own team first.',
      faq: [{ question: 'When does it launch?', answer: 'In March 2027.' }],
      refundSummary: ['You can cancel free at any time before the close date.'],
      founderRefundPolicy: null,
      commentsEnabled: false,
      heroHeadline: null,
      heroHeadlineAccent: null,
      founderPullQuote: null,
      platformLine: null,
      demoContextLabel: null,
      benefitsHeading: null,
      rewardsHeading: null,
      updatesHeading: null,
      faqHeading: null,
      demoMoments: [],
      benefitCards: [],
      preorderCounts: { uniqueActiveBackers: 0, activeCount: 0 },
    },
    ended: null,
    indexable: true,
    attribution: null,
    updates: [],
    ...overrides,
  };
}

const CONTENT = {
  campaignId: ID,
  name: 'Budget Buddy',
  plans: [
    { id: FIRST, title: 'Solo plan' },
    { id: SECOND, title: 'Team plan' },
  ],
} as unknown as CampaignPageContent;

/** The checkout form, as the campaign's own address answers it (the checkout reads it as it opens). */
const FORM = buildCheckoutForm({ model: 'product', product: 'Budget Buddy', company: 'Budget Buddy', founder: 'Dana', settings: null });

const json = (status: number, body: unknown): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

/** The two public reads, each answered with a body, a status, or a failure to answer at all. */
function serve(answers: { campaign: LiveCampaignResponse | number; content?: CampaignPageContent | number | 'offline' }) {
  const asked: string[] = [];
  const fetch = vi.fn(async (input: unknown) => {
    const url = String(input);
    asked.push(url);
    if (url === `/api/campaign/${ID}/page-content`) {
      const content = answers.content ?? CONTENT;
      if (content === 'offline') throw new TypeError('offline');
      return typeof content === 'number' ? json(content, { error: 'not_found' }) : json(200, { content });
    }
    if (url === `/api/campaign/${ID}`) {
      return typeof answers.campaign === 'number'
        ? json(answers.campaign, { error: 'not_found' })
        : json(200, answers.campaign);
    }
    if (url === `/api/campaign/${ID}/checkout/form`) return json(200, { form: FORM });
    return json(404, { error: 'not_found' });
  });
  vi.stubGlobal('fetch', fetch);
  return { asked, answers };
}

function open() {
  const router = createMemoryRouter(appRoutes, { initialEntries: [`/campaign/${ID}`] });
  return { ...render(<RouterProvider router={router} />), router };
}

const page = () => screen.findByTitle<HTMLIFrameElement>('Budget Buddy campaign page');
/** The page saying something to the tab that holds it. */
const says = (frame: HTMLIFrameElement, data: Record<string, unknown>, source: unknown = frame.contentWindow) =>
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin: window.location.origin, source: source as Window }));
  });
const COVER = 'Opening this campaign page…';

afterEach(() => {
  vi.unstubAllGlobals();
  document.title = '';
});

describe('a live campaign’s address is the designed page', () => {
  it('frames the page with no site shell, under a storage name no editor writes to, and feeds it the saved content', async () => {
    const { asked } = serve({ campaign: campaign() });
    const { container } = open();

    // The quiet cover from the first moment, never the public site's header or its loading panel.
    expect(screen.getByText(COVER)).toBeTruthy();
    expect(container.querySelector('.site-header')).toBeNull();
    expect(screen.queryByText('Loading this page')).toBeNull();

    const frame = await page();
    // `proovd-scope.js` keeps the page's browser storage under the `?campaign=` value. A Founder's editor saves
    // its changes under the campaign's bare id; this is never that name.
    expect(publicPageScope(ID)).toBe(`public:${ID}`);
    expect(publicPageScope(ID)).not.toBe(ID);
    expect(frame.getAttribute('src')).toBe(publicPageSrc(ID));
    expect(frame.getAttribute('src')).toBe(`/campaign-reference/Main.dc.html?campaign=public%3A${ID}&host=public`);
    expect(container.querySelector('.site-header')).toBeNull();
    expect(container.querySelector('footer')).toBeNull();

    // Both reads are the public ones: nothing here needs a session.
    expect(asked.sort()).toEqual([`/api/campaign/${ID}`, `/api/campaign/${ID}/page-content`, `/api/pilot/public/${ID}`]);

    // The page asks for its content as soon as it is listening, and is given the saved page.
    const sent = vi.spyOn(frame.contentWindow!, 'postMessage');
    says(frame, { type: 'proovd:page:hello' });
    expect(sent).toHaveBeenCalledWith({ type: 'proovd:page:content', content: CONTENT }, window.location.origin);

    // The tab is named for the campaign.
    expect(document.title).toBe('Budget Buddy');
  });

  it('stays covered until the page says the campaign’s own content is on it', async () => {
    serve({ campaign: campaign() });
    open();
    const frame = await page();
    // The page's first paint can still be the sample campaign's, so that alone uncovers nothing.
    says(frame, { type: 'clipzy:edit:pageReady' });
    expect(screen.getByText(COVER)).toBeTruthy();
    // Nor does anything said by a window that is not the page.
    says(frame, { type: 'proovd:page:drawn' }, window);
    expect(screen.getByText(COVER)).toBeTruthy();

    says(frame, { type: 'proovd:page:drawn' });
    expect(screen.queryByText(COVER)).toBeNull();
  });

  it('keeps Days 1–7 out of search engines, and lets the page be indexed after', async () => {
    serve({ campaign: campaign({ indexable: false }) });
    const first = open();
    await page();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toMatch(/noindex/);
    first.unmount();

    serve({ campaign: campaign({ indexable: true }) });
    open();
    await page();
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('offers a page that could not be read again', async () => {
    const served = serve({ campaign: campaign(), content: 'offline' });
    open();
    expect(await screen.findByText('This campaign page couldn’t open.')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();

    served.answers.content = CONTENT;
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect((await page()).getAttribute('src')).toBe(publicPageSrc(ID));
  });
});

describe('the page’s Preorder buttons start the real preorder', () => {
  const two = () => campaign({}, [reward(), reward({ id: SECOND, sku: 'TEAM', title: 'Team plan', priceCents: '9000' })]);

  it('opens the checkout for the plan that was pressed, by the reward package’s id', async () => {
    serve({ campaign: two() });
    open();
    const frame = await page();
    says(frame, { type: 'proovd:page:drawn' });
    expect(screen.queryByRole('dialog')).toBeNull();

    says(frame, { type: 'proovd:page:preorder', planId: SECOND });
    const checkout = await screen.findByRole('dialog', { name: 'Pre-order Team plan' });
    // The checkout, opened for that plan: the consent and the seller are read in it before any card field exists.
    expect(await within(checkout).findByText('Team plan', { selector: 'strong' })).toBeTruthy();
    expect(within(checkout).getByText('Step 1 of 3')).toBeTruthy();
    // It opens on the form the owner wrote, for this campaign.
    expect(within(checkout).getByText('Help Dana out with building Budget Buddy the way you want it')).toBeTruthy();
    expect(within(checkout).queryByText('Solo plan')).toBeNull();
    expect(checkout.querySelector('.co-card')).toBeNull();
    // A real preorder, not a preview of one.
    expect(within(checkout).queryByText(/Preview/)).toBeNull();
  });

  it('opens it as a page of its own, in the campaign page’s brand with the Founder’s logo, and Back returns to the page', async () => {
    const logo = { src: `/api/campaign/${ID}/page-files/logo`, alt: 'Budget Buddy logo' };
    serve({ campaign: two(), content: { ...CONTENT, logo } as CampaignPageContent });
    const { router } = open();
    const frame = await page();
    // The page works its brand out itself and sets it on its own root (`brand-theme.js`). Nothing loads the page
    // in this test, so its document is given the root the real one has.
    const framed = frame.contentDocument!;
    const root = framed.documentElement ?? framed.appendChild(framed.createElement('html'));
    root.style.setProperty('--brand-solid', '#0E7C66');
    root.style.setProperty('--brand-surface', '#FFFFFF');
    root.style.setProperty('--brand-ink', '#10231D');
    root.dataset['brandTheme'] = 'true';
    root.dataset['brandMode'] = 'light';
    says(frame, { type: 'proovd:page:drawn' });

    says(frame, { type: 'proovd:page:preorder', planId: FIRST });
    const checkout = await screen.findByRole('dialog', { name: 'Pre-order Solo plan' });
    // The whole window, not a drawer at its edge, and nothing of Proovd's look.
    expect(checkout).toHaveClass('co-page');
    expect(document.querySelector('.drawer')).toBeNull();
    // The page's own colours, by the page's own names, and its font.
    expect(checkout.style.getPropertyValue('--brand-solid')).toBe('#0E7C66');
    expect(checkout.style.getPropertyValue('--brand-ink')).toBe('#10231D');
    expect(checkout.style.getPropertyValue('--brand-font')).not.toBe('');
    // The Founder's own mark, and the way back named for their product.
    expect(within(checkout).getByAltText('Budget Buddy logo')).toHaveAttribute('src', logo.src);
    expect(within(checkout).getByRole('button', { name: 'Back to Budget Buddy' })).toBeTruthy();

    // It is the page's next page: the browser's Back button returns to the campaign page, which is still there.
    expect(router.state.historyAction).toBe('PUSH');
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(frame.isConnected).toBe(true);
  });

  it('waits for the page under it before it opens, and wears the template’s defaults when the page has no brand', async () => {
    serve({ campaign: two() });
    open();
    const frame = await page();
    // Pressed before the page has said it is drawn (a press cannot come from a page not there; the history can).
    says(frame, { type: 'proovd:page:preorder', planId: SECOND });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('dialog')).toBeNull();

    says(frame, { type: 'proovd:page:drawn' });
    const checkout = await screen.findByRole('dialog', { name: 'Pre-order Team plan' });
    expect(checkout.style.getPropertyValue('--brand-ink')).toBe('#121212');
    expect(checkout.style.getPropertyValue('--brand-surface')).toBe('#ffffff');
    // No logo picture on this page: the product's name, as the template sets its text logo.
    expect(checkout.querySelector('.co-logo--text')).toHaveTextContent('Budget Buddy');
  });

  it('opens nothing for a plan that is not this campaign’s, or for a window that is not the page', async () => {
    serve({ campaign: two() });
    open();
    const frame = await page();
    says(frame, { type: 'proovd:page:drawn' });

    says(frame, { type: 'proovd:page:preorder', planId: 'another-campaigns-plan' });
    says(frame, { type: 'proovd:page:preorder' });
    says(frame, { type: 'proovd:page:preorder', planId: FIRST }, window);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says a sold-out plan is sold out instead of opening a checkout that would refuse it', async () => {
    serve({ campaign: campaign({}, [reward({ limitedQuantity: 5, remaining: 0 })]) });
    open();
    const frame = await page();
    says(frame, { type: 'proovd:page:drawn' });
    says(frame, { type: 'proovd:page:preorder', planId: FIRST });
    expect(await screen.findByText('Solo plan is sold out')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('what the older page said that the designed page does not draw', () => {
  it('shows "You came through [handle]" once the page is up, and explains what the creator may earn', async () => {
    serve({ campaign: campaign({ attribution: { handle: '@nova', status: 'provisional' } }) });
    open();
    const frame = await page();
    expect(screen.queryByText(/You came through/)).toBeNull();
    says(frame, { type: 'proovd:page:drawn' });

    const pill = screen.getByRole('button', { name: 'You came through @nova' });
    expect(pill.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(pill);
    expect(pill.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/@nova may earn a commission, at no extra cost to you/)).toBeTruthy();
    expect(screen.getByText(/this browser only/)).toBeTruthy();
  });

  it('never promises an earning a paused link cannot make, and shows nothing with no creator link', async () => {
    serve({ campaign: campaign({ attribution: { handle: '@nova', status: 'blocked' } }) });
    const first = open();
    says(await page(), { type: 'proovd:page:drawn' });
    fireEvent.click(screen.getByRole('button', { name: 'You came through @nova' }));
    expect(screen.getByText(/not currently earning on this campaign/)).toBeTruthy();
    expect(screen.queryByText(/may earn a commission/)).toBeNull();
    first.unmount();

    serve({ campaign: campaign() });
    open();
    says(await page(), { type: 'proovd:page:drawn' });
    expect(screen.queryByText(/You came through/)).toBeNull();
  });

  it('opens the lost-link form when the page’s footer link is pressed', async () => {
    serve({ campaign: campaign() });
    open();
    const frame = await page();
    says(frame, { type: 'proovd:page:drawn' });
    says(frame, { type: 'proovd:page:recover' });

    const dialog = await screen.findByRole('dialog', { name: 'Already pre-ordered?' });
    expect(within(dialog).getByLabelText('The email you used')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Send me my link' })).toBeDisabled();
    // The question is the dialog's title, so the form does not ask it a second time.
    expect(within(dialog).getAllByText('Already pre-ordered?')).toHaveLength(1);
  });
});

describe('what is not a live campaign keeps what it had', () => {
  it('shows an unknown address the not-found page, inside the public shell', async () => {
    serve({ campaign: 404, content: 404 });
    const { container } = open();
    expect(await screen.findByText(/This address doesn’t match a page on Proovd/)).toBeTruthy();
    expect(container.querySelector('.site-header')).not.toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.queryByText(COVER)).toBeNull();
  });

  it('treats a campaign whose page cannot be given as an unknown address too', async () => {
    serve({ campaign: campaign(), content: 404 });
    open();
    expect(await screen.findByText(/This address doesn’t match a page on Proovd/)).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('keeps the older page for an ended campaign: why it ended, closed pre-orders and the lost-link form', async () => {
    serve({ campaign: campaign({ ended: { kind: 'closed', explanation: null } }) });
    const { container } = open();
    expect(await screen.findByText('This campaign has closed')).toBeTruthy();
    expect(screen.getByText('Were you charged?')).toBeTruthy();
    expect(container.querySelector('.site-header')).not.toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.queryByText(COVER)).toBeNull();
    expect(screen.getByRole('button', { name: 'Pre-orders are closed' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: 'Already pre-ordered?' })).toBeTruthy();
  });
});
