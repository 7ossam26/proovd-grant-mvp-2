/**
 * A podcast episode on a Founder's dashboard (2026-12-02, the owner: "remove the title and caption and grab them
 * automatically from spotify and make sure has the min time", "make sure this isn't the player that plays I just need
 * the outside thing to have a play button and that plays or stops the pod", and "make the darker thumbnail podcast
 * gradients lighter and the light ones darker").
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { writesAbout } from '../creator-invite/pitches.js';
import type { RealPost } from './founder-home-data.js';
import { episodeOf } from './FounderHomeCards.js';
import { DiscCard, groundFor } from './FounderHomeDisc.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const post = (over: Partial<RealPost> = {}): RealPost => ({
  id: 'p-1', place: 0, handle: '@MSLT', still: 'https://image-cdn-ak.spotifycdn.com/large', where: 'Podcast', kind: 'Episode', video: false, mark: 'podcast',
  channel: 'podcasts', url: 'https://open.spotify.com/episode/10ouih7wN75AzKoRoefOWD', ...over,
});
const EPISODE = {
  title: 'Why Leibniz Couldn’t Find the Mind Inside the Mill (Joscha Bach)', show: 'Machine Learning Street Talk (MLST)', seconds: 5827,
  audio: 'https://traffic.megaphone.fm/APO2351435168.mp3', art: 'https://image-cdn-ak.spotifycdn.com/large', releasedAt: '2026-11-02T04:43:00.000Z',
};

describe('a podcast episode on the dashboard', () => {
  it('is not written about by its affiliate: its link says what it is, unless it is handed in as a file', () => {
    expect(writesAbout('podcast', false)).toBe(false);
    expect(writesAbout('podcast', true)).toBe(true);
  });

  it('takes its title, show and length from the episode as read, and what its affiliate wrote until then', () => {
    expect(episodeOf(post({ episode: EPISODE, caption: 'Ignored' }))).toEqual({
      art: 'https://image-cdn-ak.spotifycdn.com/large', title: EPISODE.title, by: 'Machine Learning Street Talk (MLST)', seconds: 5827, audio: EPISODE.audio,
    });
    expect(episodeOf(post({ caption: 'Ep 9' }))).toMatchObject({ title: 'Ep 9', by: '@MSLT', seconds: null, audio: null });
  });

  it('plays and stops its own sound from the card’s play button, with no platform player in it', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    const { container } = render(<DiscCard episode={episodeOf(post({ episode: EPISODE }))} label="The MLST episode" href={post().url} />);
    expect(container.querySelector('.home-disc__time')?.textContent).toBe('00:00 / 97:07');
    expect(container.querySelector('audio')?.getAttribute('src')).toBe(EPISODE.audio);
    fireEvent.click(screen.getByRole('button', { name: 'Play The MLST episode' }));
    expect(play).toHaveBeenCalledTimes(1);
    expect(container.querySelector('iframe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pause The MLST episode' }));
    expect(pause).toHaveBeenCalled();
  });

  it('opens where it was posted when its sound was not found', () => {
    render(<DiscCard episode={episodeOf(post())} label="The MLST episode" href={post().url} />);
    expect(screen.getByRole('link', { name: /Open The MLST episode where it was posted/ }).getAttribute('href')).toBe(post().url);
  });

  it('stands on a ground nearer the middle: a light one under a dark disc no longer near white, a dark one no longer near black', () => {
    const lightness = ([r, g, b]: readonly number[]) => (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
    const underDark = groundFor(0.08, [60, 50, 40]);
    const underBright = groundFor(0.6, [200, 180, 150]);
    expect(lightness(underDark.mid)).toBeLessThan(0.82);
    expect(lightness(underDark.mid)).toBeGreaterThan(0.65);
    expect(lightness(underBright.mid)).toBeGreaterThan(0.25);
    expect(underDark.tone).toBe('on-light');
    expect(underBright.tone).toBe('on-dark');
  });
});
