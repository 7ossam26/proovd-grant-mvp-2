/**
 * A simulated iOS keyboard — LOCAL DEVELOPMENT ONLY.
 *
 * Desktop browsers have no on-screen keyboard, so the phone layouts' "lift
 * above the keyboard" behaviour (keyboardLift.ts) cannot be judged there. This
 * draws an iPhone-sized keyboard over the bottom of the screen whenever a text
 * field in the flow is focused at phone width, and its keys type into that
 * field, so a screen can be used with the keyboard open.
 *
 * It never runs in production builds, and only on localhost, so a real phone
 * reaching the dev server over the network gets its real keyboard instead.
 * Turn it off with `?keyboard=off` (remembered for the tab) and back on with
 * `?keyboard=on`.
 *
 * Every dimension lives in SIZES below, measured from Apple's iOS 27 UI Kit
 * (developer.apple.com/design/resources → the Sketch library, Keyboards page:
 * "Keyboard/Light/iPhone", "Keyboard/Light/iPhone/Number Pad" and the
 * "Examples/Keyboard/Light/iPhone/*" frames, all on the 402pt-wide iPhone).
 * Apple publishes no keyboard measurements as text, so these were read off the
 * kit's own frames, to about a quarter of a point. Key widths are not fixed:
 * like the real keyboard they divide the screen width, so the layout holds on
 * a 375pt or 440pt phone too.
 */

type Layout = 'letters' | 'symbols' | 'email' | 'numeric';

const STORAGE_KEY = 'proovd:sim-keyboard';

/** All sizes in CSS px (= iOS points), from the iOS 27 UI Kit's iPhone keyboards. */
const SIZES = {
  /** Letters keyboard: 334.5pt from the panel's top edge to the bottom of the
      screen (48 + 4 rows × 43 + 3 gaps × 11 + 81.5). */
  cornerRadius: 27,
  /** The suggestion bar; its words are centred 22pt below the panel's top edge. */
  suggestionBar: 44,
  /** Panel top edge to the top of the first row of keys. */
  rowsTop: 48,
  keyHeight: 43,
  rowGap: 11,
  keyGap: 6,
  sideInset: 6.75,
  keyRadius: 8.5,
  /** Between shift / delete and the letters of the third row. */
  shiftGap: 13.5,
  /** Last row of keys to the bottom of the screen: the emoji and dictation
      buttons and the home indicator sit in it. */
  bottomArea: 81.5,
  /** Emoji and dictation glyph centres: height above the screen bottom, and
      distance in from the left (emoji) and right (dictation) edges. */
  footCenter: 42,
  emojiX: 45.25,
  micX: 48.75,
  /** Number pad: 307.5pt tall (23 + 4 rows × 48 + 3 gaps × 6 + 74.5), no
      suggestion bar, three columns with the same side inset and gaps. */
  padRowsTop: 23,
  padKeyHeight: 48,
  padGap: 6,
  padBottomArea: 74.5,
};

/** How tall Apple's iPhone keyboard stands for this field: the number pad or the letters keyboard. */
export function appleKeyboardHeight(el: HTMLElement): number {
  return layoutFor(el) === 'numeric'
    ? S.padRowsTop + 4 * S.padKeyHeight + 3 * S.padGap + S.padBottomArea
    : S.rowsTop + 4 * S.keyHeight + 3 * S.rowGap + S.bottomArea;
}

/** The simulated keyboard's height while it is showing for a field, else 0. */
export function simKeyboardHeight(): number {
  return root && field && root.isConnected ? root.offsetHeight : 0;
}

