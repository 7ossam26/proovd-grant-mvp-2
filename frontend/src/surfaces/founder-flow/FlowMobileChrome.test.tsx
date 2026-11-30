import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FlowBackButton, FlowMobileChrome, FlowPageHeader } from './FlowMobileChrome.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function phone(matches = true) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList);
}
function Example({ onBack, busy = false, back = true }: { onBack: () => void; busy?: boolean; back?: boolean }) {
  const [help, setHelp] = useState(false);
  return <main className="ff"><FlowMobileChrome enabled pageId="threshold" param="test">
    <section>
      <FlowPageHeader as="header" className="original-header"><img src="/assets/proovd-logo.svg" alt="Proovd" /><button onClick={() => setHelp(true)}>Help</button></FlowPageHeader>
      {back && <FlowBackButton className="original__back" disabled={busy} aria-label="Back to the saved step" onClick={onBack}>Back</FlowBackButton>}
      {help && <div role="dialog" aria-label="Threshold help">The original page-specific help</div>}
    </section>
  </FlowMobileChrome></main>;
}
it('keeps the page-specific Back and Help actions in one mobile navbar', () => {
  phone(); const leave = vi.fn();
  const { rerender } = render(<Example onBack={leave} busy />);
  const nav = screen.getByRole('navigation', { name: 'Page navigation' });
  fireEvent.click(within(nav).getByRole('button', { name: 'Back to the saved step' }));
  expect(leave).not.toHaveBeenCalled();
  rerender(<Example onBack={leave} />);
  fireEvent.click(within(nav).getByRole('button', { name: 'Back to the saved step' }));
  expect(leave).toHaveBeenCalledTimes(1);
  fireEvent.click(within(nav).getByRole('button', { name: 'Help' }));
  expect(screen.getByRole('dialog', { name: 'Threshold help' })).toHaveTextContent('original page-specific help');
  expect(screen.getAllByRole('img', { name: 'Proovd' })).toHaveLength(1);
});
it('returns the header to the page when Back is unavailable, without leaving a stale action', () => {
  phone(); const leave = vi.fn();
  const { rerender } = render(<Example onBack={leave} />);
  rerender(<Example onBack={leave} back={false} />);
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
  expect(screen.getByRole('button', { name: 'Help' }).closest('header')).not.toBeNull();
});
it('keeps the setup header shared on desktop and Back in the page', () => {
  phone(false); render(<Example onBack={vi.fn()} />);
  const nav = screen.getByRole('navigation', { name: 'Page navigation' });
  expect(within(nav).getByRole('img', { name: 'Proovd' })).toBeVisible();
  expect(within(nav).getByRole('button', { name: 'Help' })).toBeVisible();
  expect(within(nav).queryByRole('button', { name: /Back/ })).toBeNull();
  expect(screen.getByRole('button', { name: /Back/ })).toHaveClass('original__back');
});
