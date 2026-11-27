import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EMPTY_SHOWCASE, type ChannelPlatform } from '@proovd/shared';
import { LifetimeViewsField, useChannelTotalRows } from './ChannelTotals.js';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const url = 'https://www.tiktok.com/@maya';
const posts = { '7100000000000000001': 27_500, '7100000000000000002': 142 };

function Preview({ value, fromPosts }: { value?: number; fromPosts?: boolean }) {
  const rows = useChannelTotalRows({ audience: '200 followers', primaryUrl: url, primaryType: 'tiktok',
    showcase: { ...EMPTY_SHOWCASE, reach: { lifetimeViews: value, lifetimeViewsFromPosts: fromPosts, postViews: posts } } });
  return <>{rows.map(row => <p key={row.key}>{row.label} {row.value}</p>)}</>;
}

it('keeps a partial or rounded public subtotal out of the lifetime input even if all visible posts were counted', () => {
  const change = vi.fn();
  const field = (totalPosts: number) => <LifetimeViewsField label="Lifetime views" channelUrl={url}
    postViews={posts} coverage={{ totalPosts }} onChange={change} />;
  const view = render(field(4250));
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.getByText(/27,642 reported views across 2 of 4,250 posts/)).toBeVisible();
  view.rerender(field(2));
  expect(screen.getByRole('textbox')).toHaveValue('');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '12,345,678' } });
  expect(change).toHaveBeenCalledWith(12345678);
});

it('separates a saved exact public catalog total from a creator-supplied account total', () => {
  const view = render(<><LifetimeViewsField label="Lifetime views" channelUrl={url} value={27642}
    fromPosts postViews={posts} onChange={() => {}} /><Preview value={27642} fromPosts /></>);
  expect(screen.getByRole('textbox')).toHaveValue('');
  expect(screen.getByText('27,642 views across all publicly listed posts at import.')).toBeVisible();
  expect(screen.getByText('Total Views 27.6K')).toBeVisible();
  view.rerender(<><LifetimeViewsField label="Lifetime views" channelUrl={url} value={27642}
    postViews={posts} onChange={() => {}} /><Preview value={27642} /></>);
  expect(screen.getByRole('textbox')).toHaveValue('27,642');
  expect(screen.getByText('Total all-time views 27.6K')).toBeVisible();
});

it('combines views and likes on all four platforms and weights engagement by eligible views', async () => {
  const channel = (platform: ChannelPlatform, url: string) => ({ platform, url, handle: null, audience: '200' });
  const handles = ['https://www.tiktok.com/@combined', 'https://youtube.com/@combined', 'https://instagram.com/combined', 'https://x.com/combined'];
  const snapshots = [
    { views: 100, likes: 10, interactions: 11, engagementViews: 100 },
    { views: 800, likes: 20, interactions: 23, engagementViews: 800, accountViews: 3000 },
    { views: 200, likes: 50, interactions: 10, engagementViews: 200 },
    { views: 400, likes: 8, interactions: 12, engagementViews: 400 },
  ];
  const fetcher = vi.fn(async (path: string, _options?: RequestInit) => {
    const requested = new URL(path, 'http://localhost');
    const index = handles.indexOf(requested.searchParams.get('url')!);
    return Response.json(requested.pathname.endsWith('/insights') && index >= 0 ? { status: 'ready',
      snapshot: { accountId: 'user', posts: 2, viewsPosts: index === 2 ? 1 : 2, likesPosts: 2,
        engagementPosts: 1, complete: index !== 3, ...snapshots[index] } } : {});
  });
  vi.stubGlobal('fetch', fetcher);
  function Combined() {
    const rows = useChannelTotalRows({ audience: '12', primaryUrl: handles[0], showcase: { ...EMPTY_SHOWCASE,
      channels: [channel('youtube', handles[1]!), channel('instagram', handles[2]!), channel('x', handles[3]!), channel('x', handles[3]!)] } });
    return <>{rows.map(row => <p key={row.key} title={row.title}>{row.label} {row.value}</p>)}</>;
  }
  render(<Combined />);
  expect(await screen.findByText('Engagement rate 3.73%')).toHaveAttribute('title', expect.stringContaining('4 of 8'));
  expect(screen.getByText('Total Likes 88+')).toBeVisible();
  expect(screen.getByText('Total Views 3.7K+')).toHaveAttribute('title', expect.stringContaining('3,700'));
  expect(fetcher.mock.calls.every(([, options]) => !(options as RequestInit | undefined)?.method)).toBe(true);
});

