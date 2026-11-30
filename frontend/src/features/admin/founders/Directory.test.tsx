import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Directory } from './Directory.js';
import { squareImage } from '../../../lib/squareImage.js';

vi.mock('../../../lib/squareImage.js', () => ({ squareImage: vi.fn() }));

type SeenRequest = { url: string; method: string; body: Record<string, unknown> | null };
let requests: SeenRequest[] = [];

function response(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

beforeEach(() => {
  requests = [];
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    requests.push({ url, method, body });

    if (url.endsWith('/api/admin/founders') && method === 'GET') {
      return response(200, { founders: [] });
    }
    if (url.endsWith('/api/admin/founders') && method === 'POST') {
      return response(201, {
        prospectId: 'prospect-1',
        campaignId: 'campaign-1',
        draftId: 'draft-1',
      });
    }
    if (url.includes('/api/admin/founders/') && method === 'PUT') {
      return response(200, { ok: true });
    }
    return response(404, { error: 'not_found', title: 'No stub' });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Admin Founder creation', () => {
  it('shows uploaded photos, preset avatars and initials beside founder names', async () => {
    const photo = 'data:image/png;base64,AAAA';
    const founders = [
      { legalName: 'Braden', avatar: photo },
      { legalName: 'Maya', avatar: 'preset:02' },
      { legalName: 'Sam', avatar: null },
    ].map(founder => ({ ...founder, prospectId: founder.legalName, typeLabel: 'Proposed', workflowStatus: 'Invited' }));
    vi.stubGlobal('fetch', async () => response(200, { founders }));
    render(<Directory onOpenFounder={vi.fn()} />);
    const cell = async (name: string) => (await screen.findByText(name)).closest('button')!;
    expect((await cell('Braden')).querySelector('img')).toHaveAttribute('src', photo);
    expect((await cell('Maya')).querySelector('img')).toHaveAttribute('src', '/assets/avatars/cutout-02.webp');
    expect(within(await cell('Sam')).getByText('S')).toBeInTheDocument();
  });

  it('creates the Founder draft and leaves invitation delivery to the Invite stage', async () => {
    const user = userEvent.setup();
    const openFounder = vi.fn();
    render(<Directory onOpenFounder={openFounder} />);

    await user.click(await screen.findByRole('button', { name: 'Create Founder' }));
    const dialog = screen.getByRole('dialog', { name: 'Create Founder' });
    await user.type(within(dialog).getByLabelText('Founder name'), 'Maya Hassan');
    await user.type(within(dialog).getByLabelText('Email'), 'maya@example.com');
    await user.type(within(dialog).getByLabelText('Business'), 'Maya Labs');
    const owner = within(dialog).getByLabelText('Owner');
    const phone = within(dialog).getByLabelText('Phone');
    fireEvent.change(phone, { target: { value: '+1 (325) 460-415222' } });
    expect(phone).toHaveValue('');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('10 digits');
    expect(
      within(owner).getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Seif', 'Ziad', 'Hoss', 'Me5a']);
    expect(owner).toHaveValue('Seif');
    await user.selectOptions(owner, 'Ziad');
    expect(within(dialog).queryByLabelText('Campaign type')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Invitation source')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('What Proovd understood')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /send invite/i })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Create Founder' }));

    await screen.findByText('Founder and first campaign created');

    const create = requests.find(
      (request) =>
        request.url.endsWith('/api/admin/founders') && request.method === 'POST',
    );
    expect(create?.body).toEqual({
      legalName: 'Maya Hassan',
      email: 'maya@example.com',
      productName: 'Maya Labs',
      internalOwner: 'Ziad',
    });
    expect(requests.some((request) => request.url.includes('create-and-invite'))).toBe(false);
    expect(requests.some((request) => /\/send$/.test(request.url))).toBe(false);
    expect(requests.some(request => request.url.endsWith('/avatar-suggestion'))).toBe(false);
    await waitFor(() => expect(openFounder).toHaveBeenCalledWith('prospect-1'));
  });

  it('previews a pasted photo and saves it on the newly created draft', async () => {
    const user = userEvent.setup();
    const openFounder = vi.fn();
    const image = 'data:image/webp;base64,UklGRg==';
    vi.mocked(squareImage).mockResolvedValue(image);
    render(<Directory onOpenFounder={openFounder} />);
    await user.click(await screen.findByRole('button', { name: 'Create Founder' }));
    const form = within(screen.getByRole('dialog', { name: 'Create Founder' }));
    await user.type(form.getByLabelText('Founder name'), 'Maya Hassan');
    await user.type(form.getByLabelText('Email'), 'maya@example.com');
    await user.type(form.getByLabelText('Business'), 'Maya Labs');
    const paste = form.getByRole('textbox', { name: 'Paste a picture or image link' });
    await user.click(paste);
    await user.paste('https://yt3.ggpht.com/profile');
    expect(form.getByRole('button', { name: 'Create Founder' })).toBeDisabled();
    const file = new File(['copied image'], 'clipboard.png', { type: 'image/png' });
    fireEvent.paste(paste, { clipboardData: { files: [file], getData: () => 'https://example.com/picture' } });
    expect(await form.findByRole('img', { name: 'The picture prepared for Maya' })).toHaveAttribute('src', image);
    expect(squareImage).toHaveBeenCalledWith(file);
    expect(requests.some(request => request.method !== 'GET')).toBe(false);
    await user.click(form.getByRole('button', { name: 'Create Founder' }));
    await waitFor(() => expect(openFounder).toHaveBeenCalledWith('prospect-1'));
    expect(requests.filter(request => request.url.endsWith('/avatar-suggestion'))).toEqual([
      { method: 'PUT', url: '/api/admin/founders/draft-1/avatar-suggestion', body: { image } },
    ]);
  });
});

