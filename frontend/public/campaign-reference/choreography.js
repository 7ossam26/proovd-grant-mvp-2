/* Clipzy — choreography engine. Replaces motion.js.
 *
 * Exposes window.ClipzyMotion with the interface Main.dc.html already uses:
 *   new ClipzyMotion(root, onLayout) · start() · sync(state) · destroy()
 *   .reduced (bool) · .scrolling (bool, the hero carousel holds while true)
 * Unknown method calls from other modules are absorbed as no-ops.
 *
 * The timing lives in the markup (data-cz / --d) and in choreography.css.
 * This file only decides *when* a scene plays and at what tempo.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  function canAnimate() {
    return !reduceQuery.matches && 'IntersectionObserver' in window && window.CSS && CSS.supports('translate', '0 1px');
  }
  if (canAnimate()) {
    root.classList.add('cz-armed');
    window.__czFailsafe = setTimeout(function () { root.classList.remove('cz-armed'); }, 4000);
  }
  var noop = function () {};
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var expoOut = function (t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); };
  var cubicInOut = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var smooth = function (a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var BATCH_STEP = 110;   // ms between scenes that enter in the same frame
  var SETTLE_AFTER = 2600; // ms after the cue when reveal transitions are released

  function Choreography(page, onLayout) {
    this.page = page || document.body;
    this.onLayout = typeof onLayout === 'function' ? onLayout : noop;
    // The editor and the failsafe can both clear cz-armed before the page starts.
    this.reduced = !canAnimate();
    this.scrolling = false;
    this.velocity = 0;
    this.auto = null;
    this.listeners = [];
    this.timers = new Set();
    this.frames = new Set();
    this.lastUpdate = undefined;

    // Absorb calls this layer does not implement (other modules were written
    // against the previous motion.js). Never pretend to be a thenable.
    var self = this;
    return new Proxy(this, {
      get: function (target, key) {
        if (key in target) {
          var value = target[key];
          return typeof value === 'function' ? value.bind(target) : value;
        }
        if (typeof key !== 'string' || key === 'then' || key === 'toJSON') return undefined;
        return noop;
      }
    });
  }

  var P = Choreography.prototype;

  /* ------------------------------------------------------------ plumbing */
  P.on = function (el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    this.listeners.push([el, type, fn, opts]);
  };
  P.later = function (fn, ms) {
    var self = this;
    var id = setTimeout(function () { self.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
    return id;
  };
  P.frame = function (fn) {
    var self = this;
    var id = requestAnimationFrame(function (t) { self.frames.delete(id); fn(t); });
    this.frames.add(id);
    return id;
  };

  /* ------------------------------------------------------------ lifecycle */
  P.start = function () {
    if (this.started) return;
    this.started = true;
    clearTimeout(window.__czFailsafe);
    try {
      this.initScroll();
      this.initAnchors();
      this.initDetails();
      this.initMarquee();
      this.initIdeaPrompt();
      if (this.reduced) {
        root.classList.remove('cz-armed');
        this.revealAll();
        return;
      }
      // Armed again unless the page is being edited; the editor asks for motion back when it closes (`replay`).
      if (!root.classList.contains('cz-editing')) root.classList.add('cz-armed');
      this.initScenes();
      this.initScrub();
      this.cueLoadScenes();
    } catch (err) {
      // Motion must never cost the reader the content.
      root.classList.remove('cz-armed');
      this.revealAll();
      if (window.console) console.error('[choreography]', err);
    }
  };

  P.destroy = function () {
    this.listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    this.listeners = [];
    this.timers.forEach(clearTimeout); this.timers.clear();
    this.frames.forEach(cancelAnimationFrame); this.frames.clear();
    if (this.io) this.io.disconnect();
    if (this.scrubIO) this.scrubIO.disconnect();
    if (this.storyWords) this.storyWords.disconnect();
    if (this.marqueeIO) this.marqueeIO.disconnect();
    if (this.ideaIO) this.ideaIO.disconnect();
    (this.marquees || []).forEach(function (m) { m.anim.cancel(); m.el.style.animation = ''; });
  };

  // Called by the page on every state change.
  P.sync = function (state) {
    if (!state) return;
    if (this.lastUpdate !== undefined && state.update !== this.lastUpdate) {
      this.turnPage(state.update > this.lastUpdate ? 1 : -1);
    }
    this.lastUpdate = state.update;
  };

  /* ------------------------------------------------------------ scenes */
  P.initScenes = function () {
    var self = this;
    this.scenes = Array.prototype.slice.call(this.page.querySelectorAll('[data-cz-scene]'));

    // Stagger groups declared as data-cz-stagger="base,step" (used for
    // repeated template items whose count the markup doesn't know).
    this.page.querySelectorAll('[data-cz-stagger]').forEach(function (group) {
      var parts = group.getAttribute('data-cz-stagger').split(',').map(Number);
      var items = Array.prototype.filter.call(group.querySelectorAll('[data-cz]'), function (el) {
        return el.parentElement.closest('[data-cz-stagger]') === group;
      });
      items.forEach(function (el, i) { el.style.setProperty('--d', String(parts[0] + i * (parts[1] || 0))); });
    });

    // Count-ups start at zero for anything the reader hasn't seen yet.
    this.page.querySelectorAll('[data-cz-count]').forEach(function (el) {
      el.dataset.czFinal = el.textContent.trim();
    });

    this.io = new IntersectionObserver(function (entries) {
      if (self.auto) return; // an anchor jump is in flight: arrive first
      var entering = entries.filter(function (e) {
        // Let enough of each tall screenshot card enter before its own cue.
        var ready = e.target.dataset.cz === 'tile-pop' ? e.intersectionRatio >= .16 : e.isIntersecting;
        return ready && !e.target.classList.contains('cz-in') && e.target.dataset.czScene !== 'load';
      }).map(function (e) { return e.target; });
      if (entering.length) self.reveal(entering, self.tempo());
    }, { rootMargin: '0px 0px -12% 0px', threshold: [0, .16] });

    this.scenes.forEach(function (scene) {
      if (scene.dataset.czScene !== 'load') self.io.observe(scene);
    });
    this.on(window, 'clipzy:motion:replay', function () { self.replay(); });
    this.on(this.page, 'focusin', function (event) {
      var scene = event.target.closest('[data-cz-scene]');
      if (scene && !scene.classList.contains('cz-in')) self.instant(scene);
    });
    this.sweepAbove();
    this.scenes.forEach(function (scene) {
      if (!scene.classList.contains('cz-in')) self.zeroCounts(scene);
    });
  };

  P.cueLoadScenes = function () {
    var self = this;
    var loads = this.scenes.filter(function (s) { return s.dataset.czScene === 'load'; });
    // Wait for the typeface (so lines don't reflow mid-flight), but never long.
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var cap = new Promise(function (r) { setTimeout(r, 450); });
    Promise.race([fonts, cap]).then(function () {
      self.onLayout();
      self.frame(function () {
        var live = loads.filter(function (s) { return s.getBoundingClientRect().bottom > 0; });
        loads.filter(function (s) { return live.indexOf(s) < 0; }).forEach(function (s) { self.instant(s); });
        // Load scenes share one clock: no batch offset between them.
        live.forEach(function (s) { self.play(s, 0, 1); });
      });
    });
  };

  P.tempo = function () {
    var v = Math.abs(this.velocity); // px per ms
    return v > 2.5 ? .45 : v > 1.2 ? .7 : 1;
  };

  P.reveal = function (scenes, tempo) {
    var self = this;
    scenes.sort(function (a, b) {
      var oa = Number(a.dataset.czOrder || 0), ob = Number(b.dataset.czOrder || 0);
      if (oa !== ob) return oa - ob;
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      if (Math.abs(ra.top - rb.top) > 24) return ra.top - rb.top;
      return ra.left - rb.left;
    });
    var tileIndex = 0;
    scenes.forEach(function (scene, i) {
      // The first Bento has a short, deliberate left-to-right rhythm. On
      // mobile each card enters separately, so it starts without a stale delay.
      var tile = scene.dataset.cz === 'tile-pop';
      self.play(scene, tile ? tileIndex++ * 145 : i * BATCH_STEP, tile ? Math.max(.85, tempo) : tempo);
    });
  };

  P.play = function (scene, offset, tempo) {
    if (scene.classList.contains('cz-in')) return;
    var self = this;
    scene.style.setProperty('--b', String(offset));
    scene.style.setProperty('--tempo', String(tempo));
    if (this.io) this.io.unobserve(scene);
    scene.classList.add('cz-in');
    scene.__czSettle = this.later(function () { scene.classList.add('cz-settled'); }, (SETTLE_AFTER + offset) * tempo + 200);

    this.ownCounts(scene).forEach(function (el) {
      var delay = Number(el.dataset.czCount || 0);
      self.countUp(el, (offset + delay) * tempo, 1600 * Math.max(tempo, .7));
    });
    if (this.marquees) this.marquees.forEach(function (m) {
      if (scene.contains(m.el)) self.later(function () { self.ramp(m, 1, 1800); }, (offset + 200) * tempo);
    });
  };

  P.instant = function (scene) {
    if (this.io) this.io.unobserve(scene);
    scene.classList.add('cz-in', 'cz-settled');
    this.ownCounts(scene).forEach(function (el) {
      if (el.dataset.czFinal) el.textContent = el.dataset.czFinal;
    });
    if (this.marquees) this.marquees.forEach(function (m) {
      if (scene.contains(m.el)) m.anim.playbackRate = m.target = 1;
    });
  };

  /* The editor switches motion off while the page is edited (content-overrides.js), and asks for it back when it
     closes and when the page goes full screen. What's in view or above stays as it is; everything further down
     waits to enter again as it's reached, as on a first visit. */
  P.replay = function () {
    if (this.reduced || !this.io) return;
    var self = this, vh = innerHeight;
    root.classList.add('cz-armed');
    this.scenes.forEach(function (scene) {
      if (scene.dataset.czScene === 'load' || !scene.classList.contains('cz-in')) return;
      if (scene.getBoundingClientRect().top < vh) return;
      clearTimeout(scene.__czSettle);
      self.timers.delete(scene.__czSettle);
      scene.classList.remove('cz-in', 'cz-settled');
      self.zeroCounts(scene);
      self.io.observe(scene);
    });
  };

  P.revealAll = function () {
    var self = this;
    this.page.querySelectorAll('[data-cz-scene]').forEach(function (s) { self.instant(s); });
  };

  /* Scenes the page adds after it started: the Founder's own content can arrive after the first paint, and
     brings one card per product visual, plan or FAQ. Each new scene joins the same observer, so it enters like
     the ones that were there from the start; one already scrolled past is simply there. Scenes that left the
     page are forgotten. */
  P.adopt = function () {
    var self = this;
    this.scenes = (this.scenes || []).filter(function (s) { return s.isConnected; });
    Array.prototype.forEach.call(this.page.querySelectorAll('[data-cz-scene]'), function (scene) {
      if (self.scenes.indexOf(scene) >= 0) return;
      self.scenes.push(scene);
      if (scene.dataset.czScene === 'load' || !self.io || scene.getBoundingClientRect().bottom < 0) {
        self.instant(scene);
        return;
      }
      self.zeroCounts(scene);
      self.io.observe(scene);
    });
  };

  // Anything already scrolled past is simply there, without ceremony.
  P.sweepAbove = function () {
    var self = this;
    (this.scenes || []).forEach(function (s) {
      if (!s.classList.contains('cz-in') && s.getBoundingClientRect().bottom < 0) self.instant(s);
    });
  };

  // After an anchor jump: settle what was passed, then play what's in view.
  P.sweepView = function () {
    var self = this;
    this.sweepAbove();
    var vh = innerHeight;
    var inView = (this.scenes || []).filter(function (s) {
      if (s.classList.contains('cz-in')) return false;
      var r = s.getBoundingClientRect();
      return r.top < vh * .88 && r.bottom > 0;
    });
    if (inView.length) this.reveal(inView, 1);
  };

  P.ownCounts = function (scene) {
    return Array.prototype.filter.call(scene.querySelectorAll('[data-cz-count]'), function (el) {
      return el.closest('[data-cz-scene]') === scene;
    });
  };
  P.zeroCounts = function (scene) {
    this.ownCounts(scene).forEach(function (el) {
      var w = el.getBoundingClientRect().width;
      if (w) el.style.minWidth = w + 'px';
      el.style.display = el.style.display || 'inline-block';
      el.textContent = '0';
    });
  };

  P.countUp = function (el, delay, duration) {
    var self = this;
    var finalText = el.dataset.czFinal || el.textContent;
    var target = parseInt(finalText.replace(/[^0-9]/g, ''), 10);
    if (!isFinite(target)) return;
    this.later(function () {
      var t0 = performance.now();
      var tick = function (now) {
        var p = clamp((now - t0) / duration, 0, 1);
        el.textContent = p >= 1 ? finalText : String(Math.round(target * expoOut(p)));
        if (p < 1) self.frame(tick);
      };
      self.frame(tick);
    }, delay);
  };

  /* ------------------------------------------------------------ scroll */
  P.initScroll = function () {
    var self = this;
    var lastY = scrollY, lastT = performance.now(), idle = 0;
    this.on(window, 'scroll', function () {
      var now = performance.now(), dt = Math.max(1, now - lastT);
      var v = (scrollY - lastY) / dt;
      self.velocity = self.velocity * .6 + v * .4;
      lastY = scrollY; lastT = now;
      self.scrolling = true;
      clearTimeout(idle);
      idle = setTimeout(function () {
        self.scrolling = false;
        self.velocity = 0;
        if (!self.auto) self.sweepAbove();
      }, 160);
      self.requestScrub();
    }, { passive: true });
  };

  /* ------------------------------------------------------------ scroll-linked images
     Only three things respond to scroll position. Each is an image, never text. */
  P.initScrub = function () {
    var self = this;
    this.scrubbers = [];
    var aperture = this.page.querySelector('.story-aperture');
    if (aperture) {
      // The video frame (2026-11-16): its picture layer settles, never the play button over it.
      var media = aperture.querySelector('.story-video-media');
      var story = aperture.closest('#story');
      var stage = story && story.querySelector('.story-stage');
      /* The stage is sized to the window and held while the frame opens (2026-11-20, story-video.css). Two things are
         measured for it, from where things are laid out: what the stage holds besides the video (--story-rest, which
         the video is sized against), and the stage's own height (--story-stage-height, which the hold is added to).
         It is held only where it fits the window: a story long enough to outgrow it scrolls as any section does. */
      var size = function () {
        if (!stage) return;
        var parts = Array.prototype.filter.call(stage.children, function (el) { return el.offsetHeight > 0; });
        if (!parts.length) return;
        var style = getComputedStyle(stage);
        var first = parts[0], last = parts[parts.length - 1];
        var content = last.offsetTop + last.offsetHeight - first.offsetTop + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
        var rest = Math.max(0, Math.round(content - aperture.offsetHeight)) + 'px';
        if (story.style.getPropertyValue('--story-rest') !== rest) story.style.setProperty('--story-rest', rest);
        var height = stage.offsetHeight;
        // Held only while there is a frame to open: with no video of the Founder's own there is none (2026-12-03).
        var pin = aperture.offsetHeight > 0 && height <= innerHeight * 1.08 && innerHeight >= 420 ? 'on' : 'off';
        if (story.dataset.pin !== pin) story.dataset.pin = pin;
        if (story.style.getPropertyValue('--story-stage-height') !== height + 'px') story.style.setProperty('--story-stage-height', height + 'px');
      };
      if (stage) {
        size();
        this.on(window, 'resize', function () { size(); }, { passive: true });
        // The video's real shape arrives with its file, and the words around it can be edited: both move the measure.
        this.on(aperture, 'loadedmetadata', function () { self.frame(function () { size(); self.requestScrub(); }); }, true);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { size(); self.requestScrub(); });
        if ('ResizeObserver' in window) {
          var words = new ResizeObserver(function () { size(); self.requestScrub(); });
          Array.prototype.forEach.call(stage.children, function (el) { if (!el.contains(aperture)) words.observe(el); });
          // And the stage itself, which changes height when the frame comes or goes with a video.
          words.observe(stage);
          this.storyWords = words;
        }
      }
      this.scrubbers.push({
        el: aperture,
        update: function (p) {
          var k, settle;
          if (stage && story.dataset.pin === 'on') {
            /* Held: it opens a little as the stage arrives, so it is not still while it comes in, and the rest of
               the way across the stretch it is held for, ending a beat before the page moves on. */
            var hold = story.offsetHeight - stage.offsetHeight;
            var top = story.getBoundingClientRect().top;
            var stick = Math.min(0, innerHeight - stage.offsetHeight);
            var held = hold > 0 ? clamp((stick - top) / hold, 0, 1) : 1;
            var coming = smooth(innerHeight * .45, 0, top - stick);
            k = .16 * coming + .84 * smooth(0, .88, held);
            settle = .2 * (1 - (.2 * coming + .8 * smooth(0, .94, held)));
          } else {
            // Not held: it opens over the first half of its pass, as it always did.
            k = smooth(.04, .5, p);
            settle = .2 * (1 - smooth(0, .62, p));
          }
          var ki = 1 - k;
          aperture.style.clipPath = 'inset(' + (15 * ki).toFixed(2) + '% ' + (19 * ki).toFixed(2) + '% round ' + (16 + 18 * ki).toFixed(1) + 'px)';
          // A video someone is watching is left at its own size.
          if (media) media.style.scale = aperture.dataset.playing === 'true' ? '' : (1 + settle).toFixed(4);
        }
      });
    }
    var carousel = document.getElementById('hero-carousel');
    if (carousel) {
      this.scrubbers.push({
        el: carousel,
        whole: true,
        update: function () {
          // As the hero leaves, the media lags a little behind the copy: depth, not spectacle.
          if (innerWidth <= 900) { carousel.style.translate = ''; return; }
          var y = clamp(scrollY, 0, innerHeight);
          var k = y / innerHeight;
          // translate only: scale belongs to the entrance (data-cz="settle").
          carousel.style.translate = '0 ' + (k * 40).toFixed(2) + 'px';
        }
      });
    }
    var portrait = this.page.querySelector('.workflow-portrait');
    var pImg = portrait && portrait.querySelector('img');
    if (pImg && /hidden|clip/.test(getComputedStyle(portrait).overflow)) {
      this.scrubbers.push({
        el: portrait,
        update: function (p) { pImg.style.scale = (1 + .06 * (1 - smooth(0, .7, p))).toFixed(4); }
      });
    }

    this.scrubIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        self.scrubbers.forEach(function (s) { if (s.el === e.target) s.visible = e.isIntersecting; });
      });
      self.requestScrub();
    }, { rootMargin: '10% 0px 10% 0px' });
    this.scrubbers.forEach(function (s) { s.visible = true; self.scrubIO.observe(s.el); });
    this.on(window, 'resize', function () { self.requestScrub(); }, { passive: true });
    this.runScrub();
  };

  P.requestScrub = function () {
    if (this.reduced || !this.scrubbers || this.scrubQueued) return;
    var self = this;
    this.scrubQueued = true;
    this.frame(function () { self.scrubQueued = false; self.runScrub(); });
  };

  P.runScrub = function () {
    var vh = innerHeight;
    this.scrubbers.forEach(function (s) {
      if (!s.visible && !s.whole) return;
      var r = s.el.getBoundingClientRect();
      s.update(clamp((vh - r.top) / (vh + r.height), 0, 1));
    });
  };

  /* ------------------------------------------------------------ anchors
     No scroll-jacking. Only in-page links get an eased glide, and any wheel,
     touch or key from the reader cancels it immediately. */
  P.initAnchors = function () {
    var self = this;
    this.on(document, 'click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || !self.page.contains(a)) return;
      var id = decodeURIComponent(a.getAttribute('href').slice(1));
      var target = id ? document.getElementById(id) : null;
      if (id && !target) return;
      e.preventDefault();
      var y = target ? target.getBoundingClientRect().top + scrollY - self.anchorOffset() : 0;
      self.glide(y, function () {
        if (id) history.pushState(null, '', '#' + id);
        else history.pushState(null, '', location.pathname + location.search);
        var focusEl = target || self.page.querySelector('#campaign-logo');
        if (focusEl) {
          if (!focusEl.matches('a,button,input,textarea,select,summary,[tabindex]')) focusEl.setAttribute('tabindex', '-1');
          focusEl.focus({ preventScroll: true });
        }
      });
    });
    var cancel = function () { if (self.auto) self.endGlide(); };
    this.on(window, 'wheel', cancel, { passive: true });
    this.on(window, 'touchstart', cancel, { passive: true });
    this.on(window, 'keydown', cancel);
  };

  P.anchorOffset = function () {
    var pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    var header = this.page.querySelector(':scope > header');
    if (header && /fixed|sticky/.test(getComputedStyle(header).position)) pad += header.offsetHeight;
    return pad;
  };

  P.glide = function (to, done) {
    var self = this;
    var max = document.documentElement.scrollHeight - innerHeight;
    to = clamp(Math.round(to), 0, max);
    var from = scrollY, dist = to - from;
    if (this.reduced || Math.abs(dist) < 2) {
      window.scrollTo({ top: to, behavior: 'instant' });
      this.sweepView(); done(); return;
    }
    this.endGlide();
    var duration = clamp(380 + Math.sqrt(Math.abs(dist)) * 11, 520, 1150);
    var t0 = performance.now();
    var run = { done: done };
    this.auto = run;
    var step = function (now) {
      if (self.auto !== run) return;
      var p = clamp((now - t0) / duration, 0, 1);
      window.scrollTo({ top: from + dist * cubicInOut(p), behavior: 'instant' });
      if (p < 1) self.frame(step);
      else self.endGlide();
    };
    this.frame(step);
  };

  P.endGlide = function () {
    var run = this.auto;
    if (!run) return;
    this.auto = null;
    this.velocity = 0;
    this.sweepView();
    run.done && run.done();
  };

  /* ------------------------------------------------------------ disclosures
     Every <details> on the page opens with the same physics: height eases
     out, contents drift in 60ms behind. Closing is quicker and symmetric. */
  P.initDetails = function () {
    var self = this;
    this.on(document, 'click', function (e) {
      if (e.defaultPrevented || self.reduced) return;
      var summary = e.target.closest && e.target.closest('summary');
      if (!summary) return;
      var d = summary.parentElement;
      if (!d || d.tagName !== 'DETAILS' || !self.page.contains(d)) return;
      e.preventDefault();
      self.toggle(d);
    });
  };

  P.toggle = function (d) {
    var opening = !d.open || d.classList.contains('cz-closing');
    var startH = d.getBoundingClientRect().height;
    if (d._cz) { d._cz.anim.cancel(); d._cz.fades.forEach(function (a) { a.cancel(); }); }
    var content = Array.prototype.filter.call(d.children, function (c) { return c.tagName !== 'SUMMARY'; });

    d.classList.remove('cz-closing');
    d.open = true;
    var openH = d.getBoundingClientRect().height;
    d.open = false;
    var closedH = d.getBoundingClientRect().height;
    d.open = true;
    if (!opening) d.classList.add('cz-closing');

    var endH = opening ? openH : closedH;
    var duration = clamp(260 + Math.abs(endH - startH) * .9, 320, opening ? 620 : 460);
    d.style.overflow = 'hidden';
    var anim = d.animate({ height: [startH + 'px', endH + 'px'] }, {
      duration: duration,
      easing: opening ? 'cubic-bezier(.16,1,.3,1)' : 'cubic-bezier(.65,0,.35,1)'
    });
    var fades = content.map(function (c, i) {
      return opening
        ? c.animate({ opacity: [0, 1], translate: ['0 -6px', '0 0'] }, { duration: duration + 120, delay: 60 + i * 50, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'backwards' })
        : c.animate({ opacity: [1, 0] }, { duration: duration * .55, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'forwards' });
    });
    var state = { anim: anim, fades: fades };
    d._cz = state;
    anim.onfinish = function () {
      if (d._cz !== state) return;
      if (!opening) { d.open = false; d.classList.remove('cz-closing'); }
      fades.forEach(function (a) { a.cancel(); });
      d.style.overflow = '';
      d._cz = null;
    };
  };

  /* ------------------------------------------------------------ testimonials
     The rows start at rest, come up to speed once seen, ease to a stop under
     the pointer (so a quote can be read) and sleep when off screen. */
  P.initMarquee = function () {
    var self = this;
    this.marquees = [];
    if (reduceQuery.matches || !Element.prototype.animate) return;
    this.page.querySelectorAll('.love-track').forEach(function (el) {
      var cs = getComputedStyle(el);
      var name = el.style.animationName || cs.animationName || '';
      var seconds = parseFloat(el.style.animationDuration || cs.animationDuration) || 60;
      var right = /loveRight/.test(name);
      el.style.animation = 'none';
      var frames = right
        ? [{ transform: 'translateX(-50%)' }, { transform: 'translateX(0)' }]
        : [{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }];
      var anim = el.animate(frames, { duration: seconds * 1000, iterations: Infinity });
      var startRate = root.classList.contains('cz-armed') ? 0 : 1;
      anim.playbackRate = startRate;
      self.marquees.push({ el: el, anim: anim, target: startRate, rate: startRate });
    });
    if (!this.marquees.length) return;
    var rows = this.marquees[0].el.parentElement;
    var hold = function (on) { self.marquees.forEach(function (m) { m.held = on; self.ramp(m, on ? 0 : m.target, on ? 900 : 1100, true); }); };
    /* Passing over the rows, or scrolling past them, never stops them: the
       pointer has to come to rest on a quote for a moment first. */
    var DWELL = 700, STILL = 10, dwell = 0, held = false, ax = 0, ay = 0;
    var arm = function (x, y) {
      stop(); ax = x; ay = y;
      dwell = self.later(function () { dwell = 0; held = true; hold(true); }, DWELL);
    };
    var stop = function () { if (dwell) { clearTimeout(dwell); self.timers.delete(dwell); dwell = 0; } };
    var disarm = function () { stop(); if (held) { held = false; hold(false); } };
    this.on(rows, 'pointerenter', function (e) { if (e.pointerType === 'mouse') arm(e.clientX, e.clientY); });
    this.on(rows, 'pointermove', function (e) {
      if (e.pointerType !== 'mouse' || held) return;
      if (Math.abs(e.clientX - ax) + Math.abs(e.clientY - ay) > STILL) arm(e.clientX, e.clientY);
    });
    this.on(rows, 'pointerleave', function (e) { if (e.pointerType === 'mouse') disarm(); });
    /* A finger has no pointer to rest on a quote (2026-11-20): one held on the rows stops them, and they go on when
       it lifts. A finger that sets off down the page instead is let go by the browser at once (pointercancel), so
       scrolling past never stops them for more than a moment. */
    var finger = function (e) { if (e.pointerType !== 'mouse') hold(e.type === 'pointerdown'); };
    this.on(rows, 'pointerdown', finger);
    this.on(rows, 'pointerup', finger);
    this.on(rows, 'pointercancel', finger);
    this.on(window, 'wheel', function () { if (dwell) arm(ax, ay); }, { passive: true });
    this.on(window, 'scroll', function () { if (dwell) arm(ax, ay); }, { passive: true });
    this.on(rows, 'focusin', function () { hold(true); });
    this.on(rows, 'focusout', function () { hold(false); });
    this.marqueeIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        self.marquees.forEach(function (m) { if (m.el === e.target) { e.isIntersecting ? m.anim.play() : m.anim.pause(); } });
      });
    });
    this.marquees.forEach(function (m) { self.marqueeIO.observe(m.el); });
  };

  P.ramp = function (m, to, ms, transient) {
    if (!transient) m.target = to;
    if (m.held && !transient) return;
    var self = this, from = m.anim.playbackRate, t0 = performance.now();
    var token = {};
    m.token = token;
    var step = function (now) {
      if (m.token !== token) return;
      var p = clamp((now - t0) / ms, 0, 1);
      m.anim.playbackRate = from + (to - from) * cubicInOut(p);
      if (p < 1) self.frame(step);
    };
    this.frame(step);
  };

  /* ------------------------------------------------------------ feature idea prompt
     While the field is empty and unfocused, its placeholder finishes the
     sentence with real examples, typed and erased at a human pace. It stops
     the moment the reader focuses the field, and never runs off screen.

     The lines are Admin's for the campaign when it set some (page-design.js,
     2026-11-16), else the page's own examples after its stem ("I wish Clipzy
     could…"). The words every line shares stay put and the rest is typed, so
     Admin's "I wish Acme could …" lines move exactly as the examples do; lines
     with nothing in common are typed whole, resting on the stem between them.
     Both are read again at each new line, so a change shows at the next one. */
  // page-design.js keeps the examples; these stand in only if it did not load.
  var EXAMPLES = (window.ProovdIdeas && window.ProovdIdeas.EXAMPLES) || ['post straight to TikTok', 'put my face-cam on top', 'make clips longer than 30 seconds', 'give captions more styles'];
  // The words at the start of every line, leaving each at least one word to type; '' when they share none.
  var sharedLead = function (lines) {
    if (lines.length < 2) return '';
    var words = lines.map(function (line) { return line.split(' '); });
    var n = 0;
    while (words.every(function (w) { return n < w.length - 1 && w[n] === words[0][n]; })) n++;
    return n ? words[0].slice(0, n).join(' ') + ' ' : '';
  };
  P.initIdeaPrompt = function () {
    var input = document.getElementById('build-together-idea');
    if (!input || reduceQuery.matches) return;
    var self = this;
    var plan = function () {
      var stem = input.dataset.stem || input.getAttribute('placeholder') || 'I wish Clipzy could…';
      var own = window.ProovdIdeas && window.ProovdIdeas.lines();
      if (own && own.length) {
        var lead = sharedLead(own);
        return { key: JSON.stringify(own), rest: lead ? lead.trimEnd() + '…' : stem, lead: lead, words: own.map(function (line) { return line.slice(lead.length); }) };
      }
      return { key: stem, rest: stem, lead: stem.replace(/…$/, '').trimEnd() + ' ', words: EXAMPLES };
    };
    var now = plan();
    var visible = false, idx = 0, len = 0, phase = 'hold', timer = 0;
    var idle = function () { return visible && !input.value && document.activeElement !== input && !document.hidden; };
    var step = function () {
      timer = 0;
      if (!idle()) { now = plan(); input.setAttribute('placeholder', now.rest); len = 0; phase = 'hold'; return; }
      var word, wait;
      if (phase === 'hold') {
        var next = plan();
        if (next.key !== now.key) idx = 0;
        now = next;
        idx = idx % now.words.length;
        phase = 'type'; wait = 60;
      } else if (phase === 'type') {
        word = now.words[idx];
        len++;
        input.setAttribute('placeholder', now.lead + word.slice(0, len));
        wait = len >= word.length ? (phase = 'show', 2200) : 38 + Math.random() * 46;
      } else if (phase === 'show') {
        phase = 'erase'; wait = 24;
      } else {
        word = now.words[idx];
        len--;
        input.setAttribute('placeholder', len > 0 ? now.lead + word.slice(0, len) : now.rest);
        wait = len > 0 ? 22 : (phase = 'hold', idx = (idx + 1) % now.words.length, 900);
      }
      timer = self.later(step, wait);
    };
    var kick = function () { if (!timer && idle()) timer = self.later(step, 1200); };
    var io = new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; kick(); });
    io.observe(input);
    this.ideaIO = io;
    this.on(input, 'focus', function () { now = plan(); input.setAttribute('placeholder', now.rest); });
    this.on(input, 'blur', kick);
    this.on(input, 'input', kick);
  };

  /* ------------------------------------------------------------ updates mailbox
     Switching threads turns the page: the new letter drifts in from the
     direction of the thread you picked. */
  P.turnPage = function (direction) {
    var pane = this.page.querySelector('.mailbox-reading-pane');
    if (!pane) return;
    /* On a phone the letter is under the list, not beside it (2026-11-20): a tapped update opened below the foot of
       the window and the tap seemed to do nothing. When less than a third of the window is left for it, the page
       brings the letter up to where it can be read, with the foot of the list still in sight above it. It is the
       reader's own tap that moves it, and a touch stops it (glide). */
    if (matchMedia('(max-width:600px)').matches) {
      var top = pane.getBoundingClientRect().top;
      if (top > innerHeight * .66 || top < 0) this.glide(scrollY + top - 96, noop);
    }
    if (this.reduced) return;
    Array.prototype.forEach.call(pane.children, function (el, i) {
      el.animate({ opacity: [0, 1], translate: ['0 ' + (8 * direction) + 'px', '0 0'] }, {
        duration: 460, delay: i * 45, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards'
      });
    });
  };

  window.ClipzyMotion = Choreography;
  window.ClipzyChoreography = Choreography;
})();
