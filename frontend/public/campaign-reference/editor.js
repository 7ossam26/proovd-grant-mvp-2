(() => {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const frame = $('#frame'), dev = $('#device'), canvas = $('#canvas'), pv = $('#pv'), loading = $('#loading');
const brand = window.ClipzyBrand;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let mode = 'preview', connected = false, ready = false, editingOn = false, current = null, sectionList = [], lastCount = 0, zoom = 1;
const post = m => { try { frame.contentWindow.postMessage(m, location.origin); } catch {} };
const parentPost = m => { if (parent !== window) parent.postMessage(m, location.origin); };
frame.src = './Main.dc.html' + location.search;
let pageLoaded = false;
const fromFrame = e => e.source === frame.contentWindow && e.origin === location.origin;
const normHex = v => { v = String(v || '').trim(); if (!v.startsWith('#')) v = '#' + v; return /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : null; };

/* ------------------------------------------------------------ theme: the opposite of the page */
const setUi = () => { document.documentElement.dataset.ui = 'light'; };

/* ------------------------------------------------------------ canvas: the page at its real size */
function layout() {
 const chip = $('#zoom-chip');
 if (mode === 'preview') {                                     // inside the preview frame (sizes come from the CSS)
  Object.assign(dev.style, { left: 'var(--pv-frame)', top: 'var(--pv-bar)', width: 'calc(100vw - 2 * var(--pv-frame))', height: 'calc(100vh - var(--pv-bar) - var(--pv-frame))', transform: '' });
  zoom = 1; chip.hidden = true; return;
 }
 const pad = innerWidth <= 680 ? 8 : 24, cw = canvas.clientWidth - pad * 2, ch = canvas.clientHeight - pad * 2;
 if (cw <= 0 || ch <= 0) return;
 /* the page switches to its desktop layout at 1100 px: below that, show 1100 px scaled down a little rather than a different layout */
 let w = Math.min(cw, 1440), s = 1;
 if (cw < 1100 && innerWidth > 680) { w = 1100; s = cw / w; }
 Object.assign(dev.style, { left: pad + (cw - w * s) / 2 + 'px', top: pad + 'px', width: w + 'px', height: Math.round(ch / s) + 'px', transform: s < 1 ? `scale(${s})` : '' });
 zoom = s; chip.hidden = s >= .999; chip.textContent = `${Math.round(s * 100)}%`;
}
new ResizeObserver(layout).observe(canvas);

/* ------------------------------------------------------------ editing preview ⇄ editing
   The editor opens on the page alone, nearly full screen inside the preview frame, so it's seen whole first. Start
   editing shrinks it into the editor; Full screen grows it back. It's one element moving between the two spots
   (FLIP), so nothing reloads. The two spots have different shapes, so the page is scaled to cover the old spot and
   clipped to it exactly, then the clip opens up as it settles: the edges never jump. */
let flight = null;
function setMode(next) {
 if (next === mode) return;
 const first = dev.getBoundingClientRect();
 flight?.cancel();
 mode = next;
 if (mode === 'edit') enable(); else { clearInterval(retry); editingOn = false; post({ type: 'clipzy:edit:disable' }); }
 document.body.classList.toggle('previewing', mode === 'preview');
 $('.bar').inert = $('#panel').inert = $('#mbar').inert = mode === 'preview';
 if (mode === 'preview') brandSheet(false);
 pv.inert = mode !== 'preview';
 layout();
 const last = dev.getBoundingClientRect();
 if (reduceMotion || innerWidth <= 680 || !first.width || !last.width) return;
 const w = last.width / zoom, h = last.height / zoom;          // the page's own size before the canvas zoom
 const s = Math.max(first.width / w, first.height / h);         // big enough to cover the old spot…
 const cx = (w * s - first.width) / 2, cy = h * s - first.height; // …with this much to clip off each side and the bottom
 dev.classList.add('flying');
 flight = dev.animate([
  { transform: `translate(${first.left - cx - last.left}px,${first.top - last.top}px) scale(${s})`, borderRadius: 12 / s + 'px',
    clipPath: `inset(0px ${cx / s}px ${cy / s}px ${cx / s}px round ${12 / s}px)` },
  { transform: zoom < 1 ? `scale(${zoom})` : 'none', borderRadius: '12px', clipPath: 'inset(0px 0px 0px 0px round 12px)' }
 ], { duration: 520, easing: 'cubic-bezier(.22,.8,.16,1)' });
 const done = () => { dev.classList.remove('flying'); flight = null; };
 flight.onfinish = done; flight.oncancel = done;
}
let retry = 0;
function enable() {
 if (!connected || mode !== 'edit') return;                    // asked again when the page says hello
 post({ type: 'clipzy:edit:enable' });
 clearInterval(retry);
 retry = setInterval(() => { if (editingOn || mode !== 'edit') clearInterval(retry); else post({ type: 'clipzy:edit:enable' }); }, 700);
}
/* Preview is the clean campaign. Editing tools mount only while the editor is open. */
function openPanel() {
 if (mode === 'edit') return;
 setMode('edit');
 document.querySelectorAll('.panel .pb').forEach(panel => { panel.scrollTop = 0; });
}
let closing = false;
async function closeEditor() {
 if (mode === 'preview' || closing) return;
 closing = true; $('#fullscreen').disabled = true;
 try {
  if (!await flushPage()) return;
  closeMenu(); setMode('preview');
 } finally { closing = false; $('#fullscreen').disabled = false; }
}
/* Application status: opens under its button, and closes when someone clicks into the page. */
const applicationPop = $('#application-status');
applicationPop.addEventListener('beforetoggle', e => {
 if (e.newState !== 'open') return;
 const r = $('#pv-application').getBoundingClientRect(), width = Math.min(300, innerWidth - 32);
 applicationPop.style.top = r.bottom + 8 + 'px';
 applicationPop.style.left = Math.max(16, Math.min(r.left, innerWidth - width - 16)) + 'px';
});
addEventListener('blur', () => { if (applicationPop.matches(':popover-open')) applicationPop.hidePopover(); });

/* Hosted on the founder's homepage (host=home): room on the left for its menu button, a Pricing, FAQs & more button the homepage
   answers with its own page, and a chip saying the edits aren't approved yet, which the homepage switches on. */
const inHome = new URLSearchParams(location.search).get('host') === 'home';
/* Admin's page editor (host=admin, 2026-11-16): changes save to the campaign through the Admin page holding this
   editor — copy to its own fields, the rest as the page's design — never to this browser. */
const inAdmin = new URLSearchParams(location.search).get('host') === 'admin';
if (inAdmin) {
 document.documentElement.classList.add('in-admin');
 const label = document.querySelector('#pv-panel span'); if (label) label.textContent = 'Edit the page';
 const shots = [...document.querySelectorAll('.tips li')].find(li => li.querySelector('use[href="#i-image"]'));
 if (shots) shots.querySelector('b').textContent = 'Product shots and logo change by upload';
}
let adminPending = 0, brandTimer = 0;
function savingNote() {
 adminPending++;
 const s = $('#status'); clearTimeout(noteTimer); noteTimer = 0; s.classList.remove('bad'); s.textContent = 'Saving…';
}
function adminSaved(m) {
 adminPending = Math.max(0, adminPending - 1);
 if (m.ok) {
  savedText = 'Saved to the campaign';
  if (!adminPending && !noteTimer) { const s = $('#status'); s.textContent = savedText; s.classList.remove('bad'); }
  $('#pv-status').classList.add('saved'); $('#pv-status-text').textContent = 'Saved';
 } else note(m.message || 'That could not be saved. Nothing has changed.', true);
 if (m.what === 'brand') brandStatus.textContent = m.ok ? 'Saved to the campaign.' : (m.message || 'The brand could not be saved.');
 if (m.what === 'checks') checksNote.textContent = m.ok ? 'Saved to the campaign.' : (m.message || 'The check marks could not be saved.');
 if (m.what === 'ideas') { ideasNote.classList.toggle('bad', !m.ok); ideasNote.textContent = m.ok ? 'Saved to the campaign. The idea box types these out in turn.' : (m.message || 'The idea lines could not be saved.'); if (!m.ok) ideasSent = null; }
}
const manageButton = $('#pv-manage');
if (inHome) { document.documentElement.classList.add('in-home'); manageButton.hidden = false; }
manageButton.addEventListener('click', () => parentPost({ type: 'proovd:campaign:manage' }));
const showApproval = pending => $$('.pv-approval').forEach(chip => { chip.hidden = !inHome || !pending; });

/* Full screen covers the editor itself, so it carries across preview and editing. */
const fsButtons = $$('.fs-toggle');
document.addEventListener('fullscreenchange', () => {
 const on = !!document.fullscreenElement;
 fsButtons.forEach(b => { b.classList.toggle('on', on); b.title = on ? 'Exit full screen' : 'Full screen'; b.setAttribute('aria-label', b.title); });
 if (on && mode === 'preview') post({ type: 'clipzy:edit:replayMotion' });  // full screen shows the page as it plays
});
fsButtons.forEach(b => {
 b.hidden = !document.fullscreenEnabled;
 b.addEventListener('click', e => {
  (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  if (e.detail) b.blur();                                       // a mouse click shouldn't leave a focus ring on it; the keyboard keeps focus
 });
});
$('#fullscreen').addEventListener('click', closeEditor);

/* ------------------------------------------------------------ panel width: drag its edge (remembered in this browser) */
const work = $('.work'), grip = $('#grip'), PW = window.ProovdCampaignScope.key('panel-width'), PW_MIN = 260, PW_MAX = 440, PW_DEF = 320;
const setPanel = (w, save) => {
 w = Math.round(Math.max(PW_MIN, Math.min(PW_MAX, Math.min(w, innerWidth - 480))));
 work.style.setProperty('--panel-w', w + 'px'); grip.setAttribute('aria-valuenow', w);
 if (save) try { localStorage.setItem(PW, w); } catch {}
};
try { setPanel(+localStorage.getItem(PW) || PW_DEF); } catch { setPanel(PW_DEF); }
grip.setAttribute('aria-valuemin', PW_MIN); grip.setAttribute('aria-valuemax', PW_MAX);
grip.addEventListener('pointerdown', e => {
 e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add('resizing');
 const move = ev => setPanel(innerWidth - ev.clientX, false);
 const up = ev => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
  document.body.classList.remove('resizing'); setPanel(innerWidth - ev.clientX, true); };
 grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
});
grip.addEventListener('dblclick', () => setPanel(PW_DEF, true));
grip.addEventListener('keydown', e => {
 const w = parseFloat(getComputedStyle(work).getPropertyValue('--panel-w')) || PW_DEF;
 if (e.key === 'ArrowLeft') { e.preventDefault(); setPanel(w + 16, true); }
 if (e.key === 'ArrowRight') { e.preventDefault(); setPanel(w - 16, true); }
});
$('#pv-panel').addEventListener('click', openPanel);
$('.bar').inert = $('#panel').inert = $('#mbar').inert = true;

/* Phones: the page fills the screen and its own toolbar edits whatever is tapped. Brand settings open from the bottom bar
   as a sheet over the page; Done, the shade above it or Escape put it away. */
const brandOpen = $('#brand-open');
function brandSheet(on) {
 document.body.classList.toggle('brand-open', on);
 brandOpen.setAttribute('aria-expanded', String(on));
 if (on) { $('#view-page .pb').scrollTop = 0; $('#brand-done').focus({ preventScroll: true }); }
}
brandOpen.addEventListener('click', () => { post({ type: 'clipzy:edit:deselect' }); brandSheet(true); });

/* Phones (2026-11-26, the owner: "make an intuitive campaign editor on the phone"): whatever is tapped on the page opens
   its own controls in the same sheet: its words in a field, its colors, Replace image or logo, Reset, and Done. The page
   stays in view above the sheet, with the selection scrolled into sight there, so every change is seen as it is made.
   Tapping something else on the page moves the sheet to it; Done (or Escape) closes it. */
const onPhone = () => getComputedStyle($('#mbar')).display !== 'none';
function selSheet(on) {
 document.body.classList.toggle('sel-open', on);
 if (!on) return;
 brandSheet(false);
 revealSelection();
}

/* Phones: typing in a sheet. iOS brings its keyboard up over the foot of the screen and slides the screen up to show the
   field (the page this editor sits in keeps its size). While the keyboard is up the sheet rides on it with only the field
   being typed in, and the page moves down with the slide to fill what shows above it (the top bar goes off the top), the
   selection kept in sight there, so each word lands on the page as it is typed. The keyboard's own "done", or a tap on
   the page, puts it away: the page goes back under the bar and the sheet comes back whole. */
let shown = { top: 0, gap: 0, shift: 0 }, typingFrame = 0, restHeight = 0, restWidth = 0;
function screenView() {
 try { if (parent !== window && window.frameElement && parent.visualViewport) return { vv: parent.visualViewport, at: window.frameElement.getBoundingClientRect().top, inner: parent.innerHeight }; } catch {}
 return window.visualViewport ? { vv: window.visualViewport, at: 0, inner: innerHeight } : null;
}
function placeTyping() {
 const field = document.activeElement, view = screenView(), vv = view && view.vv;
 const inSheet = onPhone() && !!vv && field instanceof HTMLElement && $('#panel').contains(field)
  && field.matches('textarea, input:not([type=color], [type=range], [type=file], [type=checkbox], [type=radio], [type=button])');
 // How much the keyboard covers: the screen's height with none up, less what shows now. Focus is not proof of a
 // keyboard (a hardware keyboard shows none), so only a screen that really shrank counts.
 if (vv && vv.width !== restWidth) { restWidth = vv.width; restHeight = 0; }
 if (vv && !inSheet) restHeight = Math.max(restHeight, vv.height);
 const up = inSheet && Math.max(restHeight, view.inner) - vv.height >= 120 && Math.abs(vv.scale - 1) < .01;
 let next = { top: 0, gap: 0, shift: 0 };
 if (up) {
  const top = vv.offsetTop - view.at, rest = $('#frame').getBoundingClientRect().top - shown.shift;   // the page's top, unmoved
  next = { top: Math.max(0, Math.round(top)), gap: Math.max(0, Math.round(innerHeight - top - vv.height)), shift: Math.max(0, Math.round(top - rest)) };
 }
 const group = up ? field.closest('.grp') : null;
 if (next.top === shown.top && next.gap === shown.gap && next.shift === shown.shift && document.body.classList.contains('typing') === up && (!group || group.hasAttribute('data-typing'))) return;
 shown = next;
 // The field's group stays, and in it only the part holding the field (the words, or the hex code with its picker).
 $$('#panel [data-typing]').forEach(el => el.removeAttribute('data-typing'));
 if (group) [group, [...group.children].find(part => part.contains(field))].forEach(el => el && el.setAttribute('data-typing', ''));
 document.body.classList.toggle('typing', up);
 document.body.style.setProperty('--kb-gap', shown.gap + 'px');
 document.body.style.setProperty('--kb-shift', shown.shift + 'px');
 revealSelection();
}
const soonTyping = () => { cancelAnimationFrame(typingFrame); typingFrame = requestAnimationFrame(placeTyping); };
/* What the page shows of itself (from the top of what is in view down to the sheet's resting place, its slide aside),
   sent to the page so it scrolls the selection into the middle of it. */
function revealSelection(end = false) {
 if (!document.body.classList.contains('sel-open')) return;
 const page = $('#frame').getBoundingClientRect().top, rest = innerHeight - shown.gap - $('#panel').offsetHeight;
 post({ type: 'clipzy:edit:reveal', top: Math.round(Math.max(0, shown.top - page)), room: Math.round(rest - page), end });
}
(() => { const view = screenView(); if (view) { view.vv.addEventListener('resize', soonTyping); view.vv.addEventListener('scroll', soonTyping); } })();
$('#panel').addEventListener('focusin', soonTyping);
$('#panel').addEventListener('focusout', () => setTimeout(placeTyping));
$('#brand-done').addEventListener('click', () => { brandSheet(false); brandOpen.focus({ preventScroll: true }); });
$('#sheet-scrim').addEventListener('click', () => brandSheet(false));
/* Either sheet also goes the way iOS sheets do: pulled down by its head (where the grabber is), it follows the finger,
   and let go past a third of its height, or with a flick, it closes; short of that it settles back. */
(() => {
 const panel = $('#panel');
 let drag = null;
 panel.addEventListener('pointerdown', e => {
  if (!onPhone() || !e.isPrimary || document.body.classList.contains('typing') || e.target.closest('button')) return;
  if (!e.target.closest('.ph, .sheet-head') || !document.body.matches('.sel-open, .brand-open')) return;
  drag = { id: e.pointerId, y: e.clientY, dy: 0, at: e.timeStamp, last: e.clientY, lastAt: e.timeStamp, speed: 0 };
  try { panel.setPointerCapture(e.pointerId); } catch {}
  panel.style.transition = 'none';
 });
 panel.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.dy = Math.max(0, e.clientY - drag.y);
  drag.speed = (e.clientY - drag.last) / Math.max(1, e.timeStamp - drag.lastAt);
  drag.last = e.clientY; drag.lastAt = e.timeStamp;
  panel.style.transform = `translateY(${drag.dy}px)`;
 });
 const release = e => {
  if (!drag || e.pointerId !== drag.id) return;
  const { dy, speed } = drag; drag = null;
  panel.style.transition = ''; panel.style.transform = '';
  if (dy < panel.offsetHeight / 3 && !(dy > 24 && speed > .45)) return;
  if (document.body.classList.contains('brand-open')) { brandSheet(false); return; }
  selSheet(false); post({ type: 'clipzy:edit:deselect' });
 };
 panel.addEventListener('pointerup', release);
 panel.addEventListener('pointercancel', release);
})();
layout();

