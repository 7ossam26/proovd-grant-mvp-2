import React from 'react';
import './scribble-invitation.css';

// Adapted directly from the user-supplied once-a-scribble.html.
// The original WebGL morph, spring timings and scatter layout are preserved.


  /* ---------------------------------------------------------------------------
   * Content, in play order. Each picture is a cut-out cropped to its object
   * with a 5% clear margin. aspect = object width / height; pad = texture size
   * / object size; on = the words that finish the headline for that picture.
   * ------------------------------------------------------------------------- */
  const SEQUENCE = [
  {
    "name": "napkin",
    "on": "a napkin",
    "alt": "Paper napkin with a few handwritten lines",
    "aspect": 0.99,
    "pad": [
      1.101,
      1.1
    ],
    "src": "/assets/scribble-invite/napkin.webp"
  },
  {
    "name": "notebook",
    "on": "your childhood notebook",
    "alt": "Child's notebook page with crayon dinosaurs",
    "aspect": 0.822,
    "pad": [
      1.0998,
      1.1
    ],
    "src": "/assets/scribble-invite/notebook.webp"
  },
  {
    "name": "email",
    "on": "an email",
    "alt": "Blank New Message email window",
    "aspect": 1.003,
    "pad": [
      1.1,
      1.1003
    ],
    "src": "/assets/scribble-invite/email.webp"
  },
  {
    "name": "whiteboard",
    "on": "a whiteboard",
    "alt": "Whiteboard covered in brainstorm notes and sketches",
    "aspect": 1.4104,
    "pad": [
      1.1,
      1.0987
    ],
    "src": "/assets/scribble-invite/whiteboard.webp"
  },
  {
    "name": "phone",
    "on": "your notes app",
    "alt": "Phone showing a Summer checklist in a notes app",
    "aspect": 0.524,
    "pad": [
      1.0992,
      1.1
    ],
    "src": "/assets/scribble-invite/phone.webp"
  },
  {
    "name": "sticky",
    "on": "a sticky note",
    "alt": "Blank yellow sticky note held up with tape",
    "aspect": 0.97,
    "pad": [
      1.099,
      1.1
    ],
    "src": "/assets/scribble-invite/sticky.webp"
  }
];
  const PIC = {};
  SEQUENCE.forEach((s, i) => { PIC[s.name] = i; });

  /* ---------------------------------------------------------------------------
   * Intro motion. Every frame is a pure function of time, so the intro lasts
   * exactly SCHEDULE.total seconds at any frame rate. The six pictures play
   * `passes` times. The napkin holds `holds.first` and the notebook
   * `holds.second`; from the third picture on, each hold starts at `holds.ramp`
   * and eases down toward `holds.floor` by `holds.ratio`, so the speed-up
   * builds gradually. Springs are { w: stiffness in rad/s, z: damping ratio }.
   * ------------------------------------------------------------------------- */
  const MOTION = {
    passes: 2,
    startAt: 0.45,                                 // first picture appears as the headline lands
    // The napkin and the notebook linger; from the third picture on, holds start at
    // `ramp` and shrink by `ratio` toward `floor`. (Was 1.0 / 1.1, then 0.68 → 0.06.)
    holds: { first: 1.05, second: 1.05, ramp: 0.52, floor: 0.045, ratio: 0.56 },
    land: 0.45,                                    // after the final swap, time to settle
    maxMorph: 0.26,                                // longest cross-fade
    morphShare: 0.6,                               // a cross-fade never takes more than this share of its hold
    finalMorph: 0.2,
    phraseAt: 0.45,                                // the last line swaps this far into the cross-fade
    enterFrom: 0.72,
    enterFade: 0.16,
    enterBlur: 3.0,
    enterSharpen: 0.25,
    blur: 3.0,                                     // soft focus at the middle of a full-length swap
    tiltDeg: [-2.5, 2, -1.5, 1.5, -2, 3],          // resting tilt per picture
    entryTiltDeg: -8,
    width:  { w: 19, z: 0.45 },                    // shape springs overshoot about 20% into the next picture
    height: { w: 21, z: 0.48 },
    spin:   { w: 14, z: 0.42 },
    pop:    { w: 16, z: 0.4, amount: 0.12 },       // squish and rebound on each swap
    squash: { w: 22, z: 0.5, amount: 0.09, lead: 0.07 },   // anticipation, against the coming stretch
    kick:   { w: 13, z: 0.45, deg: 5 },            // a small flick, alternating sides
    hop:    { w: 15, z: 0.45, amount: 0.035 },     // upward bounce, share of the stage height
    settle: 0.2
  };

  /* ---------------------------------------------------------------------------
   * Hand-off. After the intro lands, the last picture flies to its spot on the
   * invite page and the others fly out from the middle, one after another.
   * Spots are fractions of the viewport, laid out like the invite page.
   * ------------------------------------------------------------------------- */
  const HANDOFF = {
    pause: 0.15,                                   // seconds on the landed picture before the scatter
    stagger: 0.02,                                 // gap between pictures leaving the middle
    firstDelay: 0.06,
    startScale: 0.3,
    spinDeg: 18,
    fadeIn: 0.08,
    duration: 0.65,                                // each flight; the last one snaps exactly into place after this
    move: { w: 15, z: 0.72 },
    grow: { w: 16, z: 0.62 },
    turn: { w: 13, z: 0.6 }
  };
  // Desktop spots (phones use PHONE_SLOTS): x, y as viewport fractions; scale against the shared size and
  // tilt in degrees, so the pictures read as a loose, uneven scatter rather than a tidy ring.
  const SLOTS = [
    { x: 0.115, y: 0.15, pic: 'napkin', scale: 1.2, tilt: -7 },
    { x: 0.272, y: 0.095, pic: 'email', scale: 0.74, tilt: 5 },
    { x: 0.735, y: 0.13, pic: 'notebook', scale: 1.06, tilt: 4 },
    { x: 0.905, y: 0.3, pic: 'sticky', scale: 0.84, tilt: 9, handoff: true },   // the intro's last picture lands here
    { x: 0.07, y: 0.44, pic: 'whiteboard', scale: 0.92, tilt: -4 },
    { x: 0.905, y: 0.585, pic: 'phone', scale: 1.14, tilt: -6 },
    { x: 0.12, y: 0.69, pic: 'sticky', scale: 0.68, tilt: 11 },
    { x: 0.235, y: 0.62, pic: 'napkin', scale: 0.6, tilt: -12 },
    { x: 0.795, y: 0.8, pic: 'email', scale: 0.8, tilt: 4 },
    { x: 0.085, y: 0.895, pic: 'notebook', scale: 1.18, tilt: -9 },
    { x: 0.295, y: 0.885, pic: 'napkin', turn: 180, scale: 0.82, tilt: 10 },
    { x: 0.655, y: 0.9, pic: 'phone', scale: 0.7, tilt: 7 },
    { x: 0.955, y: 0.865, pic: 'whiteboard', scale: 1.28, tilt: -5 }
  ];
  const DEAL_ORDER = [7, 5, 4, 8, 1, 11, 0, 2, 6, 12, 10, 9];   // slot indices, nearest first, alternating sides

  const LAYOUT = { fit: 0.86 };   // share of the stage a picture may fill, leaving room for bounce and tilt

  /* ---------------------------------------------------------------------------
   * Invite page beats, in seconds from the moment the pictures start to scatter.
   * One thing at a time, each overlapping the last a little so it flows: the
   * pictures fly out and settle; the sentence rises in word by word as they
   * land, like the intro's opening line; then Accept Invite pops in (the hit)
   * and its sheen follows; then the terms and HELP fade in.
   * ------------------------------------------------------------------------- */
  const INVITE = {
    titleAt: 0.4,       // the first word rises as most pictures touch down
    acceptAt: 1.08,     // the last word is just landing (about 1.1s): the button pops in
    termsAt: 1.48,      // after the button's overshoot
    helpAt: 1.63,
    doneAt: 1.78        // the button has settled; hover and press take over
  };
  // The sentence, word by word; group 1 is the part that drops to its own line on narrow screens.
  // The last word is the one that gets retyped (see WORD_CYCLE).
  const ACCEPT_TEXT = 'Accept Invite';

  /* ---------------------------------------------------------------------------
   * Once the page has settled, the last word is retyped through every scrap from
   * the intro: "ground" is deleted and "napkin" typed in its place, then
   * "whiteboard", then the rest, before it lands back on "ground". Like the
   * intro, it lingers on the first two and then speeds up. Seconds on the same
   * clock as INVITE; deleting and typing are per letter, scaled by each step's
   * pace (below 1 is quicker); hold is how long a word stays once typed.
   * ------------------------------------------------------------------------- */
  const WORD_CYCLE = {
    first: 'ground',
    startAt: 2.6,       // the first letter of "ground" goes, once the button and its sheen have played
    caretLead: 0.3,     // the caret appears this long before that
    deleteEach: 0.045,
    typeEach: 0.058,
    gap: 0.12,          // empty pause between deleting and typing
    caretFor: 1.3,      // the caret blinks this long after the last word, then fades
    steps: [
      { word: 'napkin', hold: 1.0, pace: 1 },
      { word: 'whiteboard', hold: 0.85, pace: 1 },
      { word: 'notebook', hold: 0.62, pace: 0.85 },
      { word: 'email draft', hold: 0.52, pace: 0.8 },
      { word: 'notes app', hold: 0.46, pace: 0.78 },
      { word: 'sticky note', hold: 0.42, pace: 0.78 },
      { word: 'ground', hold: 0, pace: 0.95 }
    ]
  };
  const WORDS = [WORD_CYCLE.first].concat(WORD_CYCLE.steps.map((s) => s.word));

  const WORD_STEPS = (() => {
    const C = WORD_CYCLE;
    const steps = [];
    let t = C.startAt;
    let from = C.first;
    C.steps.forEach((s, i) => {
      const del = C.deleteEach * s.pace;
      const type = C.typeEach * s.pace;
      const delEnd = t + from.length * del;
      const typeStart = delEnd + C.gap * s.pace;
      const typeEnd = typeStart + s.word.length * type;
      // box: which word's width the word box glides to; ms: over the whole delete and retype.
      steps.push({ from, to: s.word, box: i + 1, start: t, del, type, delEnd, typeStart, typeEnd, ms: Math.round((typeEnd - t) * 1000) });
      t = typeEnd + s.hold;
      from = s.word;
    });
    return steps;
  })();
  const WORD_DONE = WORD_STEPS[WORD_STEPS.length - 1].typeEnd + WORD_CYCLE.caretFor;

  function wordAt(t) {
    const C = WORD_CYCLE;
    if (t < C.startAt) return { text: C.first, caret: t >= C.startAt - C.caretLead ? 'solid' : 'off', box: 0, ms: 0 };
    let prev = { to: C.first, box: 0, ms: 0 };
    for (const s of WORD_STEPS) {
      if (t < s.start) return { text: s.from, caret: 'blink', box: prev.box, ms: prev.ms };
      if (t < s.delEnd) {
        const gone = Math.min(s.from.length, Math.floor((t - s.start) / s.del) + 1);
        return { text: s.from.slice(0, s.from.length - gone), caret: 'solid', box: s.box, ms: s.ms };
      }
      if (t < s.typeStart) return { text: '', caret: 'solid', box: s.box, ms: s.ms };
      if (t < s.typeEnd) {
        const typed = Math.min(s.to.length, Math.floor((t - s.typeStart) / s.type) + 1);
        return { text: s.to.slice(0, typed), caret: 'solid', box: s.box, ms: s.ms };
      }
      prev = s;
    }
    return { text: prev.to, caret: t < WORD_DONE ? 'blink' : 'gone', box: prev.box, ms: prev.ms };
  }

  function beatAt(t) {
    const I = INVITE;
    return {
      title: t < I.titleAt ? 'off' : t < I.titleAt + 0.8 ? 'in' : 'shown',
      accept: t < I.acceptAt ? 'off' : t < I.doneAt ? 'in' : 'idle',
      terms: t >= I.termsAt,
      help: t >= I.helpAt,
      done: t >= I.doneAt,
      word: wordAt(t),
      settled: t >= WORD_DONE + 0.3
    };
  }
  const BEAT_START = beatAt(-1);
  const BEAT_END = {
    title: 'shown', accept: 'idle', terms: true, help: true, done: true, settled: true,
    word: { text: WORDS[WORDS.length - 1], caret: 'off', box: WORDS.length - 1, ms: 0 }
  };

  // Play order as picture indices, repeated once per pass.
  const PLAY = Array.from({ length: SEQUENCE.length * MOTION.passes }, (_, i) => i % SEQUENCE.length);

  // Start, hold, cross-fade length, soft focus and pop for every swap.
  const SCHEDULE = (function () {
    const M = MOTION;
    const H = M.holds;
    const n = PLAY.length;
    const starts = [M.startAt];
    const holds = [];
    for (let k = 0; k < n - 1; k++) {
      holds.push(k === 0 ? H.first : k === 1 ? H.second : H.floor + (H.ramp - H.floor) * Math.pow(H.ratio, k - 2));
      starts.push(starts[k] + holds[k]);
    }
    holds.push(1);   // the last picture stays; used only to pace its line
    const within = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    const morph = starts.map((_, k) => (k === 0 ? 0 : k === n - 1 ? M.finalMorph : Math.min(M.maxMorph, M.morphShare * holds[k])));
    const blur = morph.map((d) => M.blur * within(d / M.maxMorph, 0.35, 1));
    // How hard each swap bounces: full on slow swaps and the landing, gentler as the swaps speed up.
    const energy = starts.map((_, k) => (k === 0 ? 0 : k === n - 1 ? 1 : within(holds[k - 1] / 0.5, 0.25, 1)));
    return { n, starts, holds, morph, blur, energy, total: starts[n - 1] + M.land };
  })();

  /* --------------------------------- math ---------------------------------- */
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const smootherstep = (x) => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
  const rad = (deg) => (deg * Math.PI) / 180;
  const mix = (a, b, t) => a + (b - a) * t;

  // Unit step response of a damped spring: 0 → 1 with a little overshoot.
  function springStep(t, s) {
    if (t <= 0) return 0;
    const wd = s.w * Math.sqrt(1 - s.z * s.z);
    const e = Math.exp(-s.z * s.w * t);
    return 1 - e * (Math.cos(wd * t) + ((s.z * s.w) / wd) * Math.sin(wd * t));
  }
  // Impulse response, scaled so its first peak is 1: a kick that rings out.
  function springKick(t, s) {
    if (t <= 0) return 0;
    const wd = s.w * Math.sqrt(1 - s.z * s.z);
    if (s.peak === undefined) {
      const tp = Math.atan2(wd, s.z * s.w) / wd;
      s.peak = Math.exp(-s.z * s.w * tp) * Math.sin(wd * tp);
    }
    return (Math.exp(-s.z * s.w * t) * Math.sin(wd * t)) / s.peak;
  }

  const OVERDRAW = 1.28;   // the canvas is this much bigger than the stage (see .stage canvas)

  // Each picture fits the stage on its own terms, so a wide whiteboard and a tall phone both read well.
  function computeLayout(cssW, cssH) {
    const bw = (LAYOUT.fit * cssW) / OVERDRAW;
    const bh = (LAYOUT.fit * cssH) / OVERDRAW;
    const sizes = SEQUENCE.map((s) => (s.aspect > bw / bh ? { w: bw, h: bw / s.aspect } : { w: bh * s.aspect, h: bh }));
    // Squash against the coming change of shape: narrow and tall before going wide, and the reverse.
    const squashDir = PLAY.map((pi, k) => {
      if (k === 0) return 0;
      const d = Math.log(SEQUENCE[pi].aspect / SEQUENCE[PLAY[k - 1]].aspect);
      return (d > 0 ? -1 : 1) * Math.max(0.35, Math.min(1, Math.abs(d) / 0.5));
    });
    return { cssW, cssH, stageH: cssH / OVERDRAW, sizes, squashDir };
  }

  // Shape, pose and cross-fade for time t (seconds).
  function frameAt(t, L) {
    const M = MOTION;
    const S = SCHEDULE;
    const T = S.starts;
    const n = S.n;
    const fade = 1 - smoothstep(S.total - M.settle, S.total, t);
    const settled = (x) => 1 - (1 - x) * fade;

    let w = 0, h = 0, angle = rad(M.entryTiltDeg), pop = 0, squash = 0, lift = 0;
    for (let k = 0; k < n; k++) {
      const tk = t - T[k];
      if (tk <= -M.squash.lead) break;
      const e = S.energy[k];
      if (k > 0) squash += e * L.squashDir[k] * M.squash.amount * springKick(tk + M.squash.lead, M.squash) * fade;
      if (tk <= 0) continue;   // only the anticipation runs before a swap starts
      const size = L.sizes[PLAY[k]];
      if (k === 0) {
        w = size.w * mix(M.enterFrom, 1, settled(springStep(tk, M.width)));
        h = size.h * mix(M.enterFrom, 1, settled(springStep(tk, M.height)));
      } else {
        const prev = L.sizes[PLAY[k - 1]];
        w += (size.w - prev.w) * settled(springStep(tk, M.width));
        h += (size.h - prev.h) * settled(springStep(tk, M.height));
        pop += e * M.pop.amount * springKick(tk, M.pop) * fade;
        angle += e * (k % 2 ? 1 : -1) * rad(M.kick.deg) * springKick(tk, M.kick) * fade;
        lift += e * M.hop.amount * L.stageH * springKick(tk, M.hop) * fade;
      }
      const prevTilt = k ? M.tiltDeg[PLAY[k - 1]] : M.entryTiltDeg;
      angle += rad(M.tiltDeg[PLAY[k]] - prevTilt) * settled(springStep(tk, M.spin));
    }
    w *= (1 - pop) * (1 + squash);
    h *= (1 - pop) * (1 - squash);

    let a = 0, b = 0, m = 0, active = 0;
    for (let k = 1; k < n; k++) {
      const x = (t - T[k]) / S.morph[k];
      if (x >= 1) { a = b = k; continue; }
      if (x > 0) { a = k - 1; b = k; m = smootherstep(x); active = k; }
      break;
    }

    const alpha = smoothstep(T[0], T[0] + M.enterFade, t);
    let blur = M.enterBlur * (1 - smoothstep(T[0], T[0] + M.enterSharpen, t));
    if (active) blur = Math.max(blur, S.blur[active] * Math.sin(Math.PI * m));

    let phrase = -1;
    for (let k = 0; k < n; k++) {
      if (t >= T[k] + (k ? S.morph[k] * M.phraseAt : 0.05)) phrase = k;
    }

    const ia = PLAY[a];
    const ib = PLAY[b];
    const padX = mix(SEQUENCE[ia].pad[0], SEQUENCE[ib].pad[0], m);
    const padY = mix(SEQUENCE[ia].pad[1], SEQUENCE[ib].pad[1], m);
    return {
      t, ia, ib, m, alpha, blur, phrase, angle,
      cx: L.cssW / 2,
      cy: L.cssH / 2 - lift,
      hw: 0.5 * w * padX,
      hh: 0.5 * h * padY
    };
  }

  /* -------------------------------- shaders -------------------------------- */
  const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uDpr;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uAngle;
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;
uniform float uBlur;
uniform float uAlpha;

