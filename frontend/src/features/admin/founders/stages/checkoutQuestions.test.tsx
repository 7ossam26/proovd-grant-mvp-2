import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CampaignPageContent } from '@proovd/shared';
import * as edits from './contentEdits.js';
import { CheckoutQuestionsEditor, checkoutQuestionsProblem, linesOf } from './checkoutQuestions.js';
import { PageExtras } from './pageExtras.js';

afterEach(() => vi.restoreAllMocks());

const page = (checkout?: { job: string | null; alternatives: string[]; segments: string[] }) =>
  ({ name: 'Data link', visuals: [], design: { v: 1, brand: null, items: {}, ...(checkout ? { checkout } : {}) } }) as unknown as CampaignPageContent;

const job = () => screen.getByRole('textbox', { name: 'Question 1' });
const alternatives = () => screen.getByRole('textbox', { name: 'Alternatives the Founder named' });
const segments = () => screen.getByRole('textbox', { name: 'Who question 4 offers' });

// The owner: "the questions variables are set by the admin at the same point where the admin sets the campaign page".
describe('The checkout form’s questions, set by Admin (2026-11-20)', () => {
  it('is set under the page with the rest of the campaign page', () => {
    render(<PageExtras campaignId="c1" content={page()} live={false} onSaved={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Checkout questions' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reviews' })).toBeInTheDocument();
  });

  it('says nothing is set yet, takes question 1 whole as Admin writes it, and saves the three parts', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(edits, 'savePageDesign').mockResolvedValue({});
    const onSaved = vi.fn();
    render(<CheckoutQuestionsEditor campaignId="c1" content={page()} live={false} onSaved={onSaved} />);

    expect(screen.getByText('Not set yet')).toBeInTheDocument();
    // Admin writes the whole question (2026-11-30): no wording is put around it, and nothing says how it reads.
    expect(job()).toHaveAttribute('placeholder', 'What do you mostly use today for this?');
    expect(screen.queryByText(/Backers read/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Save checkout questions' })).toBeDisabled();
    // Nothing is there to clear.
    expect(screen.queryByRole('button', { name: 'Clear them' })).toBeNull();

    // Tidied, with one question mark at its end.
    await user.type(job(), 'Which app do  you keep client invoices in');
    await user.type(alternatives(), 'FreshBooks{Enter}  QuickBooks {Enter}{Enter}freshbooks');
    await user.type(segments(), 'Freelancer{Enter}Agency owner{Enter}Bookkeeper');
    await user.click(screen.getByRole('button', { name: 'Save checkout questions' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith(
      'c1',
      { checkout: { job: 'Which app do you keep client invoices in?', alternatives: ['FreshBooks', 'QuickBooks'], segments: ['Freelancer', 'Agency owner', 'Bookkeeper'] } },
      '',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Checkout questions saved. The next backer is asked them.');
  });

  it('shows what the campaign already holds, and clears it again', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(edits, 'savePageDesign').mockResolvedValue({});
    const saved = page({ job: 'stay on one task', alternatives: ['Pomodoro apps', 'A kitchen timer'], segments: ['Student'] });
    render(<CheckoutQuestionsEditor campaignId="c1" content={saved} live={false} onSaved={vi.fn()} />);

    expect(screen.getByText('Set for this campaign')).toBeInTheDocument();
    // Saved before Admin wrote whole questions, it shows as the question backers are asked.
    expect(job()).toHaveValue('What do you mostly use today to stay on one task?');
    expect(alternatives()).toHaveValue('Pomodoro apps\nA kitchen timer');
    expect(segments()).toHaveValue('Student');
    // Nothing has been changed yet, so there is nothing to save.
    expect(screen.getByRole('button', { name: 'Save checkout questions' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Clear them' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('c1', { checkout: null }, ''));
  });

  it('says in words why a list cannot be saved, before anything is sent', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(edits, 'savePageDesign').mockResolvedValue({});
    render(<CheckoutQuestionsEditor campaignId="c1" content={page()} live={false} onSaved={vi.fn()} />);

    await user.type(alternatives(), 'Only one');
    await user.click(screen.getByRole('button', { name: 'Save checkout questions' }));
    expect(screen.getByRole('status')).toHaveTextContent('Name two to four alternatives, or none yet.');
    expect(screen.getByRole('status')).toHaveClass('page-extras__bad');
    expect(save).not.toHaveBeenCalled();

    expect(checkoutQuestionsProblem({ job: '', alternatives: 'a\nb\nc\nd\ne', segments: '' })).toBe('Name at most four alternatives.');
    expect(checkoutQuestionsProblem({ job: '', alternatives: '', segments: '1\n2\n3\n4\n5\n6\n7\n8\n9' })).toBe('List at most eight kinds of people.');
    expect(checkoutQuestionsProblem({ job: '', alternatives: '', segments: 'x'.repeat(61) })).toBe(`“${'x'.repeat(61)}” is over 60 characters. Shorten it.`);
    // No alternatives yet is allowed: the Founder may not have named any.
    expect(checkoutQuestionsProblem({ job: 'stay on one task', alternatives: '', segments: 'Student' })).toBeNull();
    expect(linesOf(' A \n\na\nB  b')).toEqual(['A', 'B b']);
  });

  it('can change once the campaign is live, and then carries its reason', async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(edits, 'savePageDesign').mockResolvedValue({});
    render(<CheckoutQuestionsEditor campaignId="c1" content={page()} live onSaved={vi.fn()} />);

    await user.type(job(), 'How do you stay on one task?');
    await user.click(screen.getByRole('button', { name: 'Save checkout questions' }));
    expect(screen.getByRole('status')).toHaveTextContent('The campaign is live, so say why the questions change now.');
    expect(save).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'Reason for changing the questions' }), 'The Founder named the job after launch.');
    await user.click(screen.getByRole('button', { name: 'Save checkout questions' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('c1', { checkout: { job: 'How do you stay on one task?', alternatives: [], segments: [] } }, 'The Founder named the job after launch.'),
    );
  });

  it('says so when the save is refused, and keeps what was written', async () => {
    const user = userEvent.setup();
    vi.spyOn(edits, 'savePageDesign').mockRejectedValue(new Error('refused'));
    const onSaved = vi.fn();
    render(<CheckoutQuestionsEditor campaignId="c1" content={page()} live={false} onSaved={onSaved} />);

    await user.type(job(), 'stay on one task');
    await user.click(screen.getByRole('button', { name: 'Save checkout questions' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('That could not be saved. Nothing has changed.'));
    expect(job()).toHaveValue('stay on one task');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
