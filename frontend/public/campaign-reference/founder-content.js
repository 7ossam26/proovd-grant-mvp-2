/* The Founder's own content for this campaign page.

   The page is shown in three hosts: the Founder's "Your campaign page" step
   (through editor.html), the Founder's homepage (editor.html again), and the
   Admin panel's Campaign setup review (this page directly). Each host fetches
   the content through its own session — GET /api/founder/campaigns/:id/
   page-content, or the Admin founder panel — and posts it here as
   { type: 'proovd:page:content', content }.

   This script keeps the latest copy, caches it for this tab so a reload paints
   the Founder's page from the first frame, and hands it to the page component
   (Main.dc.html) through window.ProovdPageContent. It also says hello to its
   host once it is listening, so a host that already has the content can send
   it straight away.

   The Founder's palette is applied only while nobody has picked colours in this
   browser's editor (which saves them under the brand settings key); a colour
   chosen in the editor always wins over the one given in setup. */
(() => {
  'use strict';
  const KEY = window.ProovdCampaignScope.key('page-content');
  const listeners = new Set();
  let current = null;

  try {
    const cached = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (cached && typeof cached === 'object') current = cached;
  } catch {}

  const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  /**
   * A campaign with no colour chosen is black, at the middle of the Vibe
   * slider — never the reference's own purple. The editor's colour panel
   * starts from the same default (`editor.html`, `adoptSetupColors`).
   */
  const DEFAULT_COLOR = '#000000';
  const MID_VIBE = 50;

  /*
   * Admin's page editor (host=admin, 2026-11-16) edits the campaign itself: the brand Admin set is what it starts
   * from, once — after that its own panel drives the page — and nothing in this browser stands in for it.
   */
  const ADMIN = new URLSearchParams(location.search).get('host') === 'admin';
  let adminBrandApplied = false;

  function applyColors(content) {
    const brand = window.ClipzyBrand;
    if (!brand || !content) return;
    if (ADMIN) {
      if (adminBrandApplied) return;
      adminBrandApplied = true;
    } else {
      // A colour chosen in this browser's editor always wins.
      try {
        if (localStorage.getItem(brand.settingsKey) || localStorage.getItem(brand.key)) return;
      } catch {}
    }
    // Then the brand Admin set in the page editor (2026-11-16)…
    const designed = content.design && content.design.brand;
    if (designed && hex(designed.color)) {
      brand.apply(designed.color, designed.mode, designed.vibe, Array.isArray(designed.colors) && designed.colors.length ? designed.colors : undefined);
      return;
    }
    // …then the colours from setup, at the middle of the Vibe slider.
    const chosen = Array.isArray(content.colors) ? content.colors.filter(hex).slice(0, 4) : [];
    const colors = chosen.length ? chosen : [DEFAULT_COLOR];
    brand.apply(colors[0], 'light', MID_VIBE, colors.map((color, i) => ({ color, role: i === 0 ? 'primary' : 'auto' })));
  }

  /*
   * Admin's page editor changes a field of the campaign (2026-11-16): the page shows it at once, while the host
   * saves it, and the saved content that follows replaces this guess either way.
   */
  function patchField(key, value) {
    if (!current || typeof key !== 'string') return;
    const v = typeof value === 'string' && value.trim() ? value.trim() : null;
    const [kind, id, part] = key.split('.');
    const next = { ...current };
    if (key === 'build.hero_headline') next.headline = v;
    else if (key === 'build.hero_subheadline') next.description = v;
    else if (key === 'build.public_story') next.story = v;
    else if (key === 'build.founder_display_name') { if (!v) return; next.founder = { ...(next.founder || {}), name: v }; }
    else if (key === 'build.title') { if (!v) return; next.name = v; }
    else if (kind === 'visual' && (part === 'title' || part === 'body')) {
      next.visuals = (next.visuals || []).map(item => (item.id === id ? { ...item, [part]: v } : item));
    } else if (kind === 'reward') {
      next.plans = (next.plans || []).map(plan => {
        if (plan.id !== id) return plan;
        if (part === 'title') return v ? { ...plan, title: v } : plan;
        if (part === 'contents') return { ...plan, features: (v || '').split('\n').map(line => line.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean) };
        if (part === 'fulfillment_commitment') return { ...plan, description: v };
        return plan;
      });
    } else if (kind === 'faq' && (part === 'question' || part === 'answer')) {
      if (!v) return;
      next.faqs = (next.faqs || []).map(faq => (faq.id === id ? { ...faq, [part]: v } : faq));
    } else return;
    set(next);
  }

  function set(content) {
    current = content && typeof content === 'object' ? content : null;
    try {
      if (current) sessionStorage.setItem(KEY, JSON.stringify(current));
      else sessionStorage.removeItem(KEY);
    } catch {}
    retitle(current);
    applyColors(current);
    listeners.forEach(fn => { try { fn(current); } catch (error) { console.warn('Campaign page content listener failed', error); } });
  }

  window.ProovdPageContent = Object.freeze({
    get: () => current,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    patchField,
  });

  const retitle = content => {
    if (content && typeof content.name === 'string' && content.name.trim()) document.title = content.name.trim();
  };

  // The cached copy's title and colours, as early as the theme script allows.
  // (Not in Admin's editor, which starts from the campaign's own brand, freshly read.)
  if (current) document.addEventListener('DOMContentLoaded', () => { retitle(current); if (!ADMIN) applyColors(current); }, { once: true });

  if (window.parent !== window) {
    addEventListener('message', event => {
      if (event.source !== window.parent || event.origin !== location.origin || !event.data) return;
      if (event.data.type === 'proovd:page:content') set(event.data.content ?? null);
    });
    try { window.parent.postMessage({ type: 'proovd:page:hello' }, location.origin); } catch {}
  }
})();