/* ------------------------------------------------------------ connection to the page */
function hideLoading() { loading.classList.add('gone'); }
frame.addEventListener('load', () => {
 setTimeout(hideLoading, 3000);                                // fallback: normally the page says when it's drawn
 setTimeout(() => { if (!connected) { loading.classList.remove('gone'); loading.innerHTML = '<b>The page didn’t connect to the editor.</b><span>Check that Main.dc.html loads content-overrides.js, then reload this tab.</span>'; } }, 9000);
});

addEventListener('message', e => {
 if (!fromFrame(e) || !e.data || typeof e.data.type !== 'string') return;
 const m = e.data;
 if (m.type === 'clipzy:edit:flushed') { const complete = saveWaiters.get(m.requestId); if (complete) { saveWaiters.delete(m.requestId); complete(m.ok === true); } }
 if (m.type === 'clipzy:edit:hello') { connected = true; if (mode === 'edit' && !editingOn) enable(); }
 if (m.type === 'proovd:page:hello') sendPageContent();
 if (inAdmin && m.type === 'clipzy:edit:field' && typeof m.key === 'string') { savingNote(); parentPost({ type: 'proovd:campaign:field', key: m.key, value: m.value }); }
 if (inAdmin && m.type === 'clipzy:edit:design') { savingNote(); parentPost({ type: 'proovd:campaign:design', items: m.items }); }
 // The file Admin picked for the picture in "Keep the moment" (2026-11-20): the Admin page uploads it to the campaign.
 if (inAdmin && m.type === 'clipzy:edit:shot' && m.file) { savingNote(); parentPost({ type: 'proovd:campaign:shot', file: m.file }); }
 if (m.type === 'clipzy:edit:panel') showPanelGroup(m.group);
 if (m.type === 'clipzy:edit:pageReady') { hideLoading(); pageLoaded = true; savedState({ ok: true, readiness: true, count: m.count || 0 }); parentPost({ type: 'proovd:campaign:ready', count: m.count || 0 }); }
 if (m.type === 'clipzy:edit:ready') {
  if (mode !== 'edit') { editingOn = false; post({ type: 'clipzy:edit:disable' }); return; }
  ready = true; editingOn = true; $('#sections-btn').disabled = false;
  sectionList = m.sections || []; renderSections();
  lastCount = m.count || 0; savedState({ ok: true, readiness: true, count: lastCount, canUndo: !!m.canUndo, canRedo: !!m.canRedo });
  if (m.mode) setUi(m.mode);
  sendBrand();
  if (checksTouched) sendChecks();
  if (ideasTouched) post({ type: 'clipzy:ideas:set', ideas: ideasKit.normalize(ideasText.value.split('\n')) });
 }
 if (m.type === 'clipzy:edit:saved') { savedState(m); if (m.sections) { sectionList = m.sections; renderSections(); } }
 if (m.type === 'clipzy:edit:select') {
  showSelection(m.item);
  // The page describes the selection again after every change to it: only one just picked (a tap) moves the page.
  if (onPhone() && (m.picked || !m.item)) selSheet(!!m.item);
  if (m.focusPanel && m.item) requestAnimationFrame(() => {
   const target = m.item.textKey ? $('#f-text') : [...$('#view-sel').querySelectorAll('button,input,textarea')].find(el => !el.disabled && el.getClientRects().length);
   target?.focus();
  });
 }
 if (m.type === 'clipzy:edit:live' && current && current.textKey === m.key && document.activeElement !== $('#f-text')) $('#f-text').value = m.text;
 if (m.type === 'clipzy:edit:mode') setUi(m.mode);
 if (m.type === 'clipzy:edit:error') note(m.message, true);
});

