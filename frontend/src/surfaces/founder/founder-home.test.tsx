import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FounderHomeScreen } from './FounderHome.js';
import { aroundFrame } from './FounderHomeScreens.js';
import { axisStep, channelPartsFor, creatorPartsFor, formatPartTotal, formatShare, formatTotal, HOME_CHANNELS, HOME_CREATORS, HOME_POST_IDS, partsFor, seriesFor } from './founder-home-data.js';

afterEach(cleanup);

describe('founder home sample data', () => {
  it('matches the design with nothing selected', () => {
    const series = seriesFor('views', 'week');
    expect(formatTotal(series.total)).toBe('2.84M');
    expect(series.step).toBe(100_000);
    expect(series.labels).toHaveLength(7);
  });

  it('splits every bar across posts without losing or inventing any of it', () => {
    for (const range of ['week', 'today', '3day'] as const) {
      const series = seriesFor('views', range);
      const parts = partsFor('views', range, new Set(HOME_POST_IDS));
      series.values.forEach((value, index) => {
        const stacked = parts.reduce((sum, part) => sum + (part.values[index] ?? 0), 0);
        expect(Math.abs(stacked - value)).toBeLessThan(10);
      });
    }
  });

  it('gives the posts the design draws its exact numbers, in list order', () => {
    const parts = partsFor('views', 'week', new Set(['discord', 'wallet', 'consulting']));
    expect(parts.map(part => part.id)).toEqual(['wallet', 'consulting', 'discord']);
    expect(parts[0]!.values).toEqual([10_000, 100_000, 23_000, 200_000, 200_000, 220_000, 420_000]);
    expect(parts.map(part => formatPartTotal(part.total))).toEqual(['1.173M', '667K', '2.5K']);
    expect(formatShare(667_000 / 2_840_000)).toBe('23.5%');
    expect(formatShare(2_500 / 2_840_000)).toBe('0.09%');
  });

  it('splits every bar across the creators as well', () => {
    const series = seriesFor('views', 'week');
    const parts = creatorPartsFor('views', 'week', new Set(HOME_CREATORS.map(creator => creator.id)));
    series.values.forEach((value, index) => {
      const stacked = parts.reduce((sum, part) => sum + (part.values[index] ?? 0), 0);
      expect(Math.abs(stacked - value)).toBeLessThan(10);
    });
  });

  it('splits every bar across the channels, with the design’s numbers on the three it draws', () => {
    const series = seriesFor('views', 'week');
    const all = channelPartsFor('views', 'week', new Set(HOME_CHANNELS.map(channel => channel.id)));
    series.values.forEach((value, index) => {
      const stacked = all.reduce((sum, part) => sum + (part.values[index] ?? 0), 0);
      expect(Math.abs(stacked - value)).toBeLessThan(10);
    });
    const drawn = channelPartsFor('views', 'week', new Set(['social', 'blogs', 'promoters']));
    expect(drawn.map(part => part.name)).toEqual(['Social Media', 'Blogs', 'Student Promoters']);
    expect(drawn.map(part => formatPartTotal(part.total))).toEqual(['1.173M', '667K', '2.5K']);
  });

  it('gives the creators the design draws its exact numbers', () => {
    const parts = creatorPartsFor('views', 'week', new Set(['night', 'portrait', 'locs']));
    expect(parts.map(part => part.name)).toEqual(['@Alan', '@Chen', '@Marc']);
    expect(parts.map(part => formatPartTotal(part.total))).toEqual(['1.173M', '667K', '2.5K']);
  });

  it('takes the shorter ranges from the end of the week', () => {
    expect(partsFor('views', '3day', new Set(['wallet']))[0]!.values).toEqual([200_000, 220_000, 420_000]);
  });

  it('keeps the tallest bar near the top of the axis at any scale', () => {
    for (const max of [12, 730, 27_600, 655_000, 4_100_000]) {
      const steps = max / axisStep(max);
      expect(steps).toBeLessThanOrEqual(6.6);
      expect(steps).toBeGreaterThan(2);
    }
  });
});

describe('the dock’s trip round the frame', () => {
  const at = (progress: number) => aroundFrame({ x: 1700, y: 1200 }, { x: 1500, y: 20 }, 1900, 50, progress);

  it('starts on the bottom edge and ends on the top edge, turned half way round', () => {
    expect(at(0)).toEqual({ x: 1700, y: 1200, angle: 0 });
    expect(at(1).x).toBeCloseTo(1500);
    expect(at(1).y).toBe(20);
    expect(at(1).angle).toBe(-180);
  });

  it('climbs the right side a quarter turned', () => {
    const middle = at(0.5);
    expect(middle.x).toBe(1900);
    expect(middle.angle).toBe(-90);
    expect(middle.y).toBeGreaterThan(70);
    expect(middle.y).toBeLessThan(1150);
  });
});

