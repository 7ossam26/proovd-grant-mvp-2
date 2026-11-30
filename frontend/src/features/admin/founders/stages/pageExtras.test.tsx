import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CampaignPageContent } from '@proovd/shared';
import * as edits from './contentEdits.js';
import { ProductShotsEditor, UpdatesEditor, WorkflowShotEditor } from './pageExtras.js';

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

// The owner's ask of 2026-11-20: "from admin you should be able to replace this pic" — the picture in the page's
// "Keep the moment" section, which was always the Founder's first product shot.
describe('The picture in “Keep the moment” (2026-11-20)', () => {
  const visual = (id: string, kind = 'image') => ({ id, src: `/x/${id}`, kind, width: 800, height: 600, alt: 'Shot', title: null, body: null });
  const now = () => screen.getByAltText('The picture in “Keep the moment” now');

  it('shows the Founder’s first picture until Admin puts another there, as its own kind of upload', async () => {
    const user = userEvent.setup();
    const upload = vi.spyOn(edits, 'uploadFile').mockResolvedValue();
    const onSaved = vi.fn();
    // A video is never the default: the page takes the first product visual that is a picture.
    const content = page({ visuals: [visual('clip', 'video'), visual('v1'), visual('v2')], workflowShot: null } as never);
    render(<WorkflowShotEditor campaignId="c1" content={content} live={false} onSaved={onSaved} />);

    expect(screen.getByText('The Founder’s first product shot')).toBeInTheDocument();
    expect(now()).toHaveAttribute('src', '/x/v1');
    // Nothing of Admin's is there yet, so there is nothing to take off.
    expect(screen.queryByRole('button', { name: 'Use the default again' })).toBeNull();

    await user.upload(screen.getByLabelText('How it works picture file'), new File(['a'], 'hero.png', { type: 'image/png' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls.map((call) => [call[0], (call[1] as File).name, call[2], call[3]])).toEqual([['c1', 'hero.png', 'workflow_shot', '']]);
    expect(screen.getByRole('status')).toHaveTextContent('Picture replaced. The page shows it now.');
  });

  it('shows Admin’s picture once set, and takes it off again to go back to the default', async () => {
    const user = userEvent.setup();
    const remove = vi.spyOn(edits, 'removeRow').mockResolvedValue({});
    const onSaved = vi.fn();
    const content = page({ visuals: [visual('v1')], workflowShot: { id: 'w1', src: '/x/w1', alt: 'Data link, product shot', width: 900, height: 1200 } } as never);
    render(<WorkflowShotEditor campaignId="c1" content={content} live={false} onSaved={onSaved} />);

    expect(screen.getByText('Replaced with your picture')).toBeInTheDocument();
    expect(now()).toHaveAttribute('src', '/x/w1');

    await user.click(screen.getByRole('button', { name: 'Use the default again' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('c1', 'upload', 'w1', ''));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status')).toHaveTextContent('Your picture is off the page. It shows the Founder’s first product shot again.');
  });

  it('refuses a file that is not a picture, says when an upload fails, and says there is no product shot when there is nothing else', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const upload = vi.spyOn(edits, 'uploadFile').mockRejectedValue(new Error('refused'));
    const onSaved = vi.fn();
    render(<WorkflowShotEditor campaignId="c1" content={page()} live={false} onSaved={onSaved} />);
    expect(screen.getByText('No product shot yet')).toBeInTheDocument();
    expect(screen.queryByAltText('The picture in “Keep the moment” now')).toBeNull();
    expect(screen.getByText('The page shows a placeholder until the Founder adds a product shot.')).toBeInTheDocument();

    const picker = screen.getByLabelText('How it works picture file');
    await user.upload(picker, new File(['x'], 'demo.mp4', { type: 'video/mp4' }));
    expect(screen.getByRole('status')).toHaveTextContent('demo.mp4 is not a PNG, JPEG, WebP or GIF.');
    expect(upload).not.toHaveBeenCalled();

    await user.upload(picker, new File(['x'], 'again.png', { type: 'image/png' }));
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('That could not be saved. Nothing has changed.'));
    expect(screen.getByRole('status')).toHaveClass('page-extras__bad');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('offers nothing to change once the campaign is live', () => {
    const content = page({ workflowShot: { id: 'w1', src: '/x/w1', alt: 'Shot', width: 900, height: 1200 } } as never);
    render(<WorkflowShotEditor campaignId="c1" content={content} live onSaved={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Replace picture' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use the default again' })).toBeDisabled();
    expect(screen.getByText(/The campaign is live\. This picture changes before launch/)).toBeInTheDocument();
  });
});