it('imports an X account from the affiliate form and displays its exact counters', async () => {
  const url = 'https://x.com/account_ui';
  let submissions = 0;
  vi.stubGlobal('fetch', vi.fn(async (path: string, options?: RequestInit) => {
    if (options?.method !== 'POST') return Response.json({ status: 'empty' });
    expect(path).toBe('/api/admin/affiliate-channel/insights');
    expect(JSON.parse(String(options.body))).toEqual({ url });
    submissions++;
    return Response.json({ status: 'ready', snapshot: { accountId: '45', posts: 2, complete: true,
      likes: 19, likesPosts: 2, views: 2000, viewsPosts: 2, interactions: 20, engagementViews: 2000, engagementPosts: 2 } });
  }));
  render(<LifetimeViewsField label="X lifetime views" channelUrl={url} onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Import account stats' }));
  expect(await screen.findByText(/2,000 views across 2 posts.*19 likes across 2 posts.*1.00% engagement/)).toBeVisible();
  expect(submissions).toBe(1);
});

it('updates the Instagram view field and engagement during the active import and then shows the final result', async () => {
  const partial = { accountId: '25', posts: 2, complete: false, views: 3000, viewsPosts: 1, likes: 28,
    likesPosts: 2, interactions: 24, engagementViews: 3000, engagementPosts: 1 };
  let submissions = 0;
  vi.stubGlobal('fetch', vi.fn(async (_path: string, options?: RequestInit) => {
    if (options?.method === 'POST') {
      submissions++;
      return Response.json({ status: 'running', snapshot: null, progress: partial });
    }
    return Response.json({ status: 'ready', progress: null, snapshot: { ...partial, posts: 3, views: 5510,
      complete: true, viewsPosts: 2, likes: 48, likesPosts: 3, interactions: 44, engagementViews: 5510, engagementPosts: 2 } });
  }));
  render(<LifetimeViewsField label="Instagram lifetime views" channelUrl="https://www.instagram.com/live_ui/"
    postViews={{ reel1: 3020 }} onChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Import account stats' }));
  expect(await screen.findByText('Counted 2 public posts so far.')).toBeVisible();
  expect(screen.getByRole('textbox')).toHaveValue('3,000');
  expect(screen.getByText(/28 likes across 2 posts.*0.80% engagement/)).toBeVisible();
  expect(await screen.findByRole('button', { name: 'Refresh account stats' }, { timeout: 6000 })).toBeEnabled();
  expect(screen.getByRole('textbox')).toHaveValue('5,510');
  expect(screen.getByText(/48 likes across 3 posts.*0.80% engagement/)).toBeVisible();
  expect(submissions).toBe(1);
});

it('reconciles Instagram reels by post code and keeps grid-only engagement tied to its measured views', async () => {
  const channelUrl = 'https://instagram.com/reconcile_ui';
  const postViews = { abcde: 1200, other: 260, photo: 80 };
  const snapshot = { accountId: '25', posts: 3, complete: true, views: 1605, viewsPosts: 2, likes: 70, likesPosts: 3,
    interactions: 60, engagementViews: 1605, engagementPosts: 2, instagramPostViews: { abcde: 1205, newer: 400, photo: null } };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ status: 'ready', snapshot })));
  function Card() {
    const rows = useChannelTotalRows({ audience: '10', primaryUrl: channelUrl,
      showcase: { ...EMPTY_SHOWCASE, reach: { postViews } } });
    return <>{rows.map(row => <p key={row.key} title={row.title}>{row.label} {row.value}</p>)}</>;
  }
  render(<><LifetimeViewsField label="Instagram lifetime views" channelUrl={channelUrl} postViews={postViews} onChange={() => {}} /><Card /></>);
  expect(await screen.findByText(/1,945 reported views across 4 counted posts/)).toBeVisible();
  expect(screen.getByRole('textbox')).toHaveValue('1,945');
  expect(screen.getByText('Engagement rate 3.74%')).toBeVisible();
  expect(screen.getByText('Total Likes 70+')).toBeVisible();
  expect(screen.getByText('Total Views 1.94K+')).toBeVisible();
});
