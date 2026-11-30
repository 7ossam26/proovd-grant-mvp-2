/**
 * The boundary that turns a blank page into a sentence. §1.1, §27.1, §30.
 *
 * Before this existed a single throw unmounted the whole app and left the
 * viewer nothing at all — which on an Admin surface is indistinguishable from a
 * slow load, and on a portal surface leaves `#root` marked `aria-hidden` with
 * focus stranded behind it.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ErrorBoundary } from './ErrorBoundary.js';

function Throws(): never {
  throw new Error('the registry payload had no subtypes');
}

afterEach(() => vi.restoreAllMocks());

describe('ErrorBoundary', () => {
  it('renders its children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>the surface</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('the surface')).toBeTruthy();
  });

  it('says the page broke, in Proovd’s voice, with what was kept, a reload, a way to help, and the error as detail', () => {
    // React logs the caught error itself; the boundary logs its own line. Both
    // are noise here and neither is what the test is about.
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary area="the Creators workspace">
        <Throws />
      </ErrorBoundary>,
    );

    // Drawn as the 404 page is (2026-11-30): one title, one line, one button.
    expect(screen.getByRole('heading', { level: 1, name: 'Well, that broke…' })).toBeTruthy();
    // Where, and the money/data status §30 requires an error state to carry.
    expect(screen.getByText(/tripped over itself on the Creators workspace/)).toBeTruthy();
    expect(screen.getByText(/Nothing you saved was changed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Help' }).getAttribute('href')).toBe('/support');
    expect(screen.getByRole('link', { name: 'Tell us' }).getAttribute('href')).toBe('/support');
    expect(screen.getByRole('link', { name: 'Go to the Proovd homepage' }).getAttribute('href')).toBe('/');
    // The thrower's own words appear, but as small detail — never as the
    // explanation, because whoever threw wrote them for a developer.
    expect(screen.getByText('Error: the registry payload had no subtypes')).toBeTruthy();
  });

  it('has no axe violations in the failure state', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      <ErrorBoundary>
        <Throws />
      </ErrorBoundary>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
