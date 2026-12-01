import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampaignSetupStage, centsFromDollars } from './CampaignSetupStage.js';
import { type StageProps } from './recordGroup.js';
import { PageCopySection } from './pageCopy.js';

const campaignId = '15151515-1515-4515-8515-151515151515';
const prospectId = '35353535-3535-4535-8535-353535353535';
const faqId = '25252525-2525-4525-8525-252525252525';
const rewardId = '45454545-4545-4545-8545-454545454545';
const file = (id: string) => `/api/admin/founder-panel/${prospectId}/assets/${id}/download`;

function stage(
  overrides: { content?: Record<string, unknown>; values?: Record<string, string | null>; page?: Record<string, unknown>; status?: string } = {},
): StageProps {
  return {
    detail: {
      header: { preferredName: 'Ari', legalName: 'Ari Founder' },
      // While the Founder is building it: the stage their setup can still be changed in, so Request change is offered.
      campaigns: { current: { campaignId, buildVersion: 1, rawStatus: overrides.status ?? 'affiliate_response_and_build' } },
    },
    panel: {
      setup: {
        faqs: [{ id: faqId, question: 'When?', answer: 'Soon.' }],
        rewards: [{ id: rewardId, title: 'Early bird', priceCents: '4900', afterLaunchPriceCents: '6900', description: 'Access', fulfillmentCommitment: 'Access' }],
        page: {
          values: { 'build.brand_voice': 'Warm, clear', 'build.hero_headline': null, ...overrides.values },
          orderThreshold: 1000,
          founderStory: 'It started on a stream.',
          visualLinks: [],
          content: {
            campaignId,
            name: 'Maya Labs',
            logo: null,
            colors: ['#0E7C66'],
            headline: 'Clips in a tap.',
            description: 'Editing takes hours.',
            story: 'It started on a stream.',
            visuals: [
              { id: 'v1', src: file('v1'), kind: 'image', width: 1200, height: 900, alt: 'visual 1' },
              { id: 'v2', src: file('v2'), kind: 'video', width: null, height: null, alt: 'visual 2' },
            ],
            founder: { name: 'Ari', avatar: null },
            plans: [{ id: rewardId, title: 'Early bird', priceCents: '4900', afterLaunchPriceCents: '6900', features: ['Access'], description: null }],
            faqs: [{ id: faqId, question: 'When?', answer: 'Soon.' }],
            communityUrl: null,
            socials: [],
            orderThreshold: 1000,
            backers: 0,
            opensAt: null,
            closesAt: null,
            ...overrides.content,
          },
          ...overrides.page,
        },
      },
    },
    onSaved: vi.fn(),
  } as unknown as StageProps;
}

function response(body: unknown, status = 201): Response {
  return { ok: true, status, json: async () => body } as Response;
}

