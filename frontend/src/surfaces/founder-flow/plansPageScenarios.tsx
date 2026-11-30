/**
 * What the founder flow's plans page does, on a desktop (PlansDesk) and on a phone
 * (PlansPocket): the design the owner approved on 2026-11-30. Each page's test file runs
 * these against its own page (plans-desk.test.tsx, plans-editor.phone.test.tsx).
 */
import { useState, type ComponentType } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhonePlan } from './PlansPhone.js';

export type PlansPageProps = {
  campaignId: string; plans: PhonePlan[]; busy: boolean; error: string | null; held: boolean;
  locked?: boolean; lockedNote?: string;
  onPatch: (patch: Partial<PhonePlan>) => void; onPatchAt?: (index: number, patch: Partial<PhonePlan>) => void;
  onRemoveAt?: (index: number) => void; onHighlight?: (index: number) => void;
  onAdd: () => void; onNext: () => void; onRemove: () => void; onBack: () => void;
};

export const blank: PhonePlan = { title: '', price: '', afterLaunchPrice: '', billing: 'month', body: '', commitment: '', date: '' };
export const filled: PhonePlan = { title: 'Founding Backer', price: '89', afterLaunchPrice: '119', billing: 'month', body: 'Early access — Try new features first', commitment: 'For early supporters', date: '' };

