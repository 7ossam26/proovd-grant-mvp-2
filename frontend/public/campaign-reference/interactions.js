/* Small, reversible interaction details. This companion never owns page state. */
(() => {
  'use strict';
  class ClipzyInteractions {
    constructor(root, motion) {
      this.root = root;
      this.motion = motion;
      this.preference = matchMedia('(prefers-reduced-motion: reduce)');
      this.cleanups = [];
      this.animations = new Set();
      this.dead = false;
    }
    listen(node, event, fn, options) {
      node.addEventListener(event, fn, options);
      this.cleanups.push(() => node.removeEventListener(event, fn, options));
    }
    start() {
      if (!this.root) return;
      this.installStyles();
      this.installTabs();
      this.listen(this.preference, 'change', () => {
        if (this.preference.matches) this.animations.forEach(animation => animation.cancel());
      });
    }
    installStyles() {
      const style = document.createElement('style');
      style.dataset.clipzyInteractions = 'true';
      style.textContent = `
        #campaign-page .ci-tablist [role="tab"]>span[aria-hidden="true"]{opacity:0}
        .ci-tab-indicator{position:absolute;z-index:2;left:0;top:0;width:3px;background:var(--brand-accent);pointer-events:none;transition:transform 260ms cubic-bezier(.22,1,.36,1),height 260ms cubic-bezier(.22,1,.36,1)}
        @media(prefers-reduced-motion:reduce){.ci-tab-indicator{transition:none!important}}
      `;
      document.head.appendChild(style);
      this.cleanups.push(() => style.remove());
    }
    installTabs() {
      const list = this.root.querySelector('#updates [role="tablist"]');
      const panel = this.root.querySelector('#updates [role="tabpanel"]');
      if (!list || !panel) return;
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const originalPosition = list.style.position;
      if (getComputedStyle(list).position === 'static') list.style.position = 'relative';
      list.classList.add('ci-tablist');
      const indicator = document.createElement('span');
      indicator.className = 'ci-tab-indicator'; indicator.setAttribute('aria-hidden', 'true');
      list.appendChild(indicator);
      const saved = new Map();
      const save = (element, names) => saved.set(element, Object.fromEntries(names.map(name => [name, element.getAttribute(name)])));
      save(panel, ['id', 'aria-labelledby']);
      if (!panel.id) panel.id = 'clipzy-update-panel';
      tabs.forEach((tab, index) => {
        save(tab, ['id', 'tabindex', 'aria-controls']);
        if (!tab.id) tab.id = 'clipzy-update-tab-' + index;
        tab.setAttribute('aria-controls', panel.id);
      });
      let frame = 0;
      const update = () => {
        frame = 0;
        if (this.dead) return;
        const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0];
        tabs.forEach(tab => { tab.tabIndex = tab === selected ? 0 : -1; });
        panel.setAttribute('aria-labelledby', selected.id);
        // offsetTop is stable while an ancestor is in its entrance animation.
        indicator.style.height = selected.offsetHeight + 'px';
        indicator.style.transform = 'translateY(' + selected.offsetTop + 'px)';
      };
      const schedule = () => { if (!frame && !this.dead) frame = requestAnimationFrame(update); };
      const mutations = new MutationObserver(schedule);
      mutations.observe(list, { attributes: true, subtree: true, attributeFilter: ['aria-selected'] });
      const resize = window.ResizeObserver ? new ResizeObserver(schedule) : null;
      if (resize) resize.observe(list);
      this.listen(window, 'resize', schedule, { passive: true });
      this.listen(list, 'keydown', event => {
        const current = event.target.closest('[role="tab"]');
        const index = tabs.indexOf(current);
        if (index < 0 || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[next].focus(); tabs[next].click(); schedule();
      });
      if (document.fonts) document.fonts.ready.then(schedule);
      update();
      this.cleanups.push(() => {
        cancelAnimationFrame(frame); mutations.disconnect(); if (resize) resize.disconnect();
        indicator.remove(); list.classList.remove('ci-tablist'); list.style.position = originalPosition;
        saved.forEach((attributes, element) => Object.entries(attributes).forEach(([name, value]) => value === null ? element.removeAttribute(name) : element.setAttribute(name, value)));
      });
    }
    destroy() {
      this.dead = true;
      this.animations.forEach(animation => animation.cancel());
      this.animations.clear();
      this.cleanups.reverse().forEach(cleanup => cleanup());
      this.cleanups = [];
    }
  }
  window.ClipzyInteractions = ClipzyInteractions;
})();