function row(label: string, group?: string): HTMLElement {
  const scope = group
    ? within(screen.getByRole('heading', { name: group, level: 2 }).closest('section') as HTMLElement)
    : screen;
  return scope.getByText(label, { exact: true }).closest('.record-row') as HTMLElement;
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Campaign Setup change requests', () => {
  it('sends the actual endpoint and a stable stored FAQ target, with a request identity', async () => {
    const fetch = vi.fn().mockResolvedValue(response({
      requestId: 'request-1', created: true, notification: { status: 'sent' },
    }));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);
    await user.click(within(row('FAQ 1 · Answer')).getByRole('button', { name: 'Request change' }));
    await user.type(screen.getByRole('textbox', { name: 'Required reason' }), 'Give a precise date.');
    await user.click(screen.getByRole('button', { name: 'Request this change' }));

    await screen.findByText('Change requested against FAQ 1 · Answer. The Founder email was sent.');
    expect(fetch).toHaveBeenCalledTimes(1);
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup-change-requests`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      fieldKey: `faq.${faqId}.answer`, reason: 'Give a precise date.', requestKey: expect.any(String),
    });
    expect(JSON.parse(init.body).requestKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the reason and request identity when email delivery fails, then retries it', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(response({ requestId: 'request-1', created: true, notification: { status: 'failed' } }))
      .mockResolvedValueOnce(response({ requestId: 'request-1', created: false, notification: { status: 'sent' } }));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);
    await user.click(within(row('Brand voice')).getByRole('button', { name: 'Request change' }));
    const reason = screen.getByRole('textbox', { name: 'Required reason' });
    await user.type(reason, 'Please use a warmer voice.');
    await user.click(screen.getByRole('button', { name: 'Request this change' }));
    await screen.findByText(/request is saved and visible to the Founder, but the email was not sent/);
    expect(reason).toHaveValue('Please use a warmer voice.');
    expect(reason).toHaveAttribute('readonly');
    expect(screen.queryByText(/The Founder email was sent/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Request this change' }));
    await screen.findByText('Change requested against Brand voice. The Founder email was sent.');
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual(JSON.parse(fetch.mock.calls[1]![1].body));
    expect(JSON.parse(fetch.mock.calls[0]![1].body).fieldKey).toBe('build.brand_voice');
  });

  it('only offers Founder requests for fields the Founder can change', () => {
    render(<CampaignSetupStage {...stage()} />);
    expect(within(row('Headline', 'Page copy')).queryByRole('button', { name: 'Request change' })).toBeNull();
    expect(within(row('Brand voice')).getByRole('button', { name: 'Request change' })).toBeEnabled();
    // DELIBERATELY UPDATED (2026-11-15): Admin may now set the threshold before
    // launch, as well as sending it back to the Founder.
    expect(within(row('Order threshold', 'Threshold')).getByRole('button', { name: 'Edit' })).toBeEnabled();
    expect(within(row('Order threshold', 'Threshold')).getByRole('button', { name: 'Request change' })).toBeEnabled();
    expect(within(row('Draft campaign version')).queryByRole('button')).toBeNull();
  });

  it('offers no Request change where the server would refuse it: in review, approved, or live', () => {
    for (const status of ['pending_review', 'approved', 'creator_prep', 'live']) {
      const { unmount } = render(<CampaignSetupStage {...stage({ status })} />);
      expect(within(row('Brand voice')).queryByRole('button', { name: 'Request change' })).toBeNull();
      unmount();
    }
  });
});

describe('Campaign Setup edits write the keys the server registers', () => {
  // DELIBERATELY UPDATED (2026-11-15): the row used to show the Founder's
  // solution as the headline the page was using, and the edit started from it.
  // Proovd now writes the copy: the answer is a reference that never reaches
  // the page, and the edit starts empty.
  it('has Proovd write the page copy, showing the Founder’s answer only for reference', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    const props = stage({ content: { headline: null } });
    (props.detail as unknown as Record<string, unknown>)['overview'] = {
      vetting: { answers: [{ key: 'solution', text: 'Clipline finds your best moments.' }] },
    };
    render(<CampaignSetupStage {...props} />);

    const headline = row('Headline', 'Page copy');
    expect(within(headline).getByText('Not written yet · the page shows a placeholder')).toBeInTheDocument();
    expect(
      within(headline).getByText('The Founder’s solution, for reference (never on the page): Clipline finds your best moments.'),
    ).toBeInTheDocument();
    expect(within(row('Headline', 'Before approving')).getByText('Missing')).toBeInTheDocument();
    // DELIBERATELY UPDATED (2026-11-16): Edit opened a dialog that asked for a
    // reason. Before launch the value is edited where it stands, with none.
    await user.click(within(headline).getByRole('button', { name: 'Edit' }));
    const value = within(headline).getByRole('textbox', { name: 'Headline' });
    expect(value).toHaveValue('');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Required reason' })).toBeNull();
    await user.type(value, 'Your stream, clipped.{Enter}');

    await screen.findByText('Headline saved.');
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup/build.hero_headline`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ value: 'Your stream, clipped.', internalReason: '' });
  });

  it('opens a value by clicking it, and Escape puts it back without saving', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage({ values: { 'build.hero_headline': 'Clips in a tap.' } })} />);

    const headline = row('Headline', 'Page copy');
    await user.click(within(headline).getByRole('button', { name: 'Edit Headline: Clips in a tap.' }));
    const value = within(headline).getByRole('textbox', { name: 'Headline' });
    expect(value).toHaveValue('Clips in a tap.');
    await user.type(value, ' Fast.{Escape}');
    expect(within(headline).queryByRole('textbox')).toBeNull();
    expect(within(headline).getByText('Clips in a tap.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says a refusal where the value is, and keeps what was typed', async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        error: 'invalid_value',
        title: 'That could not be saved',
        whatHappened: 'That headline is too long.',
        next: 'Nothing has changed.',
      }),
    } as Response);
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    const headline = row('Headline', 'Page copy');
    await user.click(within(headline).getByRole('button', { name: 'Edit' }));
    const value = within(headline).getByRole('textbox', { name: 'Headline' });
    await user.type(value, 'A very long headline{Enter}');
    expect(await within(headline).findByRole('alert')).toHaveTextContent(/That headline is too long/);
    expect(value).toHaveValue('A very long headline');
  });

  it('takes a plan price in dollars and sends whole cents', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    await user.click(within(row('Plan 1 · Preorder price')).getByRole('button', { name: 'Edit' }));
    const value = screen.getByRole('textbox', { name: 'Plan 1 · Preorder price' });
    expect(value).toHaveValue('49');
    await user.clear(value);
    await user.type(value, '49.50{Enter}');

    await screen.findByText('Plan 1 · Preorder price saved.');
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup/reward.${rewardId}.price_cents`);
    expect(JSON.parse(init.body).value).toBe('4950');
  });

  it('turns dollars into cents without arithmetic', () => {
    expect(centsFromDollars('49')).toBe('4900');
    expect(centsFromDollars('$1,049.5')).toBe('104950');
    expect(centsFromDollars('0.07')).toBe('7');
    expect(centsFromDollars('0')).toBeNull();
    expect(centsFromDollars('49.999')).toBeNull();
    expect(centsFromDollars('forty')).toBeNull();
  });
});

describe('Campaign Setup shows the page and what it still needs', () => {
  it('previews the campaign page and shows one upload tile per product visual', () => {
    render(<CampaignSetupStage {...stage()} />);
    const preview = screen.getByTitle('Campaign page preview');
    expect(preview).toHaveAttribute('src', `/campaign-reference/Main.dc.html?campaign=${campaignId}`);
    const uploads = screen.getByRole('region', { name: 'Uploads' });
    expect(within(uploads).getAllByRole('listitem').filter((li) => li.querySelector('img, video'))).toHaveLength(2);
    expect(within(uploads).getByRole('link', { name: 'Card 2 · Download' })).toHaveAttribute('href', file('v2'));
  });

  // 2026-11-20: a gradient the Founder set reaches the page whole, so the palette can hold one.
  it('shows a gradient in the Founder’s palette as one swatch among the colours', () => {
    const gradient = 'linear-gradient(180deg, #FE5E9B, #FFC43C)';
    render(<CampaignSetupStage {...stage({ content: { colors: ['#F9EDDF', '#000000', gradient] } })} />);
    const uploads = screen.getByRole('region', { name: 'Uploads' });
    const swatches = within(uploads).getAllByRole('listitem').filter((li) => !li.querySelector('img, video'));
    expect(swatches.map((li) => li.textContent)).toEqual(['#F9EDDF', '#000000', gradient]);
    const colours = row('Brand colours', 'Visuals and brand');
    expect(within(colours).getByText(`#F9EDDF · #000000 · ${gradient}`)).toBeInTheDocument();
    expect(within(colours).getByText('3 colours')).toBeInTheDocument();
  });

  // DELIBERATELY UPDATED (2026-11-16): the close date was an item to fill in
  // before approval. Every campaign now closes 14 days after it goes live, so
  // the launch sets it and the row only says so.
  it('lists what is missing before approval, and still lets Admin approve', () => {
    render(<CampaignSetupStage {...stage()} />);
    expect(within(row('Logo', 'Before approving')).getByText('Missing')).toBeInTheDocument();
    expect(within(row('Product visuals', 'Before approving')).getByText('Ready')).toBeInTheDocument();
    // DELIBERATELY UPDATED (2026-11-16): each product shot carries copy now.
    expect(within(row('Product shot copy', 'Before approving')).getByText('0 of 2 written · write them under Page copy')).toBeInTheDocument();
    expect(screen.getByText(/2 items still missing from the page: Logo, Product shot copy\./)).toBeInTheDocument();
    expect(screen.queryByText('Close date', { selector: '.record-row strong' })).toBeNull();
    const closes = row('Campaign closes', 'Page copy');
    expect(within(closes).getByText('14 days after launch')).toBeInTheDocument();
    expect(within(closes).queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Approve campaign' })).toBeEnabled();
  });
});