export function simKeyboardEnabled(): boolean {
  if (!import.meta.env.DEV) return false;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) return false;
  try {
    const flag = new URLSearchParams(window.location.search).get('keyboard');
    if (flag === 'off' || flag === 'on') window.sessionStorage.setItem(STORAGE_KEY, flag);
    return window.sessionStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

const S = SIZES;
const CSS = `
.sim-kb { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483000; container-type: inline-size;
  background: rgb(228 228 228 / 92%); -webkit-backdrop-filter: blur(24px) saturate(1.6); backdrop-filter: blur(24px) saturate(1.6);
  border-radius: ${S.cornerRadius}px ${S.cornerRadius}px 0 0; box-shadow: inset 0 1px 0 rgb(255 255 255 / 70%), 0 -1px 8px rgb(0 0 0 / 6%);
  font: 400 22px/1 -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif; color: #000;
  transform: translateY(100%); transition: transform .25s cubic-bezier(.2,.8,.2,1);
  user-select: none; -webkit-user-select: none; touch-action: manipulation; }
.sim-kb[data-open='true'] { transform: translateY(0); }
.sim-kb__bar { display: grid; grid-template-columns: repeat(3, 1fr); height: ${S.suggestionBar}px; align-items: center; }
.sim-kb__bar span { text-align: center; font-size: 17px; color: #3c3c43; border-left: 1px solid rgb(60 60 67 / 22%); height: 24px; line-height: 24px; overflow: hidden; white-space: nowrap; }
.sim-kb__bar span:first-child { border-left: 0; }
.sim-kb__rows { --kw: calc((100cqw - ${2 * S.sideInset}px - ${9 * S.keyGap}px) / 10);
  display: grid; gap: ${S.rowGap}px; padding: ${S.rowsTop - S.suggestionBar}px ${S.sideInset}px 0; }
.sim-kb__row { display: flex; justify-content: center; gap: ${S.keyGap}px; }
.sim-kb__row--split { justify-content: space-between; gap: ${S.shiftGap}px; }
.sim-kb__group { display: flex; flex: none; gap: ${S.keyGap}px; }
.sim-kb__key { flex: 0 0 var(--kw); height: ${S.keyHeight}px; display: grid; place-items: center; border-radius: ${S.keyRadius}px;
  background: #fff; font-size: 22px; cursor: default; }
.sim-kb__key:active { background: #d4d4d8; }
.sim-kb__key--side { flex: 1 1 0; font-size: 21px; }
.sim-kb__key--fn { font-size: 17px; }
.sim-kb__key--punct { flex: 0 0 calc((7 * var(--kw) + ${6 * S.keyGap - 4 * S.keyGap}px) / 5); }
.sim-kb__key--mode { flex: 0 0 calc(2.5 * (var(--kw) + ${S.keyGap}px) - ${S.keyGap}px); }
.sim-kb__key--space { flex: 1 1 0; font-size: 17px; }
.sim-kb__key--narrow { flex: 0 0 calc(var(--kw) + 10px); }
.sim-kb__key--return[data-primary='true'] { background: #007aff; color: #fff; }
.sim-kb__foot { position: relative; height: ${S.bottomArea}px; color: #3c3c43; }
.sim-kb__foot svg { position: absolute; bottom: ${S.footCenter - 13}px; width: 26px; height: 26px; }
.sim-kb__foot svg:first-child { left: ${S.emojiX - 13}px; }
.sim-kb__foot svg:last-child { right: ${S.micX - 13}px; }
.sim-kb__foot--pad { height: ${S.padBottomArea}px; }
.sim-kb__pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: ${S.padGap}px; padding: ${S.padRowsTop}px ${S.sideInset}px 0; }
.sim-kb__pad .sim-kb__key { height: ${S.padKeyHeight}px; gap: 1px; align-content: center; font-size: 25px; }
.sim-kb__pad .sim-kb__key small { font-size: 10px; letter-spacing: .14em; font-weight: 600; }
.sim-kb__pad .sim-kb__key--blank, .sim-kb__pad .sim-kb__key--del { background: transparent; }
`;

const EMOJI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9.5"/><path d="M8 14.5c1 1.4 2.4 2.1 4 2.1s3-.7 4-2.1" stroke-linecap="round"/><circle cx="9" cy="9.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.6" r="1.1" fill="currentColor" stroke="none"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
const SHIFT = '⇧';
const DELETE = '⌫';

let root: HTMLDivElement | null = null;
let field: HTMLInputElement | HTMLTextAreaElement | null = null;
let layout: Layout = 'letters';
let shift = true;

function layoutFor(el: HTMLElement): Layout {
  const mode = el.getAttribute('inputmode');
  const type = el.getAttribute('type');
  if (mode === 'numeric' || mode === 'decimal' || mode === 'tel' || type === 'number' || type === 'tel') return 'numeric';
  if (mode === 'email' || type === 'email') return 'email';
  return 'letters';
}

function returnLabel(el: HTMLElement): { label: string; primary: boolean } {
  const hint = el.getAttribute('enterkeyhint');
  // A text area's key is a plain "return" unless the field names another one, as on iOS.
  if (el instanceof HTMLTextAreaElement && !hint) return { label: 'return', primary: false };
  if (hint === 'next') return { label: 'next', primary: false };
  if (hint === 'go' || hint === 'send' || hint === 'search') return { label: hint, primary: true };
  return { label: 'done', primary: true };
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string, caret: number): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  try {
    el.setSelectionRange(caret, caret);
  } catch {
    /* email inputs have no selection API; the caret stays at the end */
  }
}