/* ------------------------------------------------------------ status, undo, reset */
let noteTimer = 0, savedText = 'Loading…';
function showSaveError(message) {
 $('#proovd-save-error-message').textContent = message;
 $('#proovd-save-error').hidden = false;
}
function savedState(m) {
 const s = $('#status');
 const failed = m.ok === false || (m.readiness && !$('#proovd-save-error').hidden);
 if (failed) showSaveError('Your changes could not be saved on this device. Browser storage may be full or unavailable.');
 else if (!m.readiness) $('#proovd-save-error').hidden = true;
 s.classList.toggle('bad', !!failed);
 savedText = failed ? 'Could not save on this device.' : inAdmin ? (adminPending ? 'Saving…' : 'Changes save to the campaign') : m.count ? 'Saved on this device' : 'No changes yet';
 if (!noteTimer) s.textContent = savedText;
 const saved = !failed && !!m.count;
 $('#pv-status').classList.toggle('bad', !!failed);
 $('#pv-status').classList.toggle('saved', saved);
 $('#pv-status-text').textContent = failed ? 'Couldn’t save' : saved ? 'Saved' : 'No changes yet';
 if ('canUndo' in m) { $('#undo').disabled = !m.canUndo; $('#redo').disabled = !m.canRedo; }
 $('#reset-all').disabled = !m.count;
 if (inHome && !m.readiness && !failed && (m.count || 0) !== lastCount) parentPost({ type: 'proovd:campaign:edited', count: m.count || 0 });
 lastCount = m.count || 0;
}
function note(text, bad) {
 const s = $('#status'); clearTimeout(noteTimer);
 if (bad && mode === 'preview') showSaveError(text);
 s.textContent = text; s.classList.toggle('bad', !!bad);
 noteTimer = setTimeout(() => { noteTimer = 0; s.textContent = savedText; s.classList.remove('bad'); }, 4000);
}
$('#undo').addEventListener('click', () => post({ type: 'clipzy:edit:undo' }));
$('#redo').addEventListener('click', () => post({ type: 'clipzy:edit:redo' }));
let armed = 0;
$('#reset-all').addEventListener('click', e => {
 const b = e.currentTarget, t = b.querySelector('.t');
 if (!armed) { t.textContent = 'Click again to reset'; b.classList.add('warn'); armed = setTimeout(() => { armed = 0; t.textContent = 'Reset all'; b.classList.remove('warn'); }, 3000); return; }
 clearTimeout(armed); armed = 0; t.textContent = 'Reset all'; b.classList.remove('warn');
 post({ type: 'clipzy:edit:resetAll' });
});
addEventListener('keydown', e => {
 const typing = e.target.closest('input, textarea, select');
 const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
 if (mod && (k === 'z' || k === 'y') && !typing) { e.preventDefault(); post({ type: 'clipzy:edit:' + (e.shiftKey || k === 'y' ? 'redo' : 'undo') }); }
 if (e.key === 'Escape') {
  if (!$('#sections-menu').hidden) { closeMenu(true); return; }
  if (document.body.classList.contains('brand-open')) { brandSheet(false); brandOpen.focus({ preventScroll: true }); return; }
  if (!typing && current) post({ type: 'clipzy:edit:deselect' });
 }
});