describe('Campaign Setup lets Admin edit everything the Founder supplied (2026-11-15)', () => {
  const ok = () => vi.fn().mockResolvedValue(response({ id: 'row-1', draftVersion: 2, editId: 'edit-1' }));
  const dialog = () => within(screen.getByRole('dialog'));

  it('sets the order threshold as a count of pre-orders', async () => {
    const fetch = ok();
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage({ page: { orderThreshold: 1000 } })} />);

    await user.click(within(row('Order threshold', 'Threshold')).getByRole('button', { name: 'Edit' }));
    const value = screen.getByRole('textbox', { name: 'Order threshold' });
    expect(value).toHaveValue('1000');
    await user.clear(value);
    await user.type(value, '1,200{Enter}');

    await screen.findByText('Order threshold saved.');
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup/build.order_threshold`);
    expect(JSON.parse(init.body)).toEqual({ value: '1200', internalReason: '' });
  });

  it('shows a Product campaign its private internal target in dollars instead', () => {
    render(<CampaignSetupStage {...stage({ page: { model: 'product' }, values: { 'build.internal_target_cents': '750000' } })} />);
    expect(within(row('Internal target', 'Threshold')).getByText('$7,500')).toBeInTheDocument();
    expect(screen.queryByText('Order threshold', { selector: '.record-row strong' })).toBeNull();
  });

  it('adds a plan, typed in dollars and sent as whole cents', async () => {
    const fetch = ok();
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    await user.click(screen.getByRole('button', { name: 'Add plan' }));
    await user.type(dialog().getByRole('textbox', { name: 'Name' }), 'Studio');
    await user.type(dialog().getByRole('textbox', { name: 'Pre-order price ($)' }), '199');
    await user.type(dialog().getByRole('textbox', { name: 'After-launch price ($, optional)' }), '249.50');
    await user.type(dialog().getByRole('textbox', { name: 'What’s included (one perk per line)' }), 'Five seats');
    expect(dialog().queryByRole('textbox', { name: 'Required reason' })).toBeNull();
    await user.click(dialog().getByRole('button', { name: 'Add plan' }));

    await screen.findByText('Plan “Studio” added.');
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup/rewards`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      title: 'Studio',
      priceCents: '19900',
      afterLaunchPriceCents: '24950',
      contents: 'Five seats',
      fulfillmentCommitment: '',
      delivery: '',
      // Every month unless chosen otherwise, as the Founder's own plans (2026-12-01).
      billingPeriod: 'month',
      internalReason: '',
    });
  });

  // DELIBERATELY UPDATED (2026-11-16): removing asked for a reason. It is one
  // confirmation now, and History records a direct edit.
  it('removes an FAQ after one confirmation, with no reason', async () => {
    const fetch = ok();
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    await user.click(within(row('FAQ 1 · Question')).getByRole('button', { name: 'Remove' }));
    expect(dialog().getByRole('heading', { name: 'Remove FAQ 1?' })).toBeInTheDocument();
    expect(dialog().queryByRole('textbox', { name: 'Required reason' })).toBeNull();
    await user.click(dialog().getByRole('button', { name: 'Remove' }));

    await screen.findByText('Removed FAQ 1.');
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup/faqs/${faqId}`);
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(init.body)).toEqual({ internalReason: '' });
  });

  it('takes a product visual off the page from the uploads strip', async () => {
    const fetch = ok();
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    const uploads = screen.getByRole('region', { name: 'Uploads' });
    await user.click(within(uploads).getAllByRole('button', { name: 'Remove' })[0]!);
    await user.click(dialog().getByRole('button', { name: 'Remove' }));

    await screen.findByText('Removed card 1.');
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads/v1`);
  });

  it('edits the brand colours as a list of swatches', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage({ values: { 'workspace.brand_colors': '#0e7c66' } })} />);

    await user.click(within(row('Brand colours', 'Visuals and brand')).getByRole('button', { name: 'Edit' }));
    expect(dialog().getByRole('textbox', { name: 'Colour 1' })).toHaveValue('#0e7c66');
    await user.click(dialog().getByRole('button', { name: 'Add colour' }));
    await user.type(dialog().getByRole('textbox', { name: 'Colour 2' }), '#F4B942');
    expect(dialog().queryByRole('textbox', { name: 'Required reason' })).toBeNull();
    await user.click(dialog().getByRole('button', { name: 'Save edit' }));

    await screen.findByText('Brand colours saved.');
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe(`/api/admin/campaigns/${campaignId}/setup/workspace.brand_colors`);
    expect(JSON.parse(init.body).value).toBe('#0e7c66\n#F4B942');
  });

  it('picks a profile picture from Proovd’s avatars', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage({ values: { 'profile.avatar': 'preset:04' } })} />);

    await user.click(within(row('Profile picture', 'Visuals and brand')).getByRole('button', { name: 'Edit' }));
    expect(dialog().getByRole('button', { name: 'Avatar 4' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(dialog().getByRole('button', { name: 'Avatar 7' }));
    await user.click(dialog().getByRole('button', { name: 'Save edit' }));

    await screen.findByText('Profile picture saved.');
    expect(JSON.parse(fetch.mock.calls[0]![1].body).value).toBe('preset:07');
  });

  it('adds and removes social links, keeping the dialog open between them', async () => {
    const fetch = ok();
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    const props = stage({ page: { socials: [{ id: 's1', url: 'https://x.com/maya' }] } });
    render(<CampaignSetupStage {...props} />);

    await user.click(within(row('Social links')).getByRole('button', { name: 'Edit' }));
    await user.type(dialog().getByRole('textbox', { name: 'Add a social link' }), 'https://instagram.com/maya');
    await user.click(dialog().getByRole('button', { name: 'Add link' }));
    await screen.findByText('Added https://instagram.com/maya.');
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/socials`);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ url: 'https://instagram.com/maya', internalReason: '' });

    await user.click(dialog().getByRole('button', { name: 'Remove' }));
    await screen.findByText('Link removed.');
    expect(fetch.mock.calls[1]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/socials/s1`);
    expect(fetch.mock.calls[1]![1].method).toBe('DELETE');
    expect(props.onSaved).toHaveBeenCalledTimes(2);
  });

  it('clears an optional after-launch price when the box is emptied', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    await user.click(within(row('Plan 1 · After-launch price')).getByRole('button', { name: 'Edit' }));
    const value = screen.getByRole('textbox', { name: 'Plan 1 · After-launch price' });
    expect(value).toHaveValue('69');
    await user.clear(value);
    await user.type(value, '{Enter}');

    await screen.findByText('Plan 1 · After-launch price saved.');
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/reward.${rewardId}.after_launch_price_cents`);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).value).toBe('');
  });

  // DELIBERATELY UPDATED (2026-11-16): the cards had their own "Product cards"
  // group, written through a dialog with a reason. Each product shot's copy is
  // page copy now — a heading and a description per shot, in page order.
  it('writes a heading and a description for each product shot, under Page copy', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage()} />);

    expect(screen.queryByRole('heading', { name: 'Product cards', level: 2 })).toBeNull();
    // Two shots in the fixture, so two pairs, after the description.
    const copy = screen.getByRole('heading', { name: 'Page copy', level: 2 }).closest('section') as HTMLElement;
    const labels = within(copy).getAllByText(/^(Description|Product shot \d · (heading|description))$/).map((el) => el.textContent);
    expect(labels).toEqual([
      'Description',
      'Product shot 1 · heading',
      'Product shot 1 · description',
      'Product shot 2 · heading',
      'Product shot 2 · description',
    ]);
    expect(within(row('Product shot 2 · description', 'Page copy')).getByText('Missing')).toBeInTheDocument();

    const shot = row('Product shot 1 · heading', 'Page copy');
    await user.click(within(shot).getByRole('button', { name: 'Edit' }));
    await user.type(within(shot).getByRole('textbox', { name: 'Product shot 1 · heading' }), 'Pick a clip you like.{Enter}');

    await screen.findByText('Product shot 1 · heading saved.');
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/visual.v1.title`);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ value: 'Pick a clip you like.', internalReason: '' });
  });

  it('draws no add, remove or upload controls once the campaign is live', async () => {
    const user = userEvent.setup();
    render(<CampaignSetupStage {...stage({ page: { live: true } })} />);
    expect(screen.queryByRole('button', { name: 'Add plan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add FAQ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add visuals' })).toBeNull();
    // A value edit stays: the server's §20 register decides each one — and a
    // live change still carries its reason, so it opens the dialog that asks.
    await user.click(within(row('Headline', 'Page copy')).getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Required reason' })).toBeInTheDocument();
  });
});

