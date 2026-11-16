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
        contents: '- Lifetime access\n* Priority support',
        fulfillmentCommitment: 'For the first hundred backers.',
      },
      { id: 'r2', title: '', priceCents: '1900', afterLaunchPriceCents: null, contents: 'Access', fulfillmentCommitment: 'Access' },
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
});
