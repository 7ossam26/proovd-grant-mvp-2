/* Feature list sequence (Camera pull-back), built with GSAP. It plays once, like
   a video, when the section comes into view: the card comes in tilted out of a
   soft blur at a large scale, tasks rise in one by one and tick (each check sends
   out a ring), the camera pulls back to the resting size, the heading wipes in,
   and the idea field and button rise in last. Without GSAP, or with reduced
   motion, the finished list is shown as it is. */
(() => {
  'use strict';
  class ClipzyFeatureSuggestions {
    constructor(section, options = {}) {
      if (!section) return;
      this.section = section; this.options = options;
      section.clipzySequence = this;
      this.input = section.querySelector('#build-together-idea');
      this.form = section.querySelector('form');
      this.intro = section.querySelector('.fs-intro');
      this.inner = section.querySelector('.feature-suggestions-inner');
      this.card = section.querySelector('.fs-card');
      this.viewport = section.querySelector('.feature-list-viewport');
      this.track = section.querySelector('.feature-history-track');
      this.panel = section.querySelector('.fs-idea-panel');
      this.heading = section.querySelector('#build-together-heading');
      this.copy = section.querySelector('.fs-intro-copy');
      this.rows = [...section.querySelectorAll('.feature-existing')];
      this.fields = [section.querySelector('.feature-idea-label'), section.querySelector('.idea-input-wrap'), section.querySelector('.idea-submit-wrap'), section.querySelector('.feature-suggestion-access')].filter(Boolean);
      this.status = section.querySelector('#feature-suggestion-status');
      this.preference = matchMedia('(prefers-reduced-motion: reduce)');
      this.key = 'clipzy.feature-suggestion.draft.v1';
      this.cleanups = []; this.played = false;
      this.listen(this.input, 'input', () => { this.input.setCustomValidity(''); this.saveDraft(this.input.value); this.status.textContent = ''; });
      this.listen(this.form, 'focusin', () => this.finish());
      let draft = ''; try { draft = sessionStorage.getItem(this.key) || ''; } catch {}
      if (draft) this.options.restoreDraft?.(draft.slice(0, 140));
      this.enabled = !!window.gsap && !this.preference.matches;
      if (!this.enabled) return;
      this.section.dataset.sequence = 'ready';
      this.rows.forEach(row => {
        const box = row.querySelector('.feature-check');
        if (!box.querySelector('.fs-box-fill')) box.insertAdjacentHTML('afterbegin', '<span class="fs-box-fill"></span><span class="fs-box-ring"></span>');
      });
      const ready = () => {
        if (this.destroyed) return;
        this.build(); this.tl.progress(0).pause();
        // Starts as soon as a third of the section is on screen, from either direction.
        // On a phone it plays without holding the page (2026-11-20): the hold took the page out from under a thumb
        // for a second, mid-flick, and pulled it back to the middle of this section. The sequence itself is the same.
        const thumb = matchMedia('(max-width:600px)');
        this.observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.intersectionRatio >= .3 && !this.played) this.play(!thumb.matches); }), { threshold: [0, .3] });
        this.observer.observe(this.section);
      };
      (document.fonts?.ready || Promise.resolve()).then(ready);
      this.listen(this.preference, 'change', () => { if (this.preference.matches) this.finish(); });
      let timer;
      this.listen(window, 'resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (!this.tl || this.destroyed) return; const at = this.tl.progress(), running = this.tl.isActive(); this.build(); this.tl.progress(at); if (running) this.tl.play(); }, 200); }, { passive: true });
    }
    listen(node, name, fn, options) { node.addEventListener(name, fn, options); this.cleanups.push(() => node.removeEventListener(name, fn, options)); }
    saveDraft(value) { try { if (value) sessionStorage.setItem(this.key, value.slice(0, 140)); else sessionStorage.removeItem(this.key); } catch {} }
    measure() {
      const rowH = this.rows[0].offsetHeight;
      const panelH = this.panel.offsetHeight;
      // The window ends exactly on a row boundary: the last two tasks plus the
      // idea panel, so no half-row ever peeks out at the top.
      const windowH = rowH * 2 + panelH;
      const finalY = -(this.rows.length - 2) * rowH;
      return { rowH, windowH, finalY };
    }
    // One second, built for one second (not a longer animation sped up), using
    // only transform and opacity so every frame stays on the compositor.
    build() {
      this.tl?.kill();
      const all = [this.intro, this.heading, this.copy, this.card, this.viewport, this.track, this.panel, ...this.rows, ...this.fields];
      gsap.set(all, { clearProps: 'all' });
      this.inner.style.minHeight = '';
      const m = this.measure();
      gsap.set(this.viewport, { height: m.windowH });
      const boxes = this.rows.map(r => r.querySelector('.feature-check'));
      const fills = this.rows.map(r => r.querySelector('.fs-box-fill'));
      const rings = this.rows.map(r => r.querySelector('.fs-box-ring'));
      const ticks = this.rows.map(r => r.querySelector('path'));
      const tl = gsap.timeline({ paused: true });
      tl.set([this.heading, this.copy], { autoAlpha: 0, y: 18 }, 0)
        .set(this.card, { autoAlpha: 0, y: 28, scale: 1.045, transformOrigin: '50% 60%' }, 0)
        .set(this.track, { y: m.rowH * .6 }, 0)
        .set(this.rows, { autoAlpha: 0, y: 22 }, 0)
        .set(fills, { scale: 0 }, 0).set(rings, { autoAlpha: 0, scale: 1 }, 0).set(ticks, { strokeDashoffset: 1 }, 0)
        .set(this.fields, { autoAlpha: 0, y: 16 }, 0)
        .set(this.section, { '--fs-top-fade': 0 }, 0);
      // 0.00 - 0.42  the card settles in
      tl.to(this.card, { autoAlpha: 1, y: 0, scale: 1, duration: .42, ease: 'expo.out' }, 0);
      // 0.02 - 0.82  the list glides up through every task in one continuous move
      tl.to(this.track, { y: m.finalY, duration: .8, ease: 'power3.inOut' }, .02);
      tl.to(this.section, { '--fs-top-fade': 1, duration: .14, ease: 'none' }, .16)
        .to(this.section, { '--fs-top-fade': 0, duration: .16, ease: 'none' }, .66);
      // tasks rise in a quick cascade; each box ticks as its task arrives
      this.rows.forEach((row, i) => {
        const at = .04 + i * .068;
        tl.to(row, { autoAlpha: 1, y: 0, duration: .3, ease: 'power3.out' }, at);
        const tick = at + .1;
        tl.to(fills[i], { scale: 1, duration: .18, ease: 'back.out(2.2)' }, tick)
          .to(ticks[i], { strokeDashoffset: 0, duration: .16, ease: 'power2.out' }, tick + .05)
          .fromTo(rings[i], { autoAlpha: .55, scale: 1 }, { autoAlpha: 0, scale: 2, duration: .36, ease: 'power2.out', immediateRender: false }, tick + .03);
      });
      // 0.46 - 0.80  the heading and the line beneath it lift into place
      tl.to(this.heading, { autoAlpha: 1, y: 0, duration: .34, ease: 'expo.out' }, .46)
        .to(this.copy, { autoAlpha: 1, y: 0, duration: .3, ease: 'expo.out' }, .54);
      // 0.66 - 1.00  the idea field and button land last
      tl.to(this.fields, { autoAlpha: 1, y: 0, duration: .3, stagger: .035, ease: 'expo.out' }, .66);
      this.tl = tl;
    }
    play(hold = false) {
      if (!this.tl) return;
      this.played = true; this.section.dataset.sequence = 'playing';
      this.tl.eventCallback('onComplete', () => { this.section.dataset.sequence = 'done'; this.release(); });
      if (hold) this.hold();
      this.tl.restart();
    }
    // Holds the page still while the sequence plays: centres the section, then
    // ignores wheel, touch and scroll keys until it finishes. Escape, a click, or
    // moving focus into the form skips to the end and releases the page at once.
    hold() {
      this.release();
      const box = this.section.getBoundingClientRect();
      const offset = box.height > innerHeight ? 0 : (box.height - innerHeight) / 2;
      const maxY = document.documentElement.scrollHeight - innerHeight;
      const target = Math.max(0, Math.min(maxY, Math.round(scrollY + box.top + offset)));
      const jump = y => window.scrollTo({ top: y, behavior: 'instant' });
      // Glide the section to the centre of the screen, then keep it pinned there,
      // even if the wheel, a trackpad's momentum or the scrollbar tries to move it.
      const glide = { y: scrollY };
      const centre = gsap.to(glide, { y: target, duration: .38, ease: 'power3.out', onUpdate: () => jump(glide.y) });
      const pin = () => { if (!centre.isActive() && Math.abs(scrollY - target) > 1) jump(target); };
      const block = event => { if (event.cancelable) event.preventDefault(); };
      const scrollKeys = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Spacebar'];
      const keys = event => {
        if (event.key === 'Escape') { this.finish(); return; }
        if (scrollKeys.includes(event.key) && !event.target.closest?.('input,textarea,select,[contenteditable]')) event.preventDefault();
      };
      const skip = () => this.finish();
      const options = { passive: false, capture: true };
      addEventListener('wheel', block, options); addEventListener('touchmove', block, options);
      addEventListener('scroll', pin, { passive: true });
      addEventListener('keydown', keys, true); addEventListener('pointerdown', skip, true);
      const limit = setTimeout(() => this.release(), (this.tl.duration() / this.tl.timeScale()) * 1000 + 900);
      this.releaseHold = () => {
        clearTimeout(limit); centre.kill();
        removeEventListener('wheel', block, options); removeEventListener('touchmove', block, options);
        removeEventListener('scroll', pin, { passive: true });
        removeEventListener('keydown', keys, true); removeEventListener('pointerdown', skip, true);
        this.releaseHold = null;
      };
    }
    release() { this.releaseHold?.(); }
    finish() { if (!this.tl) return; this.played = true; this.tl.progress(1).pause(); this.section.dataset.sequence = 'done'; this.release(); }
    submit() {
      this.finish();
      const draft = this.input.value;
      if (!draft.trim()) { this.input.setCustomValidity('Write your idea first.'); this.input.reportValidity(); return; }
      this.saveDraft(draft);
      this.status.textContent = 'Draft saved on this device. Sending ideas isn’t connected yet.';
    }
    destroy() {
      this.destroyed = true; this.release(); this.observer?.disconnect(); this.tl?.kill(); this.cleanups.forEach(fn => fn());
      if (window.gsap) gsap.set([this.intro, this.card, this.viewport, this.track, this.panel, this.heading, this.copy, ...this.rows, ...this.fields], { clearProps: 'all' });
      this.inner.style.minHeight = ''; delete this.section.dataset.sequence;
    }
  }
  window.ClipzyFeatureSuggestions = ClipzyFeatureSuggestions;
})();
