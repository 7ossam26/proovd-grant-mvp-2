/**
 * "It's a match" names the creator types of the affiliates Admin set for a
 * campaign (2026-11-16), read from each one's channel rather than prefilled.
 */
import { describe, expect, it } from 'vitest';
import { creatorTypeOfChannel, summarizeAssignedCreatorTypes } from './founder-workflow.js';

describe('the creator types of the affiliates set for a campaign', () => {
  it('reads a channel tile or a recorded type as one of the creator types the match screen names', () => {
    expect(['youtube', 'tiktok', 'instagram', 'social_creator'].map(creatorTypeOfChannel)).toEqual(
      Array(4).fill('social_media_creator'),
    );
    expect(creatorTypeOfChannel('newsletter_blog_operator')).toBe('newsletter_operator');
    expect(creatorTypeOfChannel('podcast')).toBe('podcast_host');
    expect(creatorTypeOfChannel('niche_marketer')).toBe('niche_marketer');
    expect(creatorTypeOfChannel('carrier_pigeon')).toBeNull();
    expect(creatorTypeOfChannel(null)).toBeNull();
  });

  it('counts each type, and leaves out an affiliate whose type is not known', () => {
    expect(summarizeAssignedCreatorTypes(['youtube', 'tiktok', 'podcast_host', null])).toBe(
      '2 Social media creators · Podcast host',
    );
    expect(summarizeAssignedCreatorTypes([])).toBeNull();
  });
});
