import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keyboardLift } from './keyboardLift.js';
import { keyboardLayoutGlide, keyboardSeatGlide, keyboardViewportGlide } from '../../components/anim.js';

vi.mock('../../components/anim.js', () => ({
  keyboardCollapseGlide: vi.fn(() => () => {}),
  keyboardHeadingGlide: vi.fn(() => () => {}),
  keyboardViewportGlide: vi.fn(() => () => {}),
  keyboardSeatGlide: vi.fn(() => () => {}),
  keyboardLayoutGlide: vi.fn((el: HTMLElement, _from: number, to: number) => {
    el.style.top = `${to}px`;
    return () => { el.style.top = ''; };
  }),
}));
vi.mock('./simKeyboard.js', () => ({ simKeyboard: vi.fn(), simKeyboardHeight: () => 0, appleKeyboardHeight: () => 330 }));

describe.each(['email', 'code', 'draft-password', 'positioning', 'details', 'branding', 'visuals', 'socials', 'story', 'voice', 'color', 'rewards', 'faqs', 'community', 'threshold', 'fee', 'password'])('%s keyboard layout', (page) => {
  let viewport: EventTarget & { height: number; offsetTop: number; scale: number };
  let root: HTMLElement;
  let group: HTMLElement;
  let input: HTMLInputElement;
  let stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    document.body.innerHTML = '<div data-flow-page="email"><div data-kb-group><h1>Email</h1><input type="email"><button>Confirm</button></div></div>';
    root = document.body.firstElementChild as HTMLElement;
    root.dataset.flowPage = page;
    group = root.firstElementChild as HTMLElement;
    input = root.querySelector('input')!;
    Array.from(group.children).forEach((el, i) => {
      vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => {
        const top = 300 + i * 100 + (parseFloat(group.style.top) || 0);
        return { top, bottom: top + 80, left: 0, right: 300, width: 300, height: 80 } as DOMRect;
      });
    });
    stop = keyboardLift(root);
  });
  afterEach(() => {
    stop(); document.body.innerHTML = ''; vi.clearAllMocks(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
  });
  async function resize(height: number) {
    viewport.height = height;
    viewport.dispatchEvent(new Event('resize'));
    await vi.advanceTimersByTimeAsync(40);
  }
  it('waits for the real keyboard instead of moving on focus alone', async () => {
    input.focus();
    await vi.advanceTimersByTimeAsync(40);
    expect(root.dataset.inputActive).toBeUndefined();
    expect(parseFloat(group.style.top)).toBe(0);
    await resize(420);
    expect(root.dataset.inputActive).toBe('true');
    expect(parseFloat(group.style.top)).toBeLessThan(0);
    expect(keyboardLayoutGlide).toHaveBeenCalled();
    expect(keyboardSeatGlide).not.toHaveBeenCalled();
    expect(group.style.transform).toBe('');
  });
  it.runIf(page === 'visuals')('reserves the upload toolbar clearance and restores after a smaller keyboard viewport', async () => {
    root.style.setProperty('--kb-clearance', '72px');
    input.focus();
    await resize(460);
    expect(group.querySelector('button')!.getBoundingClientRect().bottom).toBe(388);
    expect(root.style.getPropertyValue('--kb-room')).toBe('312px');
    expect(root).not.toHaveAttribute('data-kb-compact');
    await resize(330);
    expect(root).toHaveAttribute('data-kb-compact');
    await resize(800);
    expect(root).not.toHaveAttribute('data-kb-compact');
    expect(root.dataset.inputActive).toBeUndefined();
    expect(parseFloat(group.style.top)).toBe(0);
  });
  it.runIf(page === 'visuals')('restores the native caret after viewport movement without replacing focus or selection', async () => {
    group.setAttribute('data-kb-viewport', '');
    input.type = 'text';
    input.value = 'https://example.com';
    input.focus();
    input.setSelectionRange(8, 15);
    await resize(420);
    expect(group).toHaveAttribute('data-kb-settling');
    viewport.offsetTop = 90;
    await resize(380);
    await vi.advanceTimersByTimeAsync(180);
    expect(group).not.toHaveAttribute('data-kb-settling');
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([8, 15]);
    await resize(360);
    expect(group).toHaveAttribute('data-kb-settling');
    input.blur();
    await vi.advanceTimersByTimeAsync(1);
    expect(group).not.toHaveAttribute('data-kb-settling');
    input.focus();
    await resize(340);
    expect(group).toHaveAttribute('data-kb-settling');
    stop();
    expect(group).not.toHaveAttribute('data-kb-settling');
  });
  it.runIf(page === 'visuals')('tracks Safari panning without restarting the upload entrance on each viewport event', async () => {
    group.setAttribute('data-kb-viewport', '');
    root.style.setProperty('--kb-clearance', '72px');
    root.style.setProperty('--kb-nav-clear', '60px');
    root.style.setProperty('--kb-compact-below', '280');
    input.focus(); await resize(420);
    expect(keyboardViewportGlide).toHaveBeenCalledTimes(1);
    expect(keyboardLayoutGlide).not.toHaveBeenCalled();
    for (const top of [20, 50, 90, 120]) {
      viewport.offsetTop = top;
      await resize(380);
      expect(root.style.getPropertyValue('--kb-top')).toBe(`${top}px`);
      expect(root.style.getPropertyValue('--kb-room')).toBe('248px');
      expect(keyboardViewportGlide).toHaveBeenCalledTimes(1);
    }
    viewport.offsetTop = 0;
    await resize(800);
    expect(keyboardViewportGlide).toHaveBeenCalledTimes(2);
    expect(root.dataset.inputActive).toBeUndefined();
  });
  it('releases focus and restores the centered layout when iOS hides the keyboard without blur', async () => {
    for (let cycle = 0; cycle < 3; cycle++) {
      input.focus();
      await resize(420);
      expect(document.activeElement).toBe(input);
      await resize(800);
      expect(document.activeElement).not.toBe(input);
      expect(root.dataset.inputActive).toBeUndefined();
      expect(parseFloat(group.style.top)).toBe(0);
    }
  });
  it('keeps the keyboard layout when moving between code fields', async () => {
    input.focus(); await resize(420);
    const next = document.createElement('input');
    group.append(next);
    next.focus();
    await vi.advanceTimersByTimeAsync(40);
    expect(document.activeElement).toBe(next);
    expect(root.dataset.inputActive).toBe('true');
    await resize(800);
    expect(document.activeElement).not.toBe(next);
    expect(parseFloat(group.style.top)).toBe(0);
  });
  it('does not restart password movement on a same-form focus hop or unchanged viewport event', async () => {
    root.dataset.flowPage = 'draft-password';
    const next = document.createElement('input');
    next.type = 'password';
    group.append(next);
    input.focus(); await resize(420);
    const top = group.style.top;
    vi.mocked(keyboardLayoutGlide).mockClear();
    next.focus();
    viewport.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(40);
    expect(document.activeElement).toBe(next);
    expect(group.style.top).toBe(top);
    expect(keyboardLayoutGlide).not.toHaveBeenCalled();
    await resize(380);
    expect(keyboardLayoutGlide).toHaveBeenCalled();
  });
  it('does not activate keyboard layout on desktop', async () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: false } as MediaQueryList);
    input.focus(); await resize(420);
    expect(root.dataset.inputActive).toBeUndefined();
    expect(keyboardLayoutGlide).not.toHaveBeenCalled();
  });
  it('restores when the focused field is removed', async () => {
    input.focus(); await resize(420);
    input.remove();
    await vi.advanceTimersByTimeAsync(40);
    expect(root.dataset.inputActive).toBeUndefined();
    expect(parseFloat(group.style.top)).toBe(0);
  });
  it('also clears viewport-driven pages without a movable group', async () => {
    group.removeAttribute('data-kb-group');
    input.focus(); await resize(420);
    expect(root.dataset.inputActive).toBe('true');
    await resize(800);
    expect(root.dataset.inputActive).toBeUndefined();
    expect(document.activeElement).not.toBe(input);
  });
  it('dismisses editing after a background tap', async () => {
    input.focus(); await resize(420);
    root.querySelector('h1')!.dispatchEvent(new Event('click', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(40);
    expect(document.activeElement).not.toBe(input);
    expect(root.dataset.inputActive).toBeUndefined();
    expect(parseFloat(group.style.top)).toBe(0);
  });
});