function selection(el: HTMLInputElement | HTMLTextAreaElement): [number, number] {
  try {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start !== null && end !== null) return [start, end];
  } catch {
    /* fall through */
  }
  return [el.value.length, el.value.length];
}

function keydown(el: HTMLElement, key: string): boolean {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  el.dispatchEvent(event);
  return !event.defaultPrevented;
}

/** The field keys type into: whatever has focus now (the code step moves focus
    box to box as digits land), else the field the keyboard opened for. */
function target(): HTMLInputElement | HTMLTextAreaElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    field = active;
    return active;
  }
  return field;
}

function insert(text: string): void {
  const el = target();
  if (!el || el.readOnly || el.disabled) return;
  if (!keydown(el, text)) return;
  const [start, end] = selection(el);
  const max = el.maxLength > 0 ? el.maxLength : Infinity;
  // A one-character box (the code step) is replaced, the way iOS autofills it.
  const next = max === 1 ? text : (el.value.slice(0, start) + text + el.value.slice(end)).slice(0, max);
  setValue(el, next, Math.min(start + text.length, next.length));
}

function backspace(): void {
  const el = target();
  if (!el || el.readOnly || el.disabled) return;
  if (!keydown(el, 'Backspace')) return;
  const [start, end] = selection(el);
  if (start === end && start === 0) return;
  const from = start === end ? start - 1 : start;
  setValue(el, el.value.slice(0, from) + el.value.slice(end), from);
}

function pressReturn(): void {
  const el = target();
  if (!el) return;
  if (!keydown(el, 'Enter')) return;
  if (el instanceof HTMLTextAreaElement) insert('\n');
  else el.blur();
}

function key(label: string, opts: { cls?: string; act: () => void; html?: string }): HTMLElement {
  const k = document.createElement('div');
  k.className = 'sim-kb__key' + (opts.cls ? ' ' + opts.cls : '');
  if (opts.html) k.innerHTML = opts.html;
  else k.textContent = label;
  k.addEventListener('click', () => {
    opts.act();
  });
  return k;
}

function row(children: HTMLElement[]): HTMLElement {
  const r = document.createElement('div');
  r.className = 'sim-kb__row';
  r.append(...children);
  return r;
}

/** The third row: shift (or #+=) and delete take what the letters leave, 13.5pt off them. */
function splitRow(left: HTMLElement, keys: HTMLElement[], right: HTMLElement): HTMLElement {
  const group = document.createElement('div');
  group.className = 'sim-kb__group';
  group.append(...keys);
  const r = row([left, group, right]);
  r.classList.add('sim-kb__row--split');
  return r;
}

function letterKeys(chars: string): HTMLElement[] {
  return chars.split('').map((c) => {
    const shown = layout === 'letters' && shift ? c.toUpperCase() : c;
    return key(shown, {
      act: () => {
        insert(shown);
        if (layout === 'letters' && shift) {
          shift = false;
          render();
        }
      },
    });
  });
}

