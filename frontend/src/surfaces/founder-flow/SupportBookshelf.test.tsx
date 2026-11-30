import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SupportBookshelf } from './SupportBookshelf.js';
import { PlansGuide } from './PlansGuide.js';

afterEach(() => {cleanup();vi.restoreAllMocks();});
describe('support book reader', () => {
  it.each(['interview','socials','last-look','details','fee'])('does not put a shelf on %s',pageId => {
    render(<SupportBookshelf pageId={pageId} param="campaign" />);
    expect(screen.queryByRole('complementary')).toBeNull();
  });
  it('opens the real topic as a book and closes with Escape, restoring focus to its spine', async () => {
    vi.spyOn(window,'matchMedia').mockReturnValue({matches:true} as MediaQueryList);
    render(<SupportBookshelf pageId="story" param="campaign" />);
    const spine = screen.getByRole('button',{name:'Open Find your competition'});
    await userEvent.click(spine);
    const dialog = await screen.findByRole('dialog',{name:'Find your competition'});
    await waitFor(() => expect(dialog).toHaveAttribute('data-reader-state','open'));
    expect(dialog).toHaveTextContent('Name the alternatives people use today');
    expect(dialog).not.toHaveTextContent('Lorem ipsum');
    expect(dialog).toHaveTextContent('Page 1 of 2');
    expect(screen.queryByText('Need a hand?')).toBeNull();
    await userEvent.click(screen.getByRole('button',{name:'Next page'}));
    expect(dialog).toHaveTextContent('Page 2 of 2');
    expect(dialog).toHaveTextContent('Need a hand?');
    await userEvent.click(screen.getByRole('button',{name:'Previous page'}));
    expect(dialog).toHaveTextContent('Name the alternatives people use today');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(spine).toHaveFocus();
  });
  it('opens both pages of the Rewards guide together from the phone prompt and shelf', async () => {
    vi.spyOn(window,'matchMedia').mockReturnValue({matches:true} as MediaQueryList);
    render(<PlansGuide campaignId="campaign" />);
    for (const name of ['Read Features that sell more', 'Open Features that sell more']) {
      await userEvent.click(screen.getByRole('button',{name}));
      const book = await screen.findByRole('dialog',{name:'Features that sell more'});
      await waitFor(() => expect(book).toHaveAttribute('data-reader-state','open'));
      expect(book).not.toHaveAttribute('data-single');
      expect(book).toHaveTextContent('Need a hand?');
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });
});
