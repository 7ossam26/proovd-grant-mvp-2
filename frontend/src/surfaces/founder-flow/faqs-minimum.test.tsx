/**
 * The FAQ editor's suggested questions and its minimum (2026-11-30, the owner: "make it a requirement the user adds at
 * least 3 FAQs and make the ones on the left prefill the answer too").
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { FaqScreen, type FaqStore } from './FaqsStep.js';

function setup(faqs: { id: string; question: string; answer: string }[] = []) {
  let n = 0;
  const store: FaqStore = { save: vi.fn(async () => ({ id: `saved-${++n}` })), remove: vi.fn(async () => {}) };
  const onNext = vi.fn();
  render(<MemoryRouter><FaqScreen campaignId="c1" faqs={faqs} walkthrough={false} locked={false} store={store} onBack={() => {}} onNext={onNext} /></MemoryRouter>);
  return { store, onNext };
}

describe('the FAQ editor', () => {
  it('fills a suggested question’s answer too', async () => {
    const { store } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Can I cancel my pre-order\?/ }));
    expect(screen.getByLabelText('FAQ 1 Title')).toHaveValue('Can I cancel my pre-order?');
    expect((screen.getByLabelText('FAQ 1 Body') as HTMLTextAreaElement).value).toMatch(/^Yes\. Cancel before preorders close/);
    // A whole question, so it is kept.
    await waitFor(() => expect(store.save).toHaveBeenCalled(), { timeout: 3000 });
  });

  it('needs three questions with answers before it moves on, and says so', async () => {
    const { onNext } = setup([{ id: 'a', question: 'Is it on iPhone?', answer: 'Yes.' }]);
    expect(screen.getByRole('button', { name: 'Next — set up your community' })).toHaveAttribute('data-short');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Next — set up your community' })); });
    expect(onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least 3 questions with answers. You have 1.');
    // Nothing opens by itself (2026-12-01, the owner): the suggestions or "Add a question" do that.
    expect(screen.queryByLabelText('FAQ 3 Title')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /When will I get access\?/ }));
    fireEvent.click(screen.getByRole('button', { name: /What do I get for preordering\?/ }));
    expect(screen.getByRole('button', { name: 'Next — set up your community' })).not.toHaveAttribute('data-short');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Next — set up your community' })); });
    await waitFor(() => expect(onNext).toHaveBeenCalledOnce());
  });
});
