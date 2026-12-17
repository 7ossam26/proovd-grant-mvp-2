import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
/** Brand colors share the existing branding answer and its server-calculated discount. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { describeSaveState } from '../../lib/autosave.js';
import type { WorkspaceState } from '../founder/api.js';
import { stageRelayIn } from '../../components/anim.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { bonusReturn } from './bonusReturn.js';
import { useSetupWorkspace, type SetupWorkspace } from './useSetup.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { DiscountPill } from './DiscountPill.js';
import { useToast } from '../../motion/MotionProvider.js';
import './colors.css';

const SLOTS = 4;
const INITIAL = '#FFE2A3';
// Only saved color values are rendered as CSS. Free-form brand notes remain untouched.
function paletteIn(text: string): string[] {
  const values = text.match(/linear-gradient\(\d{1,3}deg, #[\da-f]{6}(?:[\da-f]{2})?, #[\da-f]{6}(?:[\da-f]{2})?\)|#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{3}\b/gi) ?? [];
  return [...new Set(values.map((value) => value.toLowerCase()))];
}
function withOpacity(hex: string, opacity: number) {
  return opacity === 100 ? hex : hex + Math.round(opacity / 100 * 255).toString(16).padStart(2, '0').toUpperCase();
}
function hsvHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const kk = (n + h / 60) % 6;
    const c = v - v * s * Math.max(Math.min(kk, 4 - kk, 1), 0);
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return ('#' + f(5) + f(3) + f(1)).toUpperCase();
}

/**
 * The reference's `applyHex(v)`, character for character. Returns the three
 * values rather than setting state, because here they are React state.
 *
 * A code that is not six hex digits returns null and NOTHING moves — the
 * reference's own early return, and the reason a half-typed code does not drag
 * the handle across the plane on every keystroke.
 */