// DELIBERATELY UPDATED (2026-11-16, later the same day): Application review
// wrote the copy in a table of form boxes. It is the Founder's own page editor
// now, editing the campaign; only what is not on the page stays a row.
describe('Application review writes the page in the Founder’s editor (2026-11-16)', () => {
  it('shows the editor on the campaign, what is left to write, and the details that are not on the page', () => {
    render(<PageCopySection {...stage({ content: { headline: null } })} />);

    expect(screen.getByTitle('Campaign page editor')).toHaveAttribute(
      'src',
      `/campaign-reference/editor.html?campaign=${campaignId}&host=admin`,
    );
    // No form boxes for the copy.
    expect(screen.queryByRole('heading', { name: 'Page copy', level: 2 })).toBeNull();
    expect(screen.queryByText('Headline', { selector: '.record-row strong' })).toBeNull();
    expect(screen.getByText(/^Still to write on the page: Headline, Description, Product shot 1 · heading/)).toBeInTheDocument();
    const details = screen.getByRole('heading', { name: 'Page details', level: 2 }).closest('section') as HTMLElement;
    expect(within(details).getAllByText(/^(Campaign name|Campaign opens|Campaign closes)$/).map((el) => el.textContent)).toEqual([
      'Campaign name',
      'Campaign opens',
      'Campaign closes',
    ]);
  });

  it('saves what the editor sends — copy to its field, the rest as the page design — and answers it', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const props = stage();
    render(<PageCopySection {...props} />);
    const frame = screen.getByTitle('Campaign page editor') as HTMLIFrameElement;
    const replies = vi.spyOn(frame.contentWindow!, 'postMessage');
    const fromEditor = (data: unknown, origin = window.location.origin) =>
      window.dispatchEvent(new MessageEvent('message', { data, origin, source: frame.contentWindow }));

    // Straight into editing once the page is up.
    fromEditor({ type: 'proovd:campaign:ready' });
    expect(replies).toHaveBeenCalledWith({ type: 'proovd:campaign:mode', mode: 'edit' }, window.location.origin);

    fromEditor({ type: 'proovd:campaign:field', key: 'build.hero_headline', value: 'Your stream, clipped.' });
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/build.hero_headline`);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ value: 'Your stream, clipped.', internalReason: '' });
    expect(replies).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'proovd:campaign:saved', ok: true, what: 'field', key: 'build.hero_headline' }),
      window.location.origin,
    );

    fromEditor({ type: 'proovd:campaign:brand', brand: { color: '#0E7C66', mode: 'light', vibe: 40, colors: [] } });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls[1]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/page-design`);
    expect(fetch.mock.calls[1]![1].method).toBe('PUT');
    expect(JSON.parse(fetch.mock.calls[1]![1].body)).toEqual({
      brand: { color: '#0E7C66', mode: 'light', vibe: 40, colors: [] },
      internalReason: '',
    });
    await waitFor(() =>
      expect(replies).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'proovd:campaign:saved', ok: true, what: 'brand' }),
        window.location.origin,
      ),
    );

    // Nothing but the editor itself is listened to.
    fromEditor({ type: 'proovd:campaign:field', key: 'build.title', value: 'Taken over' }, 'https://untrusted.example');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('says a refused change in the editor, and reloads so the page shows what is saved', async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ error: 'invalid_value', title: 'That could not be saved', whatHappened: 'A plan’s name can’t be empty.', next: 'Nothing has changed.' }),
    } as Response);
    vi.stubGlobal('fetch', fetch);
    const props = stage();
    render(<PageCopySection {...props} />);
    const frame = screen.getByTitle('Campaign page editor') as HTMLIFrameElement;
    const replies = vi.spyOn(frame.contentWindow!, 'postMessage');
    window.dispatchEvent(new MessageEvent('message', {
      data: { type: 'proovd:campaign:field', key: `reward.${rewardId}.title`, value: '' },
      origin: window.location.origin,
      source: frame.contentWindow,
    }));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(replies).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'proovd:campaign:saved', ok: false, message: expect.stringMatching(/can’t be empty/) }),
      window.location.origin,
    );
  });
});

