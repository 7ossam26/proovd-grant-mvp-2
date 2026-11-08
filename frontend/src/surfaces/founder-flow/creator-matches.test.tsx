import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatorMatchesScreen, rosterMatch } from './CreatorMatchesStep.js';
import { REFERENCE_CREATOR_MATCHES, readCreatorDecisions } from './creator-matches-reference.js';
import { respondToProposal, requestMeeting, type RosterCreator } from '../founder/api.js';

vi.mock('../founder/api.js', async (original) => ({
  ...await original<typeof import('../founder/api.js')>(),
  respondToProposal: vi.fn(), requestMeeting: vi.fn(),
}));

beforeEach(() => { sessionStorage.clear(); vi.clearAllMocks(); });
afterEach(cleanup);

describe('creator matches', () => {
  it('keeps production photos neutral and blocks accepting incomplete fixed-payment terms', async () => {
    const user = userEvent.setup();
    const finalize = vi.fn();
    const creator = rosterMatch({
      associationId: 'real-id', handle: '@real-creator', channelType: 'social_creator', audienceMetric: null,
      niche: null, bio: null, statusLabel: 'Fixed payment requested', lockedTerms: null, meetingRequest: null,
      openProposal: { versionId: 'fixed-version', versionNumber: 1, awaitingYou: true, bidTotalPercent: null, fixedPaymentRequestCents: '10000', note: '' },
    } satisfies RosterCreator, 0, 10);
    expect(creator.avatar).toBe('');
    expect(creator.terms).not.toContain('10%');
    expect(creator.reviewInDashboard).toBe(true);
    render(<CreatorMatchesScreen campaignId="real" creators={[creator]} demo={false} onFinalize={finalize} />);
    expect(screen.getByRole('button', { name: 'Finalize' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('full compensation details for this offer are unavailable here');
    await user.click(screen.getByRole('button', { name: 'Continue to dashboard' }));
    expect(finalize).toHaveBeenCalledOnce();
    expect(respondToProposal).not.toHaveBeenCalled();
  });

  it('keeps independent decisions while browsing all six profiles and revisiting the screen', async () => {
    const user = userEvent.setup();
    const finalize = vi.fn();
    const view = render(<CreatorMatchesScreen campaignId="a" creators={REFERENCE_CREATOR_MATCHES} demo onFinalize={finalize} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByText('2 / 6 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getByRole('heading', { name: 'Creator 2' })).toBeVisible();
    expect(screen.getByText('3 / 6 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'View David warhul' }));
    expect(screen.getByRole('button', { name: 'Accepted' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Pass' }));
    expect(screen.getByText('2 / 6 Creators Accepted')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'View Creator 6' }));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Finalize' }));
    expect(finalize).toHaveBeenCalledOnce();
    expect(respondToProposal).not.toHaveBeenCalled();
    expect(readCreatorDecisions('a')['reference-david']).toBe('passed');
    expect(readCreatorDecisions('b')).toEqual({});
    view.unmount();
    render(<CreatorMatchesScreen campaignId="a" creators={REFERENCE_CREATOR_MATCHES} demo onFinalize={finalize} />);
    expect(screen.getByRole('button', { name: 'Passed' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('requires the real proposal terms to be reviewed and leaves a failed acceptance retryable', async () => {
    const user = userEvent.setup();
    const creators = [{ ...REFERENCE_CREATOR_MATCHES[0]!, proposalId: 'version-123', terms: '12% creator compensation' }];
    vi.mocked(respondToProposal).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ response: { outcome: 'accepted' } });
    render(<CreatorMatchesScreen campaignId="real" creators={creators} demo={false} onFinalize={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(respondToProposal).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveTextContent('12% creator compensation');
    await user.click(screen.getByRole('button', { name: 'Accept these terms' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t save your choice');
    await user.click(screen.getByRole('button', { name: 'Accept these terms' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('1 / 1 Creators Accepted')).toBeVisible();
    expect(respondToProposal).toHaveBeenLastCalledWith('version-123', { action: 'accept' });
    expect(sessionStorage.getItem('proovd:creator-matches:real')).toBeNull();
  });

  it('never writes sample selections or call requests to a real campaign', async () => {
    const user = userEvent.setup();
    render(<CreatorMatchesScreen campaignId="reference" creators={REFERENCE_CREATOR_MATCHES} demo onFinalize={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Schedule a call' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('This reference profile has no booking link');
    expect(screen.queryByRole('button', { name: 'Request a call' })).not.toBeInTheDocument();
    expect(requestMeeting).not.toHaveBeenCalled();
    expect(respondToProposal).not.toHaveBeenCalled();
  });

  it('sends a real call request with the entered message', async () => {
    const user = userEvent.setup();
    vi.mocked(requestMeeting).mockResolvedValue({ meetingRequest: {} as never });
    render(<CreatorMatchesScreen campaignId="real" creators={[REFERENCE_CREATOR_MATCHES[0]!]} demo={false} onFinalize={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Schedule a call' }));
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Discuss launch timing.');
    await user.click(screen.getByRole('button', { name: 'Request a call' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requestMeeting).toHaveBeenCalledWith('real', 'reference-david', 'Discuss launch timing.');
    expect(screen.getByRole('status')).toHaveTextContent('Your call request has been sent.');
  });
});
