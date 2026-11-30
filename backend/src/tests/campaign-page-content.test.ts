/**
 * Drift guard for the campaign page's content mapping.
 *
 * `campaign/page-content.ts` restates `@proovd/shared`'s
 * `buildCampaignPageContent`, because the backend cannot import the shared
 * package at runtime. This is what keeps the two one fact: the same sources
 * through both must give the same page. Pure — no database.
 */

import { describe, expect, it } from 'vitest';
import * as shared from '@proovd/shared';
import * as backend from '../campaign/page-content.js';
import { pitchAssetUrl, pitchMedia } from '../affiliates/pitch-media.js';
import { CAMPAIGN_RUN_DAYS } from '../campaign/logic.js';

const url = (id: string) => `/files/${id}`;

const fixtures: backend.CampaignPageSources[] = [
  {
    campaignId: 'empty',
    productName: null,
    businessName: null,
    workspace: null,
    assets: [],
    build: null,
    rewards: [],
    faqs: [],
    socials: [],
    founder: null,
    backers: 0,
    schedule: null,
    design: null,
  },
  {
    campaignId: 'full',
    productName: 'Clipzy',
    businessName: 'Maya Labs',
    workspace: {
      brandColors: '#abc - \nlinear-gradient(90deg, #ff0000, #00ff00) - \n#11223344 - \n#123456 - \n#654321 - ',
    },
    assets: [
      { id: 'logo-old', purpose: 'logo', contentType: 'image/png', width: 400, height: 120, approved: true, cardTitle: null, cardBody: null },
      { id: 'v1', purpose: 'visual', contentType: 'image/jpeg', width: 917, height: 2048, approved: true, cardTitle: ' Pick a clip. ', cardBody: 'Find a moment.' },
      { id: 'v2', purpose: 'visual', contentType: 'video/mp4', width: null, height: null, approved: true, cardTitle: null, cardBody: '  ' },
      { id: 'v3', purpose: 'visual', contentType: 'image/png', width: 1600, height: 900, approved: false, cardTitle: 'Hidden', cardBody: null },
      { id: 'logo-new', purpose: 'logo', contentType: 'image/png', width: 400, height: 120, approved: true, cardTitle: null, cardBody: null },
      // Admin's picture for "Keep the moment" (2026-11-20): the latest one counts, and it is never a card.
      { id: 'shot-old', purpose: 'workflow_shot', contentType: 'image/png', width: 800, height: 600, approved: true, cardTitle: null, cardBody: null },
      { id: 'shot-new', purpose: 'workflow_shot', contentType: 'image/webp', width: 900, height: 1200, approved: true, cardTitle: null, cardBody: null },
      { id: 'shot-off', purpose: 'workflow_shot', contentType: 'image/png', width: 640, height: 640, approved: false, cardTitle: null, cardBody: null },
    ],
    build: {
      title: null,
      founderDisplayName: null,
      heroHeadline: null,
      heroSubheadline: '  ',
      publicStory: null,
      communityUrl: 'https://discord.gg/clipzy',
      orderThreshold: 1000,
      opensAt: new Date('2026-12-01T00:00:00Z'),
    },
    rewards: [
      {
        id: 'r1',
        title: ' Early bird ',
        priceCents: '4900',
        afterLaunchPriceCents: '6900',
        billingPeriod: 'month',
        contents: '- Lifetime access\n* Priority support',
        fulfillmentCommitment: 'For the first hundred backers.',
      },
      { id: 'r2', title: '', priceCents: '1900', afterLaunchPriceCents: null, billingPeriod: null, contents: 'Access', fulfillmentCommitment: 'Access' },
    ],
    faqs: [
      { id: 'f1', question: 'When?', answer: 'Soon.' },
      { id: 'f2', question: 'Half?', answer: '' },
    ],
    socials: [
      { url: 'https://x.com/clipzy', platform: 'x', handle: 'clipzy' },
      { url: ' ', platform: null, handle: null },
    ],
    founder: { name: 'Maya', avatar: 'preset:3' },
    backers: 12.7,
    schedule: { liveAt: '2026-12-02T09:30:00Z', closeAt: null },
    design: {
      v: 1,
      brand: { color: '#0E7C66', mode: 'light', vibe: 50, colors: [{ color: '#0E7C66', role: 'primary' }] },
      items: { 'questions|0.0': { text: ['Questions, answered'], suppressBreaks: true } },
    },
  },
];

