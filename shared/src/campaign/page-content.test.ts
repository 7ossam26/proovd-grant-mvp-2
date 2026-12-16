import { describe, expect, it } from 'vitest';
import {
  avatarSource,
  buildCampaignPageContent,
  CAMPAIGN_RUN_DAYS,
  headlineFrom,
  pagePalette,
  paletteHexes,
  planFeatures,
  type CampaignPageSources,
} from './page-content.js';

const url = (id: string) => `/files/${id}`;

function sources(overrides: Partial<CampaignPageSources> = {}): CampaignPageSources {
  return {
    campaignId: 'c1',
    productName: null,
    businessName: 'Maya Labs',
    workspace: { brandColors: '#7c3aed - \n#fde68a - ' },
    assets: [],
    build: null,
    rewards: [],
    faqs: [],
    socials: [],
    founder: { name: 'Maya', avatar: 'preset:03' },
    backers: 0,
    schedule: null,
    design: null,
    ...overrides,
  };
}

const visual = (id: string, extra: Partial<CampaignPageSources['assets'][number]> = {}) => ({
  id,
  purpose: 'visual' as const,
  contentType: 'image/png',
  width: 1200,
  height: 900,
  approved: true,
  cardTitle: null,
  cardBody: null,
  ...extra,
});

describe('product visuals become one card each', () => {
  it.each([0, 1, 2, 3, 5])('%i uploaded visuals give that many cards', (count) => {
    const assets = Array.from({ length: count }, (_, i) => visual(`v${i}`));
    const content = buildCampaignPageContent(sources({ assets }), url);
    expect(content.visuals).toHaveLength(count);
    expect(content.visuals.map((v) => v.src)).toEqual(assets.map((a) => `/files/${a.id}`));
  });

  it('leaves out a visual the Founder did not approve for the page, and a logo', () => {
    const content = buildCampaignPageContent(
      sources({
        assets: [
          visual('a'),
          visual('b', { approved: false }),
          { ...visual('logo'), purpose: 'logo' },
        ],
      }),
      url,
    );
    expect(content.visuals.map((v) => v.id)).toEqual(['a']);
  });

  it('marks a video upload as a video', () => {
    const content = buildCampaignPageContent(
      sources({ assets: [visual('clip', { contentType: 'video/mp4' })] }),
      url,
    );
    expect(content.visuals[0]!.kind).toBe('video');
  });

  it('carries the heading and line Admin wrote for each card, and nothing when there is none', () => {
    const content = buildCampaignPageContent(
      sources({
        assets: [
          visual('a', { cardTitle: ' Pick a clip. ', cardBody: 'Find a moment worth sharing.' }),
          visual('b', { cardTitle: '  ', cardBody: null }),
        ],
      }),
      url,
    );
    expect(content.visuals.map((v) => [v.title, v.body])).toEqual([
      ['Pick a clip.', 'Find a moment worth sharing.'],
      [null, null],
    ]);
  });
});

