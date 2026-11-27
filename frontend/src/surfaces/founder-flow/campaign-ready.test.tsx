import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CampaignReadyScreen } from './CampaignReadyStep.js';
import { SIGNATURE_STROKES } from './signaturePaths.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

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

  // 2026-11-26, the owner: the typing was "awful" on a phone, and the signature "clips out ... like a powerpoint";
  // then the phone's animation on a computer too, its look kept. The letter rises in block by block, in reading order,
  // is never split into characters, and the name is written by a pen, stroke by stroke in writing order, before "CEO"
  // fades in: drawn beside the name on a phone, the script line under it on a computer.
  it.each([
    ['a phone', true, 'campaign-ready__title'],
    ['a computer', false, 'campaign-ready__role'],
  ])('on %s, rises in block by block, is never typed out, and signs with a pen', async (_, phone, titleClass) => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
      matches: phone && !query.includes('reduce'), media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    const timeline = { fromTo: vi.fn().mockReturnThis(), to: vi.fn().mockReturnThis(), kill: vi.fn() };
    vi.stubGlobal('Proovd', {});
    vi.stubGlobal('gsap', { set: vi.fn(), timeline: vi.fn(() => timeline) });
    const SplitText = vi.fn(() => ({ lines: [], revert: vi.fn() }));
    vi.stubGlobal('SplitText', SplitText);
    renderLetter();
    await act(async () => { await vi.advanceTimersByTimeAsync(1300); });
    expect(SplitText).not.toHaveBeenCalled();
    const rise = timeline.fromTo.mock.calls.find(([targets]) => Array.isArray(targets) && targets.length === 9);
    expect((rise?.[0] as Element[]).map(el => el.className)).toEqual([
      'campaign-ready__greeting', 'campaign-ready__aside', ...Array(4).fill('campaign-ready__paragraph'), ...Array(3).fill('campaign-ready__email'),
    ]);
    expect(rise?.[2]).toMatchObject({ autoAlpha: 1, y: 0, stagger: 0.1 });
    // The pen writes the name only; "CEO" is not drawn but fades in once the name is signed.
    const written = timeline.to.mock.calls.filter(([target]) => (target as Element).classList?.contains('campaign-ready__pen'));
    expect(written.map(([pen]) => (pen as Element).getAttribute('d'))).toEqual(SIGNATURE_STROKES.filter(stroke => !stroke.title).map(stroke => stroke.d));
    expect(written.every(([, vars]) => (vars as { strokeDashoffset?: number }).strokeDashoffset === 0)).toBe(true);
    const title = timeline.fromTo.mock.calls.find(([targets]) => Array.isArray(targets) && (targets[0] as Element | undefined)?.classList?.contains(titleClass));
    expect(title?.[2]).toMatchObject({ autoAlpha: 1 });
    expect((title?.[0] as Element[])).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Seif Shahin, CEO' })).toBeInTheDocument();
  });
});