it('previews only available founder media through the affiliate’s own pitch', () => {
  const asset = (id: string) => pitchAssetUrl('association', id);
  const full = fixtures[1]!;
  const page = backend.buildCampaignPageContent({
    ...full,
    assets: [...full.assets, { id: 'audio', purpose: 'interview_audio', contentType: 'audio/mpeg', approved: true, width: null, height: null, cardTitle: null, cardBody: null }],
    design: { ...full.design!, interview: { transcript: 'A moment from the interview.' } },
  }, asset);
  const kit = pitchMedia(page);
  expect(kit.visuals.map(item => [item.src, item.kind])).toEqual([[asset('v1'), 'image'], [asset('v2'), 'video'], [asset('shot-new'), 'image']]);
  expect(kit.visuals[0]).toMatchObject({ label: 'Pick a clip.', caption: 'Find a moment.' });
  expect(kit.audio?.src).toBe('/api/creator/matches/association/assets/audio');
  expect(kit.transcript).toBe('A moment from the interview.');
  expect(pitchMedia(backend.buildCampaignPageContent(fixtures[0]!, asset))).toEqual({ visuals: [], audio: null, transcript: null });
});

describe('the campaign page mapping matches @proovd/shared', () => {
  it.each(fixtures.map((f) => [f.campaignId, f] as const))('%s', (_id, sources) => {
    expect(backend.buildCampaignPageContent(sources, url)).toEqual(
      shared.buildCampaignPageContent(sources, url),
    );
  });

  it('agrees on how long a campaign runs', () => {
    expect(CAMPAIGN_RUN_DAYS).toBe(shared.CAMPAIGN_RUN_DAYS);
  });

  it('agrees on every helper', () => {
    const palettes = ['#abc - ', 'linear-gradient(1deg, #0a0b0c, #fff) - \n#FFFFFF - ', '#0e7c66, #f4b942, #1b2a41', '', 'not a colour'];
    for (const raw of palettes) expect(backend.paletteHexes(raw)).toEqual(shared.paletteHexes(raw));
    // The page's own palette, where a gradient stays whole (2026-11-20): every form the two must read alike.
    const swatches = [
      ...palettes,
      '#F9EDDF - \n#000000 - \nlinear-gradient(180deg, #FE5E9B, #FFC43C) - ',
      'linear-gradient( 45deg ,#fe5e9b80 , #fc3 ) - \nlinear-gradient(90deg, #abcdef, #ABCDEF) - ',
      'linear-gradient(to right, #ff0000, #00ff00), linear-gradient(361deg, #ff0000, #00ff00), linear-gradient(90deg, red, blue)',
      'linear-gradient(0deg, #000000, #ffffff) - \n#111 - \n#222 - \n#333 - \n#444 - ',
    ];
    for (const raw of swatches) expect(backend.pagePalette(raw)).toEqual(shared.pagePalette(raw));
    expect(backend.pagePalette(null)).toEqual(shared.pagePalette(null));
    const answers = ['One. Two.', `${'word '.repeat(40)}end.`, '   ', 'No full stop here'];
    for (const answer of answers) expect(backend.headlineFrom(answer)).toEqual(shared.headlineFrom(answer));
    const avatars = ['preset:12', 'data:image/png;base64,AA', 'https://example.com/a.png', ''];
    for (const avatar of avatars) expect(backend.avatarSource(avatar)).toEqual(shared.avatarSource(avatar));
    expect(backend.planFeatures('- a\n\n* b')).toEqual(shared.planFeatures('- a\n\n* b'));
  });

  it('gives one card per approved visual and keeps the newest logo', () => {
    const content = backend.buildCampaignPageContent(fixtures[1]!, url);
    expect(content.visuals.map((v) => [v.id, v.kind])).toEqual([
      ['v1', 'image'],
      ['v2', 'video'],
    ]);
    expect(content.logo?.src).toBe('/files/logo-new');
  });

  it('gives Admin’s picture for “Keep the moment” as its own field, and nothing while Admin has set none', () => {
    const content = backend.buildCampaignPageContent(fixtures[1]!, url);
    expect(content.workflowShot).toEqual({ id: 'shot-new', src: '/files/shot-new', alt: `${content.name}, product shot`, width: 900, height: 1200 });
    // The page's default — the Founder's first picture — is the page's to choose, from the cards it already has.
    expect(backend.buildCampaignPageContent(fixtures[0]!, url).workflowShot).toBeNull();
    const without = { ...fixtures[1]!, assets: fixtures[1]!.assets.filter((asset) => asset.purpose !== 'workflow_shot') };
    expect(backend.buildCampaignPageContent(without, url).workflowShot).toBeNull();
    expect(backend.buildCampaignPageContent(without, url).visuals).toEqual(content.visuals);
  });

  it('puts a gradient back into a brand that was saved while the page was given only its first colour', () => {
    const palette = ['#F9EDDF', '#000000', 'linear-gradient(180deg, #FE5E9B, #FFC43C)'];
    const saved = {
      v: 1 as const,
      brand: { color: '#000000', mode: 'light' as const, vibe: 50, colors: [{ color: '#F9EDDF', role: 'light' }, { color: '#000000', role: 'primary' }, { color: '#fe5e9b', role: 'secondary' }] },
      items: {},
    };
    const restored = backend.designWithGradients(saved, palette);
    // The entry that was the gradient's first stop is the gradient again, in its place and its role.
    expect(restored?.brand?.colors).toEqual([{ color: '#F9EDDF', role: 'light' }, { color: '#000000', role: 'primary' }, { color: 'linear-gradient(180deg, #FE5E9B, #FFC43C)', role: 'secondary' }]);
    expect(restored?.brand?.color).toBe('#000000');
    expect(restored).toEqual(shared.designWithGradients(saved, palette));
    // Through the page's own read, from the Founder's stored swatches.
    const sources = { ...fixtures[1]!, workspace: { brandColors: '#F9EDDF - \n#000000 - \nlinear-gradient(180deg, #FE5E9B, #FFC43C) - ' }, design: saved };
    expect(backend.buildCampaignPageContent(sources, url).design?.brand?.colors[2]?.color).toBe('linear-gradient(180deg, #FE5E9B, #FFC43C)');
    expect(backend.buildCampaignPageContent(sources, url)).toEqual(shared.buildCampaignPageContent(sources, url));

    // Left exactly as saved: a brand that already holds a gradient, one with nothing of the palette's gradient in
    // it, a palette with no gradient, a design with no brand, and no design at all.
    const since = { ...saved, brand: { ...saved.brand, colors: [{ color: 'linear-gradient(90deg, #111111, #222222)', role: 'primary' }, { color: '#FE5E9B', role: 'auto' }] } };
    expect(backend.designWithGradients(since, palette)).toBe(since);
    const other = { ...saved, brand: { ...saved.brand, colors: [{ color: '#123456', role: 'primary' }] } };
    expect(backend.designWithGradients(other, palette)).toBe(other);
    expect(backend.designWithGradients(saved, ['#FE5E9B', '#000000'])).toBe(saved);
    const plain = { v: 1 as const, brand: null, items: {} };
    expect(backend.designWithGradients(plain, palette)).toBe(plain);
    expect(backend.designWithGradients(null, palette)).toBeNull();
  });

  it('gives the page a gradient the Founder set as one swatch, not as its first colour', () => {
    const content = backend.buildCampaignPageContent(fixtures[1]!, url);
    expect(content.colors).toEqual(['#AABBCC', 'linear-gradient(90deg, #FF0000, #00FF00)', '#112233', '#123456']);
    // A reader that takes plain colours only (the affiliate's pitch) still gets the first stop.
    expect(backend.paletteHexes(content.colors.join('\n'))).toEqual(['#AABBCC', '#FF0000', '#112233', '#123456']);
  });
});
