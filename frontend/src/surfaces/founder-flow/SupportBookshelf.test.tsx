import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SupportBookshelf } from './SupportBookshelf.js';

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
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(spine).toHaveFocus();
  });
});
