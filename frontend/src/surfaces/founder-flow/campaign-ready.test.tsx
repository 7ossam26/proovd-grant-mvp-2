import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CampaignReadyScreen } from './CampaignReadyStep.js';

afterEach(cleanup);

function renderLetter(props: Partial<Parameters<typeof CampaignReadyScreen>[0]> = {}) {
  const onBegin = vi.fn();
  const view = render(<CampaignReadyScreen firstName="Mohab" company="Datalink" onBegin={onBegin} {...props} />);
  return { ...view, onBegin };
}

describe('campaign ready letter', () => {
  it('addresses the founder and names their company', () => {
    const { container } = renderLetter();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Hi Mohab, I’m Seif.');
    expect(container.textContent).toContain('watch Datalink grow');
  });

  it('still reads properly without a name or company', () => {
    const { container } = renderLetter({ firstName: '', company: null });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Hi, I’m Seif.');
    expect(container.textContent).toContain('watch your campaign grow');
  });

  it('makes each founder email a working link', () => {
    renderLetter();
    expect(['seif', 'ahmed', 'hoss'].map(name => screen.getByRole('link', { name: `${name}@proovd.co` }).getAttribute('href')))
      .toEqual(['mailto:seif@proovd.co', 'mailto:ahmed@proovd.co', 'mailto:hoss@proovd.co']);
  });

  it('continues from Begin Tour, with nothing hidden when motion is unavailable', () => {
    const { onBegin } = renderLetter();
    const begin = screen.getByRole('button', { name: 'Begin Tour' });
    expect(begin.getAttribute('style')).toBeNull();
    fireEvent.click(begin);
    expect(onBegin).toHaveBeenCalledOnce();
  });
});