vec2 rot(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

// 1 inside the texture's rectangle, 0 outside, so clamped edge texels never smear.
float inside(vec2 uv) {
  vec2 s = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return s.x * s.y;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 q = rot(p - uCenter, -uAngle);
  if (abs(q.x) > uHalf.x + 2.0 || abs(q.y) > uHalf.y + 2.0) { gl_FragColor = vec4(0.0); return; }

  // Both pictures are stretched onto the current shape, so the outline morphs while
  // the contents cross-fade. A mip bias softens focus mid-swap; -0.25 keeps text crisp at rest.
  vec2 uv = q / (2.0 * uHalf) + 0.5;
  float bias = uBlur - 0.25;
  float k = inside(uv);
  vec4 a = texture2D(uTexA, uv, bias) * k;
  vec4 b = texture2D(uTexB, uv, bias) * k;
  gl_FragColor = mix(a, b, uMix) * uAlpha;            // premultiplied, composited over the page
}
`;

  /* -------------------------------- WebGL ---------------------------------- */
  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function program(gl) {
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  const isPow2 = (n) => (n & (n - 1)) === 0;
  const ceilPow2 = (n) => Math.pow(2, Math.ceil(Math.log2(n)));

  function uploadTexture(gl, img, webgl2) {
    let src = img;
    if (!webgl2 && (!isPow2(img.naturalWidth) || !isPow2(img.naturalHeight))) {
      // WebGL 1 only builds mipmaps for power-of-two sizes. The texture is
      // stretched onto the shape anyway, so resampling it here costs nothing.
      const c = document.createElement('canvas');
      c.width = Math.min(2048, ceilPow2(img.naturalWidth));
      c.height = Math.min(2048, ceilPow2(img.naturalHeight));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      src = c;
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  const UNIFORMS = ['uRes', 'uDpr', 'uCenter', 'uHalf', 'uAngle', 'uTexA', 'uTexB', 'uMix', 'uBlur', 'uAlpha'];

  function createMorph(canvas, imgs, hooks) {
    const attrs = { alpha: true, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    let gl = canvas.getContext('webgl2', attrs);
    const webgl2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', attrs);
    if (!gl) return null;

    const prog = program(gl);
    if (!prog) return null;
    gl.useProgram(prog);
    const u = {};
    UNIFORMS.forEach((name) => { u[name] = gl.getUniformLocation(prog, name); });
    gl.uniform1i(u.uTexA, 0);
    gl.uniform1i(u.uTexB, 1);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    const textures = imgs.map((img) => uploadTexture(gl, img, webgl2));

    let layout = null;
    let dpr = 1;
    let raf = 0;
    let lastT = SCHEDULE.total;
    let lastPhrase = null;
    let lost = false;

    function resize() {
      const cssW = Math.max(1, canvas.clientWidth);
      const cssH = Math.max(1, canvas.clientHeight);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(cssW * ratio);
      const h = Math.round(cssH * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      dpr = w / cssW;
      layout = computeLayout(cssW, cssH);
    }

    function render(t) {
      if (lost) return;
      lastT = t;
      const f = frameAt(t, layout);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.uRes, canvas.width, canvas.height);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform2f(u.uCenter, f.cx, f.cy);
      gl.uniform2f(u.uHalf, Math.max(0.5, f.hw), Math.max(0.5, f.hh));
      gl.uniform1f(u.uAngle, f.angle);
      gl.uniform1f(u.uMix, f.m);
      gl.uniform1f(u.uBlur, f.blur);
      gl.uniform1f(u.uAlpha, f.alpha);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[f.ia]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textures[f.ib]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (f.phrase !== lastPhrase) {
        lastPhrase = f.phrase;
        if (hooks.onPhrase) hooks.onPhrase(f.phrase, f.phrase >= 0 ? SCHEDULE.holds[f.phrase] : 1);
      }
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function play() {
      stop();
      render(0);
      let t0 = -1;
      const tick = (now) => {
        if (t0 < 0) t0 = now;
        const t = (now - t0) / 1000;
        if (t >= SCHEDULE.total) {
          render(SCHEDULE.total);
          raf = 0;
          if (hooks.onDone) hooks.onDone();
          return;
        }
        render(t);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    function seek(t) {
      stop();
      render(Math.min(SCHEDULE.total, Math.max(0, t)));
    }

    // Where the landed picture sits on the page, so a page element can take its place exactly.
    function finalRect() {
      const f = frameAt(SCHEDULE.total, layout);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + f.cx, y: r.top + f.cy, w: 2 * f.hw, h: 2 * f.hh, angle: (f.angle * 180) / Math.PI };
    }
    function center() {
      const r = canvas.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    const onResize = () => {
      resize();
      render(lastT);   // resizing clears the canvas, so repaint in the same task
    };
    const onLost = (e) => {
      e.preventDefault();
      stop();
      lost = true;
      if (hooks.onLost) hooks.onLost();
    };
    window.addEventListener('resize', onResize);
    canvas.addEventListener('webglcontextlost', onLost);

    resize();
    render(SCHEDULE.starts[2] + 0.05);   // warm up the shader mid-swap before the real first frame
    render(0);

    return {
      play,
      seek,
      finalRect,
      center,
      webgl2,
      duration: SCHEDULE.total,
      destroy() {
        stop();
        window.removeEventListener('resize', onResize);
        canvas.removeEventListener('webglcontextlost', onLost);
        textures.forEach((tex) => gl.deleteTexture(tex));
      }
    };
  }

  /* ------------------------------ scatter ---------------------------------- */
  /* Phones (narrower than 640px) get their own layout: each picture once, three in a band above the
     invitation and three below, loosely scattered: big, medium and small, at different heights and
     angles, so no two sit alike. The bands are measured from the page, so a picture never covers the
     text or the buttons. u runs across the screen and v down the band, both 0..1; scale is relative to
     the shared base size; tilt is in degrees. Pictures that share a band never share a column. Bands reach
     the screen's edges (a picture under HELP, top right, stops short of it) and keep a wide gap around the
     centred text; on short screens all pictures shrink together so the page never feels crowded. */
  const PHONE = { edge: 12, gap: 30, size: 0.22, maxSize: 110, maxWidth: 0.31, minBand: 48, fullRoom: 250, minShrink: 0.7 };
  const PHONE_SLOTS = {
    2: { band: 'top', u: 0, v: 0, scale: 1.2, tilt: -8 },             // notebook, big, tucked into the top-left corner
    3: { band: 'top', u: 0.55, v: 0.14, scale: 0.75, tilt: 10 },      // sticky note, small: the intro's last picture lands here
    0: { band: 'top', u: 0.86, v: 0, scale: 0.92, tilt: 6 },          // napkin, just under HELP
    8: { band: 'bottom', u: 0.1, v: 0.86, scale: 0.72, tilt: -10 },   // email, small
    4: { band: 'bottom', u: 0.45, v: 1, scale: 1.15, tilt: 4 },       // whiteboard, big, on the bottom edge
    11: { band: 'bottom', u: 0.86, v: 0.76, scale: 0.9, tilt: -7 }    // phone
  };

  // Each band runs to the screen's edge; a picture in the same column as HELP (top right) stops short of it.
  function phoneBands(vw, vh) {
    const rect = (sel) => {
      const el = document.querySelector('.scribble-invite ' + sel);
      const r = el && el.getBoundingClientRect();
      return r && r.height > 0 ? r : null;
    };
    const title = rect('.invite-title');
    const terms = rect('.terms');
    return {
      top: { y0: PHONE.edge, y1: (title ? title.top : vh * 0.33) - PHONE.gap },
      bottom: { y0: (terms ? terms.bottom : vh * 0.67) + PHONE.gap, y1: vh - PHONE.edge },
      buttons: ['.help'].map(rect).filter(Boolean)
    };
  }

  function phoneLayout(vw, vh) {
    const bands = phoneBands(vw, vh);
    const tightest = Math.min(bands.top.y1 - bands.top.y0, bands.bottom.y1 - bands.bottom.y0);
    const shrink = Math.min(1, Math.max(PHONE.minShrink, tightest / PHONE.fullRoom));
    const base = Math.min(PHONE.size * vw, PHONE.maxSize) * shrink;
    return SLOTS.map((s, i) => {
      const p = SEQUENCE[PIC[s.pic]];
      const w0 = base * Math.sqrt(p.aspect) * p.pad[0];
      const h0 = base / Math.sqrt(p.aspect) * p.pad[1];
      const spot = PHONE_SLOTS[i];
      if (!spot) return { x: vw / 2, y: vh / 2, w: w0, h: h0, turn: 0, hidden: true };
      const band = bands[spot.band];
      const place = (y0, y1) => {
        const room = y1 - y0;
        const fit = Math.max(0, Math.min(1, (room - 4) / (h0 * spot.scale), (PHONE.maxWidth * vw) / (w0 * spot.scale)));
        const w = w0 * spot.scale * fit;
        const h = h0 * spot.scale * fit;
        const x = Math.min(Math.max(spot.u * vw, PHONE.edge + w / 2), vw - PHONE.edge - w / 2);
        return { room, w, h, x, y: y0 + h / 2 + spot.v * Math.max(0, room - h) };
      };
      let g = place(band.y0, band.y1);
      const inColumn = (b) => g.x - g.w / 2 < b.right + 6 && g.x + g.w / 2 > b.left - 6;
      if (spot.band === 'bottom') {
        const below = bands.buttons.filter((b) => b.top >= band.y0 && inColumn(b));
        if (below.length) g = place(band.y0, Math.min(band.y1, ...below.map((b) => b.top - PHONE.edge)));
      } else {
        const above = bands.buttons.filter((b) => b.bottom <= band.y1 && inColumn(b));
        if (above.length) g = place(Math.max(band.y0, ...above.map((b) => b.bottom + PHONE.edge)), band.y1);
      }
      return { x: g.x, y: g.y, w: g.w, h: g.h, turn: spot.tilt, hidden: g.room < PHONE.minBand };
    });
  }

  /* Desktop and tablet: the composition is laid out from the viewport fractions in SLOTS, every picture
     at the same visual weight (a touch smaller than before). Then any picture that comes within a breathing
     margin of the text (the sentence, Accept Invite and the terms) is nudged straight out of it, the shortest
     way that keeps it mostly on screen without landing on another picture; if no such way exists it is left
     out. Any picture under HELP drops below it. */
  const ROOM = { size: 0.084, sizeH: 0.15, maxSize: 176, margin: 0.065, minMargin: 56, maxMargin: 110, bleed: 0.3, apart: 8, reach: 0.3 };

  function textBlock() {
    const box = (sel) => { const el = document.querySelector('.scribble-invite ' + sel); const r = el && el.getBoundingClientRect(); return r && r.height > 0 ? r : null; };
    const title = box('.invite-title');
    const accept = box('.accept');
    const terms = box('.terms');
    if (!title || !accept || !terms) return null;
    let grow = 0;
    const probes = document.querySelectorAll('.scribble-invite .invite-title .t-measure');
    const word = document.querySelector('.scribble-invite .invite-title .t-word');
    if (probes.length > 1 && word) {
      const widest = Math.max(...[...probes].slice(0, -1).map((p) => p.getBoundingClientRect().width));
      grow = Math.max(0, (widest - word.getBoundingClientRect().width) / 2);
    }
    return { l: Math.min(title.left - grow, accept.left, terms.left), t: title.top, r: Math.max(title.right + grow, accept.right, terms.right), b: terms.bottom };
  }

  // Spot sizes keep every picture at the same visual weight, like the invite page's background.
  function slotLayout(vw, vh) {
    if (vw < 640) return phoneLayout(vw, vh);
    const R = ROOM;
    const base = Math.max(54, Math.min(R.size * vw, R.sizeH * vh, R.maxSize));
    const block = textBlock();
    const helpEl = document.querySelector('.scribble-invite .help');
    const help = helpEl ? helpEl.getBoundingClientRect() : null;
    const m = Math.max(R.minMargin, Math.min(R.margin * vw, R.maxMargin));
    const spots = SLOTS.map((s) => {
      const p = SEQUENCE[PIC[s.pic]];
      const k = s.scale || 1;
      return { x: s.x * vw, y: s.y * vh, w: k * base * Math.sqrt(p.aspect) * p.pad[0], h: k * base / Math.sqrt(p.aspect) * p.pad[1], turn: (s.turn || 0) + (s.tilt || 0), hidden: false };
    });
    // Footprint of a tilted picture (its bounding box once rotated), for spacing checks.
    const span = (g) => {
      const a = Math.abs(((g.turn % 180) + 180) % 180) * Math.PI / 180;
      const c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
      return { w: g.w * c + g.h * sn, h: g.w * sn + g.h * c };
    };
    const clash = (g, i) => spots.some((o, j) => {
      if (j === i || o.hidden) return false;
      const A = span(g), B = span(o);
      return Math.abs(g.x - o.x) < (A.w + B.w) / 2 + R.apart && Math.abs(g.y - o.y) < (A.h + B.h) / 2 + R.apart;
    });
    const reach = R.reach * Math.min(vw, vh);   // a nudge never sends a picture across the page
    spots.forEach((g, i) => {
      if (block) {
        const z = { l: block.l - m - g.w / 2, r: block.r + m + g.w / 2, t: block.t - m - g.h / 2, b: block.b + m + g.h / 2 };
        if (g.x > z.l && g.x < z.r && g.y > z.t && g.y < z.b) {
          const onScreen = (cx, cy) => cx > g.w * (0.5 - R.bleed) && cx < vw - g.w * (0.5 - R.bleed) && cy > g.h * (0.5 - R.bleed) && cy < vh - g.h * (0.5 - R.bleed);
          const moves = [[z.l, g.y], [z.r, g.y], [g.x, z.t], [g.x, z.b]]
            .map(([x, y]) => ({ x, y, d: Math.abs(x - g.x) + Math.abs(y - g.y) }))
            .sort((a, b) => a.d - b.d);
          const ok = moves.find((mv) => mv.d <= reach && onScreen(mv.x, mv.y) && !clash({ ...g, x: mv.x, y: mv.y }, i));
          if (ok) { g.x = ok.x; g.y = ok.y; } else if (!SLOTS[i].handoff) g.hidden = true;
        }
      }
      if (help && help.height > 0) {
        const gap = 10;
        if (g.x - g.w / 2 < help.right + gap && g.x + g.w / 2 > help.left - gap && g.y - g.h / 2 < help.bottom + gap && g.y + g.h / 2 > help.top - gap) {
          g.y = help.bottom + gap + g.h / 2;
        }
      }
    });
    return spots;
  }

  function createScatter(nodes) {
    let raf = 0;
    let pending = null;
    const place = (el, g, x, y, r, s, o) => {
      el.style.width = g.w + 'px';
      el.style.height = g.h + 'px';
      el.style.transform = 'translate3d(' + (x - g.w / 2).toFixed(2) + 'px,' + (y - g.h / 2).toFixed(2) + 'px,0) rotate(' +
        r.toFixed(2) + 'deg) scale(' + s.toFixed(4) + ')';
      el.style.opacity = String(o);
    };
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function hide() {
      stop();
      pending = null;
      nodes.forEach((el) => { if (el) el.style.opacity = '0'; });
    }
    function settle() {
      stop();
      const geo = slotLayout(window.innerWidth, window.innerHeight);
      nodes.forEach((el, i) => { const g = geo[i]; place(el, g, g.x, g.y, g.turn, 1, g.hidden ? 0 : 1); });
      const done = pending;
      pending = null;
      if (done) done();
    }
    // handoff: the landed picture's rect; origin: where the others fly out from.
    function fly(handoff, origin, onDone) {
      stop();
      pending = onDone || null;
      const H = HANDOFF;
      const geo = slotLayout(window.innerWidth, window.innerHeight);
      const plans = geo.map((g, i) => {
        if (SLOTS[i].handoff) return { delay: 0, x0: handoff.x, y0: handoff.y, r0: handoff.angle, s0: handoff.w / g.w, o0: 1 };
        const rank = Math.max(0, DEAL_ORDER.indexOf(i));
        return { delay: H.firstDelay + rank * H.stagger, x0: origin.x, y0: origin.y,
          r0: g.turn + (rank % 2 ? 1 : -1) * H.spinDeg, s0: H.startScale, o0: 0 };
      });
      const end = Math.max(...plans.map((p) => p.delay)) + H.duration;
      const draw = (t) => {
        nodes.forEach((el, i) => {
          const g = geo[i];
          const p = plans[i];
          if (g.hidden && !SLOTS[i].handoff) { el.style.opacity = '0'; return; }
          const tau = t - p.delay;
          if (tau <= 0) { place(el, g, p.x0, p.y0, p.r0, p.s0, p.o0); return; }
          const mv = springStep(tau, H.move);
          const gr = springStep(tau, H.grow);
          const tn = springStep(tau, H.turn);
          const o = mix(p.o0, 1, smoothstep(0, H.fadeIn, tau));
          place(el, g, mix(p.x0, g.x, mv), mix(p.y0, g.y, mv), mix(p.r0, g.turn, tn), mix(p.s0, 1, gr), o);
        });
      };
      draw(0);   // first frame now, so the page picture replaces the canvas without a gap
      const t0 = performance.now();
      const frame = (now) => {
        const t = (now - t0) / 1000;
        if (t >= end) {
          settle();
          return;
        }
        draw(t);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    return { fly, settle, hide, stop, flying: () => raf !== 0 };
  }

  /* -------------------------------- React ---------------------------------- */
  const { useEffect, useLayoutEffect, useRef, useState, useCallback } = React;
  const h = React.createElement;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const ready = img.decode ? img.decode().catch(() => {}) : Promise.resolve();
        ready.then(() => resolve(img));
      };
      img.onerror = () => reject(new Error('Image failed to load'));
      img.src = src;
    });
  }

  function fontsReady(ms) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const wanted = Promise.all([
      document.fonts.load('500 44px "Scribble Satoshi"'),
      document.fonts.load('800 56px "Scribble Satoshi"'),
      document.fonts.load('900 100px "Scribble Satoshi"')
    ]).catch(() => {});
    return Promise.race([wanted, new Promise((resolve) => setTimeout(resolve, ms))]);
  }

  function whenVisible(fn) {
    if (document.visibilityState !== 'hidden') { fn(); return () => {}; }
    const onChange = () => {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', onChange);
      fn();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }

  const LEAD = ['Every', 'great', 'company', 'starts', 'as', 'an', 'idea', 'on…'];
  const LEAD_TEXT = LEAD.join(' ');

  // Runs the invite page beats: 'play' from the start of the scatter, 'still' shows the end state at once.
  function useInviteBeat(mode, runKey) {
    const [beat, setBeat] = useState(BEAT_START);
    useEffect(() => {
      if (mode === 'off') { setBeat(BEAT_START); return undefined; }
      if (mode === 'still') { setBeat(BEAT_END); return undefined; }
      let raf = 0;
      let last = '';
      const t0 = performance.now();
      const tick = (now) => {
        const b = beatAt((now - t0) / 1000);
        const key = [b.title, b.accept, b.terms, b.help, b.done, b.word.text, b.word.caret, b.word.box].join('|');
        if (key !== last) { last = key; setBeat(b); }
        if (!b.settled) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }, [mode, runKey]);
    return beat;
  }

  function Title({ state, word, recipientName, productName }) {
  const TITLE_WORDS = [
    { text: recipientName + ',', group: 0 },
    { text: 'let\u2019s', group: 0 },
    { text: 'get', group: 0 },
    { text: productName, group: 0, brand: true },
    { text: 'off', group: 1 },
    { text: 'the', group: 1 }
  ];
  const TITLE_LEAD = TITLE_WORDS.map((w) => w.text).join(' ') + ' ';   // everything before the retyped word

    const ref = useRef(null);
    // Measured widths of each "word." and whether the sentence, with its widest word, needs two lines.
    const [fit, setFit] = useState(null);
    useLayoutEffect(() => {
      const el = ref.current;
      if (!el) return undefined;
      const measure = () => {
        const probes = el.querySelectorAll('.t-measure');
        if (probes.length !== WORDS.length + 1) return;
        const widths = WORDS.map((_, i) => probes[i].getBoundingClientRect().width);
        const lead = probes[WORDS.length].getBoundingClientRect().width;
        const host = el.parentElement;
        const cs = getComputedStyle(host);
        const room = Math.min(22 * (parseFloat(getComputedStyle(el).fontSize) || 16),
          host.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
        const split = lead + Math.max(...widths) > room - 1;
        setFit((prev) => (prev && prev.split === split && prev.widths.every((w, i) => Math.abs(w - widths[i]) < 0.25)
          ? prev : { widths, split }));
      };
      measure();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }, []);
    const box = fit ? {
      width: fit.widths[word.box].toFixed(2) + 'px',
      transition: word.ms ? 'width ' + word.ms + 'ms cubic-bezier(0.45, 0, 0.3, 1)' : 'none'
    } : undefined;
    const groups = [[], []];
    const push = (g, node) => { if (groups[g].length) groups[g].push(' '); groups[g].push(node); };
    TITLE_WORDS.forEach((w, i) => push(w.group, h('span', { key: i, className: 'tw' + (w.brand ? ' brand' : ''), style: { '--i': i } }, w.text)));
    push(1, h('span', { key: 'last', className: 'tw last', style: { '--i': TITLE_WORDS.length } },
      h('span', { className: 't-word', style: box }, word.text, h('span', { className: 't-caret is-' + word.caret }), '.')));
    return h('h1', { ref, className: 'invite-title is-' + state + (fit && fit.split ? ' is-split' : '') },
      h('span', { className: 'sr-only' }, TITLE_LEAD + WORDS[WORDS.length - 1] + '.'),
      h('span', { className: 't-group', 'aria-hidden': 'true' }, groups[0]),
      ' ',
      h('span', { className: 't-group', 'aria-hidden': 'true' }, groups[1]),
      WORDS.map((w, i) => h('span', { key: 'm' + i, className: 't-measure', 'aria-hidden': 'true' }, w + '.')),
      h('span', { className: 't-measure', 'aria-hidden': 'true' }, TITLE_LEAD));
  }

  function AcceptButton({ mode, onAccept }) {
    const layer = (cls) => h('span', { className: 'acc-layer ' + cls, 'aria-hidden': 'true' }, ACCEPT_TEXT);
    return h('button', {
      type: 'button',
      className: 'accept is-' + mode,
      tabIndex: mode === 'off' ? -1 : 0,
      'aria-label': ACCEPT_TEXT,
      onClick: onAccept
    }, layer('acc-stroke'), layer('acc-fill'), layer('acc-shine'), layer('acc-hover'));
  }

  function Headline({ leaving }) {
    const words = [];
    LEAD.forEach((word, i) => {
      words.push(h('span', { key: i, className: 'w', style: { '--i': i } }, word));
      if (i < LEAD.length - 1) words.push(' ');
    });
    return h('h1', { className: 'headline' + (leaving ? ' is-leaving' : ''), 'aria-hidden': leaving ? 'true' : undefined },
      h('span', { className: 'lead' }, words),
      h('span', { className: 'sr-only' }, ' ' + SEQUENCE.map((s) => s.on).join(', ')));
  }

  // The end of the sentence, under the picture; it changes with each one.
  function Ending({ active, pace, leaving }) {
    return h('p', {
        className: 'slot' + (leaving ? ' is-leaving' : ''),
        'aria-hidden': 'true',
        style: { '--swap-fade': pace + 'ms', '--swap-move': 2 * pace + 'ms' }
      },
      PLAY.map((i, k) => h('span', {
        key: k,
        className: 'phrase' + (k === active ? ' is-on' : k < active ? ' is-past' : '')
      }, SEQUENCE[i].on)));
  }

  export function ScribbleInvitation({ recipientName, productName, onAccept, renderHelp }) {
    const rootRef = useRef(null);
    const canvasRef = useRef(null);
    const engineRef = useRef(null);
    const scatterRef = useRef(null);
    const bitsRef = useRef([]);
    const timerRef = useRef(0);
    // loading → intro → scatter → invite; "still" lands straight on the invite page (reduced motion or no WebGL)
    const [phase, setPhase] = useState('loading');
    const [run, setRun] = useState(0);
    const [phrase, setPhrase] = useState(-1);
    const [pace, setPace] = useState(160);
    const [canReplay, setCanReplay] = useState(false);
    const phaseRef = useRef(phase);
    phaseRef.current = phase;

    const startScatter = useCallback(() => {
      const engine = engineRef.current;
      const scatter = scatterRef.current;
      if (!engine || !scatter) return;
      const canvas = canvasRef.current;
      scatter.fly(engine.finalRect(), engine.center());
      if (canvas) canvas.style.visibility = 'hidden';   // the page picture is in place this same frame
      setPhase('scatter');
    }, []);

    useEffect(() => {
      let alive = true;
      let stillFrame = 0;
      let cancelWait = () => {};
      const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      scatterRef.current = createScatter(bitsRef.current);
      const goStill = () => {
        if (!alive) return;
        setPhase('still');
        cancelAnimationFrame(stillFrame);
        stillFrame = requestAnimationFrame(() => {
          if (alive) scatterRef.current?.settle();
        });
      };

      if (calm || typeof window.WebGLRenderingContext === 'undefined') goStill();
      else Promise.all([Promise.all(SEQUENCE.map((s) => loadImage(s.src))), fontsReady(1500)])
        .then(([imgs]) => {
          if (!alive) return;
          const engine = createMorph(canvasRef.current, imgs, {
            onPhrase: (k, hold) => {
              if (!alive) return;
              setPhrase(k);
              setPace(Math.round(Math.min(160, Math.max(40, hold * 400))));
            },
            onDone: () => {
              if (!alive) return;
              clearTimeout(timerRef.current);
              timerRef.current = setTimeout(startScatter, HANDOFF.pause * 1000);
            },
            onLost: goStill
          });
          if (!engine) { goStill(); return; }
          engineRef.current = engine;
          setCanReplay(true);
          if (calm) { goStill(); return; }
          cancelWait = whenVisible(() => {
            requestAnimationFrame(() => {
              if (!alive) return;
              setRun((r) => r + 1);
              setPhase('intro');
              engine.play();
            });
          });
        })
        .catch(goStill);

      const onResize = () => {
        const p = phaseRef.current;
        const scatter = scatterRef.current;
        if (!scatter) return;
        if (p === 'invite' || p === 'still' || (p === 'scatter' && !scatter.flying())) scatter.settle();
      };
      window.addEventListener('resize', onResize);

      return () => {
        alive = false;
        cancelAnimationFrame(stillFrame);
        cancelWait();
        clearTimeout(timerRef.current);
        window.removeEventListener('resize', onResize);
        if (scatterRef.current) scatterRef.current.stop();
        if (engineRef.current) engineRef.current.destroy();
        engineRef.current = null;
      };
    }, [startScatter]);

    const replay = useCallback(() => {
      const engine = engineRef.current;
      if (!engine) return;
      clearTimeout(timerRef.current);
      if (scatterRef.current) scatterRef.current.hide();
      if (canvasRef.current) canvasRef.current.style.visibility = '';
      setPhrase(-1);
      setRun((r) => r + 1);
      setPhase('intro');
      engine.play();
    }, []);

    // Once the invite page has settled, a tap or click anywhere on it (except its button and links) plays the intro again.
    useEffect(() => {
      if (!canReplay || !(phase === 'invite' || phase === 'still')) return undefined;
      const onTap = (e) => {
        if (e.target && e.target.closest && e.target.closest('button, a')) return;
        replay();
      };
      const root = rootRef.current;
      root?.addEventListener('click', onTap);
      return () => root?.removeEventListener('click', onTap);
    }, [canReplay, phase, replay]);

    const ready = phase !== 'loading';
    const inviteOn = phase === 'scatter' || phase === 'invite' || phase === 'still';
    const still = phase === 'still';
    const beat = useInviteBeat(phase === 'scatter' || phase === 'invite' ? 'play' : still ? 'still' : 'off', run);
    useEffect(() => { if (beat.done && phase === 'scatter') setPhase('invite'); }, [beat.done, phase]);

    return h('div', { className: 'scribble-invite', ref: rootRef },
      h('main', { className: 'intro' + (inviteOn ? ' is-done' : ''), 'aria-hidden': inviteOn ? 'true' : undefined },
        ready && !still
          ? h(Headline, { key: 'h' + run, leaving: inviteOn })
          : h('h1', { className: 'headline is-pending' }, h('span', { className: 'lead' }, LEAD_TEXT)),
        h('div', { className: 'stage' + (inviteOn ? ' is-gone' : '') },
          h('canvas', { ref: canvasRef, 'aria-hidden': 'true' })),
        ready && !still
          ? h(Ending, { key: 'e' + run, active: phrase, pace, leaving: inviteOn })
          : h('p', { className: 'slot is-pending', 'aria-hidden': 'true' })),
      h('div', { className: 'scatter', 'aria-hidden': 'true' },
        SLOTS.map((s, i) => h('img', {
          key: i,
          ref: (el) => { bitsRef.current[i] = el; },
          className: 'bit',
          src: SEQUENCE[PIC[s.pic]].src,
          alt: '',
          draggable: false,
          style: { zIndex: s.handoff ? 2 : 1 }
        }))),
      h('section', {
          className: 'invite' + (inviteOn ? ' is-on' : '') + (still ? ' is-static' : ''),
          'aria-hidden': inviteOn ? undefined : 'true',
          'aria-label': 'Invitation'
        },
        h(Title, { state: beat.title, word: beat.word, recipientName, productName }),
        h(AcceptButton, { mode: beat.accept, onAccept }),
        h('p', { className: 'terms' + (beat.terms ? ' is-on' : '') },
          'By continuing you’re agreeing to Proovd’s ',
          h('span', { className: 'm-br', 'aria-hidden': 'true' }),
          h('a', { href: '/terms', tabIndex: beat.terms ? 0 : -1 }, 'Terms of Service'),
          ' and ',
          h('a', { href: '/privacy', tabIndex: beat.terms ? 0 : -1 }, 'Privacy Policy.'))),
      renderHelp('help' + (beat.help ? ' is-on' : '') + (still ? ' is-static' : ''), beat.help ? 0 : -1));
  }
