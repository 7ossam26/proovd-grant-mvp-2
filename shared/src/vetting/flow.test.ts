import { describe, expect, it } from 'vitest';
import { buildFlowStepsFor } from './build-flow.js';
import { FOUNDER_FLOW_PAGES, founderFlowPath } from './flow.js';

it('continues from reach to email without a campaign type screen', () => {
  const pages = FOUNDER_FLOW_PAGES.map((page) => page.id);
  expect(pages).not.toContain('campaign-type');
  expect(pages[pages.indexOf('reach') + 1]).toBe('email');
});

it('continues from password to positioning without duplicate confirmations', () => {
  const pages = FOUNDER_FLOW_PAGES.map(page => page.id);
  expect(pages).not.toContain('confirm-problem');
  expect(pages).not.toContain('confirm-solution');
  expect(pages[pages.indexOf('draft-password') + 1]).toBe('positioning');
});

describe('Founder Flow Stage 5', () => {
  it('keeps launch preparation and going live in its fixed order', () => {
    expect(
      FOUNDER_FLOW_PAGES.filter((page) => page.stage === 5).map((page) => ({
        id: page.id,
        title: page.title,
        path: page.path,
      })),
    ).toEqual([
      { id: 'voice', title: 'Your brand voice', path: '/campaigns/:campaignId/setup/voice' },
      { id: 'threshold', title: 'Your order threshold', path: '/campaigns/:campaignId/setup/threshold' },
      { id: 'rewards', title: 'Your Backer rewards', path: '/campaigns/:campaignId/setup/rewards' },
      { id: 'faqs', title: 'Your FAQs', path: '/campaigns/:campaignId/setup/faqs' },
      { id: 'community', title: 'Your Backer community', path: '/campaigns/:campaignId/setup/community' },
      { id: 'campaign-reveal', title: 'Your campaign page', path: '/campaigns/:campaignId/setup/campaign-reveal' },
      { id: 'campaign-ready', title: 'A note from the founders', path: '/campaigns/:campaignId/setup/campaign-ready' },
      { id: 'live', title: 'Choose your affiliates', path: '/campaigns/:campaignId/setup/live' },
      { id: 'creator-matches', title: 'Your creator matches', path: '/campaigns/:campaignId/setup/creator-matches' },
      { id: 'password', title: 'Secure your account', path: '/campaigns/:campaignId/setup/password' },
    ]);
  });

  it('builds the campaign launch address used by Continue to launch', () => {
    expect(founderFlowPath('live', 'campaign-a')).toBe('/campaigns/campaign-a/setup/live');
  });

  it('includes the order-goal page in both campaign build walks', () => {
    expect(buildFlowStepsFor('idea').map((step) => step.id)).toContain('threshold');
    expect(buildFlowStepsFor('product').map((step) => step.id)).toContain('threshold');
  });
});