// The owner's asks of 2026-11-16: the check marks and idea lines (set in the
// page editor), the reviews section and the founder interview (set under the
// page). The recording goes up the way every campaign file does; only its
// checksum is stubbed, as jsdom has no WebCrypto digest.
vi.mock('../../../../surfaces/founder/api.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../surfaces/founder/api.js')>()),
  fileChecksum: async () => 'a'.repeat(64),
}));
vi.mock('../../../../lib/uploadCompression.js', async (original) => ({
  ...(await original<typeof import('../../../../lib/uploadCompression.js')>()),
  uploadFileImage: async (file: File) => file.type.startsWith('image/')
    ? new File(['encoded'], 'hero.webp', { type: 'image/webp' })
    : file,
}));

describe('The page settings Admin sets for the campaign (2026-11-16)', () => {
  const withReviews = (reviews: Record<string, unknown>) => ({ design: { v: 1, brand: null, items: {}, reviews } });
  const bodyOf = (fetch: ReturnType<typeof vi.fn>, n: number) => JSON.parse(fetch.mock.calls[n]![1].body);

  it('saves the check marks and idea lines the editor sends as the page design, and answers it', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    render(<PageCopySection {...stage()} />);
    const frame = screen.getByTitle('Campaign page editor') as HTMLIFrameElement;
    const replies = vi.spyOn(frame.contentWindow!, 'postMessage');
    const fromEditor = (data: unknown) =>
      window.dispatchEvent(new MessageEvent('message', { data, origin: window.location.origin, source: frame.contentWindow }));

    fromEditor({ type: 'proovd:campaign:checks', checks: { box: '#FFD400', tick: null, icon: 'star' } });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/page-design`);
    expect(fetch.mock.calls[0]![1].method).toBe('PUT');
    expect(bodyOf(fetch, 0)).toEqual({ checks: { box: '#FFD400', tick: null, icon: 'star' }, internalReason: '' });
    await waitFor(() =>
      expect(replies).toHaveBeenCalledWith(expect.objectContaining({ type: 'proovd:campaign:saved', ok: true, what: 'checks' }), window.location.origin),
    );

    fromEditor({ type: 'proovd:campaign:ideas', ideas: ['I wish Maya Labs could fly', 'I wish Maya Labs could swim'] });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(bodyOf(fetch, 1)).toEqual({ ideas: ['I wish Maya Labs could fly', 'I wish Maya Labs could swim'], internalReason: '' });
    // Cleared in the editor: the page's own examples again.
    fromEditor({ type: 'proovd:campaign:ideas', ideas: null });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    expect(bodyOf(fetch, 2)).toEqual({ ideas: [], internalReason: '' });
    // A message type that only looks like one is not a design.
    fromEditor({ type: 'constructor' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  // The owner's ask of 2026-11-20: Admin replaces the picture in "Keep the moment". A click on it in the page
  // editor picks a file there, and the editor hands that file to this page to upload.
  it('uploads the picture picked on the page for “Keep the moment” as the campaign’s own, and answers the editor', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response({ assetId: 'shot1', url: 'https://storage.example/put', requiredHeaders: { 'content-type': 'image/png' }, expiresAt: '2026-11-21T00:00:00Z' }, 200))
      .mockResolvedValueOnce(response({}, 200))
      .mockResolvedValue(response({ ok: true }, 201));
    vi.stubGlobal('fetch', fetch);
    const props = stage();
    render(<PageCopySection {...props} />);
    const frame = screen.getByTitle('Campaign page editor') as HTMLIFrameElement;
    const replies = vi.spyOn(frame.contentWindow!, 'postMessage');
    const fromEditor = (data: unknown, origin = window.location.origin) =>
      window.dispatchEvent(new MessageEvent('message', { data, origin, source: frame.contentWindow }));

    // A file the campaign cannot take as a picture is said in the editor, and nothing is sent.
    fromEditor({ type: 'proovd:campaign:shot', file: new File(['x'], 'demo.mp4', { type: 'video/mp4' }) });
    fromEditor({ type: 'proovd:campaign:shot', file: 'not a file' });
    expect(replies).toHaveBeenCalledWith(
      { type: 'proovd:campaign:saved', ok: false, what: 'shot', message: 'demo.mp4 is not a PNG, JPEG, WebP or GIF.' },
      window.location.origin,
    );
    expect(replies).toHaveBeenCalledWith(
      { type: 'proovd:campaign:saved', ok: false, what: 'shot', message: 'That file couldn’t be read as a picture.' },
      window.location.origin,
    );
    // Nor is a file from anywhere but the editor.
    fromEditor({ type: 'proovd:campaign:shot', file: new File(['x'], 'other.png', { type: 'image/png' }) }, 'https://untrusted.example');
    expect(fetch).not.toHaveBeenCalled();

    fromEditor({ type: 'proovd:campaign:shot', file: new File(['png!'], 'hero.png', { type: 'image/png' }) });
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads`);
    expect(bodyOf(fetch, 0)).toEqual({
      purpose: 'workflow_shot',
      contentType: 'image/webp',
      byteSize: 7,
      checksumSha256: 'a'.repeat(64),
      filename: 'hero.webp',
    });
    expect(fetch.mock.calls[1]![0]).toBe('https://storage.example/put');
    expect(fetch.mock.calls[2]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads/shot1/verify`);
    expect(replies).toHaveBeenCalledWith({ type: 'proovd:campaign:saved', ok: true, what: 'shot' }, window.location.origin);
  });

  it('shows Admin’s picture for “Keep the moment” on Campaign setup too, and takes it off as an upload', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    const props = stage({ content: { workflowShot: { id: 'shot1', src: file('shot1'), alt: 'Maya Labs, product shot', width: 900, height: 1200 } } });
    render(<CampaignSetupStage {...props} />);
    const section = within(screen.getByRole('heading', { name: 'How it works picture', level: 2 }).closest('section') as HTMLElement);
    expect(section.getByText('Replaced with your picture')).toBeInTheDocument();
    expect(section.getByAltText('The picture in “Keep the moment” now')).toHaveAttribute('src', file('shot1'));

    await user.click(section.getByRole('button', { name: 'Use the default again' }));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads/shot1`);
    expect(fetch.mock.calls[0]![1].method).toBe('DELETE');
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ internalReason: '' });
  });

  it('keeps the reviews section off until there is a review, then saves the reviews in the order set', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    const props = stage();
    render(<CampaignSetupStage {...props} />);
    const section = within(screen.getByRole('heading', { name: 'Reviews', level: 2 }).closest('section') as HTMLElement);
    const toggle = section.getByRole('switch', { name: 'Show the reviews section on the page' });
    expect(toggle).not.toBeChecked();

    await user.click(toggle);
    expect(await section.findByText('Add a review first — the section shows only with at least one.')).toBeInTheDocument();
    expect(toggle).not.toBeChecked();
    expect(fetch).not.toHaveBeenCalled();

    await user.click(section.getByRole('button', { name: 'Add review' }));
    await user.type(section.getByRole('textbox', { name: 'Review 1 quote' }), 'Saved me hours.');
    await user.type(section.getByRole('textbox', { name: 'Review 1 name' }), 'Sam K.');
    await user.click(section.getByRole('button', { name: 'Add review' }));
    await user.type(section.getByRole('textbox', { name: 'Review 2 quote' }), 'Worth it.');
    await user.type(section.getByRole('textbox', { name: 'Review 2 label' }), 'Backer');
    await user.click(section.getByRole('button', { name: 'Move review 2 up' }));
    await user.type(section.getByRole('textbox', { name: 'Heading' }), 'People love Maya Labs.');

    await user.click(toggle);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/page-design`);
    expect(bodyOf(fetch, 0)).toEqual({
      reviews: {
        on: true,
        heading: 'People love Maya Labs.',
        items: [
          { quote: 'Worth it.', name: '', label: 'Backer' },
          { quote: 'Saved me hours.', name: 'Sam K.', label: '' },
        ],
      },
      internalReason: '',
    });
    expect(toggle).toBeChecked();
    expect(props.onSaved).toHaveBeenCalled();

    await user.click(section.getByRole('button', { name: 'Remove review 1' }));
    await user.click(section.getByRole('button', { name: 'Save reviews' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(bodyOf(fetch, 1).reviews.items).toEqual([{ quote: 'Saved me hours.', name: 'Sam K.', label: '' }]);
  });

  it('asks a live campaign for a reason, and switches the reviews off at any time', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(
      <CampaignSetupStage
        {...stage({
          page: { live: true },
          content: withReviews({ on: true, heading: null, items: [{ quote: 'Great.', name: 'Ana', label: 'Backer' }] }),
        })}
      />,
    );
    const section = within(screen.getByRole('heading', { name: 'Reviews', level: 2 }).closest('section') as HTMLElement);
    const toggle = section.getByRole('switch', { name: 'Show the reviews section on the page' });
    expect(toggle).toBeChecked();
    expect(section.getByRole('textbox', { name: 'Review 1 quote' })).toHaveValue('Great.');

    await user.click(toggle);
    expect(await section.findByText('The campaign is live, so say why the reviews change now.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    await user.type(section.getByRole('textbox', { name: 'Reason for this change' }), 'Pausing while we check one.');
    await user.click(toggle);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(bodyOf(fetch, 0)).toEqual({
      reviews: { on: false, heading: null, items: [{ quote: 'Great.', name: 'Ana', label: 'Backer' }] },
      internalReason: 'Pausing while we check one.',
    });
    expect(toggle).not.toBeChecked();

    // The interview is a before-launch change, like the page's other files.
    const interview = within(screen.getByRole('heading', { name: 'Founder interview', level: 2 }).closest('section') as HTMLElement);
    expect(interview.getByRole('button', { name: 'Upload recording' })).toBeDisabled();
  });

  it('uploads the interview recording as a campaign file, and saves the transcript', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response({ assetId: 'rec1', url: 'https://storage.example/put', requiredHeaders: { 'content-type': 'audio/mpeg' }, expiresAt: '2026-11-17T00:00:00Z' }, 200))
      .mockResolvedValueOnce(response({}, 200))
      .mockResolvedValue(response({ ok: true }, 201));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    const props = stage();
    render(<CampaignSetupStage {...props} />);
    const section = within(screen.getByRole('heading', { name: 'Founder interview', level: 2 }).closest('section') as HTMLElement);
    const picker = section.getByLabelText('Interview recording file');

    fireEvent.change(picker, { target: { files: [new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' })] } });
    expect(await section.findByText('Upload the recording as MP3, M4A, WAV or WebM.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    fireEvent.change(picker, { target: { files: [new File([new Uint8Array([0x49, 0x44, 0x33, 4, 0])], 'interview.mp3', { type: 'audio/mpeg' })] } });
    expect(await section.findByText('Recording uploaded. The page plays it now.')).toBeInTheDocument();
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads`);
    expect(bodyOf(fetch, 0)).toEqual({
      purpose: 'interview_audio',
      contentType: 'audio/mpeg',
      byteSize: 5,
      checksumSha256: 'a'.repeat(64),
      filename: 'interview.mp3',
    });
    expect(fetch.mock.calls[1]![0]).toBe('https://storage.example/put');
    expect(fetch.mock.calls[2]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads/rec1/verify`);
    expect(props.onSaved).toHaveBeenCalledTimes(1);

    await user.type(section.getByRole('textbox', { name: 'Transcript' }), '0:00 Hello{Enter}0:18 Why we built it');
    await user.click(section.getByRole('button', { name: 'Save transcript' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
    expect(fetch.mock.calls[3]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/page-design`);
    expect(bodyOf(fetch, 3)).toEqual({ interview: { transcript: '0:00 Hello\n0:18 Why we built it' }, internalReason: '' });
  });

  it('shows a saved recording, and removes it as an upload', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ ok: true }, 200));
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(
      <CampaignSetupStage
        {...stage({ content: { interview: { audio: { id: 'rec1', src: file('rec1'), contentType: 'audio/mpeg' }, transcript: 'Hello.' }, design: { v: 1, brand: null, items: {}, interview: { transcript: 'Hello.' } } } })}
      />,
    );
    const section = within(screen.getByRole('heading', { name: 'Founder interview', level: 2 }).closest('section') as HTMLElement);
    expect(section.getByLabelText('Founder interview recording')).toHaveAttribute('src', file('rec1'));
    expect(section.getByRole('textbox', { name: 'Transcript' })).toHaveValue('Hello.');
    expect(section.getByRole('button', { name: 'Save transcript' })).toBeDisabled();
    await user.click(section.getByRole('button', { name: 'Remove recording' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(fetch.mock.calls[0]![0]).toBe(`/api/admin/campaigns/${campaignId}/setup/uploads/rec1`);
    expect(fetch.mock.calls[0]![1].method).toBe('DELETE');
  });
});
