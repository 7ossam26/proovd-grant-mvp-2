import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PlansEditor } from './PlansEditor.js';
vi.mock('./FlowPage.js', () => ({ HelpDrawer: ({ trigger }: { trigger: React.ReactNode }) => trigger, flowDirection: () => 1 }));
vi.mock('./SupportBookReader.js', () => ({ SupportBookReader: () => null }));

// A phone: the flow's 600px breakpoint matches.
const original = window.matchMedia;
beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('(max-width: 600px)'), media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => { window.matchMedia = original; });

const empty = { title: '', price: '', afterLaunchPrice: '', body: '', commitment: '', date: '' };
const starter = { title: 'Starter', price: '25', afterLaunchPrice: '', body: 'Exports', commitment: 'For trying it out', date: '' };
const pro = { title: 'Pro', price: '49', afterLaunchPrice: '', body: 'Seats', commitment: 'For teams', date: '' };
const props = () => ({ campaignId: 'test', index: 0, busy: false, error: null, onPatch: vi.fn(), onAdd: vi.fn(), onNext: vi.fn(), onMove: vi.fn(), onRemove: vi.fn(), onBack: vi.fn() });

describe('plans on a phone, in the flow', () => {
  it('shows one plan with no tabs, and a grey Next that goes to what is missing', () => {
    const p = props();
    render(<PlansEditor flow {...p} card={empty} plans={[empty]} count={1} />);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add plan' })).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(next);
    expect(p.onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Plan name' })).toHaveFocus();
  });

  it('adds a feature by typing in the empty last row', () => {
    const p = props();
    const { rerender } = render(<PlansEditor flow {...p} card={empty} plans={[empty]} count={1} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Feature 1' }), { target: { value: 'Exports' } });
    expect(p.onPatch).toHaveBeenCalledWith({ body: 'Exports' });
    rerender(<PlansEditor flow {...p} card={{ ...empty, body: 'Exports' }} plans={[{ ...empty, body: 'Exports' }]} count={1} />);
    expect(screen.getByRole('textbox', { name: 'Feature 2' })).toHaveValue('');
    fireEvent.change(screen.getByRole('textbox', { name: 'Feature 2' }), { target: { value: 'Support' } });
    expect(p.onPatch).toHaveBeenLastCalledWith({ body: 'Exports\nSupport' });
  });

  it('switches plans with tabs, and later plans build on the one before', () => {
    render(<PlansEditor flow {...props()} card={starter} plans={[starter, pro]} count={2} onPatchAt={vi.fn()} />);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: 'Plan name' })).toHaveValue('Starter');
    fireEvent.click(screen.getByRole('tab', { name: 'Pro' }));
    expect(screen.getByRole('textbox', { name: 'Plan name' })).toHaveValue('Pro');
    expect(screen.getByText('Starter', { selector: '.plans-phone__includes-name' })).toBeInTheDocument();
    expect(screen.getByText('Highlighted plan')).toBeInTheDocument();
  });

  it('highlights a plan with plain text and removes a plan once', () => {
    const highlight = vi.fn(), remove = vi.fn();
    render(<PlansEditor flow {...props()} card={starter} plans={[starter, pro]} count={2} onPatchAt={vi.fn()} onHighlight={highlight} onRemoveAt={remove} />);
    const button = screen.getByRole('button', { name: 'Highlight' });
    expect(button.querySelector('svg')).toBeNull();
    fireEvent.click(button);
    expect(highlight).toHaveBeenCalledWith(0);
    fireEvent.click(screen.getByRole('button', { name: 'Remove plan' }));
    expect(remove).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: 'Remove plan' })).toBeDisabled();
  });

  it('moves to the next field on Return', () => {
    render(<PlansEditor flow {...props()} card={starter} plans={[starter]} count={1} />);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Plan name' }), { key: 'Enter' });
    expect(screen.getByRole('textbox', { name: 'Preorder price' })).toHaveFocus();
  });

  it('opens a description line on an existing feature only', () => {
    render(<PlansEditor flow {...props()} card={starter} plans={[starter]} count={1} />);
    fireEvent.focus(screen.getByRole('textbox', { name: 'Feature 2' }));
    expect(screen.queryByRole('textbox', { name: 'Feature 2 description' })).not.toBeInTheDocument();
    fireEvent.focus(screen.getByRole('textbox', { name: 'Feature 1' }));
    expect(screen.getByRole('textbox', { name: 'Feature 1 description' })).toBeInTheDocument();
  });

  it('shows the description line under a new feature as it is typed, and only there', () => {
    const p = props();
    const { rerender } = render(<PlansEditor flow {...p} card={starter} plans={[starter]} count={1} />);
    fireEvent.focus(screen.getByRole('textbox', { name: 'Feature 1' }));
    expect(screen.getByRole('textbox', { name: 'Feature 1 description' })).toBeInTheDocument();
    fireEvent.focus(screen.getByRole('textbox', { name: 'Feature 2' }));
    const typed = { ...starter, body: 'Exports\nSup' };
    rerender(<PlansEditor flow {...p} card={typed} plans={[typed]} count={1} />);
    expect(screen.getByRole('textbox', { name: 'Feature 2 description' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Feature 1 description' })).not.toBeInTheDocument();
  });

  it('keeps Next grey while the after-launch price is under the preorder price', () => {
    const low = { ...starter, afterLaunchPrice: '20' };
    const p = props();
    render(<PlansEditor flow {...p} card={low} plans={[low]} count={1} />);
    expect(screen.getByText('At least $25')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(p.onNext).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'After launch price' })).toHaveFocus();
  });

  it('continues when every plan is complete', () => {
    const p = props();
    render(<PlansEditor flow {...p} card={starter} plans={[starter]} count={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(p.onNext).toHaveBeenCalledOnce();
  });

  it('previews with the same switch', () => {
    render(<PlansEditor flow {...props()} card={starter} plans={[starter]} count={1} />);
    const toggle = screen.getByRole('switch', { name: 'Preview Live' });
    fireEvent.click(toggle);
    expect(screen.getByRole('heading', { name: 'Preorder now. Pay less.' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Preview Live' })).toBe(toggle);
    fireEvent.click(toggle);
    expect(screen.queryByRole('heading', { name: 'Preorder now. Pay less.' })).not.toBeInTheDocument();
  });

  it('keeps the canvas editor outside the flow (the dashboard shop editor)', () => {
    render(<PlansEditor {...props()} card={empty} plans={[empty]} count={1} />);
    expect(screen.getByPlaceholderText('Plan 1 name')).toBeInTheDocument();
    expect(document.querySelector('.plans-phone')).toBeNull();
  });
});
