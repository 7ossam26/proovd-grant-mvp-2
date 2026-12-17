/**
 * A campaign's own page under Management, walked with the sample Creator,
 * Maya, whose campaigns are already running: the sample walk is on here as
 * it is in the pitch demo. `fetch` answers nothing, so the zip sizes stay
 * unknown.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { appRoutes } from '../../routes.js';
import { takeHeldEnded } from './campaign-manage-data.js';
import { takeHeldDecisions, takeHeldPosts } from './pitches.js';

/** Submit, once the link typed in has been read: until then it is grey and waits (2026-12-02). */
const submitReady = (scope: Pick<typeof screen, 'getByRole'> = screen) => waitFor(() => {
  const button = scope.getByRole('button', { name: 'Submit post' }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  return button;
});

vi.mock('../founder-flow/referenceWalkthrough.js', async original => ({ ...(await original<Record<string, unknown>>()), PITCH_DEMO: true }));

beforeEach(() => {
  vi.stubGlobal('fetch', async () => ({ ok: false, status: 404, headers: new Headers(), json: async () => ({}) }) as Response);
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  takeHeldDecisions();
  takeHeldPosts();
  takeHeldEnded();
});

const renderAt = (path: string) => {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
};

describe('a running campaign’s own page', () => {
  it('opens from its Management card with everything in order, and the link, a call and ending it pinned beside', async () => {
    const user = userEvent.setup();
    const router = renderAt('/creator-invitation/reference/home/management');
    await user.click(await screen.findByRole('button', { name: /^Manage campaign ?, Stackd$/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/reference/home/management/stackd'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Stackd' })).toBeTruthy();
    expect(document.querySelector('.ci-manage__meta')?.textContent).toBe('Live, Day 13 of 30, Leila’s campaign');
    const rail = screen.getByRole('complementary', { name: 'Your link and partnership' });
    expect(screen.getAllByRole('heading', { level: 2 }).filter(heading => !rail.contains(heading)).map(heading => heading.textContent))
      .toEqual(['Creator leaderboard', 'Your performance', 'Your posts', 'Content calendar', 'Total raised', 'Campaign assets', 'Ask Leila']);

    // First on Stackd's board, the Creator's own row marked.
    expect(screen.getByText(/^You’re 1st of 8 creators, 8 sales ahead of @/)).toBeTruthy();
    // The five places around theirs, and everyone a press away.
    const ranks = screen.getByRole('list', { name: 'Stackd’s creators, by sales' });
    expect(ranks.children).toHaveLength(5);
    expect(ranks.querySelector('[aria-current]')?.textContent).toBe('1@MayaspeaksYou58 sold');
    await user.click(screen.getByRole('button', { name: 'Show all 8' }));
    expect(ranks.children).toHaveLength(8);
    expect(screen.getByText('Stackd has raised 85% of its target, with 17 days to go.')).toBeTruthy();

    // The posts behind the figures, newest first, with what Leila said about them.
    const posts = screen.getByRole('list', { name: 'Posts you’ve handed in' });
    expect(posts.children).toHaveLength(3);
    expect(within(posts).getByText('Best round-up reveal anyone’s done. Mind if we share it on our page?')).toBeTruthy();
    // A post with no comments says nothing of them (2026-12-02, the owner: "remove these").
    expect(within(posts).queryByText(/No comments from/)).toBeNull();

    expect(screen.getByRole('button', { name: /^Download campaign assets/ })).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Download scripts' })).getAllByRole('heading', { level: 4 }).map(heading => heading.textContent)).toEqual(['Short & punchy', 'Standard', 'In-depth']);
    expect(screen.getByRole('button', { name: 'Download the hooks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download the social media kit' })).toBeTruthy();
    expect(screen.queryByText(/Email templates/)).toBeNull();

    // Pinned beside it: the link in a field that copies it, a 1-1 with the founder, and ending it.
    expect(within(rail).getByRole('button', { name: 'Copy your link, https://proovd.co/stackd/mayaspeaks' }).textContent).toBe('proovd.co/stackd/mayaspeaks');
    expect(within(rail).getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(['Schedule a 1-1', 'Report / Terminate Founder']);
    expect(within(rail).getAllByRole('button').map(button => button.textContent)).toEqual(['proovd.co/stackd/mayaspeaks', 'Schedule Meeting', 'End partnership']);

    // Everything else is in Resources: the same guides for every campaign.
    await user.click(screen.getByRole('button', { name: 'Need more? Scripts, hooks, email templates, copy and conversion guides' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/reference/home/resources'));
    expect(await screen.findByRole('heading', { level: 2, name: 'How to sell a Proovd campaign to your viewers' })).toBeTruthy();
  });

  it('plans posts on a campaign’s content calendar, by Proovd’s plan and by hand, in the Creator’s own words', async () => {
    const user = userEvent.setup();
    renderAt('/creator-invitation/reference/home/management/stackd');
    const calendar = await screen.findByRole('region', { name: 'Content calendar' });
    // Stackd is on day 13 of 30.
    expect(within(calendar).getByText(/^17 days to go/)).toBeTruthy();

    // Proovd's plan fills in its days to the close, and Undo takes it out again.
    await user.click(within(calendar).getByRole('button', { name: 'Plan my posts' }));
    expect(within(calendar).getByRole('status').textContent).toMatch(/^Planned \d+ posts for Stackd/);
    expect(within(calendar).getByRole('button', { name: /it closes$/ }).getAttribute('aria-label')).toMatch(/, post at 6pm on YouTube, it closes$/);
    await user.click(within(calendar).getByRole('button', { name: 'Undo' }));
    expect(within(calendar).getByRole('status').textContent).toBe('');

    // Today opens to plan a post by hand: where, what and when.
    await user.click(within(calendar).getByRole('button', { name: /, today/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Today')).toBeTruthy();
    expect(within(sheet).getByText(/day 13 of 30$/)).toBeTruthy();
    expect(within(sheet).getByText('Nothing planned yet.')).toBeTruthy();
    await user.click(within(sheet).getByRole('radio', { name: '9pm' }));
    await user.click(within(sheet).getByRole('button', { name: 'Add to the calendar' }));
    expect(within(sheet).getByRole('button', { name: 'Remove the post at 9pm on YouTube' })).toBeTruthy();
    // It can be given the Creator's own title and a description, then and later.
    await user.click(within(sheet).getByRole('button', { name: 'Edit the post at 9pm on YouTube' }));
    expect(within(sheet).getByRole('heading', { name: 'Change the post' })).toBeTruthy();
    await user.type(within(sheet).getByRole('textbox', { name: 'Title optional' }), 'My first round-up');
    await user.type(within(sheet).getByRole('textbox', { name: 'Description optional' }), 'Show a week of coffees rounding up.');
    await user.click(within(sheet).getByRole('button', { name: 'Save changes' }));
    expect(within(sheet).getByText('My first round-up')).toBeTruthy();
    expect(within(sheet).getByText('Show a week of coffees rounding up.')).toBeTruthy();
    expect(within(sheet).getByRole('heading', { name: 'Plan a post on YouTube' })).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(within(calendar).getByRole('button', { name: /, today, “My first round-up”, post at 9pm on YouTube/ })).toBeTruthy();
    expect(JSON.parse(window.sessionStorage.getItem('proovd:creator-invite:reference:calendar')!)).toEqual([
      expect.objectContaining({ time: '21:00', platform: 'youtube', title: 'My first round-up', description: 'Show a week of coffees rounding up.' }),
    ]);
  });

  it('hands in a post and books a call with the founder from the campaign’s page', async () => {
    const user = userEvent.setup();
    renderAt('/creator-invitation/reference/home/management/notely');
    await user.type(await screen.findByRole('textbox', { name: 'Link to your post' }), 'https://www.instagram.com/reel/abc/');
    await user.click(await submitReady());
    expect(screen.getByText(/Your Instagram post is in/)).toBeTruthy();
    const posts = screen.getByRole('list', { name: 'Posts you’ve handed in' });
    expect(posts.children).toHaveLength(3);
    expect(posts.children[0]!.textContent).toContain('Instagram post');
    expect(posts.children[0]!.textContent).not.toContain('No comments from');
    expect(takeHeldPosts().notely?.map(post => post.platform)).toEqual(['instagram']);

    await user.click(screen.getByRole('button', { name: 'Schedule Meeting' }));
    const book = screen.getByRole('button', { name: 'Book meeting' }) as HTMLButtonElement;
    expect(book.disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Zoom' }));
    await user.click(screen.getByRole('button', { name: 'Wed 14:00' }));
    expect(book.disabled).toBe(false);
    await user.click(book);
    expect(screen.getByText('Wed 14:00 on Zoom with David')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change the meeting' })).toBeTruthy();
  });

  it('writes a caption and a description for a post with no public link, shows the post itself, and edits or takes it back (2026-11-30)', async () => {
    const user = userEvent.setup();
    renderAt('/creator-invitation/reference/home/management/notely');
    const form = await screen.findByRole('form', { name: 'Submit a post for Notely' });
    // A post on TikTok links to itself, so it asks for nothing more.
    expect(within(form).queryByRole('textbox', { name: 'Caption' })).toBeNull();
    // Somewhere else, like a club's group chat: its Creator says what it is.
    await user.click(within(form).getByRole('radio', { name: 'Somewhere else' }));
    await user.type(within(form).getByRole('textbox', { name: 'Link to your post' }), 'https://example.com/club/flyer.png');
    await user.type(within(form).getByRole('textbox', { name: 'Caption' }), 'Our coding club’s flyer');
    await user.type(within(form).getByRole('textbox', { name: 'Description' }), 'Pinned in the CS club chat.');
    await user.click(await submitReady(within(form)));

    const posts = screen.getByRole('list', { name: 'Posts you’ve handed in' });
    const mine = posts.children[0] as HTMLElement;
    // The post itself is in its frame while it waits, not only a sentence about it.
    expect(mine.querySelector('.post-face img')).toBeTruthy();
    expect(within(mine).getByText('Our coding club’s flyer')).toBeTruthy();
    expect(within(mine).getByText('Pinned in the CS club chat.')).toBeTruthy();
    expect(takeHeldPosts().notely?.[0]).toMatchObject({ platform: 'other', caption: 'Our coding club’s flyer', description: 'Pinned in the CS club chat.' });

    await user.click(within(mine).getByRole('button', { name: /^Edit/ }));
    const caption = within(mine).getByRole('textbox', { name: 'Caption' });
    await user.clear(caption);
    await user.type(caption, 'The flyer, week one');
    await user.click(within(mine).getByRole('button', { name: 'Save' }));
    expect(within(posts.children[0] as HTMLElement).getByText('The flyer, week one')).toBeTruthy();

    await user.click(within(posts.children[0] as HTMLElement).getByRole('button', { name: /^Remove/ }));
    expect(screen.getByText('Remove this post? It stops counting, and David won’t see it.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Remove post' }));
    expect(screen.queryByText('The flyer, week one')).toBeNull();
    // The sample's own posts, behind its figures, are not the Creator's to change.
    expect(within(screen.getByRole('list', { name: 'Posts you’ve handed in' })).queryByRole('button', { name: /^Edit/ })).toBeNull();
  });

  it('ends a partnership only when asked twice, and Management says so', async () => {
    const user = userEvent.setup();
    const router = renderAt('/creator-invitation/reference/home/management/notely');
    await user.click(await screen.findByRole('button', { name: 'End partnership' }));
    expect(screen.getByText('End your partnership with Notely?')).toBeTruthy();
    // Reporting the founder instead goes to Proovd.
    expect(screen.getByRole('link', { name: 'Something wrong? Report it to Proovd' }).getAttribute('href')).toMatch(/^mailto:.*subject=Reporting%20David%20\(Notely\)/);
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(screen.queryByText('End your partnership with Notely?')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'End partnership' }));
    await user.click(screen.getByRole('button', { name: 'End partnership' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/creator-invitation/reference/home/management'));
    expect(await screen.findByText('Your partnership with Notely has ended.')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Notely' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Stackd' })).toBeTruthy();
  });
});
