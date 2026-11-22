/* Founder interview player.
   With a recording attached, everything follows the <audio> element. Until
   then it runs a silent three-minute sample on its own clock, so the play
   button, waveform, live caption, seeking and transcript all work, and the
   real file drops in without any other change. */
(() => {
  'use strict';

  /* Placeholder transcript: topic outlines, not quotes. Swap in the real
     transcript (start time in seconds + line) when the recording exists. */
  const SAMPLE_LENGTH = 180;
  const SAMPLE_TRANSCRIPT = [
    [0, 'Intro: who FrOzair is and what he streams'],
    [18, 'The problem: great moments buried in hours of stream'],
    [41, 'Why desktop clip tools never fit a phone-first workflow'],
    [62, 'The first version: review clips, keep or archive'],
    [84, 'Getting the vertical crop right for face-cam and gameplay'],
    [107, 'Captions you can fix before you post'],
    [128, 'Why Clipzy is launching as a campaign'],
    [151, 'What backers get, and how their ideas shape the roadmap'],
    [170, 'Thanks, and what comes next']
  ];

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const stamp = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  /* A transcript's timed lines, or null when it has fewer than two (it is then plain text). Reads "0:18 Line",
     "[01:02:05] Line", and SRT/WebVTT cues (a "00:00:18,000 --> …" line, then the cue's text). */
  const seconds = t => t.split(':').map(Number).reduce((sum, n) => sum * 60 + n, 0);
  function parseTranscript(text) {
    const out = [];
    let cue = null;
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      const range = line.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[.,]\d+)?\s*-->/);
      if (range) { cue = { t: seconds(range[1]), text: '' }; out.push(cue); continue; }
      const inline = line.match(/^\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s*[-–—:]?\s+(.+)$/);
      if (inline) { cue = null; out.push({ t: seconds(inline[1]), text: inline[2] }); continue; }
      if (!line || /^(WEBVTT|\d+)$/.test(line)) { if (!line) cue = null; continue; }
      if (cue) cue.text = (cue.text ? cue.text + ' ' : '') + line.replace(/<[^>]+>/g, '');
    }
    const lines = out.filter(l => l.text).sort((a, b) => a.t - b.t);
    return lines.length >= 2 ? lines : null;
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  class ClipzyFounderInterview {
    constructor(section) {
      this.section = section;
      this.player = section.querySelector('.founder-player');
      this.audio = section.querySelector('.founder-audio');
      this.button = section.querySelector('.founder-play');
      this.status = section.querySelector('#founder-audio-status');
      this.duration = section.querySelector('.founder-duration');
      this.wave = section.querySelector('.founder-waveform');
      this.transcript = section.querySelector('.founder-transcript-body');
      this.bars = [...this.wave.querySelectorAll('.founder-wave-bar')];
      this.cleanups = [];
      this.lines = SAMPLE_TRANSCRIPT.map(([t, text]) => ({ t, text }));
      this.t = 0;              // sample clock, seconds
      this.on = false;         // is it playing
      this.level = 0;          // eased 0..1 "voice" energy that drives the bars
      this.current = -1;
      this.raf = 0;
      this.last = 0;
      /* How the bars move (2026-11-20; the owner: "the animation for this is so stale and boring and lifeless").
         Each bar is on a spring of its own: `size` is how tall it stands (1 is its own height), `speed` how fast that
         is changing, and every frame it is pulled toward where the voice wants it (`want`). So nothing snaps: a bar
         overshoots a little and settles, and its neighbours arrive a moment apart. `kicks` are shoves waiting their
         turn (a ripple runs outward bar by bar), `hover` is where a pointer is over them, and `passed` the last bar
         the playhead crossed. */
      this.count = this.bars.length;
      this.own = this.bars.map(bar => clamp((parseFloat(bar.style.getPropertyValue('--bar-height')) || 50) / 100, .08, 1));
      this.size = new Float32Array(this.count).fill(1);
      this.speed = new Float32Array(this.count);
      this.kicks = [];
      this.hover = null;
      this.passed = -1;
      this.inView = false;

      this.build();
      this.listen(this.button, 'click', () => this.toggle());
      this.listen(this.audio, 'loadedmetadata', () => this.refresh());
      this.listen(this.audio, 'durationchange', () => this.refresh());
      this.listen(this.audio, 'playing', () => this.setPlaying(true));
      this.listen(this.audio, 'pause', () => { if (this.real()) this.setPlaying(false); });
      this.listen(this.audio, 'ended', () => this.ended());
      this.listen(this.audio, 'waiting', () => { if (this.real()) this.say('Loading recording…'); });
      this.listen(this.audio, 'error', () => this.refresh());
      this.listen(this.audio, 'emptied', () => this.refresh());
      this.refresh();
      // At rest the bars keep a slow swell, but only while somebody can see them.
      if ('IntersectionObserver' in window) {
        this.seen = new IntersectionObserver(entries => {
          this.inView = entries.some(entry => entry.isIntersecting);
          if (this.inView) this.loop();
        }, { rootMargin: '40px 0px' });
        this.seen.observe(this.player);
        this.cleanups.push(() => this.seen.disconnect());
      }
    }

    listen(node, event, handler, opts) {
      node.addEventListener(event, handler, opts);
      this.cleanups.push(() => node.removeEventListener(event, handler, opts));
    }

    /* ---------------------------------------------------------- source */
    real() {
      const hasSrc = !!(this.audio.getAttribute('src')?.trim() || this.audio.querySelector('source[src]'));
      return hasSrc && !this.audio.error;
    }
    length() {
      const d = this.audio.duration;
      return this.real() && Number.isFinite(d) && d > 0 ? d : SAMPLE_LENGTH;
    }
    time() { return this.real() ? this.audio.currentTime || 0 : this.t; }

    refresh() {
      const real = this.real();
      this.player.dataset.ready = 'true';
      this.player.dataset.sample = String(!real);
      this.button.disabled = false;
      this.duration.hidden = false;
      if (!this.on) this.say(real ? 'Ready to play' : 'Sample preview · no audio yet');
      this.paint(true);
    }

    /* ---------------------------------------------------------- markup */
    build() {
      this.player.classList.add('founder-player-live');
      // Played-portion layer: an identical set of bars, clipped to progress.
      this.fill = document.createElement('div');
      this.fill.className = 'founder-wave-fill';
      this.fill.setAttribute('aria-hidden', 'true');
      this.fillBars = this.bars.map(bar => {
        const s = document.createElement('span');
        s.className = 'founder-wave-fill-bar';
        s.style.setProperty('--bar-height', bar.style.getPropertyValue('--bar-height'));
        this.fill.appendChild(s);
        return s;
      });
      this.head = document.createElement('span');
      this.head.className = 'founder-wave-head';
      this.head.setAttribute('aria-hidden', 'true');
      this.wave.append(this.fill, this.head);

      // The waveform doubles as the seek bar.
      this.wave.removeAttribute('aria-hidden');
      this.wave.setAttribute('role', 'slider');
      this.wave.setAttribute('tabindex', '0');
      this.wave.setAttribute('aria-label', 'Seek interview');
      this.wave.setAttribute('aria-valuemin', '0');
      this.listen(this.wave, 'pointerdown', e => this.scrubStart(e));
      this.listen(this.wave, 'keydown', e => this.key(e));
      // Under a mouse the bars lean up to meet it, so the waveform reads as something to press.
      const lean = e => {
        if (e.pointerType === 'touch') return;
        const r = this.wave.getBoundingClientRect();
        this.hover = r.width ? clamp((e.clientX - r.left) / r.width, 0, 1) : null;
        this.loop();
      };
      this.listen(this.wave, 'pointermove', lean);
      this.listen(this.wave, 'pointerenter', lean);
      this.listen(this.wave, 'pointerleave', () => { this.hover = null; this.loop(); });

      // Live caption sits beside the time readout.
      this.caption = document.createElement('span');
      this.caption.className = 'founder-live-line';
      this.caption.setAttribute('aria-hidden', 'true');
      this.status.classList.add('founder-status');
      this.status.parentNode.insertBefore(this.caption, this.status);

      // Transcript: every line is a jump point; the spoken one is marked.
      this.transcript.querySelectorAll(':scope > p').forEach(p => { p.hidden = true; });
      this.renderTranscript(null);
    }

    /* The transcript under the player: the sample outline, or the campaign's own (2026-11-16). A transcript whose
       lines carry times ("0:18 …", "[01:02] …", or SRT/WebVTT cues) keeps the jump points and the live caption;
       plain text is shown as its paragraphs. */
    renderTranscript(text) {
      this.transcript.querySelectorAll('.founder-own').forEach(el => el.remove());
      const timed = text ? parseTranscript(text) : null;
      this.lines = text ? (timed || []) : SAMPLE_TRANSCRIPT.map(([t, line]) => ({ t, text: line }));
      this.current = -1;
      const parts = [];
      if (!text) {
        const note = document.createElement('p');
        note.className = 'founder-lines-note';
        note.textContent = 'Sample outline. The full transcript arrives with the recording.';
        parts.push(note);
      }
      if (text && !timed) {
        const prose = document.createElement('div');
        prose.className = 'founder-transcript-text';
        text.split(/\n{2,}/).forEach(paragraph => {
          const p = document.createElement('p');
          p.textContent = paragraph.trim();
          if (p.textContent) prose.appendChild(p);
        });
        parts.push(prose);
      }
      const list = document.createElement('ol');
      list.className = 'founder-lines';
      list.hidden = !this.lines.length;
      this.lineEls = this.lines.map(line => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'founder-line';
        b.innerHTML = '<span class="founder-line-time"></span><span class="founder-line-text"></span>';
        b.firstChild.textContent = stamp(line.t);
        b.lastChild.textContent = line.text;
        b.setAttribute('aria-label', 'Play from ' + stamp(line.t) + ': ' + line.text);
        this.listen(b, 'click', () => { this.seek(line.t, true); if (!this.on) this.toggle(); });
        li.appendChild(b);
        list.appendChild(li);
        return b;
      });
      parts.push(list);
      parts.forEach(el => el.classList.add('founder-own'));
      this.transcript.append(...parts);
    }

    /* The campaign's own interview (content.interview, 2026-11-16): Admin's recording and transcript. Either may be
       missing; with neither, the sample stays exactly as it was. Only a same-site address is played. */
    setContent(interview) {
      const audio = interview && interview.audio;
      const src = audio && typeof audio.src === 'string' && /^\/(?!\/)/.test(audio.src) ? audio.src : '';
      const text = interview && typeof interview.transcript === 'string' ? interview.transcript.trim() : '';
      if ((this.audio.getAttribute('src') || '') !== src) {
        if (this.on) this.pause();
        this.t = 0;
        if (src) this.audio.setAttribute('src', src); else this.audio.removeAttribute('src');
        this.audio.load();
      }
      if (text !== (this.ownText || '')) { this.ownText = text; this.renderTranscript(text || null); }
      this.refresh();
    }

    /* ---------------------------------------------------------- control */
    async toggle() {
      if (this.on) return this.pause();
      if (this.time() >= this.length() - .05) this.seek(0);
      if (this.real()) {
        try { await this.audio.play(); }
        catch { this.setPlaying(false); this.say('The recording couldn’t be played. Try again.'); }
      } else {
        this.setPlaying(true);
      }
    }
    pause() {
      if (this.real()) this.audio.pause();
      this.setPlaying(false);
    }
    ended() {
      this.setPlaying(false);
      this.say('Play interview again');
    }
    /* `felt`: a jump somebody made (a line pressed, a key), which the bars answer where it lands. */
    seek(s, felt = false) {
      s = clamp(s, 0, this.length());
      if (this.real()) this.audio.currentTime = s; else this.t = s;
      // The playhead is somewhere new: the bars between are not ones it crossed.
      this.passed = this.barAt(s / this.length());
      if (felt) this.ripple(this.passed, 3.4, 7);
      this.paint();
      this.loop();
    }
    setPlaying(value) {
      const was = this.on;
      this.on = value;
      this.player.dataset.playing = String(value);
      this.button.setAttribute('aria-pressed', String(value));
      this.button.setAttribute('aria-label', value ? 'Pause founder interview' : 'Play founder interview');
      this.say(value ? (this.real() ? 'Playing' : 'Playing sample') : 'Paused');
      // Starting sends a wave out from the playhead across every bar; stopping lets them sink a little and come back.
      if (value !== was) this.ripple(this.barAt(this.time() / this.length()), value ? 5.2 : -2.2, value ? 26 : 14, value ? .011 : .008);
      this.loop();
    }
    barAt(part) { return clamp(Math.round(clamp(part, 0, 1) * (this.count - 1)), 0, this.count - 1); }
    /* A shove that runs outward from one bar, weaker and later the further it goes. */
    ripple(from, power, reach = 12, gap = .012) {
      if (reduce.matches) return;
      const now = performance.now() / 1000;
      for (let i = 0; i < this.count; i++) {
        const far = Math.abs(i - from);
        const push = power * Math.exp(-far / reach);
        if (Math.abs(push) > .12) this.kicks.push({ i, at: now + far * gap, push });
      }
      this.loop();
    }
    say(text) { if (this.status.textContent !== text) this.status.textContent = text; }

    scrubStart(e) {
      if (e.button !== 0) return;
      /* A finger that lands on the bars may be on its way down the page (2026-11-20; on a phone the bars let the page
         scroll, phone-thumb.css). So a touch moves the recording only once it is plainly meant to: when the finger
         has gone sideways, or lifts where it landed (a tap). One that scrolls the page instead is taken back by the
         browser (pointercancel) and nothing has moved. A mouse or a pen moves it from the first press, as before. */
      const finger = e.pointerType === 'touch';
      if (!finger) e.preventDefault();
      this.wave.setPointerCapture?.(e.pointerId);
      const to = ev => {
        const r = this.wave.getBoundingClientRect();
        this.seek(((ev.clientX - r.left) / r.width) * this.length());
      };
      let begun = false;
      const begin = ev => {
        begun = true;
        this.player.dataset.scrubbing = 'true';
        to(ev);
        this.ripple(this.passed, 3.4, 7);
      };
      if (!finger) begin(e);
      const move = ev => { if (begun) to(ev); else if (Math.abs(ev.clientX - e.clientX) > 6) begin(ev); };
      const up = ev => {
        if (!begun && ev.type === 'pointerup') begin(ev);
        this.wave.removeEventListener('pointermove', move);
        this.wave.removeEventListener('pointerup', up);
        this.wave.removeEventListener('pointercancel', up);
        delete this.player.dataset.scrubbing;
      };
      this.wave.addEventListener('pointermove', move);
      this.wave.addEventListener('pointerup', up);
      this.wave.addEventListener('pointercancel', up);
    }
    key(e) {
      const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 15, PageDown: -15 }[e.key];
      if (step) { this.seek(this.time() + step, true); e.preventDefault(); }
      else if (e.key === 'Home') { this.seek(0, true); e.preventDefault(); }
      else if (e.key === 'End') { this.seek(this.length(), true); e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'Enter') { this.toggle(); e.preventDefault(); }
    }

    /* ---------------------------------------------------------- frame loop */
    loop() {
      if (this.raf) return;
      this.last = performance.now();
      const tick = now => {
        const dt = Math.min((now - this.last) / 1000, .05);
        this.last = now;
        if (this.on && !this.real()) {
          this.t += dt;
          if (this.t >= SAMPLE_LENGTH) { this.t = SAMPLE_LENGTH; this.ended(); }
        }
        // Voice energy rises fast when a phrase starts and lets go more slowly.
        const target = this.on ? this.voice(this.time()) : 0;
        this.level += (target - this.level) * (1 - Math.exp(-dt * (target > this.level ? 18 : 8)));
        this.paint();
        const moving = this.move(dt, now / 1000);
        if (this.on || moving || this.level > .004) this.raf = requestAnimationFrame(tick);
        else { this.raf = 0; this.level = 0; this.player.style.setProperty('--voice', '0'); }
      };
      this.raf = requestAnimationFrame(tick);
    }

    /* A speech-like envelope: syllable flutter inside phrases, a stressed word now and then, and short breaths
       between transcript lines. */
    voice(t) {
      const next = this.lines.find(l => l.t > t);
      const prev = [...this.lines].reverse().find(l => l.t <= t);
      const sinceStart = prev ? t - prev.t : t;
      const untilNext = next ? next.t - t : Infinity;
      const breath = clamp(sinceStart / .35, 0, 1) * clamp(untilNext / .5, 0, 1);
      const syll = .56 + .2 * Math.sin(t * 9.1) + .14 * Math.sin(t * 3.7 + 1.3);
      const stress = .26 * Math.pow(Math.max(0, Math.sin(t * 1.9 + .6)), 3);
      return clamp(syll + stress, 0, 1) * breath;
    }

    /* Where the voice wants one bar: how tall, as a share of its own height.
       At the playhead the bars jump with the voice, a short one as far as a tall one, toward the waveform's full
       height. What has just been played rings on for a moment behind it. What is still to come stands a little
       lower and rolls slowly toward the playhead, so the eye is led to where the sound is. At rest the whole line
       keeps a slow swell, and a pointer over it lifts the bars under it. */
    want(i, p, level, clock) {
      const x = this.count > 1 ? i / (this.count - 1) : 0;
      const d = x - p;
      const own = this.own[i];
      const head = Math.exp(-(d * d) / .006);
      const flutter = .5 + .5 * Math.sin(clock * (9.4 + (i % 5) * 2.1) + i * 2.3);
      const tall = own + (1 - own) * level * head * (.28 + .72 * flutter) * .94;
      const wake = d < 0 ? Math.exp(d * 4.5) : 0;
      // Behind the playhead: a quick ring that dies away, over a slower pulse the whole played part keeps.
      const ring = level * (wake * .25 * Math.sin(clock * 7.6 + i * .9) + (d < 0 ? .05 * Math.sin(clock * 3.4 - i * .5) : 0));
      const waiting = d > 0 ? level * (1 - head) * (.11 - .045 * Math.sin(clock * 2.3 - i * .46)) : 0;
      const swell = this.inView ? (1 - Math.min(1, level * 3)) * .045 * Math.sin(clock * 1.5 - i * .34) : 0;
      let s = (tall / own) * (1 + ring) * (1 - waiting) * (1 + swell);
      if (this.hover !== null) { const u = x - this.hover; s *= 1 + .22 * Math.exp(-(u * u) / .0018); }
      // Never taller than the waveform itself, however short the bar's own height.
      return Math.min(s, 1.04 / own);
    }

    /* One frame of the bars: the shoves whose turn has come, the playhead crossing a bar, then each bar's spring.
       Says whether anything is still moving, so the loop can stop when it is not. */
    move(dt, clock) {
      const level = reduce.matches ? 0 : this.level;
      this.player.style.setProperty('--voice', level.toFixed(3));
      if (reduce.matches) {
        for (let i = 0; i < this.count; i++) if (this.size[i] !== 1) { this.size[i] = 1; this.bars[i].style.transform = this.fillBars[i].style.transform = ''; }
        this.kicks.length = 0;
        return false;
      }
      const p = clamp(this.time() / this.length(), 0, 1);
      if (this.kicks.length) {
        this.kicks = this.kicks.filter(kick => {
          if (kick.at > clock) return true;
          this.speed[kick.i] += kick.push;
          return false;
        });
      }
      // Each bar hops as the playhead goes over it.
      const at = this.barAt(p);
      if (this.on && at > this.passed && at - this.passed <= 3) for (let i = this.passed + 1; i <= at; i++) this.speed[i] += 2.4;
      this.passed = at;

      const STIFF = 250, DAMP = 17;
      const steps = dt > 1 / 55 ? 2 : 1, h = dt / steps;
      let moving = this.kicks.length > 0 || this.hover !== null || (this.inView && !this.on);
      for (let i = 0; i < this.count; i++) {
        const to = this.want(i, p, level, clock);
        let size = this.size[i], speed = this.speed[i];
        for (let k = 0; k < steps; k++) {
          speed += ((to - size) * STIFF - speed * DAMP) * h;
          size += speed * h;
        }
        if (size < .25) { size = .25; speed = Math.max(0, speed); }
        if (Math.abs(to - size) > .002 || Math.abs(speed) > .02) moving = true;
        this.size[i] = size;
        this.speed[i] = speed;
        const v = 'scaleY(' + size.toFixed(3) + ')';
        if (this.bars[i].style.transform !== v) this.bars[i].style.transform = this.fillBars[i].style.transform = v;
      }
      return moving;
    }

    paint() {
      const len = this.length();
      const t = this.time();
      const p = clamp(t / len, 0, 1);
      this.fill.style.clipPath = 'inset(0 ' + ((1 - p) * 100).toFixed(3) + '% 0 0)';
      this.head.style.transform = 'translateX(' + (p * this.wave.clientWidth).toFixed(2) + 'px)';
      this.wave.setAttribute('aria-valuemax', String(Math.round(len)));
      this.wave.setAttribute('aria-valuenow', String(Math.round(t)));
      this.wave.setAttribute('aria-valuetext', stamp(t) + ' of ' + stamp(len));
      const readout = stamp(t) + ' / ' + stamp(len);
      if (this.duration.textContent !== readout) this.duration.textContent = readout;

      // Current line: live caption + transcript highlight.
      let idx = -1;
      for (let i = 0; i < this.lines.length; i++) if (this.lines[i].t <= t + .001) idx = i;
      if (idx !== this.current) {
        this.current = idx;
        this.lineEls.forEach((el, i) => {
          if (i === idx) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
          el.classList.toggle('is-past', i < idx);
        });
        const text = idx >= 0 ? this.lines[idx].text : '';
        this.caption.classList.remove('is-new');
        void this.caption.offsetWidth;
        this.caption.textContent = text;
        this.caption.classList.add('is-new');
      }
      this.player.dataset.started = String(t > 0 || this.on);
    }

    destroy() {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.cleanups.forEach(cleanup => cleanup());
      this.cleanups = [];
      this.audio.pause();
    }
  }
  window.ClipzyFounderInterview = ClipzyFounderInterview;
})();
