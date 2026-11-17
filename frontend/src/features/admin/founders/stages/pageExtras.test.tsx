import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CampaignPageContent } from '@proovd/shared';
import * as edits from './contentEdits.js';
import { ProductShotsEditor, UpdatesEditor } from './pageExtras.js';

afterEach(() => vi.restoreAllMocks());

const page = (extra: Partial<CampaignPageContent> = {}) =>
  ({ name: 'Data link', visuals: [], design: { v: 1, brand: null, items: {} }, ...extra }) as unknown as CampaignPageContent;

describe('Updates on the campaign page (2026-11-17)', () => {
  it('starts from the page’s samples and saves what Admin keeps, in order', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(edits, 'savePageDesign').mockResolvedValue({});
    const onSaved = vi.fn();
    render(<UpdatesEditor campaignId="c1" content={page()} live={false} onSaved={onSaved} />);
    expect(screen.getByText(/3 updates · the page’s samples/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove update 2' }));
    await user.click(screen.getByRole('button', { name: 'Add update' }));
    await user.type(screen.getByRole('textbox', { name: 'Update 1 title' }), 'We hit 40 preorders');
    await user.click(screen.getByRole('button', { name: 'Save updates' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const items = (save.mock.calls[0]![1] as { updates: { items: Array<{ title: string; date: string }> } }).updates.items;
    expect(items.map((item) => item.title)).toEqual(['We hit 40 preorders', 'A closer look at the editor', 'Start small. Follow the build.']);
    expect(items[0]!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('says which update needs a title, and can go back to the samples', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(edits, 'savePageDesign').mockResolvedValue({});
    const saved = page({ design: { v: 1, brand: null, items: {}, updates: { items: [{ title: 'Ours', date: '2026-11-15', lead: '', body: '' }] } } } as never);
    render(<UpdatesEditor campaignId="c1" content={saved} live={false} onSaved={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Add update' }));
    await user.click(screen.getByRole('button', { name: 'Save updates' }));
    expect(screen.getByRole('status')).toHaveTextContent('Give update 1 a title, or remove it.');
    expect(save).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Use the samples again' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('c1', { updates: null }));
  });
});

describe('Product shots on Application review (2026-11-17)', () => {
  const shot = (id: string) => ({ id, src: `/x/${id}.png`, kind: 'image', width: 800, height: 800, alt: 'Shot', title: null, body: null });

  it('uploads the shots Admin picks, one after another, then reloads the page', async () => {
    const user = userEvent.setup();
    const upload = vi.spyOn(edits, 'uploadFile').mockResolvedValue();
    const onSaved = vi.fn();
    render(<ProductShotsEditor campaignId="c1" content={page()} live={false} onSaved={onSaved} />);
    expect(screen.getByText(/No product shots yet/)).toBeInTheDocument();

    const files = [new File(['a'], 'a.png', { type: 'image/png' }), new File(['b'], 'b.mp4', { type: 'video/mp4' })];
    await user.upload(screen.getByLabelText('Product shot files'), files);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls.map((call) => [call[0], (call[1] as File).name, call[2]])).toEqual([['c1', 'a.png', 'visual'], ['c1', 'b.mp4', 'visual']]);
    expect(screen.getByRole('status')).toHaveTextContent('2 product shots added.');
  });

  it('refuses a file the page cannot show, and removes a shot', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const upload = vi.spyOn(edits, 'uploadFile').mockResolvedValue();
    const remove = vi.spyOn(edits, 'removeRow').mockResolvedValue({});
    render(<ProductShotsEditor campaignId="c1" content={page({ visuals: [shot('v1'), shot('v2')] } as never)} live={false} onSaved={vi.fn()} />);

    await user.upload(screen.getByLabelText('Product shot files'), new File(['x'], 'notes.pdf', { type: 'application/pdf' }));
    expect(screen.getByRole('status')).toHaveTextContent('notes.pdf is not a PNG, JPEG, WebP, GIF, MP4 or MOV.');
    expect(upload).not.toHaveBeenCalled();

    await user.click(within(screen.getByRole('list')).getByRole('button', { name: 'Remove shot 2' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('c1', 'upload', 'v2', ''));
  });

  it('offers nothing to change once the campaign is live', () => {
    render(<ProductShotsEditor campaignId="c1" content={page({ visuals: [shot('v1')] } as never)} live onSaved={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Add product shots' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Remove shot/ })).toBeNull();
  });
});