/* ------------------------------------------------------------ sections menu */
const menu = $('#sections-menu'), menuBtn = $('#sections-btn');
function renderSections() {
 menu.replaceChildren();
 sectionList.forEach(s => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem');
  const n = document.createElement('span'); n.textContent = s.name;
  const c = document.createElement('span'); c.className = 'ct'; c.textContent = s.edits ? `${s.edits} ${s.edits === 1 ? 'change' : 'changes'}` : '';
  b.append(n, c);
  b.addEventListener('click', () => { post({ type: 'clipzy:edit:goto', key: s.key }); closeMenu(); });
  menu.append(b);
 });
}
function openMenu() { menu.hidden = false; menuBtn.setAttribute('aria-expanded', 'true'); menu.querySelector('button')?.focus(); }
function closeMenu(focus) { if (menu.hidden) return; menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); if (focus) menuBtn.focus(); }
menuBtn.addEventListener('click', () => menu.hidden ? openMenu() : closeMenu());
document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu-wrap')) closeMenu(); });
addEventListener('blur', () => closeMenu());                                 // clicking into the page closes it too
menu.addEventListener('keydown', e => {
 const items = [...menu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
 if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
 if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
});

/* ------------------------------------------------------------ selection panel */
const show = (sel, on) => { $(sel).hidden = !on; };
function renderSwatches(box, list, cur) {
 const want = list.map(s => s[0]).join();
 if (box.dataset.v !== want) {
  box.dataset.v = want; box.replaceChildren();
  list.forEach(([v, n]) => {
   const b = document.createElement('button'); b.type = 'button'; b.className = 'sw'; b.dataset.v = v;
   b.title = `${n} · ${v}`; b.setAttribute('aria-label', `${n}, ${v}`); b.style.background = v; box.append(b);
  });
 }
 box.querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === cur)));
}
function setCustom(prop, hex) {
 const picker = $('#c-' + prop), field = $('#h-' + prop);
 if (document.activeElement !== picker) picker.value = (hex || '#000000').toLowerCase();
 if (document.activeElement !== field) { field.value = hex || ''; field.removeAttribute('aria-invalid'); }
}
function showSelection(it) {
 const fresh = !current || !it || current.key !== it.key;
 current = it;
 $('#view-page').hidden = !!it; $('#view-sel').hidden = !it;
 if (!it) return;
 if (fresh) $('#sel-body').scrollTop = 0;
 $('#sel-name').textContent = it.name;

 show('#g-text', !!it.textKey);
 if (it.textKey) {
  const ta = $('#f-text');
  if (document.activeElement !== ta) ta.value = it.text;
  ta.setAttribute('aria-label', it.kind === 'button' ? 'Button text' : 'Text');
  ta.classList.toggle('one', it.kind === 'button');
  $('#g-text label').textContent = it.kind === 'button' ? 'Button text' : 'Text';
  show('#text-tip', it.inline); show('#r-text', it.edited.text);
 }
 show('#g-color', !!it.textKey);
 if (it.textKey) { renderSwatches($('#sw-color'), it.swatches.color, it.color); setCustom('color', it.color); show('#r-color', it.edited.color); }
 show('#g-fill', it.hasFill);
 if (it.hasFill) { $('#fill-label').textContent = it.fillLabel; renderSwatches($('#sw-fill'), it.swatches.fill, it.fill); setCustom('fill', it.fill); show('#r-fill', it.edited.fill); }
 show('#g-image', it.kind === 'image');
 if (it.kind === 'image') { if ($('#img-prev').src !== it.src) $('#img-prev').src = it.src; show('#r-src', it.edited.src); }
 show('#g-logo', it.kind === 'logo');
 if (it.kind === 'logo') {
  const box = $('#logo-prev'); box.replaceChildren();
  if (it.logo) { const img = new Image(); img.src = it.logo; img.alt = 'Current logo'; box.append(img); }
  else { const w = document.createElement('span'); w.className = 'wordmark'; w.textContent = it.logoText || 'clipzy.'; box.append(w); }
  show('#r-logo', it.edited.logo);
 }
 show('#g-bg', !!it.bg);
 if (it.bg) { $('#bg-name').textContent = it.bg.name; $('#bg-dot').style.background = it.bg.fill || 'transparent'; }
 show('#g-reset', Object.values(it.edited).some(Boolean));
}

