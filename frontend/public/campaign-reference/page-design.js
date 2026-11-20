/* Two of the page design's own settings (2026-11-16), beyond its colours and copy:

   · Check marks — the rounded boxes on the feature list ("There's room on this
     list."): the box colour, the icon's colour, and the icon (tick, plus, star,
     arrow or dot). Null colours follow the brand, as the page always has.
   · Idea lines — what the idea box's placeholder types out in turn. Only Admin
     sets them; with none set the page keeps its own examples (choreography.js).

   Admin sets both in the page editor and they save with the campaign's page
   design (content.design.checks / .ideas, checked by
   backend/src/founders/panel/page-design.ts). A Founder can restyle the check
   marks in their own editor, which keeps them in this browser, as it does the
   brand. What wins: what the editor is showing right now (its messages), then
   this browser's own choice (never in Admin's editor), then the campaign's
   design, then the defaults.

   editor.html loads this too, for the same rules (normalize, read, save). */
(() => {
 'use strict';
 const HEX = /^#[0-9a-f]{6}$/i;
 const ADMIN = new URLSearchParams(location.search).get('host') === 'admin';
 const KEY = window.ProovdCampaignScope ? window.ProovdCampaignScope.key('checks') : null;

 /* Each icon is one path in a 24 × 24 box, drawn with the box's stroke so the list's entrance can draw it in. */
 const ICONS = Object.freeze({
  tick: 'm5 12 4 4L19 6',
  plus: 'M12 5.5v13M5.5 12h13',
  star: 'M12 5.13L13.94 10.06L19.23 10.38L15.14 13.75L16.47 18.87L12 16.03L7.53 18.87L8.86 13.75L4.77 10.38L10.06 10.06Z',
  arrow: 'M5 12h13.5M13 6.5l5.5 5.5-5.5 5.5',
  dot: 'M12 10a2 2 0 1 1 0 4a2 2 0 1 1 0-4z',
 });
 const NAMES = Object.freeze({ tick: 'Tick', plus: 'Plus', star: 'Star', arrow: 'Arrow', dot: 'Dot' });
 const DEFAULTS = Object.freeze({ box: null, tick: null, icon: 'tick' });
 const MAX_IDEAS = 12, MAX_IDEA_LENGTH = 140;
 /* The page's own examples, typed after its stem ("I wish Clipzy could…") while Admin has set no lines. */
 const EXAMPLES = Object.freeze(['post straight to TikTok', 'put my face-cam on top', 'make clips longer than 30 seconds', 'give captions more styles']);

 /** The check marks as stored: upper-case hex or null, a known icon. Null when it is all defaults. */
 function normalizeChecks(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const colour = v => (typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : null);
  const box = colour(raw.box), tick = colour(raw.tick);
  const icon = Object.prototype.hasOwnProperty.call(ICONS, raw.icon) ? raw.icon : 'tick';
  return box || tick || icon !== 'tick' ? { box, tick, icon } : null;
 }
 /** The idea lines as stored: tidied, no empties or repeats, at most twelve of up to 140 characters. Null for none. */
 function normalizeIdeas(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const entry of raw) {
   if (typeof entry !== 'string') continue;
   const line = entry.replace(/\s+/g, ' ').trim().slice(0, MAX_IDEA_LENGTH);
   if (line && !out.includes(line)) out.push(line);
   if (out.length >= MAX_IDEAS) break;
  }
  return out.length ? out : null;
 }

 const readLocal = () => {
  if (!KEY || ADMIN) return null;
  try { return normalizeChecks(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return null; }
 };
 /** Keeps a Founder's own check marks in this browser (null clears them). False when storage is unavailable. */
 const saveLocal = checks => {
  if (!KEY || ADMIN) return false;
  try { const v = normalizeChecks(checks); if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); return true; } catch { return false; }
 };

 let liveChecks, liveIdeas;          // undefined until the editor says otherwise; then its value (null included)
 const design = () => {
  const content = window.ProovdPageContent && window.ProovdPageContent.get();
  return content && content.design && typeof content.design === 'object' ? content.design : null;
 };
 const currentChecks = () => {
  if (liveChecks !== undefined) return liveChecks || DEFAULTS;
  const d = design();
  return readLocal() || normalizeChecks(d && d.checks) || DEFAULTS;
 };
 const currentIdeas = () => {
  if (liveIdeas !== undefined) return liveIdeas;
  const d = design();
  return normalizeIdeas(d && d.ideas);
 };

 /* The colours go on the page as --check-box / --check-tick (brand-coverage.css falls back to the brand), the icon
    as html[data-check-icon] and as the path the page draws (Main.dc.html). Listeners hear only real changes. */
 const listeners = new Set();
 let lastChecks = '', lastIdeas = '';
 function apply() {
  const checks = currentChecks(), c = JSON.stringify(checks), i = JSON.stringify(currentIdeas());
  const moved = c !== lastChecks || i !== lastIdeas;
  if (c !== lastChecks) {
   const root = document.documentElement;
   if (checks.box) root.style.setProperty('--check-box', checks.box); else root.style.removeProperty('--check-box');
   // Marked too, so a gradient brand colour knows the boxes have a colour of their own (brand-coverage.css).
   if (checks.box) root.dataset.checkBox = 'own'; else delete root.dataset.checkBox;
   if (checks.tick) root.style.setProperty('--check-tick', checks.tick); else root.style.removeProperty('--check-tick');
   root.dataset.checkIcon = checks.icon;
  }
  lastChecks = c; lastIdeas = i;
  return moved;
 }
 const notify = () => { if (apply()) listeners.forEach(fn => { try { fn(); } catch (error) { console.warn('Page design listener failed', error); } }); };

 window.ProovdChecks = Object.freeze({
  ICONS, NAMES, DEFAULTS,
  normalize: normalizeChecks,
  read: readLocal,
  save: saveLocal,
  current: currentChecks,
  path: icon => ICONS[icon] || ICONS.tick,
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
 });
 window.ProovdIdeas = Object.freeze({
  MAX_IDEAS, MAX_IDEA_LENGTH, EXAMPLES,
  normalize: normalizeIdeas,
  /** Admin's lines for this campaign, or null for the page's own examples. */
  lines: currentIdeas,
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
 });

 apply();
 if (window.ProovdPageContent) window.ProovdPageContent.subscribe(notify);
 addEventListener('storage', e => { if (KEY && (e.key === KEY || e.key === null)) notify(); });
 if (window.parent !== window) addEventListener('message', e => {
  if (e.source !== window.parent || e.origin !== location.origin || !e.data) return;
  if (e.data.type === 'clipzy:checks:set') { liveChecks = normalizeChecks(e.data.checks); notify(); }
  if (e.data.type === 'clipzy:ideas:set') { liveIdeas = normalizeIdeas(e.data.ideas); notify(); }
 });
})();