describe('founder home screen', () => {
  const chart = () => screen.getByRole('img', { name: /total/ });
  const renderHome = () => render(<FounderHomeScreen campaignId="reference" shopName="Data link’s Shop" />);

  it('opens on the weekly views chart, with the total shown', () => {
    const { container } = renderHome();
    expect(chart().getAttribute('aria-label')).toBe('Weekly Views: 2.84M total views');
    expect(container.querySelector('.home-stat__total')?.textContent).toBe('2.84M');
    expect(screen.getByRole('tab', { name: 'Weekly Views' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Data link’s Shop')).toBeTruthy();
  });

  it('switches charts from the tabs and updates the matching filters', () => {
    renderHome();
    fireEvent.click(screen.getByRole('tab', { name: '3 Day Clicks' }));
    expect(chart().getAttribute('aria-label')).toBe('3 Day Clicks: 70.8K total clicks');
    expect(screen.getByRole('button', { name: 'Clicks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Past 3 Days' })).toBeTruthy();
  });

  it('stays open when the press that opened a filter menu is released over a row', async () => {
    const user = userEvent.setup();
    renderHome();
    await user.pointer({ keys: '[MouseLeft>]', target: screen.getByRole('button', { name: 'Views' }) });
    await user.pointer({ keys: '[/MouseLeft]', target: screen.getByRole('menuitemradio', { name: 'Clicks' }) });
    expect(screen.getByRole('menu', { name: 'Metric' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Weekly Views' }).getAttribute('aria-selected')).toBe('true');
  });

  it('switches the chart from the filter menus and keeps the open tab in step', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Clicks' }));
    expect(screen.getByRole('tab', { name: 'Weekly Clicks' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Sales' }));
    expect(screen.getByRole('tab', { name: 'Weekly Sales' }).getAttribute('aria-selected')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('total sales');
  });

  it('offers the posts views from the Active posts button and shows the one picked', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Active posts' }), { key: 'Enter' });
    expect(screen.getByRole('menu', { name: 'Posts view' })).toBeTruthy();
    expect(screen.getByRole('menuitemradio', { name: 'Active posts' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creators' }));
    expect(screen.getByRole('button', { name: 'Creators' })).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Posts view' })).toBeNull();
  });

  it('swaps the list for creators, with their own selection and chart slices', () => {
    const { container } = renderHome();
    const pickView = (from: string, to: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
    };

    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    pickView('Active posts', 'Creators');
    expect(screen.getByText('Click any creator or multiple to see performance')).toBeTruthy();
    expect(container.querySelectorAll('.home-creator')).toHaveLength(6);
    expect(container.querySelector('.home-post')).toBeNull();
    expect(container.querySelector('.home-legend')).toBeNull();

    const creator = screen.getByRole('button', { name: 'Financial Audit' });
    fireEvent.click(creator);
    expect(creator.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Selected creators' }).textContent).toContain('Financial Audit');
    expect(chart().getAttribute('aria-label')).toContain('2.84M');

    pickView('Creators', 'Active posts');
    expect(screen.getByRole('button', { name: 'Wallet video' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Selected posts' }).textContent).toContain('@Alans’s Tiktok');
  });

  it('shows the quick facts, with the dial filled as the design draws it', () => {
    const { container } = renderHome();
    const section = screen.getByRole('region', { name: 'Quick facts' });
    expect(section.textContent).toContain('Campaign Progress');
    expect(section.textContent).toContain('$3900 Made from $5000 goal');
    expect(section.textContent).toContain('$950');
    expect(section.textContent).toContain('$3K');
    expect(section.textContent).toContain('$2.5K');
    expect(container.querySelector('.home-quick__percent')?.textContent).toBe('87%');
    expect(container.querySelectorAll('.home-quick__track')).toHaveLength(37);
    expect(container.querySelectorAll('.home-quick__fill')).toHaveLength(28);
  });

  it('can jump to the quick facts from the Views and Clicks menu', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Quick Facts' }));
    expect(screen.getByRole('button', { name: 'Quick Facts' })).toBeTruthy();
  });

  it('lists every live post with its stats and where it ran', () => {
    renderHome();
    const posts = within(screen.getByRole('region', { name: 'Live posts' })).getAllByRole('article');
    const platforms = ['TikTok', 'TikTok', 'Youtube', 'Discord', 'Course', 'Podcast', 'Blogpost', 'Student Club'];
    expect(posts).toHaveLength(platforms.length);
    posts.forEach((post, index) => {
      for (const text of ['260K', 'Views', '21K', 'Clicks', '18%', 'CTR', platforms[index]!]) expect(post.textContent).toContain(text);
    });
  });

  describe('live posts controls', () => {
    const postNames = () => within(screen.getByRole('region', { name: 'Live posts' })).getAllByRole('article').map(post => post.getAttribute('aria-label'));
    const pick = (from: string, to: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
    };
    const allPosts = ['Consulting checklist video', 'Wallet video', 'Finance explainer video', 'Discord announcement', 'Intermediate Financial Accounting course', 'Financial Audit podcast', 'What You Need to Know About the Fed article', 'NYU Finance Club first meeting'];

    it('shows the design’s order to begin with', () => {
      renderHome();
      expect(postNames()).toEqual(allPosts);
    });

    it('flips the order from the Performance button', () => {
      renderHome();
      fireEvent.click(screen.getByRole('button', { name: 'Performance, highest first' }));
      expect(postNames()).toEqual([...allPosts].reverse());
      fireEvent.click(screen.getByRole('button', { name: 'Performance, lowest first' }));
      expect(postNames()).toEqual(allPosts);
    });

    it('filters by platform, and the pill reads the choice until it is cleared', () => {
      renderHome();
      pick('Platform', 'TikTok');
      expect(postNames()).toEqual(['Consulting checklist video', 'Wallet video']);
      expect(screen.getByRole('button', { name: 'TikTok' }).className).toContain('is-current');
      pick('TikTok', 'All platforms');
      expect(postNames()).toEqual(allPosts);
      expect(screen.getByRole('button', { name: 'Platform' }).className).not.toContain('is-current');
    });

    it('only offers creators that still have posts on the chosen platform', () => {
      renderHome();
      pick('Platform', 'TikTok');
      fireEvent.keyDown(screen.getByRole('button', { name: 'Creator' }), { key: 'Enter' });
      expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual(['All creators', '@Markovitch', '@Alans']);
      fireEvent.click(screen.getByRole('menuitemradio', { name: '@Alans' }));
      expect(postNames()).toEqual(['Wallet video']);
    });

    it('changes the figures and the ranking with the time range', () => {
      renderHome();
      pick('Today’s', 'This Week’s');
      expect(postNames()[0]).toBe('Finance explainer video');
      const best = within(screen.getByRole('region', { name: 'Live posts' })).getAllByRole('article')[0]!;
      expect(best.textContent).toContain('1.92M');
      expect(best.textContent).toContain('156K');
      expect(best.textContent).toContain('21%');
    });
  });

  it('can jump to the live posts from the Views and Clicks menu', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Live Posts' }));
    expect(screen.getByRole('button', { name: 'Live Posts' })).toBeTruthy();
  });

  it('opens the Views and Clicks menu and shows the section picked', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Views and Clicks' }), { key: 'Enter' });
    expect(screen.getByRole('menu', { name: 'Sections' })).toBeTruthy();
    expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual([
      'Views and Clicks', 'Quick Facts', 'Live Posts', 'Creator Leaderboard', 'Creator Management',
    ]);
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Quick Facts' }));
    expect(screen.getByRole('button', { name: 'Quick Facts' })).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Sections' })).toBeNull();
  });

  it('swaps the list for channels, each view keeping its own selection', () => {
    const { container } = renderHome();
    const pickView = (from: string, to: string) => {
      fireEvent.keyDown(screen.getByRole('button', { name: from }), { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitemradio', { name: to }));
    };

    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    pickView('Active posts', 'Channel');
    expect(screen.getByText('Click any channel or multiple to see channel performance')).toBeTruthy();
    expect(container.querySelectorAll('.home-channel')).toHaveLength(6);
    expect(container.querySelector('.home-post')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();

    const blogs = screen.getByRole('button', { name: 'Blogs' });
    fireEvent.click(blogs);
    expect(blogs.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('list', { name: 'Selected channels' }).textContent).toContain('667K Views');
    expect(screen.queryByRole('button', { name: 'Creator Leaderboard' })).toBeNull();

    pickView('Channel', 'Active posts');
    expect(screen.getByRole('button', { name: 'Wallet video' }).getAttribute('aria-pressed')).toBe('true');
    pickView('Active posts', 'Channel');
    fireEvent.click(screen.getByRole('button', { name: 'Deselect All' }));
    expect(screen.getByRole('button', { name: 'Blogs' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Selected channels' })).toBeNull();
  });

  it('only offers Deselect All while creators are selected, and it clears them', () => {
    renderHome();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Active posts' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Creators' }));
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();

    const alan = screen.getByRole('button', { name: '@Alan' });
    fireEvent.click(alan);
    fireEvent.click(screen.getByRole('button', { name: 'Deselect All' }));
    expect(alan.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Selected creators' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deselect All' })).toBeNull();
  });

  it('opens the menu with Reach as the current section, and closes it again', () => {
    renderHome();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu', hidden: true }));
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reach' }).getAttribute('aria-current')).toBe('page');
    for (const section of ['Money Raised', 'Manage Shop', 'Backers Feedback', 'Payouts']) {
      expect(screen.getByRole('button', { name: section })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the original posts and lists the other media after the YouTube card', () => {
    renderHome();
    const posts = screen.getAllByRole('button').filter(button => button.hasAttribute('aria-pressed')).map(button => button.getAttribute('data-post'));
    expect(posts).toEqual(['wallet', 'consulting', 'discord', 'club', 'blog', 'course', 'thread', 'article', 'podcast']);
  });

  it('reports a bar in its tooltip on hover and dims the others', () => {
    const { container } = renderHome();
    const bars = [...container.querySelectorAll<HTMLElement>('.home-bar')];
    fireEvent.pointerEnter(bars[6]!);
    expect(container.querySelector('.home-tip__date')?.textContent).toBe('Sep 12');
    expect(container.querySelector('.home-tip__value')?.textContent).toBe('640K Views');
    expect(bars[6]!.style.opacity).toBe('1');
    expect(bars[5]!.style.opacity).toBe('0.35');
  });

  it('singles out a hovered slice and adds it under the bar’s total', () => {
    const { container } = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Wallet video' }));
    fireEvent.click(screen.getByRole('button', { name: 'Consulting checklist video' }));
    const bar = [...container.querySelectorAll<HTMLElement>('.home-bar')][6]!;
    const slice = bar.querySelector<HTMLElement>('[data-seg="wallet"]')!;
    const tip = container.querySelector<HTMLElement>('.home-tip')!;

    fireEvent.pointerEnter(bar);
    expect(tip.classList.contains('has-part')).toBe(false);

    fireEvent.pointerEnter(slice);
    expect(slice.classList.contains('is-hot')).toBe(true);
    expect(bar.querySelector('[data-value="wallet"]')!.classList.contains('is-hot')).toBe(true);
    expect(bar.querySelector('[data-seg="consulting"]')!.classList.contains('is-hot')).toBe(false);
    expect(tip.classList.contains('has-part')).toBe(true);
    expect(container.querySelector('.home-tip__value')?.textContent).toBe('640K Views');
    expect(container.querySelector('.home-tip__name')?.textContent).toBe('@Alans’s Tiktok');
    expect(container.querySelector('.home-tip__amount')?.textContent).toBe('420K Views');

    fireEvent.pointerLeave(slice);
    expect(slice.classList.contains('is-hot')).toBe(false);
    expect(tip.classList.contains('has-part')).toBe(false);
  });

  it('slices the full bars by the selected posts and lists them, then clears', () => {
    const { container } = renderHome();
    const wallet = screen.getByRole('button', { name: 'Wallet video' });
    const lastBar = () => [...container.querySelectorAll<HTMLElement>('.home-bar')][6]!;
    const value = () => lastBar().querySelector('.home-bar__values')?.textContent;

    fireEvent.click(wallet);
    expect(wallet.getAttribute('aria-pressed')).toBe('true');
    expect(chart().getAttribute('aria-label')).toContain('2.84M');
    expect(value()).toBe('420K');
    expect(screen.getByRole('list', { name: 'Selected posts' }).textContent).toContain('1.173M Views - 41.3%');
    expect(lastBar().querySelector<HTMLElement>('[data-seg="wallet"]')!.style.height).not.toBe('0%');
    expect(lastBar().querySelector<HTMLElement>('[data-seg="consulting"]')!.style.height).toBe('0%');

    fireEvent.click(wallet);
    expect(value()).toBe('');
    expect(screen.queryByRole('list', { name: 'Selected posts' })).toBeNull();
  });

  it('stacks the labels above a bar with the first post nearest it, skipping empty days', () => {
    const { container } = renderHome();
    for (const name of ['Wallet video', 'Consulting checklist video', 'Discord announcement']) {
      fireEvent.click(screen.getByRole('button', { name }));
    }
    const labels = (slot: number) => [...[...container.querySelectorAll('.home-bar')][slot]!.querySelectorAll('.home-bar__value')].map(node => node.textContent);
    expect(labels(4)).toEqual(['2K', '30K', '200K']);
    expect(labels(6)).toEqual(['150K', '420K']);
  });
});
