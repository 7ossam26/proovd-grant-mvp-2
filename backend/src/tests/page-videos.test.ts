/**
 * The videos on a community's page (2026-12-02, the owner: "for communities ... make you choose a pic or video on the
 * page and put captions on them or videos no caption"): read for the affiliate to choose from, and taken back only as
 * one of the kinds that are read.
 */
import { describe, expect, it } from 'vitest';
import { pageVideoOf, readPageVideos } from '../affiliates/page-videos.js';

describe('a page’s videos', () => {
  it('reads the YouTube and Vimeo videos a page embeds or names, and the files it plays, each once', () => {
    const html = `
      <meta property="og:video:url" content="https://www.youtube.com/embed/ijWwIQhJNiA">
      <iframe src="https://player.vimeo.com/video/123456789?h=abc"></iframe>
      <div data-settings="{&quot;youtube_url&quot;:&quot;https:\\/\\/www.youtube.com\\/watch?v=ijWwIQhJNiA&quot;}"></div>
      <script>var builder = {"youtube_url":"https:\\/\\/youtu.be\\/dQw4w9WgXcQ"};</script>
      <video poster="/media/tour.jpg" controls><source src="/media/tour.mp4" type="video/mp4"></video>
      <video src="http://insecure.example.com/old.mp4"></video>
      <script src="https://www.youtube.com/iframe_api"></script>`;
    expect(readPageVideos(html, 'https://club.example.com/labs/')).toEqual([
      { url: 'https://www.youtube.com/watch?v=ijWwIQhJNiA', poster: 'https://i.ytimg.com/vi/ijWwIQhJNiA/hqdefault.jpg', platform: 'youtube' },
      { url: 'https://club.example.com/media/tour.mp4', poster: 'https://club.example.com/media/tour.jpg', platform: 'file' },
      { url: 'https://vimeo.com/123456789', poster: null, platform: 'vimeo' },
      { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', poster: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', platform: 'youtube' },
    ]);
  });

  it('takes a chosen video back only as one of those, by its plain address', () => {
    expect(pageVideoOf({ url: 'https://youtu.be/ijWwIQhJNiA?t=4', poster: 'https://evil.example/x.jpg' })).toEqual({ url: 'https://www.youtube.com/watch?v=ijWwIQhJNiA', poster: 'https://i.ytimg.com/vi/ijWwIQhJNiA/hqdefault.jpg', platform: 'youtube' });
    expect(pageVideoOf({ url: 'https://vimeo.com/123456789', poster: 'https://i.vimeocdn.com/video/1.jpg' })).toEqual({ url: 'https://vimeo.com/123456789', poster: 'https://i.vimeocdn.com/video/1.jpg', platform: 'vimeo' });
    expect(pageVideoOf({ url: 'https://club.example.com/media/tour.mp4' })).toEqual({ url: 'https://club.example.com/media/tour.mp4', poster: null, platform: 'file' });
    // A page, a private address, a plain http one, or anything that is not a video is not one.
    expect(pageVideoOf({ url: 'https://club.example.com/labs/' })).toBeNull();
    expect(pageVideoOf({ url: 'https://127.0.0.1/clip.mp4' })).toBeNull();
    expect(pageVideoOf({ url: 'http://club.example.com/clip.mp4' })).toBeNull();
    expect(pageVideoOf('https://club.example.com/clip.mp4')).toBeNull();
  });
});