describe('the rest of the page', () => {
  it('uses the most recently uploaded logo, so a replaced logo shows the new one', () => {
    const content = buildCampaignPageContent(
      sources({
        assets: [
          { ...visual('old'), purpose: 'logo' },
          { ...visual('new'), purpose: 'logo' },
        ],
      }),
      url,
    );
    expect(content.logo).toEqual({ src: '/files/new', alt: 'Maya Labs logo' });
  });

  // 2026-11-20: Admin can put its own picture in "Keep the moment", where the page otherwise shows the Founder's
  // first product picture. It is its own kind of upload: the latest one, with its size, and never a card.
  it('gives the picture Admin put in “Keep the moment”, and none until there is one', () => {
    expect(buildCampaignPageContent(sources({ assets: [visual('a')] }), url).workflowShot).toBeNull();
    const content = buildCampaignPageContent(
      sources({
        assets: [
          visual('a'),
          { ...visual('first'), purpose: 'workflow_shot' },
          { ...visual('second', { width: 900, height: 1600 }), purpose: 'workflow_shot' },
          { ...visual('unapproved'), purpose: 'workflow_shot', approved: false },
          { ...visual('clip', { contentType: 'video/mp4' }), purpose: 'workflow_shot' },
        ],
      }),
      url,
    );
    expect(content.workflowShot).toEqual({ id: 'second', src: '/files/second', alt: 'Maya Labs, product shot', width: 900, height: 1600 });
    expect(content.visuals.map((v) => v.id)).toEqual(['a']);
  });

  // DELIBERATELY UPDATED (2026-11-15): the page used the Founder's solution as
  // its headline, their problem under it and their setup story as the story
  // until Admin wrote copy. The copy is now Proovd's to write from those
  // answers, which never reach the page — the projection no longer reads them.
  it('leaves the page copy empty until Admin writes it, and borrows only the facts', () => {
    const content = buildCampaignPageContent(sources(), url);
    expect(content.headline).toBeNull();
    expect(content.description).toBeNull();
    expect(content.story).toBeNull();
    // A name and a person are facts, not copy: they still fall back.
    expect(content.name).toBe('Maya Labs');
    expect(content.founder).toEqual({ name: 'Maya', avatar: '/assets/avatars/avatar-03.webp' });
    expect(content.colors).toEqual(['#7C3AED', '#FDE68A']);
  });

  it('prefers the copy written for the page once it exists', () => {
    const content = buildCampaignPageContent(
      sources({
        build: {
          title: 'Clipzy',
          founderDisplayName: 'Maya C.',
          heroHeadline: 'Clips in a tap.',
          heroSubheadline: 'From your stream to your feed.',
          publicStory: 'The page story.',
          communityUrl: ' https://discord.gg/clipzy ',
          orderThreshold: 750,
          opensAt: new Date('2026-12-01T00:00:00Z'),
        },
      }),
      url,
    );
    expect(content).toMatchObject({
      name: 'Clipzy',
      headline: 'Clips in a tap.',
      description: 'From your stream to your feed.',
      story: 'The page story.',
      communityUrl: 'https://discord.gg/clipzy',
      orderThreshold: 750,
      opensAt: '2026-12-01T00:00:00.000Z',
      // Nothing is scheduled, so the close follows the open written for the
      // page: fourteen days later. The launch stamps the real one.
      closesAt: '2026-12-15T00:00:00.000Z',
      founder: { name: 'Maya C.' },
    });
  });

  // 2026-11-16: every campaign closes CAMPAIGN_RUN_DAYS after it goes live,
  // unless Admin extends it while live.
  it('opens at the scheduled launch and closes fourteen days later, or at the extended close', () => {
    const liveAt = '2026-12-01T15:00:00.000Z';
    const scheduled = buildCampaignPageContent(sources({ schedule: { liveAt, closeAt: null } }), url);
    expect(CAMPAIGN_RUN_DAYS).toBe(14);
    expect(scheduled.opensAt).toBe(liveAt);
    expect(scheduled.closesAt).toBe('2026-12-15T15:00:00.000Z');

    const extended = buildCampaignPageContent(
      sources({ schedule: { liveAt: new Date(liveAt), closeAt: new Date('2026-12-22T15:00:00Z') } }),
      url,
    );
    expect(extended.closesAt).toBe('2026-12-22T15:00:00.000Z');
  });

  // 2026-11-16: what Admin set in the page editor rides along, untouched.
  it('carries the page editor’s design through, and none when there is none', () => {
    expect(buildCampaignPageContent(sources(), url).design).toBeNull();
    const design = {
      v: 1 as const,
      brand: { color: '#0E7C66', mode: 'dark' as const, vibe: 70, colors: [{ color: '#0E7C66', role: 'primary' }] },
      items: { 'story|0.1': { color: '#FFFFFF' } },
    };
    expect(buildCampaignPageContent(sources({ design }), url).design).toEqual(design);
  });

  it('names the page from the invitation’s product before the business', () => {
    expect(buildCampaignPageContent(sources({ productName: 'Clipline' }), url).name).toBe('Clipline');
    expect(buildCampaignPageContent(sources({ productName: '  ' }), url).name).toBe('Maya Labs');
    expect(buildCampaignPageContent(sources({ productName: null, businessName: null }), url).name).toBeNull();
  });

  it('carries the real backer count, and never a negative or fractional one', () => {
    expect(buildCampaignPageContent(sources(), url).backers).toBe(0);
    expect(buildCampaignPageContent(sources({ backers: 12 }), url).backers).toBe(12);
    expect(buildCampaignPageContent(sources({ backers: -3 }), url).backers).toBe(0);
    expect(buildCampaignPageContent(sources({ backers: Number.NaN }), url).backers).toBe(0);
  });

  it('turns rewards into plans with one feature per line', () => {
    const content = buildCampaignPageContent(
      sources({
        rewards: [
          {
            id: 'r1',
            title: 'Early bird',
            priceCents: '4900',
            afterLaunchPriceCents: '6900',
            billingPeriod: 'month',
            contents: 'Lifetime access\n• Priority support\n\n',
            fulfillmentCommitment: 'For the first hundred backers.',
          },
          {
            id: 'r2',
            title: 'Basic',
            priceCents: '1900',
            afterLaunchPriceCents: null,
            billingPeriod: null,
            contents: 'Access',
            fulfillmentCommitment: 'Access',
          },
        ],
      }),
      url,
    );
    expect(content.plans).toEqual([
      {
        id: 'r1',
        title: 'Early bird',
        priceCents: '4900',
        afterLaunchPriceCents: '6900',
        billingPeriod: 'month',
        features: ['Lifetime access', 'Priority support'],
        description: 'For the first hundred backers.',
      },
      { id: 'r2', title: 'Basic', priceCents: '1900', afterLaunchPriceCents: null, billingPeriod: null, features: ['Access'], description: null },
    ]);
  });

  it('drops an FAQ that is half written', () => {
    const content = buildCampaignPageContent(
      sources({
        faqs: [
          { id: 'f1', question: 'When?', answer: 'Soon.' },
          { id: 'f2', question: 'Half?', answer: '  ' },
        ],
      }),
      url,
    );
    expect(content.faqs).toEqual([{ id: 'f1', question: 'When?', answer: 'Soon.' }]);
  });
});

