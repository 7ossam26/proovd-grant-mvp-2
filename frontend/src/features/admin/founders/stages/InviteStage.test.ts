import { describe, expect, it } from 'vitest';
import { sumAffiliateAudiences, inviteCanSend, inviteFieldsReady, type InviteFieldSnapshot } from './InviteStage.js';
import { readPanel } from './recordGroup.js';

it('adds the directory audiences, expanding abbreviated counts and skipping missing counts', () => {
  const audiences = ['150 members', '25 students', '2400 members', '12500 listeners', '2400 readers',
    '268.7K followers', '94.6K subscribers', '6.78K subscribers', '45,100 followers', '18,600 followers', '11,900 followers'];
  expect(sumAffiliateAudiences([...audiences, null, 'Not recorded'])).toEqual({ total: 463155, counted: 11 });
});

const COMPLETE: InviteFieldSnapshot = {
  name: 'Mohsen',
  business: 'Mohsen Labs',
  problem: 'People cannot find the right supplier.',
  solution: 'A searchable, verified marketplace.',
  views: '10000',
  email: 'mohsen@example.com',
  username: 'mohsen4',
  voice1: 'fun',
  voice2: 'lucky',
};

describe('Invite-stage Send button readiness', () => {
  it('enables after all nine visible fields are valid, with no match count or creator type asked', () => {
    expect(inviteFieldsReady(COMPLETE)).toBe(true);
  });

  it('stays disabled for a blank field, invalid email, or invalid view count', () => {
    expect(inviteFieldsReady({ ...COMPLETE, voice2: '' })).toBe(false);
    expect(inviteFieldsReady({ ...COMPLETE, email: 'not-an-email' })).toBe(false);
    expect(inviteFieldsReady({ ...COMPLETE, views: '2.5' })).toBe(false);
  });

  it('waits on at least one assigned affiliate as well', () => {
    expect(inviteCanSend(COMPLETE, 1)).toBe(true);
    expect(inviteCanSend(COMPLETE, 0)).toBe(false);
    // Still reading the list: not yet.
    expect(inviteCanSend(COMPLETE, null)).toBe(false);
    expect(inviteCanSend({ ...COMPLETE, email: '' }, 3)).toBe(false);
  });
});

describe('Invite-stage saved values', () => {
  it('adapts the server panel response into the fields the stage reads', () => {
    const panel = readPanel({
      invitePrefills: {
        viewsCount: 10_000,
        affiliateMatches: 5,
        affiliateType: 'social_media_creator',
        affiliateTypes: [
          'social_media_creator',
          'social_media_creator',
          'podcast_host',
          'community_owner',
          'blog_operator',
        ],
        brandVoice1: 'fun',
        brandVoice2: 'lucky',
      },
      identity: {
        username: 'mohsen4',
        emailCodeVerifiedAt: '2026-08-23T10:00:00.000Z',
        passwordSetAt: null,
      },
      account: {
        dateOfBirth: '1990-01-31',
        ageCheck: '18 or older',
      },
    });

    expect(panel.prefills).toMatchObject({
      viewsCount: 10_000,
      affiliateMatches: 5,
      affiliateType: 'social_media_creator',
      affiliateTypes: [
        'social_media_creator',
        'social_media_creator',
        'podcast_host',
        'community_owner',
        'blog_operator',
      ],
      brandVoice1: 'fun',
      brandVoice2: 'lucky',
      username: 'mohsen4',
    });
    expect(panel.account).toMatchObject({
      emailVerifiedAt: '2026-08-23T10:00:00.000Z',
      passwordSetAt: null,
      dateOfBirth: '1990-01-31',
      ageCheck: '18 or older',
    });
  });
});
