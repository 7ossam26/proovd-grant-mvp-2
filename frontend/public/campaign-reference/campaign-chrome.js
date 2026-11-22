/* Hero-only plan-comparison button and the existing native-scroll thumb. */
(() => {
  'use strict';
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  class ScrollRail {
    constructor(target, parent, label, controls) {
      this.target = target;
      this.page = target === document.scrollingElement;
      this.rail = make('div', 'cp-scroll-rail');
      this.thumb = make('div', 'cp-scroll-thumb');
      this.thumb.tabIndex = 0;
      Object.entries({role:'scrollbar', 'aria-label':label, 'aria-controls':controls,
        'aria-orientation':'vertical', 'aria-valuemin':'0', 'aria-valuemax':'100'}).forEach(([key, value]) => this.thumb.setAttribute(key, value));
      this.rail.append(this.thumb);
      parent.append(this.rail);
      this.frame = 0;
      this.drag = null;
      this.schedule = () => {
        if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.update(); });
      };
      this.show = () => {
        this.rail.dataset.scrolling = 'true';
        clearTimeout(this.idleTimer);
        this.idleTimer = setTimeout(() => {
          if (!this.drag) delete this.rail.dataset.scrolling;
        }, 650);
      };
      (this.page ? window : target).addEventListener('scroll', () => {
        this.show();
        this.schedule();
      }, {passive:true});
      window.addEventListener('resize', this.schedule, {passive:true});
      window.visualViewport?.addEventListener('resize', this.schedule, {passive:true});
      this.resize = new ResizeObserver(this.schedule);
      this.resize.observe(target);
      if (this.page) this.resize.observe(document.body);
      else if (target.firstElementChild) this.resize.observe(target.firstElementChild);
      this.thumb.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        this.update();
        this.rail.dataset.pointerFocus = 'true';
        this.thumb.focus({preventScroll:true});
        this.drag = {id:event.pointerId, offset:event.clientY - this.thumb.getBoundingClientRect().top};
        this.thumb.setPointerCapture(event.pointerId);
        this.rail.dataset.dragging = 'true';
        this.show();
      });
      this.thumb.addEventListener('pointermove', event => {
        if (this.drag?.id !== event.pointerId) return;
        const position = event.clientY - this.rail.getBoundingClientRect().top - this.drag.offset;
        this.scroll(this.travel ? position / this.travel * this.maximum : 0);
      });
      const stopDrag = () => {
        if (!this.drag) return;
        this.drag = null;
        delete this.rail.dataset.dragging;
        this.show();
      };
      this.thumb.addEventListener('pointerup', stopDrag);
      this.thumb.addEventListener('pointercancel', stopDrag);
      this.thumb.addEventListener('lostpointercapture', stopDrag);
      this.thumb.addEventListener('blur', () => { delete this.rail.dataset.pointerFocus; });
      this.thumb.addEventListener('keydown', event => {
        const height = this.viewport();
        const steps = {ArrowDown:40, ArrowUp:-40, PageDown:height * .9, PageUp:-height * .9, ' ':height * .9 * (event.shiftKey ? -1 : 1)};
        if (!(event.key in steps) && !['Home','End'].includes(event.key)) return;
        event.preventDefault();
        delete this.rail.dataset.pointerFocus;
        this.show();
        this.update();
        this.scroll(event.key === 'Home' ? 0 : event.key === 'End' ? this.maximum : this.target.scrollTop + steps[event.key]);
      });
      document.fonts?.ready.then(this.schedule);
      this.update();
    }
    viewport() { return this.page ? document.documentElement.clientHeight : this.target.clientHeight; }
    scroll(top) {
      const value = Math.max(0, Math.min(this.maximum, top));
      (this.page ? window : this.target).scrollTo({top:value, behavior:'instant'});
      this.schedule();
    }
    update() {
      const viewport = this.viewport();
      this.maximum = Math.max(0, this.target.scrollHeight - (this.page ? document.documentElement.clientHeight : viewport));
      this.rail.hidden = this.maximum < 1;
      if (this.rail.hidden) return;
      const height = this.rail.clientHeight;
      const thumbHeight = Math.min(height, Math.max(44, height * viewport / this.target.scrollHeight));
      this.travel = Math.max(0, height - thumbHeight);
      const ratio = Math.max(0, Math.min(1, this.target.scrollTop / this.maximum));
      this.thumb.style.height = thumbHeight + 'px';
      this.thumb.style.transform = 'translateY(' + (ratio * this.travel) + 'px)';
      this.thumb.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
      this.thumb.setAttribute('aria-valuetext', Math.round(ratio * 100) + '% scrolled');
    }
  }

  function mount() {
    if (!document.getElementById('hero') || !document.getElementById('rewards')) return false;
    if (document.getElementById('cp-perks-button')) return true;
    const trigger = make('button', 'cp-perks-button');
    trigger.append(make('span', 'cp-perks-button-label', 'See what you get'));
    const arrow = document.createElementNS('http://www.w3.org/2000/svg','svg');
    arrow.setAttribute('class','cp-perks-button-arrow');
    arrow.setAttribute('viewBox','0 0 24 24');
    arrow.setAttribute('fill','none');
    arrow.setAttribute('stroke','currentColor');
    arrow.setAttribute('stroke-width','1.6');
    arrow.setAttribute('stroke-linecap','round');
    arrow.setAttribute('stroke-linejoin','round');
    arrow.setAttribute('aria-hidden','true');
    arrow.innerHTML = '<path d="M12 3v18M3.5 12.5 12 21l8.5-8.5"/>';
    trigger.append(arrow);
    trigger.id = 'cp-perks-button';
    trigger.type = 'button';
    trigger.dataset.heroVisible = 'false';
    trigger.inert = true;
    trigger.setAttribute('aria-controls', 'rewards');
    const focusWrap = make('span', 'corner-focus-wrap cp-perks-focus-wrap');
    focusWrap.append(trigger);
    document.body.append(focusWrap);
    new ScrollRail(document.scrollingElement, document.body, 'Scroll page', 'campaign-page');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    trigger.addEventListener('click', () => {
      if (trigger.inert) return;
      const heading = document.querySelector('#rewards h2');
      if (!heading) return;
      const navbar = document.querySelector('#campaign-page > header');
      const offset = (navbar?.offsetHeight || 0) + 24;
      const top = scrollY + heading.getBoundingClientRect().top - offset;
      heading.setAttribute('tabindex', '-1');
      heading.focus({preventScroll:true});
      window.scrollTo({top:Math.max(0,top), behavior:reduced.matches ? 'instant' : 'smooth'});
    });

    let frame = 0, lift = 0;
    const setShown = shown => {
      trigger.dataset.heroVisible = String(shown);
      trigger.inert = !shown;
      trigger.setAttribute('aria-hidden', String(!shown));
      if (!shown && document.activeElement === trigger) trigger.blur();
    };
    /* Phones (2026-11-20, phone-thumb.css): the tab is docked at the window's foot and stays the whole way down the
       page, so the way to the plans is always under the thumb. It used to show in the hero only, and there it was
       lifted clear of the words, which on a phone put it in the middle of the picture. It is never lifted here.
       It comes up once the hero's own Preorder button has gone off the top of the window (docked on the first
       screen it lay over the headline, and until that button has been passed it is the next thing a thumb meets
       anyway). After that it steps away only while a Preorder button is on screen (the plans themselves, the
       closing one), at the page's foot, while the story's video is held (its last line stands at the window's foot
       for that stretch and cannot be scrolled clear of the tab), and while something is being typed. */
    const phone = matchMedia('(max-width:600px)');
    const dock = () => {
      if (lift) { lift = 0; focusWrap.style.setProperty('--cp-button-lift', '0px'); }
      const height = document.documentElement.clientHeight;
      const onScreen = node => { const r = node.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < height; };
      const fills = (node, edge) => { const r = node && node.getBoundingClientRect(); return !!r && r.height > 0 && r.top < height - edge && r.bottom > edge; };
      const story = document.getElementById('story');
      const held = !!story && story.dataset.pin === 'on' && story.getBoundingClientRect().top <= 1 && story.getBoundingClientRect().bottom >= height - 1;
      const typing = !!document.activeElement && document.activeElement.matches('input,textarea,select,[contenteditable="true"]');
      const first = document.querySelector('#hero-preorder-control .campaign-primary') || document.getElementById('hero');
      const before = first ? first.getBoundingClientRect().bottom > 0 : window.scrollY < 24;
      const away = before || typing || held || fills(document.getElementById('rewards'), 96)
        || [...document.querySelectorAll('#closing .campaign-primary, #campaign-page > footer')].some(onScreen);
      setShown(!away);
    };
    const update = () => {
      frame = 0;
      if (phone.matches) { dock(); return; }
      const hero = document.getElementById('hero');
      const bounds = hero?.getBoundingClientRect();
      const visible = !!bounds && bounds.bottom > 80 && bounds.top < document.documentElement.clientHeight - 80;
      if (!visible) {
        setShown(false);
        return;
      }
      // Only this compact button moves when a hero control or text line would
      // otherwise be covered. The page and its scrolling area are never clipped.
      // Measured from its wrapper, which stays put while the button itself slides out of view.
      const button = focusWrap.getBoundingClientRect();
      const baseTop = button.top + lift;
      // In the two-column hero the nav shares the button's column.
      const split = matchMedia('(min-width:901px)').matches;
      const obstacles = [];
      const collect = rect => {
        if (rect.width && rect.height && rect.right > button.left - 8 && rect.left < button.right + 8 && rect.bottom > 0 && rect.top < innerHeight) obstacles.push(rect);
      };
      hero.querySelectorAll('button,summary,input,textarea,#hero-funding').forEach(node => { if (node.checkVisibility?.() !== false) collect(node.getBoundingClientRect()); });
      if (split) { const nav = document.querySelector('#campaign-page > header nav'); if (nav) collect(nav.getBoundingClientRect()); }
      const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || node.parentElement.checkVisibility?.() === false || node.parentElement.closest('script,style,[aria-hidden=true]')) continue;
        const parent = node.parentElement, rect = parent.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right < button.left - 8 || rect.left > button.right + 8) continue;
        range.selectNodeContents(node);
        [...range.getClientRects()].forEach(collect);
      }
      let top = baseTop;
      for (let i = 0; i <= obstacles.length; i++) {
        const collisions = obstacles.filter(rect => rect.bottom > top - 6 && rect.top < top + button.height + 6);
        if (!collisions.length) break;
        top = Math.min(...collisions.map(rect => rect.top)) - button.height - 8;
      }
      // A short window can leave no free spot in the column: step away rather than cover something.
      const noRoom = split && top < 16;
      setShown(!noRoom);
      const nextLift = noRoom ? 0 : Math.max(0,Math.min(baseTop - 16,Math.ceil(baseTop - top)));
      if (nextLift !== lift) {
        lift = nextLift;
        focusWrap.style.setProperty('--cp-button-lift', lift + 'px');
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', schedule, {passive:true});
    window.addEventListener('resize', schedule, {passive:true});
    window.visualViewport?.addEventListener('resize', schedule, {passive:true});
      document.addEventListener('toggle', schedule, true);
    // A field taking or losing the keyboard, and the window crossing the phone width.
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    phone.addEventListener?.('change', schedule);
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    const changes = new MutationObserver(schedule);
    changes.observe(document.body, {childList:true, subtree:true});
    document.fonts?.ready.then(schedule);
    update();
    return true;
  }
  if (!mount()) {
    const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); });
    observer.observe(document.body, {childList:true, subtree:true});
  }
})();