function render(): void {
  if (!root || !field) return;
  const { label: retLabel, primary } = returnLabel(field);
  const body = document.createElement('div');

  if (layout === 'numeric') {
    body.className = 'sim-kb__pad';
    const pad: Array<[string, string]> = [
      ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
      ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
      ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'],
    ];
    for (const [n, letters] of pad) {
      body.append(key(n, { html: `${n}${letters ? `<small>${letters}</small>` : ''}`, act: () => insert(n) }));
    }
    body.append(key('', { cls: 'sim-kb__key--blank', act: () => {} }));
    body.append(key('0', { act: () => insert('0') }));
    body.append(key(DELETE, { cls: 'sim-kb__key--del', act: backspace }));
  } else {
    body.className = 'sim-kb__rows';
    if (layout === 'symbols') {
      body.append(row(letterKeys('1234567890')));
      body.append(row(letterKeys('-/:;()$&@"')));
      const punct = letterKeys('.,?!\'');
      punct.forEach((k) => k.classList.add('sim-kb__key--punct'));
      body.append(splitRow(
        key('#+=', { cls: 'sim-kb__key--fn sim-kb__key--side', act: () => {} }),
        punct,
        key(DELETE, { cls: 'sim-kb__key--side', act: backspace }),
      ));
    } else {
      body.append(row(letterKeys('qwertyuiop')));
      // Nine keys centred under ten: indented half a key, as on iOS.
      body.append(row(letterKeys('asdfghjkl')));
      body.append(splitRow(
        key(SHIFT, { cls: 'sim-kb__key--side', act: () => { shift = !shift; render(); } }),
        letterKeys('zxcvbnm'),
        key(DELETE, { cls: 'sim-kb__key--side', act: backspace }),
      ));
    }
    const toggle = key(layout === 'symbols' ? 'ABC' : '123', {
      cls: 'sim-kb__key--fn sim-kb__key--mode',
      act: () => {
        layout = layout === 'symbols' ? (field && layoutFor(field) === 'email' ? 'email' : 'letters') : 'symbols';
        render();
      },
    });
    const bottom: HTMLElement[] = [toggle];
    if (layout === 'email') {
      bottom.push(
        key('space', { cls: 'sim-kb__key--space', act: () => insert(' ') }),
        key('@', { cls: 'sim-kb__key--narrow', act: () => insert('@') }),
        key('.', { cls: 'sim-kb__key--narrow', act: () => insert('.') }),
      );
    } else {
      bottom.push(key('space', { cls: 'sim-kb__key--space', act: () => insert(' ') }));
    }
    const ret = key(retLabel, { cls: 'sim-kb__key--fn sim-kb__key--mode sim-kb__key--return', act: pressReturn });
    if (primary) ret.dataset['primary'] = 'true';
    bottom.push(ret);
    body.append(row(bottom));
  }

  // The number pad has no suggestion bar and no emoji / dictation buttons.
  const foot = document.createElement('div');
  if (layout === 'numeric') {
    foot.className = 'sim-kb__foot sim-kb__foot--pad';
    root.replaceChildren(body, foot);
    return;
  }
  foot.className = 'sim-kb__foot';
  foot.innerHTML = EMOJI + MIC;
  const bar = document.createElement('div');
  bar.className = 'sim-kb__bar';
  bar.innerHTML = '<span>“I”</span><span>The</span><span>I’m</span>';
  root.replaceChildren(bar, body, foot);
}

function ensureRoot(): HTMLDivElement {
  if (root && root.isConnected) return root;
  if (!document.getElementById('sim-kb-style')) {
    const style = document.createElement('style');
    style.id = 'sim-kb-style';
    style.textContent = CSS;
    document.head.append(style);
  }
  root = document.createElement('div');
  root.className = 'sim-kb';
  root.setAttribute('aria-hidden', 'true');
  // Keys must not take focus away from the field they type into.
  root.addEventListener('mousedown', (event) => event.preventDefault());
  root.addEventListener('pointerdown', (event) => event.preventDefault());
  document.body.append(root);
  return root;
}

/** Shows the keyboard for a focused field, or hides it (pass null). */
export function simKeyboard(el: HTMLElement | null): void {
  if (!simKeyboardEnabled()) return;
  if (!el || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    field = null;
    if (root) root.dataset['open'] = 'false';
    return;
  }
  const changedField = field !== el;
  field = el;
  const node = ensureRoot();
  if (changedField) {
    layout = layoutFor(el);
    shift = layout === 'letters' && !el.value;
    render();
  }
  // Next frame, so a freshly created keyboard slides up rather than appearing.
  requestAnimationFrame(() => {
    node.dataset['open'] = 'true';
  });
}