function hexToHsv(value: string): { h: number; s: number; v: number } | null {
  const s = (value || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  const r = parseInt(s.slice(0, 2), 16) / 255;
  const g = parseInt(s.slice(2, 4), 16) / 255;
  const b = parseInt(s.slice(4, 6), 16) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let hh = 0;
  if (d) {
    if (mx === r) hh = 60 * (((g - b) / d) % 6);
    else if (mx === g) hh = 60 * ((b - r) / d + 2);
    else hh = 60 * ((r - g) / d + 4);
  }
  if (hh < 0) hh += 360;
  return { h: hh, s: mx ? d / mx : 0, v: mx };
}

export function ColorStep() {
  const { campaignId = '' } = useParams();
  const setup = useSetupWorkspace(campaignId);

  if (setup.failure) {
    return (
      <FlowPage pageId="color" param={campaignId}>
        <div className="ff-col__failure">
          <LoadFailure
            state="We could not open your campaign"
            whatHappened={setup.failure}
            next="Reload the page. Nothing you have saved is affected — this is only about reading it back."
            owner="Proovd"
            nextUpdate="As soon as you reload"
            action={NO_ACTION}
            reference={campaignId}
            getHelp={{ href: '/support' }}
            ring
          />
        </div>
      </FlowPage>
    );
  }

  if (!setup.state) {
    return <SurfaceLoading subject="your brand colours" reference="Your campaign" />;
  }

  return (
    <FlowPage pageId="color" param={campaignId}>
      <ColorScreen campaignId={campaignId} setup={{ ...setup, state: setup.state }} />
    </FlowPage>
  );
}

function ColorScreen({ campaignId, setup }: { campaignId: string; setup: SetupWorkspace & { state: WorkspaceState } }) {
  const { state, autosave } = setup;
  const { leave, leaveToPage } = useFlowNav();
  const [params] = useSearchParams();
  const { fromReview, backPage, backQuery } = bonusReturn(params);
  const [colors, setColors] = useState(state.brand.colors ?? '');
  const initial = hexToHsv(INITIAL)!;
  const [h, setH] = useState(initial.h);
  const [s, setS] = useState(initial.s);
  const [v, setV] = useState(initial.v);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [mode, setMode] = useState<'color' | 'gradient'>('color');
  const [format, setFormat] = useState<'hex' | 'rgb'>('hex');
  const [opacity, setOpacity] = useState(100);
  const [stop, setStop] = useState(0);
  const [stops, setStops] = useState([INITIAL, '#41ED98']);
  const [angle, setAngle] = useState(90);
  const [celebration, setCelebration] = useState(0);
  const pendingCelebration = useRef(false);
  // The entrance: pill, title, the picker card, Next, and the palette cascading in.
  const stageRoot = useRef<HTMLDivElement>(null);
  const arrival = useRef(flowDirection());
  const phone = usePhoneLayout();
  useLayoutEffect(() => { if (!phone) return stageRelayIn(stageRoot.current, arrival.current ?? 1, ['pill', 'head', 'panel', 'cta']); }, [phone]);
  const locked = state.listingPaid;
  const draft = hsvHex(h, s, v);
  const solid = withOpacity(draft, opacity);
  const currentStops = stops.map((value, index) => index === stop ? solid : value);
  const paint = mode === 'color' ? solid : `linear-gradient(${angle}deg, ${currentStops[0]}, ${currentStops[1]})`;
  const rgb = [1, 3, 5].map((index) => parseInt(draft.slice(index, index + 2), 16)).join(', ');
  const shownHex = hexDraft ?? (format === 'hex' ? draft.slice(1) : rgb);
  const saved = paletteIn(colors).slice(0, SLOTS);
  const validInput = hexDraft === null || (format === 'hex' ? !!hexToHsv(hexDraft) : validRgb(hexDraft));

  useEffect(() => {
    if (autosave.state.status === 'saved' && pendingCelebration.current) {
      pendingCelebration.current = false;
      setCelebration((value) => value + 1);
    }
  }, [autosave.state]);

  const write = useCallback((next: string) => {
    setColors(next);
    autosave.queue({ brandColors: next });
  }, [autosave]);

  /*
    The first colour adds itself (2026-12-01, the owner: "if the user moves the color around add the first color for
    them and make a toast pop up saying color added"). Once a Founder with an empty palette lets go of the picker (or
    stops nudging it with the arrow keys), the colour they landed on goes in as their first, and a toast says so.
    Once a visit, only in Color (a gradient is still being built), and never over a palette that has colours. A code
    typed into the box is left to Add or Enter: they may still be reaching for the button.
  */
  const toast = useToast();
  const firstAdd = useRef<{ done: boolean; timer?: number }>({ done: false });
  const latestCommit = useRef<(auto?: boolean) => boolean>(() => false);
  const addFirstSoon = useCallback((after: number) => {
    const first = firstAdd.current;
    if (first.done) return;
    window.clearTimeout(first.timer);
    first.timer = window.setTimeout(() => { latestCommit.current(true); }, after);
  }, []);
  useEffect(() => () => window.clearTimeout(firstAdd.current.timer), []);

  function validRgb(value: string) {
    const parts = value.split(',').map((part) => part.trim());
    return parts.length === 3 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
  }
  function applyHex(hex: string) {
    const parsed = hexToHsv(hex.slice(0, 7));
    if (parsed) { setH(parsed.h); setS(parsed.s); setV(parsed.v); }
  }
  function changeStop(index: number) {
    setStops(currentStops);
    setStop(index);
    const hex = currentStops[index]!;
    applyHex(hex);
    setOpacity(hex.length === 9 ? Math.round(parseInt(hex.slice(7), 16) / 255 * 100) : 100);
    setHexDraft(null);
  }
  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, kind: 'sv' | 'hue') => {
      if (locked) return;
      const el = event.currentTarget;
      setHexDraft(null);
      // A new press is still choosing: the first colour waits for its release.
      window.clearTimeout(firstAdd.current.timer);

      const apply = (ev: PointerEvent | React.PointerEvent) => {
        const r = el.getBoundingClientRect();
        if (kind === 'sv') {
          setS(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)));
          setV(1 - Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)));
        } else {
          setH(Math.min(360, Math.max(0, ((ev.clientX - r.left) / r.width) * 360)));
        }
      };

      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        /* Safari refuses a capture on a pointer that has already ended. The
           reference swallows it the same way; the drag still tracks. */
      }
      const move = (ev: PointerEvent) => apply(ev);
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        addFirstSoon(150);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      apply(event);
    },
    [locked, addFirstSoon],
  );

  /**
   * Arrow keys, which the reference has on neither surface.
   *
   * Added rather than reproduced, for the reason the focus rings below are:
   * a control a keyboard user cannot operate is not the same control (§28.5),
   * and it costs the composition nothing — no box moves and no treatment
   * changes. The step sizes are one percent of the axis and one degree of hue,
   * ten with Shift, which is the range-input convention a browser already
   * teaches. The reference's own keyboard path — typing a code — is untouched
   * and is still the fastest way to an exact colour.
   */
  function planeKeys(event: React.KeyboardEvent<HTMLDivElement>) {
    if (locked) return;
    const big = event.shiftKey ? 0.1 : 0.01;
    let ds = 0;
    let dv = 0;
    if (event.key === 'ArrowLeft') ds = -big;
    else if (event.key === 'ArrowRight') ds = big;
    else if (event.key === 'ArrowUp') dv = big;
    else if (event.key === 'ArrowDown') dv = -big;
    else return;
    event.preventDefault();
    setHexDraft(null);
    if (ds) setS((current) => Math.min(1, Math.max(0, current + ds)));
    if (dv) setV((current) => Math.min(1, Math.max(0, current + dv)));
    addFirstSoon(900);
  }

  /** The direction dial: pressing or dragging on it points the gradient where the pointer is. */
  function turnDial(event: React.PointerEvent<HTMLSpanElement>) {
    if (locked) return;
    event.preventDefault();
    const el = event.currentTarget;
    const point = (ev: PointerEvent | React.PointerEvent) => {
      const r = el.getBoundingClientRect();
      const degrees = Math.atan2(ev.clientX - (r.left + r.width / 2), (r.top + r.height / 2) - ev.clientY) * 180 / Math.PI;
      setAngle(Math.round((degrees + 360) % 360));
    };
    try { el.setPointerCapture(event.pointerId); } catch { /* as the plane's drag: it still tracks */ }
    const up = () => {
      el.removeEventListener('pointermove', point);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', point);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    point(event);
  }

  function hueKeys(event: React.KeyboardEvent<HTMLDivElement>) {
    if (locked) return;
    const step = event.shiftKey ? 10 : 1;
    let dh = 0;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') dh = -step;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') dh = step;
    else if (event.key === 'Home') dh = -h;
    else if (event.key === 'End') dh = 360 - h;
    else return;
    event.preventDefault();
    setHexDraft(null);
    setH((current) => Math.min(360, Math.max(0, current + dh)));
    addFirstSoon(900);
  }


  /** Adds what is picked. `auto`: the first colour adding itself, which says so in a toast instead. */
  function commit(auto = false): boolean {
    if (locked || !validInput) return false;
    if (auto && (firstAdd.current.done || mode !== 'color' || saved.length > 0)) return false;
    if (saved.length >= SLOTS) { setSaid('You have four colors saved. Remove one to add another.'); return false; }
    if (saved.includes(paint.toLowerCase())) { setSaid('This color is already in your palette.'); return false; }
    const line = `${paint} - `;
    pendingCelebration.current = true;
    write(colors.trim() ? `${colors.trimEnd()}\n${line}` : line);
    void autosave.flush();
    firstAdd.current.done = true;
    if (auto) { setSaid(''); toast('Color added', { hold: 1.2 }); }
    else setSaid(mode === 'gradient' ? 'Gradient added.' : `${draft} added.`);
    return true;
  }
  latestCommit.current = commit;
  function removeColor(value: string) {
    if (locked) return;
    pendingCelebration.current = false;
    write(colors.split('\n').filter((line) => !line.toLowerCase().includes(value.toLowerCase())).join('\n').trimEnd());
    void autosave.flush();
    setSaid('Color removed.');
  }
  function next() {
    void autosave.flush().then(() => fromReview ? leaveToPage(backPage, 1) : leaveToPage('interview', 1));
  }
  function back() {
    void autosave.flush().then(() => leave(`${founderFlowPath('branding', campaignId)}${fromReview ? backQuery : ''}`, -1));
  }
  const arrow = <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 12H4m7-7-7 7 7 7" /></svg>;
  return <div className="ff-colors" ref={stageRoot} data-mode={mode} data-locked={locked || undefined} onClick={(event) => {
    // Safari does not reliably blur a text field when a touch activates a
    // button. Picker actions should leave typing mode just like tapping away.
    if (!phone || !(event.target instanceof Element) || event.target.closest('input, select, textarea, label')) return;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && stageRoot.current?.contains(active)) active.blur();
  }}>
    <FlowPageHeader as="header" className="ff-colors__top">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <HelpDrawer pageId="color" param={campaignId} trigger={<button type="button" className="ff-colors__help">Help</button>} />
    </FlowPageHeader>
    <div className="ff-colors__content" data-kb-group data-kb-viewport>

      <div className="ff-colors__heading" data-kb-collapse>
        <FlowHeading guides={4} discount={<DiscountPill fee={state.fee} item="branding" className="ff-colors__pill" celebration={celebration} />}><h1 data-stage-anim="head">Show us your colors!</h1></FlowHeading>
      </div>
      <div className="ff-colors__panel" data-guide-reveal data-stage-anim="panel">
        <div className="ff-colors__picker">
          <div className="ff-colors__tabs" role="tablist" aria-label="Color type">
            {(['color', 'gradient'] as const).map((value) => <button key={value} id={`color-tab-${value}`} type="button" role="tab" aria-selected={mode === value} aria-controls="color-picker" tabIndex={mode === value ? 0 : -1} onClick={() => setMode(value)} onKeyDown={(event) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); const other = event.key === 'Home' ? 'color' : event.key === 'End' ? 'gradient' : mode === 'color' ? 'gradient' : 'color'; setMode(other); document.getElementById(`color-tab-${other}`)?.focus({ preventScroll: true }); } }}>{value === 'color' ? 'Color' : 'Gradient'}</button>)}
          </div>
          <div id="color-picker" role="tabpanel" aria-labelledby={`color-tab-${mode}`}>
            {mode === 'gradient' && <div className="ff-colors__gradient">
              <div aria-label="Gradient stops">{currentStops.map((value, index) => <button type="button" key={index} aria-label={`Edit gradient stop ${index + 1}`} aria-pressed={stop === index} style={{ background: value }} onClick={() => changeStop(index)} />)}</div>
              {/* The degrees, and beside them which way the colours run (2026-11-30, the owner: "most people don't know
                  degrees"): an arrow turned as the gradient is, 0 pointing up. It can be turned by hand too. */}
              <label className="ff-colors__angle"><span>Angle</span><input aria-label="Gradient angle" type="range" min="0" max="360" step="1" value={angle} disabled={locked} style={{ '--along': angle / 360 } as React.CSSProperties} onChange={(event) => setAngle(Number(event.target.value))} /><span className="ff-colors__dial" aria-hidden="true" onPointerDown={turnDial}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5m-4.5 4.5L12 5l4.5 4.5" transform={`rotate(${angle} 12 12)`} /></svg></span><output>{angle}{String.fromCharCode(176)}</output></label>
            </div>}
            <div className="ff-colors__plane" style={{ backgroundColor: hsvHex(h, 1, 1) }} tabIndex={locked ? -1 : 0} role="group" aria-label="Pick a shade. Left and right change saturation; up and down change brightness." onPointerDown={(event) => startDrag(event, 'sv')} onKeyDown={planeKeys}>
              <span className="ff-colors__handle" style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%` }} />
            </div>
            <div className="ff-colors__values" data-kb-anchor>
              <select aria-label="Color format" value={format} onChange={(event) => { setFormat(event.target.value as 'hex' | 'rgb'); setHexDraft(null); }}><option value="hex">Hex</option><option value="rgb">RGB</option></select>
              <span className="ff-colors__chip" style={{ background: solid }} aria-hidden="true" />
              <input id="brand-color-code" aria-label="Colour code" value={shownHex} aria-invalid={!validInput} spellCheck={false} autoComplete="off" autoCapitalize="characters" autoCorrect="off" enterKeyHint="done" disabled={locked} onChange={(event) => {
                const value = event.target.value; setHexDraft(value);
                if (format === 'hex') applyHex(value.startsWith('#') ? value : `#${value}`);
                else if (validRgb(value)) applyHex('#' + value.split(',').map((part) => Number(part.trim()).toString(16).padStart(2, '0')).join(''));
              }} onBlur={() => { if (validInput) setHexDraft(null); }} onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                // Phones: the keyboard's "done" closes the keyboard (the code is
                // already applied as it is typed). Desktop: Enter adds the colour.
                if (phone) event.currentTarget.blur(); else commit();
              }} />
              <label><input aria-label="Color opacity" type="number" inputMode="numeric" enterKeyHint="done" min="0" max="100" value={opacity} disabled={locked} onChange={(event) => setOpacity(Math.max(0, Math.min(100, Number(event.target.value))))} onKeyDown={(event) => { if (phone && event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} /><span>%</span></label>
            </div>
            <div className="ff-colors__hue" tabIndex={locked ? -1 : 0} role="slider" aria-label="Colour" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h)} onPointerDown={(event) => startDrag(event, 'hue')} onKeyDown={hueKeys}>
              <span className="ff-colors__handle" style={{ left: `${h / 360 * 100}%` }} />
            </div>
          </div>
        </div>
        <div className="ff-colors__swatches" aria-label="Your color palette">
          {Array.from({ length: SLOTS }, (_, index) => {
            const color = saved[index];
            if (!color && index === saved.length) return <div key={`draft-${index}`} className="ff-colors__addcard" data-palette-slot={index + 1} data-stage-each>
              <div style={{ background: paint }} role="img" aria-label="Selected color preview" />
              <button type="button" disabled={locked || !validInput} onClick={() => commit()}>Add</button>
            </div>;
            return color ? <div key={color} className="ff-colors__saved" data-palette-slot={index + 1} data-stage-each style={{ background: color }}>
              <button type="button" aria-label={`Remove ${color.toUpperCase()}`} disabled={locked} onClick={() => removeColor(color)}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
              <span>{color.startsWith('linear-gradient') ? 'Gradient' : color.toUpperCase()}</span>
            </div> : <button type="button" key={index} className="ff-colors__empty" data-stage-each aria-label={phone ? 'Add this color' : 'Choose another color'} disabled={locked} onClick={() => { if (phone) commit(); else document.getElementById('brand-color-code')?.focus({ preventScroll: true }); }}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 3v18M3 12h18" /></svg></button>;
          })}
        </div>
      </div>
      <div className="ff-colors__feedback" data-guide-reveal role="status" aria-live="polite">
        {locked ? 'Your listing fee is paid, so your campaign colors stay as they were checked.' : autosave.state.status === 'failed' || autosave.state.status === 'retrying' ? describeSaveState(autosave.state) : said}
        {autosave.state.status === 'failed' && <button type="button" onClick={() => void autosave.flush()}>Retry save</button>}
      </div>
      <button type="button" className="ff-colors__next" data-guide-reveal data-stage-anim="cta" aria-label={fromReview ? 'Next \u2014 back to Last look' : 'Next \u2014 your interview'} onClick={next}>Next</button>
    </div>
    <FlowBackButton type="button" className="ff-colors__back" aria-label="Back to your brand" onClick={back}>{arrow}Back</FlowBackButton>
  </div>;
}
