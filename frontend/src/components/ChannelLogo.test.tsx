/**
 * A link's site icon (2026-12-03): the one kept with the affiliate is drawn as it is, and no site is asked; where none
 * is kept the platform's own mark stands; only a view with no kept icons at all (Admin's) reads the site live.
 */
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChannelLogo } from './ChannelLogo.js';

const KEPT = 'data:image/webp;base64,UklGRg==';

afterEach(() => vi.unstubAllGlobals());

describe('a link’s site icon', () => {
  it('draws the kept icon and asks nobody for it', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const { container } = render(<ChannelLogo platform="course" url="https://learn.example.com/budgeting" icon={KEPT} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(KEPT);
    await new Promise(resolve => setTimeout(resolve, 450));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('draws the platform’s own mark where none is kept, and asks nobody', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const { container } = render(<ChannelLogo platform="course" url="https://learn.example.com/budgeting" icon={null} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
    await new Promise(resolve => setTimeout(resolve, 450));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('reads the site where no icons are kept at all, as Admin adds the link', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ icon: KEPT }), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    const { container } = render(<ChannelLogo platform="course" url="https://learn.example.com/budgeting" />);
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe(KEPT));
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