/* Capture the key with the typed value: selection replies cannot redirect a pending edit. */
let textTimer = 0, pendingText = null, saveSequence = 0;
const saveWaiters = new Map();
function flushPendingText() {
 clearTimeout(textTimer); textTimer = 0;
 if (!pendingText) return;
 const change = pendingText; pendingText = null;
 post({ type: 'clipzy:edit:set', key: change.key, prop: 'text', value: change.value, live: true });
 if (document.body.classList.contains('typing')) revealSelection(true);   // words that wrap onto a new line stay in sight
}
function flushPage() {
 saveWaiting();                                                  // check marks and idea lines still waiting to save
 flushPendingText();
 post({ type: 'clipzy:edit:endLive' });
 const requestId = ++saveSequence;
 $('#status').textContent = 'Saving on this device…';
 return new Promise(resolve => {
  const timeout = setTimeout(() => {
   saveWaiters.delete(requestId);
   showSaveError('We could not confirm your save. Please retry before leaving this tab.');
   note('Could not confirm your save. Keep this page open and try again.', true);
   resolve(false);
  }, 4000);
  saveWaiters.set(requestId, ok => {
   clearTimeout(timeout);
   if (ok) savedState({ ok: true, count: lastCount });
   else { showSaveError('Your changes could not be saved. Browser storage may be full or unavailable.'); note('Could not save. Keep this page open and try a smaller image.', true); }
   resolve(ok);
  });
  post({ type: 'clipzy:edit:flush', requestId });
 });
}
$('#f-text').addEventListener('input', e => {
 const key = current && current.textKey;
 if (!key) return;
 if (pendingText && pendingText.key !== key) flushPendingText();
 clearTimeout(textTimer);
 pendingText = { key, value: e.target.value };
 $('#status').textContent = 'Saving on this device…';
 textTimer = setTimeout(flushPendingText, 120);
});
$('#f-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur(); } });
$('#f-text').addEventListener('blur', () => { flushPendingText(); post({ type: 'clipzy:edit:endLive' }); });
$('#r-text').addEventListener('click', () => { flushPendingText(); if (current) post({ type: 'clipzy:edit:set', key: current.textKey, prop: 'text', value: null }); });

/* colors: swatches, the system picker (live while dragging) or a hex code */
['color', 'fill'].forEach(prop => {
 const box = $('#sw-' + prop), picker = $('#c-' + prop), hex = $('#h-' + prop);
 const key = () => current && (prop === 'color' ? current.textKey : current.key);
 box.addEventListener('click', e => { const b = e.target.closest('.sw'); if (b && key()) post({ type: 'clipzy:edit:set', key: key(), prop, value: b.dataset.v }); });
 picker.addEventListener('input', () => { hex.value = picker.value.toUpperCase(); if (key()) post({ type: 'clipzy:edit:set', key: key(), prop, value: picker.value.toUpperCase(), live: true }); });
 picker.addEventListener('change', () => post({ type: 'clipzy:edit:endLive' }));
 const commit = () => {
  const v = normHex(hex.value);
  if (v && key()) { picker.value = v.toLowerCase(); hex.value = v; post({ type: 'clipzy:edit:set', key: key(), prop, value: v }); }
  else if (hex.value.trim()) { hex.setAttribute('aria-invalid', 'true'); note('Enter a six-digit hex code, like #9147FF.', true); }
 };
 hex.addEventListener('change', commit);
 hex.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
 hex.addEventListener('input', () => hex.removeAttribute('aria-invalid'));
 $('#r-' + prop).addEventListener('click', () => key() && post({ type: 'clipzy:edit:set', key: key(), prop, value: null }));
});

/* images: scaled down in the browser so they fit in local storage */
async function shrink(file, max) {
 const { imageDataUrl } = await import('/image-compression/client.js');
 return imageDataUrl(file, { maxEdge: max });
}
function upload(input, prop, max) {
 input.addEventListener('change', async () => {
  const f = input.files[0]; input.value = ''; if (!f || !current) return;
  const key = current.key; note('Preparing image…');
  try { post({ type: 'clipzy:edit:set', key, prop, value: await shrink(f, max) }); note('Image replaced.'); }
  catch { note('That file couldn’t be read as an image.', true); }
 });
}
$('#b-image').addEventListener('click', () => $('#f-image').click());
$('#b-logo').addEventListener('click', () => $('#f-logo').click());
upload($('#f-image'), 'src', 1400);
upload($('#f-logo'), 'logo', 600);
$('#r-src').addEventListener('click', () => current && post({ type: 'clipzy:edit:set', key: current.key, prop: 'src', value: null }));
$('#r-logo').addEventListener('click', () => current && post({ type: 'clipzy:edit:set', key: current.key, prop: 'logo', value: null }));
$('#b-bg').addEventListener('click', () => current && current.bg && post({ type: 'clipzy:edit:selectBg', key: current.bg.key }));
$('#reset-sel').addEventListener('click', () => post({ type: 'clipzy:edit:resetSelection' }));
$('#done').addEventListener('click', () => post({ type: 'clipzy:edit:deselect' }));

/* ------------------------------------------------------------ brand settings (same behaviour as the brand page) */
const paletteColors = $('#palette-colors'), addColor = $('#add-color'), paletteHelp = $('#palette-help'), brandStatus = $('#brand-status');
const vibeSlider = $('#brand-vibe'), modeButtons = $$('[data-mode]');
const roles = [['auto', 'Automatic'], ['primary', 'Primary'], ['dark', 'Dark anchor'], ['light', 'Light anchor'], ['secondary', 'Supporting accent']];
let settings = brand.normalizeSettings(brand.readSettings());
/* A palette entry can be a gradient the Founder set in the Color step (brand-theme.js, 2026-11-20). It stays one entry
   and shows as one swatch: the picker's well is painted with the gradient and the code field says "Gradient", as the
   Color step does. Picking or typing a colour for the entry replaces the gradient; its role works as any entry's. */
const plainRow = row => { row.querySelector('.color-pick')?.classList.remove('is-gradient'); const f = row.querySelector('input[type=text]'); f.placeholder = ''; f.removeAttribute('title'); };
function renderColors() {
 paletteColors.replaceChildren();
 settings.colors.forEach((entry, index) => {
  const row = document.createElement('div'); row.className = 'palette-color'; row.dataset.index = index;
  const heading = document.createElement('div'); heading.className = 'color-heading';
  const label = document.createElement('label'); label.htmlFor = 'brand-picker-' + index; label.textContent = 'Color ' + (index + 1); heading.append(label);
  if (settings.colors.length > 1) { const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'remove-color'; rm.dataset.remove = index; rm.textContent = 'Remove'; rm.setAttribute('aria-label', 'Remove color ' + (index + 1)); heading.append(rm); }
  const colorRow = document.createElement('div'); colorRow.className = 'color-row';
  const isGradient = !!brand.gradient(entry.color);
  const picker = document.createElement('input'); picker.type = 'color'; picker.id = label.htmlFor; picker.value = brand.solidOf(entry.color).toLowerCase(); picker.dataset.kind = 'picker';
  const pick = document.createElement('span'); pick.className = 'color-pick'; pick.append(picker);
  const field = document.createElement('input'); field.type = 'text'; field.className = 'hex'; field.value = isGradient ? '' : entry.color; field.spellcheck = false; field.autocomplete = 'off'; field.dataset.kind = 'hex'; field.setAttribute('aria-label', 'Color ' + (index + 1) + ' hex code');
  if (isGradient) { pick.classList.add('is-gradient'); pick.style.setProperty('--gradient', entry.color); field.placeholder = 'Gradient'; field.title = entry.color; }
  colorRow.append(pick, field);
  const roleRow = document.createElement('div'); roleRow.className = 'role-control';
  const roleLabel = document.createElement('label'); roleLabel.htmlFor = 'brand-role-' + index; roleLabel.textContent = 'Role';
  const select = document.createElement('select'); select.id = roleLabel.htmlFor; select.dataset.kind = 'role';
  roles.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; select.append(o); }); select.value = entry.role;
  const assignment = document.createElement('p'); assignment.className = 'color-assignment';
  roleRow.append(roleLabel, select); row.append(heading, colorRow, roleRow, assignment); paletteColors.append(row);
 });
 updateAssignments();
}
function updateAssignments() {
 const assignments = brand.roleAssignments(settings), resolved = brand.resolveRoles(settings);
 [...paletteColors.children].forEach((row, index) => {
  const a = assignments.find(x => x.index === index);
  row.querySelector('.color-assignment').textContent = a ? (a.label + (settings.colors[index].role === 'auto' ? ' · automatic' : '')) : 'Related tone';
  row.querySelector('select').value = settings.colors[index].role;
 });
 addColor.disabled = settings.colors.length >= 4; addColor.textContent = settings.colors.length >= 4 ? 'Four colors added' : 'Add color';
 const dd = resolved.dark?.source === 'derived', ld = resolved.light?.source === 'derived';
 paletteHelp.textContent = dd && ld ? 'Readable dark and light tones are generated from your colors.' : dd ? 'A readable dark tone is generated from your colors.' : ld ? 'A readable light tone is generated from your colors.' : 'Your light and dark colors are used as they are.';
}
const updateModes = () => modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode)));
const updateVibe = () => { vibeSlider.value = 100 - settings.vibe; vibeSlider.setAttribute('aria-valuetext', settings.vibe < 34 ? 'Calm & serious' : settings.vibe > 66 ? 'Fun & exciting' : 'Balanced'); };
function swatches() {
 const p = brand.palette(settings.color, settings.mode, settings.vibe, settings.colors);
 $('#sw-surface').style.background = p.surface; $('#sw-ink').style.background = p.ink; $('#sw-solid').style.background = p['solid-gradient'] || p.solid;   // a gradient brand shows as one
 dev.style.background = p.surface;
 loading.style.background = p.surface; loading.style.color = p.muted; loading.style.setProperty('--ink', p.ink);
}
const sendBrand = () => { if (ready) post({ type: 'clipzy:brand:set', ...settings }); };
function updateBrand({ rebuild = false } = {}) {
 settings = brand.normalizeSettings(settings);
 rebuild ? renderColors() : updateAssignments();
 updateModes(); updateVibe(); swatches(); setUi(settings.mode); sendBrand(); renderChecks();
 const ok = brand.saveSettings(settings.color, settings.mode, settings.vibe, settings.colors);
 brandStatus.textContent = ok ? 'Saved in this browser. Preview updated.' : 'Preview updated. Browser storage is unavailable.';
 if (inAdmin) {
  brandStatus.textContent = 'Saving to the campaign…';
  clearTimeout(brandTimer);
  brandTimer = setTimeout(() => {
   savingNote();
   parentPost({ type: 'proovd:campaign:brand', brand: {
    color: settings.color, mode: settings.mode, vibe: Math.round(Number(settings.vibe) || 0),
    // a gradient entry goes whole, in the one form the campaign's page design stores (backend page-design.ts)
    colors: (settings.colors || []).filter(c => c && brand.swatch(c.color)).map(c => ({ color: brand.swatch(c.color), role: c.role || 'auto' })),
   } });
  }, 500);
 }
}
function editHex(field, commit) {
 const row = field.closest('.palette-color'), index = +row.dataset.index, v = normHex(field.value);
 if (v) { settings.colors[index].color = v; plainRow(row); row.querySelector('input[type=color]').value = v.toLowerCase(); if (commit) field.value = v; field.removeAttribute('aria-invalid'); updateBrand(); }
 else if (commit) { field.setAttribute('aria-invalid', 'true'); brandStatus.textContent = 'Enter a six-digit hex code, like #9147FF.'; }
}
paletteColors.addEventListener('input', e => {
 const input = e.target, row = input.closest('.palette-color'); if (!row) return;
 if (input.dataset.kind === 'hex') editHex(input, false);
 if (input.dataset.kind === 'picker') { settings.colors[+row.dataset.index].color = input.value.toUpperCase(); plainRow(row); row.querySelector('input[type=text]').value = input.value.toUpperCase(); updateBrand(); }
});
paletteColors.addEventListener('change', e => {
 const input = e.target, row = input.closest('.palette-color'); if (!row) return;
 if (input.dataset.kind === 'hex') editHex(input, true);
 if (input.dataset.kind === 'role') { const i = +row.dataset.index, role = input.value; if (role !== 'auto') settings.colors.forEach((c, j) => { if (j !== i && c.role === role) c.role = 'auto'; }); settings.colors[i].role = role; updateBrand(); }
});
paletteColors.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.kind === 'hex') { e.preventDefault(); editHex(e.target, true); } });
paletteColors.addEventListener('click', e => {
 const b = e.target.closest('[data-remove]'); if (!b || settings.colors.length < 2) return;
 settings.colors.splice(+b.dataset.remove, 1); updateBrand({ rebuild: true });
});
addColor.addEventListener('click', () => {
 if (settings.colors.length >= 4) return;
 const resolved = brand.resolveRoles(settings), p = brand.palette(settings.color, settings.mode, settings.vibe, settings.colors);
 const color = resolved.dark?.source === 'derived' ? '#15151B' : resolved.light?.source === 'derived' ? '#FFFDFA' : p.track;
 settings.colors.push({ color, role: 'auto' }); updateBrand({ rebuild: true });
 const f = paletteColors.lastElementChild.querySelector('input[type=text]'); f.focus(); f.select();
});
vibeSlider.addEventListener('input', () => { settings.vibe = 100 - +vibeSlider.value; updateBrand(); });
modeButtons.forEach(b => b.addEventListener('click', () => { settings.mode = b.dataset.mode; updateBrand(); }));
$('#brand-reset').addEventListener('click', () => { settings = brand.normalizeSettings({ ...brand.defaults, colors: [{ color: brand.defaults.color, role: 'primary' }] }); updateBrand({ rebuild: true }); brandStatus.textContent = 'Default brand settings restored.'; });
renderColors(); updateModes(); updateVibe(); swatches(); setUi(settings.mode);
brandStatus.textContent = 'Using your saved brand settings.';