describe('helpers', () => {
  it('reads every swatch format the Color step stores', () => {
    expect(
      paletteHexes('#abc - \n#11223344 - \nlinear-gradient(90deg, #ff0000, #00ff00) - \n#ABC - \n#123456 - \n#654321 - '),
    ).toEqual(['#AABBCC', '#112233', '#FF0000', '#123456']);
    expect(paletteHexes(null)).toEqual([]);
  });

  it('reads several swatches written on one line', () => {
    expect(paletteHexes('#0e7c66, #f4b942, #1b2a41')).toEqual(['#0E7C66', '#F4B942', '#1B2A41']);
    expect(paletteHexes('linear-gradient(90deg, #ff0000, #00ff00), #123456')).toEqual(['#FF0000', '#123456']);
  });

  it('keeps a gradient the Founder set as one swatch, in the form the page reads', () => {
    // As the Color step stores it: one swatch per line, each followed by " - ".
    expect(pagePalette('#F9EDDF - \n#000000 - \nlinear-gradient(180deg, #FE5E9B, #FFC43C) - ')).toEqual([
      '#F9EDDF',
      '#000000',
      'linear-gradient(180deg, #FE5E9B, #FFC43C)',
    ]);
    // Lower case, an alpha channel on a stop, short hex and loose spacing all come out the same way.
    expect(pagePalette('linear-gradient( 45deg ,#fe5e9b80 , #fc3 ) - ')).toEqual(['linear-gradient(45deg, #FE5E9B, #FFCC33)']);
    expect(pagePalette('linear-gradient(0deg, #000000, #ffffff), linear-gradient(360deg, #ffffff, #000000)')).toEqual([
      'linear-gradient(0deg, #000000, #FFFFFF)',
      'linear-gradient(360deg, #FFFFFF, #000000)',
    ]);
  });

  it('gives plain colours exactly as before', () => {
    const raw = '#abc - \n#11223344 - \n#ABC - \n#123456 - \n#654321 - \n#000000 - ';
    expect(pagePalette(raw)).toEqual(paletteHexes(raw));
    expect(pagePalette(raw)).toEqual(['#AABBCC', '#112233', '#123456', '#654321']);
    expect(pagePalette(null)).toEqual([]);
    expect(pagePalette('not a colour')).toEqual([]);
  });

  it('never passes on a gradient written any other way', () => {
    // Two equal stops are one colour; anything that is not an angle and two hex stops gives its first stop.
    expect(pagePalette('linear-gradient(90deg, #abcdef, #ABCDEF)')).toEqual(['#ABCDEF']);
    expect(pagePalette('linear-gradient(to right, #ff0000, #00ff00)')).toEqual(['#FF0000']);
    expect(pagePalette('linear-gradient(90deg, #ff0000, #00ff00, #0000ff)')).toEqual(['#FF0000']);
    expect(pagePalette('linear-gradient(361deg, #ff0000, #00ff00)')).toEqual(['#FF0000']);
    expect(pagePalette('linear-gradient(90deg, #ff0000 10%, #00ff00)')).toEqual(['#FF0000']);
    expect(pagePalette('linear-gradient(90deg, red, blue)')).toEqual([]);
    for (const swatch of pagePalette('linear-gradient(90deg, #ff0000, #00ff00);x:url(//e) - \n#123456')) {
      expect(swatch).toMatch(/^(#[0-9A-F]{6}|linear-gradient\(\d{1,3}deg, #[0-9A-F]{6}, #[0-9A-F]{6}\))$/);
    }
  });

  it('counts a gradient as one of the four swatches and drops a repeat', () => {
    const gradient = 'linear-gradient(90deg, #FF0000, #00FF00)';
    expect(pagePalette(`${gradient} - \n#ff0000 - \n${gradient.toLowerCase()} - \n#111111 - \n#222222 - \n#333333 - `)).toEqual([
      gradient,
      '#FF0000',
      '#111111',
      '#222222',
    ]);
  });

  it('still gives a reader that takes plain colours a gradient’s first stop', () => {
    const palette = pagePalette('#F9EDDF - \nlinear-gradient(180deg, #FE5E9B, #FFC43C) - \n#FE5E9B - ');
    expect(paletteHexes(palette.join('\n'))).toEqual(['#F9EDDF', '#FE5E9B']);
  });

  it('puts the gradient into the page content', () => {
    const content = buildCampaignPageContent(
      sources({ workspace: { brandColors: 'linear-gradient(180deg, #fe5e9b, #ffc43c) - \n#f9eddf - ' } }),
      url,
    );
    expect(content.colors).toEqual(['linear-gradient(180deg, #FE5E9B, #FFC43C)', '#F9EDDF']);
  });

  it('cuts a long first sentence at a word', () => {
    expect(headlineFrom('Short one. Then more.')).toBe('Short one.');
    const long = headlineFrom(`${'word '.repeat(40)}end.`);
    expect(long!.endsWith('…')).toBe(true);
    expect(long!.length).toBeLessThanOrEqual(91);
  });

  it('only turns presets and image data URLs into avatars', () => {
    expect(avatarSource('preset:7')).toBe('/assets/avatars/avatar-07.webp');
    expect(avatarSource('data:image/webp;base64,AAAA')).toBe('data:image/webp;base64,AAAA');
    expect(avatarSource('javascript:alert(1)')).toBeNull();
    expect(avatarSource(null)).toBeNull();
  });

  it('splits perks into lines', () => {
    expect(planFeatures('- One\n* Two\n\nThree ')).toEqual(['One', 'Two', 'Three']);
  });
});
