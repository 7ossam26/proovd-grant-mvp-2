import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PostContent } from './PostContent.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('plays a direct upload and switches to an embedded episode from a link', () => {
  const url = '/api/post-media/10000000-0000-0000-0000-000000000001/' + 'a'.repeat(64) + '.mp4';
  const { container, rerender } = render(<PostContent url={url} />);
  expect(container.querySelector('video[controls]')?.getAttribute('src')).toBe(url);
  rerender(<PostContent url="https://youtu.be/dQw4w9WgXcQ" />);
  expect(screen.getByTitle('Post preview').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
});

it('displays the actual text and video returned by the public post reader', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ message: { username: '@maker', text: 'Our campaign video', media: [{ type: 'video', url: 'https://video.twimg.com/example.mp4' }] } })));
  const { container } = render(<PostContent url="https://x.com/maker/status/123456789" />);
  expect(await screen.findByText('Our campaign video')).toBeTruthy();
  expect(container.querySelector('video[controls]')?.getAttribute('src')).toBe('https://video.twimg.com/example.mp4');
});

it('keeps the source available when a provider cannot supply a preview', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
  const url = 'https://example.org/members/post';
  render(<PostContent url={url} />);
  expect(await screen.findByText(/doesn't provide a preview/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open original post' }).getAttribute('href')).toBe(url);
});

