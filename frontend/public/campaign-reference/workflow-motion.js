/* "Keep the moment. Lose the busywork." — one choreographed entrance.
   The heading rises word by word, the product shot opens up from below,
   then the three steps slide out from behind it in workflow order (choose,
   make, finish). Afterwards the cards drift a little with scroll and catch a
   soft brand light under the pointer. Transform and opacity only. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 1100px)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');

  class ClipzyWorkflowMotion {
    constructor(section) {
      this.section = section;
      this.cleanups = [];
      if (!section || !window.gsap || reduce.matches) { this.reveal(); return; }
      this.heading = section.querySelector('#workflow-heading');
      this.grid = section.querySelector('.workflow-grid');
      this.portrait = section.querySelector('.workflow-portrait');
      this.img = this.portrait?.querySelector('img');
      this.caption = this.portrait?.querySelector('figcaption');
      this.left = section.querySelector('.workflow-left');
      this.keepers = section.querySelector('.workflow-keepers');
      this.yours = section.querySelector('.workflow-yours');
      this.finish = section.querySelector('.workflow-finish');
      this.tiles = [this.keepers, this.yours, this.finish].filter(Boolean);
      if (!this.heading || !this.portrait || this.tiles.length < 3) { this.reveal(); return; }
      section.classList.add('wf-motion');
      section.clipzyWorkflow = this;
      this.splitHeading();
      this.build();
      this.watch();
      this.spotlight();
      this.parallax();
    }

    listen(node, type, fn, opts) {
      node.addEventListener(type, fn, opts);
      this.cleanups.push(() => node.removeEventListener(type, fn, opts));
    }

    reveal() { this.section?.classList.add('wf-shown'); }

    splitHeading() {
      if (this.heading.querySelector('.wf-word')) { this.words = [...this.heading.querySelectorAll('.wf-word > span')]; return; }
      const text = (window.ClipzyContent && window.ClipzyContent.textFor(this.heading)) || this.heading.textContent.trim();
      this.heading.setAttribute('aria-label', text);
      const frag = document.createDocumentFragment();
      text.split(/\s+/).forEach((w, i, all) => {
        const mask = document.createElement('span');
        mask.className = 'wf-word';
        mask.setAttribute('aria-hidden', 'true');
        const inner = document.createElement('span');
        inner.textContent = w;
        mask.appendChild(inner);
        frag.appendChild(mask);
        if (i < all.length - 1) frag.appendChild(document.createTextNode(' '));
      });
      // Keep React's text node in place (emptied) so re-renders stay valid.
      [...this.heading.childNodes].forEach(n => { if (n.nodeType === 3) n.textContent = ''; });
      this.heading.appendChild(frag);
      this.words = [...this.heading.querySelectorAll('.wf-word > span')];
    }

    build() {
      const g = window.gsap;
      const desk = wide.matches;
      const ease = 'expo.out';
      const tl = g.timeline({ paused: true, defaults: { ease } });
      const text = el => [el.querySelector('h3'), el.querySelector('p')];

      g.set(this.words, { yPercent: 108 });
      g.set(this.portrait, { y: desk ? 70 : 40, autoAlpha: 0, clipPath: 'inset(22% 0% 0% 0% round 24px)' });
      g.set(this.img, { scale: 1.16, transformOrigin: '50% 60%' });
      if (this.caption) g.set(this.caption, { autoAlpha: 0, y: 8 });
      this.tiles.forEach(t => {
        const fromCentre = !desk ? 0 : (t === this.finish ? -1 : 1);
        g.set(t, { xPercent: 46 * fromCentre, y: desk ? 0 : 32, scale: .9, autoAlpha: 0, transformOrigin: fromCentre > 0 ? '100% 50%' : fromCentre < 0 ? '0% 50%' : '50% 100%' });
        g.set(text(t), { y: 18, autoAlpha: 0 });
      });

      tl.to(this.words, { yPercent: 0, duration: 1, stagger: .055 }, 0)
        .to(this.portrait, { autoAlpha: 1, duration: .35, ease: 'power1.out' }, .12)
        .to(this.portrait, { y: 0, clipPath: 'inset(0% 0% 0% 0% round 24px)', duration: 1.15, onComplete: () => g.set(this.portrait, { clearProps: 'clipPath' }) }, .12)
        .to(this.img, { scale: 1, duration: 1.6, ease: 'expo.out' }, .12);

      // Steps leave the product shot in the order you'd use them.
      [[this.keepers, .5], [this.yours, .64], [this.finish, .74]].forEach(([t, at]) => {
        tl.to(t, { autoAlpha: 1, duration: .3, ease: 'power1.out' }, at)
          .to(t, { xPercent: 0, y: 0, scale: 1, duration: 1.05, ease: 'expo.out' }, at)
          .to(text(t), { y: 0, autoAlpha: 1, duration: .7, stagger: .08 }, at + .32);
      });
      if (this.caption) tl.to(this.caption, { autoAlpha: 1, y: 0, duration: .6 }, 1.3);
      tl.eventCallback('onComplete', () => {
        g.set([this.portrait, ...this.tiles], { clearProps: 'transform,clipPath,visibility,opacity' });
        g.set(this.img, { clearProps: 'transform' });
        this.section.classList.add('wf-shown');
      });
      this.tl = tl;
    }

    watch() {
      const play = () => { if (this.played) return; this.played = true; this.tl.play(0); this.io?.disconnect(); };
      this.io = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) play();
      }, { threshold: 0, rootMargin: '0px 0px -22% 0px' });
      this.io.observe(this.grid);
      // Failsafe: never leave the section hidden.
      this.failsafe = setTimeout(() => {
        if (!this.played && this.section.getBoundingClientRect().top < innerHeight) play();
      }, 4000);
    }

    /* A soft brand light that follows the pointer inside each card. */
    spotlight() {
      if (!fine.matches) return;
      this.tiles.forEach(t => {
        const move = e => {
          const r = t.getBoundingClientRect();
          t.style.setProperty('--wf-mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
          t.style.setProperty('--wf-my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
        };
        this.listen(t, 'pointermove', move);
        this.listen(t, 'pointerenter', move);
      });
    }

    /* Depth on scroll: side cards drift a touch faster than the artwork. */
    parallax() {
      let queued = false;
      const update = () => {
        queued = false;
        if (!wide.matches) { this.left.style.translate = this.finish.style.translate = this.portrait.style.translate = ''; return; }
        const r = this.grid.getBoundingClientRect();
        const p = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - innerHeight / 2) / innerHeight));
        this.left.style.translate = '0 ' + (p * 26).toFixed(2) + 'px';
        this.finish.style.translate = '0 ' + (p * 40).toFixed(2) + 'px';
        this.portrait.style.translate = '0 ' + (p * -10).toFixed(2) + 'px';
      };
      const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
      this.listen(window, 'scroll', ask, { passive: true });
      this.listen(window, 'resize', ask, { passive: true });
      update();
    }

    destroy() {
      clearTimeout(this.failsafe);
      this.io?.disconnect();
      this.tl?.kill();
      this.cleanups.forEach(c => c());
      this.cleanups = [];
    }
  }
  window.ClipzyWorkflowMotion = ClipzyWorkflowMotion;
})();
