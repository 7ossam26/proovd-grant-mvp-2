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
  it('cancels pending motion when leaving the screen', async () => {
    const phase = vi.fn();
    stop = supportBookMotion(root,0,phase);
    await vi.advanceTimersByTimeAsync(1100);
    stop();
    phase.mockClear();
    await vi.advanceTimersByTimeAsync(10000);
    expect(phase).not.toHaveBeenCalled();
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
