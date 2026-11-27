import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supportBookMotion } from './support-book-motion.js';

describe('support bookshelf timing', () => {
  let root: HTMLElement;
  let stop: (() => void) | undefined;
  const animate = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window,'matchMedia').mockReturnValue({matches:false} as MediaQueryList);
    root = document.createElement('aside');
    root.innerHTML = '<div data-cover-anchor></div><div data-support-book><div data-book-box><div data-book-front></div><div data-book-spine></div></div></div><button data-spine-hit="0"></button>';
    document.body.append(root);
    Object.defineProperty(root,'clientWidth',{value:240});
    const book = root.querySelector<HTMLElement>('[data-support-book]')!;
    Object.defineProperties(book,{offsetHeight:{value:150},offsetWidth:{value:100}});
    Object.defineProperty(root.firstElementChild,'offsetHeight',{value:345});
    animate.mockReset().mockImplementation((_frames,options) => {
      let resolve!: () => void;
      const finished = new Promise<void>(done => { resolve = done; });
      const timer = setTimeout(() => resolve(),(options as KeyframeAnimationOptions).duration as number);
      return {finished,cancel:() => {clearTimeout(timer);resolve();},finish:() => {clearTimeout(timer);resolve();}} as unknown as Animation;
    });
    Object.defineProperty(book,'animate',{value:animate});
    Object.defineProperty(book.querySelector('[data-book-box]'),'animate',{value:animate});
  });
  afterEach(() => {stop?.();stop=undefined;root.remove();vi.useRealTimers();vi.restoreAllMocks();});

  it('waits one second, completes its glide, holds for 2.5 seconds, then returns to the shelf', async () => {
    const phase = vi.fn();
    stop = supportBookMotion(root,0,phase);
    await vi.advanceTimersByTimeAsync(999);
    expect(root.dataset.bookPhase).toBe('waiting');
    expect(animate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(root.dataset.bookPhase).toBe('entering');
    await vi.advanceTimersByTimeAsync(420);
    expect(root.dataset.bookPhase).toBe('featured');
    await vi.advanceTimersByTimeAsync(2499);
    expect(root.dataset.bookPhase).toBe('featured');
    await vi.advanceTimersByTimeAsync(1);
    expect(root.dataset.bookPhase).toBe('returning');
    await vi.advanceTimersByTimeAsync(600);
    expect(root.dataset.bookPhase).toBe('shelved');
    await vi.advanceTimersByTimeAsync(10000);
    expect(phase.mock.calls.map(([value]) => value)).toEqual(['waiting','entering','featured','returning','shelved']);
  });
  it('brings the competitors guide into its centered preview after 150ms on phones', async () => {
    root.dataset.flowPage = 'positioning';
    root.style.setProperty('--book-rest', 'cover');
    stop = supportBookMotion(root, 0, vi.fn());
    await vi.advanceTimersByTimeAsync(149);
    expect(root.dataset.bookPhase).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(root.dataset.bookPhase).toBe('entering');
    await vi.advanceTimersByTimeAsync(220);
    expect(root.dataset.bookPhase).toBe('featured');
    await vi.advanceTimersByTimeAsync(360);
    expect(root.dataset.bookPhase).toBe('returning');
  });
  it('cancels pending motion when leaving the screen', async () => {
    const phase = vi.fn();
    stop = supportBookMotion(root,0,phase);
    await vi.advanceTimersByTimeAsync(1100);
    stop();
    phase.mockClear();
    await vi.advanceTimersByTimeAsync(10000);
    expect(phase).not.toHaveBeenCalled();
  });
  it('finishes the phone headline before the book, revealing the form as the book returns', async () => {
    root.dataset.flowPage = 'positioning';
    root.style.setProperty('--book-rest','cover');
    root.insertAdjacentHTML('beforeend','<h1 class="ff-position__head">Your competitors</h1><div class="ff-position__panel"></div><div class="ff-position__row"></div>');
    const headline = root.querySelector<HTMLElement>('.ff-position__head')!;
    const panel = root.querySelector<HTMLElement>('.ff-position__panel')!;
    const row = root.querySelector<HTMLElement>('.ff-position__row')!;
    for (const el of [headline,panel,row]) Object.defineProperty(el,'animate',{value:animate});
    stop = supportBookMotion(root,0,vi.fn());
    expect(panel.style.visibility).toBe('hidden');
    expect(row.inert).toBe(true);
    await vi.advanceTimersByTimeAsync(359);
    expect(root.dataset.bookPhase).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(root.dataset.bookPhase).toBe('entering');
    await vi.advanceTimersByTimeAsync(220);
    expect(root.dataset.bookPhase).toBe('featured');
    expect(panel.style.visibility).toBe('hidden');
    await vi.advanceTimersByTimeAsync(360);
    expect(root.dataset.bookPhase).toBe('returning');
    expect(panel.style.visibility).toBe('');
    expect(row.inert).toBe(true);
    await vi.advanceTimersByTimeAsync(440);
    expect(row.inert).toBe(true);
    expect(root.dataset.bookPhase).toBe('shelved');
    await vi.advanceTimersByTimeAsync(180);
    expect(row.inert).not.toBe(true);
    expect(root.dataset.bookPhase).toBe('shelved');
  });
  it('shrinks a full-size mobile cover to its dock and keeps its tap target the dock size', () => {
    root.style.setProperty('--book-rest','cover');
    Object.defineProperty(root,'offsetHeight',{value:64});
    stop = supportBookMotion(root,null,vi.fn());
    const book = root.querySelector<HTMLElement>('[data-support-book]')!;
    const hit = root.querySelector<HTMLElement>('[data-spine-hit]')!;
    expect(book.style.transform).toContain(`scale(${64 / 150})`);
    expect(parseFloat(hit.style.width)).toBeCloseTo(100 * 64 / 150);
  });
  it('cancels the automatic return when a book is opened during its preview', async () => {
    const phase = vi.fn();
    const controller = supportBookMotion(root,0,phase);
    stop = controller;
    await vi.advanceTimersByTimeAsync(1500);
    controller.settle();
    expect(root.dataset.bookPhase).toBe('shelved');
    phase.mockClear();
    await vi.advanceTimersByTimeAsync(10000);
    expect(phase).not.toHaveBeenCalled();
  });
  it('preserves the preview and hold without spatial motion when reduced motion is requested', async () => {
    vi.mocked(window.matchMedia).mockReturnValue({matches:true} as MediaQueryList);
    stop = supportBookMotion(root,0,vi.fn());
    await vi.advanceTimersByTimeAsync(1000);
    expect(root.dataset.bookPhase).toBe('featured');
    await vi.advanceTimersByTimeAsync(2500);
    expect(root.dataset.bookPhase).toBe('shelved');
    expect(animate).not.toHaveBeenCalled();
  });
});
