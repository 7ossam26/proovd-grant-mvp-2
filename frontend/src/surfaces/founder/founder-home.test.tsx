import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FounderHomeScreen } from './FounderHome.js';
import { axisStep, formatTotal, HOME_POST_IDS, seriesFor } from './founder-home-data.js';

afterEach(cleanup);

describe('founder home sample data', () => {
  it('matches the design with nothing selected', () => {
    const series = seriesFor('views', 'week', new Set());
    expect(formatTotal(series.total)).toBe('2.84M');
    expect(series.step).toBe(100_000);
    expect(series.labels).toHaveLength(7);
  });

  it('splits each bar across posts without losing any of it', () => {
    const parts = HOME_POST_IDS.map(id => seriesFor('views', 'week', new Set([id])).total);
    expect(Math.abs(parts.reduce((sum, value) => sum + value, 0) - 2_840_000)).toBeLessThan(10);
    expect(parts.every(part => part > 0 && part < 2_840_000)).toBe(true);
  });

  it('keeps the tallest bar near the top of the axis at any scale', () => {
    for (const max of [12, 730, 27_600, 655_000, 4_100_000]) {
      const steps = max / axisStep(max);
      expect(steps).toBeLessThanOrEqual(6.6);
      expect(steps).toBeGreaterThan(2);
    }
  });
});

describe('founder home screen', () => {
  const chart = () => screen.getByRole('img');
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
    expect(bars[5]!.style.opacity).toBe('0.5625');
  });

  it('narrows the chart to the selected posts and restores it when they are cleared', () => {
    renderHome();
    const wallet = screen.getByRole('button', { name: 'Wallet video' });
    fireEvent.click(wallet);
    expect(wallet.getAttribute('aria-pressed')).toBe('true');
    expect(chart().getAttribute('aria-label')).not.toContain('2.84M');
    fireEvent.click(wallet);
    expect(chart().getAttribute('aria-label')).toContain('2.84M');
  });
});
