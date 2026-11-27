import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeSupportBookDock } from './support-book-dock.js';

describe('mobile book dock', () => {
  let page: HTMLElement, column: HTMLElement, dock: HTMLElement, shelf: HTMLElement;
  let stop: () => void;
  const refresh = vi.fn();
  const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({matches:true} as MediaQueryList);
    document.body.innerHTML = '<main class="ff"><div class="column"><div class="heading"><span data-flow-guide-dock></span></div></div><aside></aside></main>';
    page = document.querySelector('main')!;
    column = document.querySelector('.column')!;
    dock = document.querySelector('[data-flow-guide-dock]')!;
    shelf = document.querySelector('aside')!;
    Object.defineProperties(shelf, {offsetWidth:{value:44}, offsetHeight:{value:64}});
    vi.spyOn(dock, 'getBoundingClientRect').mockImplementation(() => {
      if (dock.hidden) return {width:0,height:0,top:0,right:0,bottom:0} as DOMRect;
      const top = 90 + (parseFloat(column.style.getPropertyValue('--kb-enter-y')) || 0);
      return {width:52,height:64,top,right:373,bottom:top+64} as DOMRect;
    });
    vi.spyOn(dock.parentElement!, 'getBoundingClientRect').mockImplementation(() => ({bottom:dock.getBoundingClientRect().bottom+30}) as DOMRect);
    stop = observeSupportBookDock(shelf, dock, refresh);
  });
  afterEach(() => {stop();document.body.innerHTML='';vi.restoreAllMocks();refresh.mockClear();});

  it('follows every return-animation position even when the heading never resizes', async () => {
    for (const offset of [180,120,60,12,0]) {
      column.style.setProperty('--kb-enter-y', `${offset}px`);
      await flush();
      expect(parseFloat(shelf.style.top)).toBe(90 + offset);
      expect(parseFloat(shelf.style.left)).toBe(329);
    }
    expect(refresh).toHaveBeenCalledTimes(6);
  });

  it('keeps the last valid position while editing, then measures before showing the books', async () => {
    page.dataset.inputActive = 'true';
    dock.hidden = true;
    await flush();
    expect(shelf.dataset.guideDockReady).toBe('false');
    expect(shelf.style.top).toBe('90px');
    column.style.setProperty('--kb-enter-y', '140px');
    delete page.dataset.inputActive;
    dock.hidden = false;
    await flush();
    expect(shelf.dataset.guideDockReady).toBe('true');
    expect(shelf.style.top).toBe('230px');
    column.style.removeProperty('--kb-enter-y');
    await flush();
    expect(shelf.style.top).toBe('90px');
  });

  it('stops observing after leaving the page', async () => {
    stop();
    refresh.mockClear();
    column.style.setProperty('--kb-enter-y', '200px');
    await flush();
    expect(shelf.style.top).toBe('');
    expect(shelf.dataset.guideDocked).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();
  });
});
