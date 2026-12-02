import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revealBelow } from './reveal-below.js';

/*
 * The dash scrolling down to what a post form just showed (2026-12-02, the owner: "when a user uploads a pic or video
 * or the link pulls anything scroll the screen down"). jsdom lays nothing out, so the boxes are given by hand.
 */
const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

let scroller: HTMLDivElement;
let form: HTMLFormElement;
let part: HTMLDivElement;
let scrolled: number[];
let grow: () => void;

beforeEach(() => {
  scrolled = [];
  // Each form's observer reports at once, as a browser does when it starts watching, and again when told to.
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly told: () => void) {}
    observe() { grow = this.told; this.told(); }
    disconnect() { grow = () => {}; }
    unobserve() {}
  });
  scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  Object.defineProperty(scroller, 'scrollHeight', { value: 4000 });
  Object.defineProperty(scroller, 'clientHeight', { value: 800 });
  scroller.getBoundingClientRect = () => box(0, 800);
  scroller.scrollBy = ((options: ScrollToOptions) => { scrolled.push(options.top ?? 0); }) as typeof scroller.scrollBy;
  form = document.createElement('form');
  part = document.createElement('div');
  part.className = 'shown';
  form.append(part);
  scroller.append(form);
  document.body.append(scroller);
});

afterEach(() => {
  scroller.remove();
  vi.unstubAllGlobals();
});

describe('revealBelow', () => {
  it('moves down until the form’s end is in view, Submit and all', () => {
    form.getBoundingClientRect = () => box(400, 1000);
    part.getBoundingClientRect = () => box(500, 1000);
    revealBelow(form, '.shown');
    // The form's end 200px under the screen's foot: 200 down (no covers set, so none kept clear of).
    expect(scrolled).toEqual([200]);
  });

  it('goes no further than puts the top of what showed at the top of the screen', () => {
    form.getBoundingClientRect = () => box(400, 1900);
    part.getBoundingClientRect = () => box(300, 1900);
    revealBelow(form, '.shown');
    expect(scrolled).toEqual([300]);
  });

  it('never moves up', () => {
    form.getBoundingClientRect = () => box(100, 600);
    part.getBoundingClientRect = () => box(200, 600);
    revealBelow(form, '.shown');
    expect(scrolled).toEqual([]);
  });

  it('follows the form as it grows, until the person scrolls themselves', () => {
    let end = 900;
    form.getBoundingClientRect = () => box(400, end);
    part.getBoundingClientRect = () => box(500, end);
    revealBelow(form, '.shown');
    expect(scrolled).toEqual([100]);
    end = 1150;
    grow();
    expect(scrolled).toEqual([100, 350]);
    scroller.dispatchEvent(new Event('wheel'));
    end = 1400;
    grow();
    expect(scrolled).toEqual([100, 350]);
  });
});