/* ------------------------------------------------------------ check marks and idea lines (page-design.js, 2026-11-16)
   The feature list's check marks — box colour, icon colour, icon — save as the brand does: in this browser for a
   Founder, to the campaign's page design for Admin. The idea box's lines are Admin's alone and save to the campaign.
   The page shows either at once (clipzy:checks:set, clipzy:ideas:set); it only hears from this panel once something
   here has changed, so until then it keeps what the campaign and this browser say. */
const designKit = window.ProovdChecks, ideasKit = window.ProovdIdeas;
const checkIcons = $('#check-icons'), checksNote = $('#checks-note'), ideasText = $('#ideas-text'), ideasNote = $('#ideas-note');
let checks = { ...designKit.DEFAULTS, ...(designKit.read() || {}) }, checksTouched = false, checksAdopted = false;
let ideasTouched = false, ideasAdopted = false, ideasSent = null;
const waiting = new Map();                                       // saves waiting out a pause in typing or dragging
const saveLater = (key, ms, fn) => { clearTimeout(waiting.get(key)?.t); waiting.set(key, { fn, t: setTimeout(() => { waiting.delete(key); fn(); }, ms) }); };
const saveWaiting = () => { for (const [key, w] of waiting) { clearTimeout(w.t); waiting.delete(key); w.fn(); } };
function shownChecks() {
 const p = brand.palette(settings.color, settings.mode, settings.vibe, settings.colors);
 const box = checks.box || normHex(p.solid) || '#000000';
 // `fill` is what the boxes are painted with: a gradient brand, while they have no color of their own.
 return { box, tick: checks.tick || normHex(p['on-solid']) || '#FFFFFF', fill: checks.box || p['solid-gradient'] || box };
}
function renderChecks() {
 if (!checkIcons.children.length) Object.keys(designKit.ICONS).forEach(icon => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.icon = icon;
  b.innerHTML = '<span class="ck"><svg viewBox="0 0 24 24" aria-hidden="true"><path></path></svg></span><span></span>';
  b.querySelector('path').setAttribute('d', designKit.ICONS[icon]); b.lastChild.textContent = designKit.NAMES[icon];
  checkIcons.append(b);
 });
 const shown = shownChecks();
 checkIcons.style.setProperty('--ck-box', shown.fill); checkIcons.style.setProperty('--ck-tick', shown.tick);
 [...checkIcons.children].forEach(b => { const on = b.dataset.icon === checks.icon; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
 ['box', 'tick'].forEach(part => {                               // an empty field follows the brand; its placeholder says the colour
  const picker = $('#checks-' + part), field = $('#checks-' + part + '-hex');
  if (document.activeElement !== picker) picker.value = shown[part].toLowerCase();
  if (document.activeElement !== field) { field.value = checks[part] || ''; field.placeholder = shown[part]; field.removeAttribute('aria-invalid'); }
 });
 $('#checks-reset').hidden = !designKit.normalize(checks);
}
const sendChecks = () => post({ type: 'clipzy:checks:set', checks: designKit.normalize(checks) });
function updateChecks(change, pause = 300) {
 checks = { ...checks, ...change }; checksTouched = true;
 renderChecks(); sendChecks();
 const stored = designKit.normalize(checks);
 if (!inAdmin) { checksNote.textContent = designKit.save(stored) ? 'Saved in this browser. Preview updated.' : 'Preview updated. Browser storage is unavailable.'; return; }
 checksNote.textContent = 'Saving to the campaign…';
 saveLater('checks', pause, () => { savingNote(); parentPost({ type: 'proovd:campaign:checks', checks: stored }); });
}
checkIcons.addEventListener('click', e => { const b = e.target.closest('[data-icon]'); if (b) updateChecks({ icon: b.dataset.icon }); });
checkIcons.addEventListener('keydown', e => {                    // one radio group: the arrows move the choice
 const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return;
 e.preventDefault();
 const icons = Object.keys(designKit.ICONS), next = icons[(icons.indexOf(checks.icon) + step + icons.length) % icons.length];
 updateChecks({ icon: next }); checkIcons.querySelector(`[data-icon="${next}"]`).focus();
});
['box', 'tick'].forEach(part => {
 const picker = $('#checks-' + part), field = $('#checks-' + part + '-hex');
 picker.addEventListener('input', () => updateChecks({ [part]: picker.value.toUpperCase() }, 700));
 const commit = () => {
  if (!field.value.trim()) { if (checks[part]) updateChecks({ [part]: null }); return; }   // cleared: back to the brand
  const v = normHex(field.value);
  if (v) { field.value = v; updateChecks({ [part]: v }); }
  else { field.setAttribute('aria-invalid', 'true'); checksNote.textContent = 'Enter a six-digit hex code, like #9147FF, or leave it empty to follow the brand.'; }
 };
 field.addEventListener('change', commit);
 field.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
 field.addEventListener('input', () => field.removeAttribute('aria-invalid'));
});
$('#checks-reset').addEventListener('click', () => { checks = { ...designKit.DEFAULTS }; updateChecks({}); checksNote.textContent = inAdmin ? 'Back to the brand’s check marks. Saving to the campaign…' : 'Back to the brand’s check marks.'; });

const IDEAS_HELP = ideasNote.textContent;
function updateIdeas(pause) {
 const lines = ideasText.value.split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
 const long = lines.some(line => line.length > ideasKit.MAX_IDEA_LENGTH);
 ideasNote.classList.toggle('bad', long || lines.length > ideasKit.MAX_IDEAS);
 if (long) { ideasNote.textContent = `Keep each line to ${ideasKit.MAX_IDEA_LENGTH} characters — the idea box takes no more.`; return; }
 if (lines.length > ideasKit.MAX_IDEAS) { ideasNote.textContent = `The idea box cycles up to ${ideasKit.MAX_IDEAS} lines.`; return; }
 const stored = ideasKit.normalize(lines), json = JSON.stringify(stored || []);
 if (json === ideasSent) { ideasNote.textContent = IDEAS_HELP; return; }
 ideasTouched = true;
 post({ type: 'clipzy:ideas:set', ideas: stored });
 ideasNote.textContent = 'Saving to the campaign…';
 saveLater('ideas', pause, () => { ideasSent = json; savingNote(); parentPost({ type: 'proovd:campaign:ideas', ideas: stored || [] }); });
}
if (inAdmin) {
 $('#g-ideas').hidden = false;
 ideasText.addEventListener('input', () => updateIdeas(900));
 ideasText.addEventListener('blur', () => updateIdeas(0));
}
/* What the campaign holds, once it arrives: the check marks unless this browser has its own (a Founder's) or they were
   changed here, and — for Admin — the idea lines, with the page's own examples, in this campaign's name, as the hint. */
function adoptDesignExtras(content) {
 const design = content && content.design;
 if (!checksTouched && (inAdmin ? !checksAdopted : !designKit.read())) {
  checks = { ...designKit.DEFAULTS, ...(designKit.normalize(design && design.checks) || {}) };
  checksAdopted = true; renderChecks();
 }
 if (!inAdmin) return;
 const name = content && typeof content.name === 'string' && content.name.trim() ? content.name.trim() : 'Clipzy';
 ideasText.placeholder = ideasKit.EXAMPLES.map(example => `I wish ${name} could ${example}`).join('\n');
 if (!ideasAdopted && !ideasTouched) {
  ideasAdopted = true;
  const lines = ideasKit.normalize(design && design.ideas) || [];
  ideasText.value = lines.join('\n'); ideasSent = JSON.stringify(lines);
 }
}
/* A click on a check box (or, for Admin, the idea box) on the page opens its part of this panel. */
function showPanelGroup(group) {
 const part = group === 'checks' ? $('#g-checks') : group === 'ideas' && inAdmin ? $('#g-ideas') : null;
 if (!part) return;
 showSelection(null);
 if (getComputedStyle($('#mbar')).display !== 'none') brandSheet(true);   // phones: the panel is a sheet
 part.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
 part.classList.remove('flash'); void part.offsetWidth; part.classList.add('flash');
 (group === 'checks' ? checkIcons.querySelector('[aria-checked=true]') : ideasText)?.focus({ preventScroll: true });
}
renderChecks();

/* ------------------------------------------------------------ the Founder's own content (founder-content.js)
   The host page fetches what the Founder supplied in setup and posts it here; it is passed on to the page every time
   the page asks (a reload, the first load). The colours given in setup stand in for this panel's until a colour is
   chosen here — the first change in this panel saves to this browser, and from then on that choice wins. */
let pageContent;
const sendPageContent = () => { if (pageContent !== undefined) post({ type: 'proovd:page:content', content: pageContent }); };
// A campaign with no colour chosen is black at the middle of the Vibe slider,
// the same default the page applies (founder-content.js).
const SETUP_DEFAULT_COLOR = '#000000', SETUP_MID_VIBE = 50;
let adminBrandAdopted = false;
function adoptSetupColors(content) {
 if (!content) return;
 // A gradient from setup stays one entry, whole (brand.swatch), as on the page (founder-content.js).
 const chosen = Array.isArray(content.colors) ? content.colors.map(brand.swatch).filter(Boolean).slice(0, 4) : [];
 const colors = chosen.length ? chosen : [SETUP_DEFAULT_COLOR];
 // Admin's editor starts from the campaign's own brand, once; a Founder's own choice in this browser wins for them.
 if (inAdmin) { if (adminBrandAdopted) return; adminBrandAdopted = true; }
 else try { if (localStorage.getItem(brand.settingsKey) || localStorage.getItem(brand.key)) return; } catch {}
 const designed = content.design && content.design.brand;
 if (designed && normHex(designed.color)) {
  settings = brand.normalizeSettings({ ...settings, color: designed.color, mode: designed.mode, vibe: designed.vibe,
   ...(Array.isArray(designed.colors) && designed.colors.length ? { colors: designed.colors } : {}) });
  renderColors(); updateModes(); updateVibe(); swatches(); setUi(settings.mode); sendBrand(); renderChecks();
  brandStatus.textContent = inAdmin ? 'The campaign’s brand, as last saved.' : 'Using the brand Proovd set for your page.';
  return;
 }
 settings = brand.normalizeSettings({ ...settings, color: brand.solidOf(colors[0]), vibe: SETUP_MID_VIBE, colors: colors.map((color, i) => ({ color, role: i === 0 ? 'primary' : 'auto' })) });
 renderColors(); updateModes(); updateVibe(); swatches(); setUi(settings.mode); sendBrand(); renderChecks();
 brandStatus.textContent = chosen.length ? 'Using the colors from your campaign setup.' : 'No colour was chosen, so your page starts in black.';
}

document.getElementById('proovd-save-retry').addEventListener('click', async event => {
 const button = event.currentTarget; button.disabled = true;
 try { await flushPage(); } finally { button.disabled = false; }
});
document.getElementById('proovd-preview-unsaved').addEventListener('click', () => {
 flushPendingText(); post({ type: 'clipzy:edit:endLive' }); closeMenu(); setMode('preview');
 $('#pv-panel').focus();
});

addEventListener('message', event => {
 if (event.source !== parent || event.origin !== location.origin || !event.data) return;
 if (event.data.type === 'proovd:campaign:ping' && pageLoaded) parentPost({ type: 'proovd:campaign:ready', count: lastCount });
 if (event.data.type === 'proovd:campaign:approval') showApproval(event.data.pending === true);
 // Admin accepted the campaign (2026-11-16): the status says so rather than "in review".
 if (event.data.type === 'proovd:campaign:accepted') {
  const status = $('#application-status');
  status.querySelector('b').textContent = 'Your campaign is approved';
  status.querySelector('p').textContent = 'Proovd has approved your campaign. Your next step is ready.';
 }
 if (inAdmin && event.data.type === 'proovd:campaign:saved') adminSaved(event.data);
 if (event.data.type === 'proovd:campaign:mode') { if (event.data.mode === 'edit') openPanel(); else if (event.data.mode === 'preview') closeEditor(); }
 if (event.data.type === 'proovd:page:content') { pageContent = event.data.content ?? null; sendPageContent(); adoptSetupColors(pageContent); adoptDesignExtras(pageContent); }
});
parentPost({ type: 'proovd:page:hello' });
window.__editor = { post, get current() { return current; }, get ready() { return ready; }, get mode() { return mode; }, get connected() { return connected; } };
})();