const BILLING_WORDS = { month: 'Every month', year: 'Every year', both: 'Monthly & yearly' } as const;
/** Billed: the phone's own picker, or the desktop's Proovd menu (PlansBilledMenu, 2026-11-30). */
function pickBilling(value: keyof typeof BILLING_WORDS) {
  const control = screen.getByLabelText('How often it’s billed');
  if (control instanceof HTMLSelectElement) { fireEvent.change(control, { target: { value } }); return; }
  fireEvent.keyDown(control, { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitemradio', { name: BILLING_WORDS[value] }));
}
function billedShows(value: keyof typeof BILLING_WORDS) {
  const control = screen.getByLabelText('How often it’s billed');
  if (control instanceof HTMLSelectElement) expect(control).toHaveValue(value);
  else expect(control).toHaveTextContent(BILLING_WORDS[value]);
}

export function describePlansPage(name: string, Page: ComponentType<PlansPageProps>) {
  /** The page wired to plain state, the way RewardsStep feeds it. */
  function Harness({ start, onNext = () => {}, locked = false }: { start: PhonePlan[]; onNext?: () => void; locked?: boolean }) {
    const [plans, setPlans] = useState(start);
    const patchAt = (i: number, patch: Partial<PhonePlan>) => setPlans((current) => current.map((p, j) => (j === i ? { ...p, ...patch } : p)));
    return <Page campaignId="c1" plans={plans} busy={false} error={null} held={false} locked={locked} lockedNote={locked ? 'Your campaign is live, so its plans can’t be changed here.' : undefined}
      onPatch={(patch) => patchAt(0, patch)} onPatchAt={patchAt}
      onRemoveAt={(i) => setPlans((current) => current.filter((_, j) => j !== i))}
      onHighlight={(i) => setPlans((current) => { const next = [...current]; [next[1], next[i]] = [next[i]!, next[1]!]; return next; })}
      onAdd={() => setPlans((current) => [...current, { ...blank }])} onNext={onNext} onRemove={() => {}} onBack={() => {}} />;
  }
  const preview = () => screen.getByRole('switch', { name: /preview live/i });

  describe(name, () => {
    it('starts with one plan, and shows the campaign’s cards only behind Preview live', () => {
      render(<Harness start={[{ ...blank }]} />);
      expect(screen.getByRole('heading', { name: 'Set your plans' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add plan' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Preorder now. Pay less.' })).not.toBeInTheDocument();
      fireEvent.click(preview());
      expect(preview()).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('heading', { name: 'Preorder now. Pay less.' })).toBeInTheDocument();
      fireEvent.click(preview());
      expect(screen.queryByRole('heading', { name: 'Preorder now. Pay less.' })).not.toBeInTheDocument();
    });

    it('writes perks as lines: each has an optional describe line, Enter starts the next, Backspace on an empty one removes it', () => {
      render(<Harness start={[{ ...filled }]} />);
      expect(screen.getByLabelText('Perk 1')).toHaveValue('Early access');
      expect(screen.getByLabelText('Describe perk 1 (optional)')).toHaveValue('Try new features first');
      expect(screen.getByLabelText('Describe perk 1 (optional)')).toHaveAttribute('placeholder', 'Describe feature (optional)');
      fireEvent.keyDown(screen.getByLabelText('Perk 1'), { key: 'Enter' });
      expect(screen.getByLabelText('Perk 2')).toHaveValue('');
      expect(screen.getByLabelText('Perk 2')).toHaveFocus();
      fireEvent.change(screen.getByLabelText('Perk 2'), { target: { value: 'Priority support' } });
      fireEvent.keyDown(screen.getByLabelText('Describe perk 2 (optional)'), { key: 'Enter' });
      expect(screen.getByLabelText('Perk 3')).toHaveFocus();
      fireEvent.keyDown(screen.getByLabelText('Perk 3'), { key: 'Backspace' });
      expect(screen.queryByLabelText('Perk 3')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Perk 2')).toHaveFocus();
      expect(screen.getByLabelText('Perk 2')).toHaveValue('Priority support');
    });

    it('adds a perk from “Add a perk”, and tidies an empty one away when focus leaves the list', () => {
      render(<Harness start={[{ ...filled }]} />);
      fireEvent.click(screen.getByRole('button', { name: 'Add a perk' }));
      expect(screen.getByLabelText('Perk 2')).toHaveValue('');
      expect(screen.getByLabelText('Perk 2')).toHaveFocus();
      fireEvent.focusOut(screen.getByLabelText('Perk 2'), { relatedTarget: screen.getByLabelText('Plan name') });
      expect(screen.queryByLabelText('Perk 2')).not.toBeInTheDocument();
    });

    it('takes the grey Next to the first missing field, and continues once every plan will save', () => {
      const next = vi.fn();
      render(<Harness start={[{ ...filled, commitment: '' }]} onNext={next} />);
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(next).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Who this plan is for')).toHaveFocus();
      expect(screen.getByText('Needed to continue')).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Who this plan is for'), { target: { value: 'For early supporters' } });
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(next).toHaveBeenCalledOnce();
    });

    it('starts every plan at $15, and asks for a regular price at least the campaign price', () => {
      const next = vi.fn();
      const { unmount } = render(<Harness start={[{ ...filled, price: '10', afterLaunchPrice: '20' }]} onNext={next} />);
      expect(screen.getByText('At least $15')).toBeInTheDocument();
      expect(screen.getByLabelText('Campaign price')).toHaveAttribute('aria-invalid', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(next).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Campaign price')).toHaveFocus();
      fireEvent.change(screen.getByLabelText('Campaign price'), { target: { value: '15' } });
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(next).toHaveBeenCalledOnce();
      unmount();
      render(<Harness start={[{ ...filled, afterLaunchPrice: '50' }]} />);
      expect(screen.getByText('At least $89')).toBeInTheDocument();
      expect(screen.getByLabelText('Price after')).toHaveAttribute('aria-invalid', 'true');
    });

    it('says how often it is billed: every month, every year, or both, yearly at twelve times the monthly prices', () => {
      const next = vi.fn();
      render(<Harness start={[{ ...filled }]} onNext={next} />);
      expect(screen.getAllByText('/mo')).toHaveLength(2);
      pickBilling('year');
      expect(screen.getAllByText('/yr')).toHaveLength(2);
      // Both (2026-11-30): the prices stay monthly, and the campaign price by the year is said under them.
      pickBilling('both');
      expect(screen.getAllByText('/mo')).toHaveLength(2);
      billedShows('both');
      expect(screen.getByText('$1,068/yr')).toBeInTheDocument();
      // Only the campaign's yearly price: the price after is not repeated there.
      expect(screen.queryByText(/after the campaign|\/yr after/)).toBeNull();
      expect(screen.queryByRole('option', { name: /Custom/ })).toBeNull();
      // The live preview has the campaign page's Monthly / Yearly toggle for it.
      fireEvent.click(preview());
      expect(screen.getByRole('button', { name: 'Monthly' })).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Yearly' }));
      expect(screen.getByText('$1,068')).toBeInTheDocument();
      fireEvent.click(preview());
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(next).toHaveBeenCalledOnce();
    });

    it('adds a plan, makes another one the highlighted plan from the switch at its end, and removes one', () => {
      render(<Harness start={[{ ...filled }]} />);
      fireEvent.click(screen.getByRole('button', { name: 'Add plan' }));
      expect(screen.getAllByRole('tab')).toHaveLength(2);
      expect(screen.getByRole('tab', { name: 'Plan 2' })).toHaveAttribute('aria-selected', 'true');
      // The second plan is the highlighted one: its tab says so in Proovd green, and its switch is on.
      expect(screen.getByRole('tab', { name: 'Plan 2' })).toHaveAttribute('data-highlighted');
      expect(screen.getByRole('switch', { name: 'Highlight Plan 2' })).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(screen.getByRole('tab', { name: 'Founding Backer' }));
      expect(screen.getByRole('switch', { name: 'Highlight Founding Backer' })).toHaveAttribute('aria-checked', 'false');
      fireEvent.click(screen.getByRole('switch', { name: 'Highlight Founding Backer' }));
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Plan 1', 'Founding Backer']);
      expect(screen.getByRole('tab', { name: 'Founding Backer' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Founding Backer' })).toHaveAttribute('data-highlighted');
      expect(screen.getByRole('switch', { name: 'Highlight Founding Backer' })).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Remove Founding Backer' }));
      expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('switch', { name: /^Highlight/ })).not.toBeInTheDocument();
    });

    it('shows a live campaign’s plans read-only, says why, and lets Next move on without saving (2026-11-30)', () => {
      const next = vi.fn();
      render(<Harness start={[{ ...filled, commitment: '' }, { ...filled, title: 'Max' }]} onNext={next} locked />);
      expect(screen.getByRole('note')).toHaveTextContent('Your campaign is live, so its plans can’t be changed here.');
      expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('switch', { name: /^Highlight/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add plan', hidden: false })?.hasAttribute('disabled') ?? true).toBe(true);
      // An unfinished plan doesn't hold it up: nothing is saved, Next just continues.
      expect(screen.getByRole('button', { name: 'Next' })).not.toHaveAttribute('aria-disabled');
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(next).toHaveBeenCalledOnce();
    });
  });
}