describe('Admin Founder bulk deletion', () => {
  const founder = (id: string, legalName: string, email: string) => ({
    prospectId: id,
    legalName,
    email,
    businessName: `${legalName} Co`,
    campaignCount: 1,
    typeLabel: 'Idea Campaign',
    lifecycle: 'Campaign setup',
    workflowStage: null,
    workflowStatus: 'Building campaign',
    owner: 'Seif',
    lastActiveAt: null,
    searchText: `${legalName} ${email}`,
    currentCampaign: null,
    setup: { stage: 'Draft' },
  });

  let founders: ReturnType<typeof founder>[] = [];
  /** Per-prospect answers for DELETE; anything unlisted succeeds. */
  let deleteAnswers: Record<string, { status: number; body: unknown }> = {};

  beforeEach(() => {
    founders = [
      founder('p-1', 'Ada One', 'ada@example.com'),
      founder('p-2', 'Ben Two', 'ben@example.com'),
      founder('p-3', 'Cy Three', 'cy@example.com'),
    ];
    deleteAnswers = {};
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
      requests.push({ url, method, body });
      if (url.endsWith('/api/admin/founders') && method === 'GET') {
        return response(200, { founders });
      }
      const match = /\/api\/admin\/founders\/([^/]+)$/.exec(url);
      if (match && method === 'DELETE') {
        const id = decodeURIComponent(match[1] ?? '');
        const answer = deleteAnswers[id];
        if (answer) return response(answer.status, answer.body);
        founders = founders.filter((row) => row.prospectId !== id);
        return response(200, { deleted: true, email: body?.['confirmationEmail'] });
      }
      return response(404, { error: 'not_found', title: 'No stub' });
    });
  });

  const deletes = () => requests.filter((request) => request.method === 'DELETE');

  async function selectAndOpen(user: ReturnType<typeof userEvent.setup>, names: string[]) {
    for (const name of names) {
      await user.click(await screen.findByRole('checkbox', { name: `Select ${name}` }));
    }
    await user.click(screen.getByRole('button', { name: `Delete ${names.length} selected` }));
    return screen.getByRole('dialog', { name: 'Permanently delete Founders' });
  }

  it('deletes each selected Founder through its own recorded delete', async () => {
    const user = userEvent.setup();
    render(<Directory onOpenFounder={vi.fn()} />);

    const dialog = await selectAndOpen(user, ['Ada One', 'Cy Three']);
    const list = within(dialog).getByRole('list', { name: 'Founders to delete' });
    expect(within(list).getByText('Ada One')).toBeInTheDocument();
    expect(within(list).getByText('Cy Three')).toBeInTheDocument();
    expect(within(list).queryByText('Ben Two')).not.toBeInTheDocument();

    const submit = within(dialog).getByRole('button', { name: 'Delete 2 Founders permanently' });
    await user.type(within(dialog).getByLabelText('Type delete 2 founders to confirm'), 'delete 2 founders');
    expect(submit).toBeDisabled(); // the reason is still missing
    await user.type(within(dialog).getByLabelText('Required deletion reason'), 'Test data');
    await user.click(submit);

    await screen.findByText('2 Founders deleted permanently');
    expect(deletes().map((request) => [request.url, request.body])).toEqual([
      ['/api/admin/founders/p-1', { confirmationEmail: 'ada@example.com', reason: 'Test data' }],
      ['/api/admin/founders/p-3', { confirmationEmail: 'cy@example.com', reason: 'Test data' }],
    ]);
    await waitFor(() => expect(screen.queryByText('Ada One')).not.toBeInTheDocument());
    expect(screen.getByText('Ben Two')).toBeInTheDocument();
    expect(screen.getByText('Select all shown')).toBeInTheDocument();
  });

  it('keeps going past a protected Founder and reports it', async () => {
    deleteAnswers['p-1'] = {
      status: 409,
      body: {
        error: 'deletion_blocked',
        title: 'That Founder was not deleted',
        whatHappened: 'A protected related record prevented permanent deletion. Nothing was deleted.',
      },
    };
    const user = userEvent.setup();
    render(<Directory onOpenFounder={vi.fn()} />);

    const dialog = await selectAndOpen(user, ['Ada One', 'Ben Two']);
    await user.type(within(dialog).getByLabelText('Type delete 2 founders to confirm'), 'Delete 2 Founders');
    await user.type(within(dialog).getByLabelText('Required deletion reason'), 'Test data');
    await user.click(within(dialog).getByRole('button', { name: 'Delete 2 Founders permanently' }));

    const report = await screen.findByRole('dialog', { name: 'Founders not deleted' });
    expect(within(report).getByText('1 of 2 deleted')).toBeInTheDocument();
    expect(within(report).getByText(/protected related record/)).toBeInTheDocument();
    expect(deletes()).toHaveLength(2);

    await user.click(within(report).getByRole('button', { name: 'Done' }));
    await screen.findByText('1 Founder deleted permanently; 1 not deleted');
    expect(screen.getByRole('checkbox', { name: 'Select Ada One' })).toBeChecked();
  });

  it('stops when a refusal would apply to every remaining Founder', async () => {
    deleteAnswers['p-1'] = {
      status: 401,
      body: { error: 'reauth_required', title: 'Sign in again', whatHappened: 'Your admin session expired.' },
    };
    const user = userEvent.setup();
    render(<Directory onOpenFounder={vi.fn()} />);

    await user.click(await screen.findByRole('checkbox', { name: 'Select all shown' }));
    await user.click(screen.getByRole('button', { name: 'Delete 3 selected' }));
    const dialog = screen.getByRole('dialog', { name: 'Permanently delete Founders' });
    await user.type(within(dialog).getByLabelText('Type delete 3 founders to confirm'), 'delete 3 founders');
    await user.type(within(dialog).getByLabelText('Required deletion reason'), 'Test data');
    await user.click(within(dialog).getByRole('button', { name: 'Delete 3 Founders permanently' }));

    const report = await screen.findByRole('dialog', { name: 'Founders not deleted' });
    expect(within(report).getByText('0 of 3 deleted')).toBeInTheDocument();
    expect(within(report).getByText(/Your admin session expired/)).toBeInTheDocument();
    expect(within(report).getAllByText('Not attempted')).toHaveLength(2);
    expect(deletes()).toHaveLength(1);
  });
});
