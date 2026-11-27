/*
 * The timing of the affiliates' sentence on a computer (AffiliateSentence.tsx; approved from mockups, 2026-11-27,
 * after the owner's reference, "Letter Image Swap": "the circles show from the spaces and animate in a loop like this
 * but in the spaces instead of the letters and not on hover just a loop").
 *
 * On a loop, a space between two of the headline's words opens, the words sliding apart; an affiliate's face pops
 * into it, holds, and shrinks away, and the words come back together, carry on a little past and settle: a soft
 * wobble. A new space opens every so often, one affiliate after another. From three affiliates a space sometimes holds
 * two or three faces side by side ("starting three randomly make two or more appear with each other in the same
 * space"), popping in one after another and going one after another.
 *
 * Before the loop, an opening. Four and more: the headline arrives with its spaces already open and full of faces,
 * which pop out one by one ("A show me A with all"). One to three, where a face or two in the spaces looked "wonky
 * and anticlimactic": the headline's two lines part and the affiliates appear big between them, then go one by one as
 * the lines come back together.
 *
 * No face is ever on screen twice at once, no space opens twice at once, and never more than five faces show at once.
 * Everything here is a function of time alone, so the screen can be drawn at any moment from nothing.
 */

/** A space's turn: opening, holding its faces, and closing again, in seconds. */
export const OPEN = 0.5, HOLD = 1.45, SHUT = 0.9, TURN = OPEN + HOLD + SHUT;
/** At most this many faces side by side in a space, and on screen at once. */
export const MOST = 3, ON_SCREEN = 5;
/** Sizes as shares of the headline's size: a face, the gap between faces side by side, a word space, and the room a space opens to. */
export const FACE = 66 / 64, BESIDE = 6 / 64, SPACE = 17 / 64;
export const roomFor = (k: number) => k * FACE + (k - 1) * BESIDE + 20 / 64;
/** One to three, parted between the lines: each face's size, and when the lines part and when the faces start to go. */
export const SPLIT_FACE: readonly number[] = [0, 136 / 64, 124 / 64, 112 / 64], SPLIT_GAP = 16 / 64, SPLIT_FROM = 0.4, SPLIT_GO = 2.0;
/** The words rise from 0.15 s; the opening, then the loop. */
export const WORDS_FROM = 0.15, BURST_FROM = 0.25, BURST_GO = 1.75;

export interface SpaceState { open: number; faces: [number, number, number]; k: number; f: number }
export interface SplitState { room: number; faces: [number, number, number] }
export interface Turn { g: number; k: number; f: number }
export interface Model { count: number; spaces: number; every: number; turns: Turn[]; split: boolean; loopFrom: number; burst: number[] }

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const backOut = (p: number) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2; };
/** The words coming back together after a space closes: past their place a little, back, and still. */
const wobble = (z: number) => Math.exp(-5.2 * z) * Math.cos(9.5 * z);

/** A repeatable stream of numbers between 0 and 1, so a screen's loop is the same every time. */
export function rng(seed: number) {
  let v = seed >>> 0;
  return () => { v = (Math.imul(v, 1664525) + 1013904223) >>> 0; return v / 4294967296; };
}

/** 0 to n - 1 in a repeatable shuffled order. */
function shuffled(n: number, seed: number) {
  const R = rng(seed), out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/** How often a new space opens: one affiliate only once the last has closed; under seven, half a turn apart. */
export const everyOf = (count: number) => (count <= 1 ? TURN : count < 7 ? TURN / 2 : 1.25);

/**
 * The loop, turn by turn: which space opens (never one still open, nor the last few again), how many faces it holds
 * (from three affiliates, sometimes two or three, at random), and the first of them. Faces go round in order, never
 * two of the same on screen at once and never more than `ON_SCREEN`; `from` is the affiliate the loop starts with.
 */
export function plan(count: number, spaces: number, every: number, seed = 7, from = 0, length = 400): Turn[] {
  if (count < 1 || spaces < 1) return [];
  const R = rng(seed), roll = rng(seed * 31 + 5), busy = Math.ceil(TURN / every), out: Turn[] = [];
  let next = from % count;
  for (let e = 0; e < length; e++) {
    const recent = out.slice(-Math.min(busy, spaces - 1)).map(o => o.g);
    const free = Array.from({ length: spaces }, (_, i) => i).filter(i => !recent.includes(i));
    const g = free[Math.floor(R() * free.length)]!;
    const r = roll();
    const others = out.slice(Math.max(0, e - busy + 1)).reduce((p, o) => p + o.k, 0);
    const k = Math.max(1, Math.min(count < 3 ? 1 : r < 0.5 ? 1 : r < 0.82 ? 2 : 3, MOST, count - others, ON_SCREEN - others));
    out.push({ g, k, f: next });
    next = (next + k) % count;
  }
  return out;
}

/**
 * A space `q` seconds into its turn of `k` faces: how open, 0 (a word space) to 1, and how big each face. The faces
 * pop in one after another and go one after another, the last first; then the words come back with the wobble.
 */
export function turnAt(q: number, k: number, openT = OPEN, holdT = HOLD): Omit<SpaceState, 'k' | 'f'> {
  const faces: [number, number, number] = [0, 0, 0];
  if (q < 0 || q >= openT + holdT + SHUT) return { open: 0, faces };
  if (q < openT + holdT) {
    for (let j = 0; j < k; j++) faces[j] = backOut(clamp((q - 0.08 - 0.1 * j) / 0.45));
    return { open: q < openT ? backOut(q / openT) : 1, faces };
  }
  const z = q - openT - holdT, shut = 0.12 + 0.07 * (k - 1);
  for (let j = 0; j < k; j++) faces[j] = 1 - clamp((z - 0.07 * (k - 1 - j)) / 0.26) ** 2;
  return { open: z < shut ? 1 : wobble(z - shut), faces };
}

/** The spaces the opening fills, four affiliates and more: all of them, or one each, spread evenly, when fewer. */
export const burstSpaces = (spaces: number, count: number) => (count >= spaces
  ? Array.from({ length: spaces }, (_, i) => i)
  : Array.from({ length: count }, (_, j) => Math.round(((j + 0.5) * spaces) / count - 0.5)));

/** One to three: how far the lines stand apart (in headline sizes) and how big each face, `t` seconds in. */
export function splitAt(t: number, k: number): SplitState {
  const faces: [number, number, number] = [0, 0, 0], room = (SPLIT_FACE[k] ?? 0) + 28 / 64;
  if (t < SPLIT_FROM) return { room: 0, faces };
  const q = t - SPLIT_FROM;
  if (t < SPLIT_GO) {
    for (let j = 0; j < k; j++) faces[j] = backOut(clamp((q - 0.12 - 0.12 * j) / 0.5));
    return { room: room * (q < 0.55 ? backOut(q / 0.55) : 1), faces };
  }
  const z = t - SPLIT_GO, shut = 0.14 + 0.12 * (k - 1);
  for (let j = 0; j < k; j++) faces[j] = 1 - clamp((z - 0.12 * (k - 1 - j)) / 0.26) ** 2;
  return { room: room * (z < shut ? 1 : wobble(z - shut)), faces };
}

/** Everything a screen of `count` affiliates and `spaces` word spaces needs to draw itself at any moment. */
export function model(count: number, spaces: number, seed = 7): Model {
  const split = count >= 1 && count <= 3, burst = !split && count > 0 ? burstSpaces(spaces, count) : [];
  const every = everyOf(count);
  // The loop starts once the opening has closed, with the affiliate after the ones it showed.
  const loopFrom = split ? SPLIT_GO + 0.14 + 0.12 * (count - 1) + SHUT : BURST_GO + 0.15 * Math.max(0, burst.length - 1) + SHUT + 0.05;
  return { count, spaces, every, split, loopFrom, burst, turns: plan(count, spaces, every, seed, split ? count : burst.length) };
}

/** Every space, and the parting between the lines, at `t` seconds; `still` is the opening held, with no loop. */
export function sentenceAt(m: Model, t: number, still = false): { spaces: SpaceState[]; split: SplitState | null } {
  const spaces: SpaceState[] = Array.from({ length: m.spaces }, () => ({ open: 0, faces: [0, 0, 0], k: 0, f: 0 }));
  if (m.count < 1) return { spaces, split: null };
  if (still) t = 1.4;
  if (m.split) return { spaces: t < m.loopFrom || still ? spaces : loopAt(m, t, spaces), split: splitAt(t, m.count) };
  if (t < m.loopFrom || still) {
    // The opening: every space it fills opens at once, a face in each, then they go in a shuffled order.
    const order = shuffled(m.burst.length, 97);
    m.burst.forEach((g, j) => {
      const from = BURST_FROM + 0.06 * j, closeAt = BURST_GO + 0.15 * order.indexOf(j);
      spaces[g] = { ...turnAt(t - from, 1, OPEN, closeAt - from - OPEN), k: 1, f: j };
    });
    return { spaces, split: null };
  }
  return { spaces: loopAt(m, t, spaces), split: null };
}

function loopAt(m: Model, t: number, spaces: SpaceState[]) {
  if (!m.turns.length) return spaces;
  const last = Math.floor((t - m.loopFrom) / m.every);
  for (let e = Math.max(0, last - Math.ceil(TURN / m.every)); e <= last; e++) {
    const turn = m.turns[e % m.turns.length]!, q = t - m.loopFrom - e * m.every;
    if (q >= 0 && q < TURN) spaces[turn.g] = { ...turnAt(q, turn.k), k: turn.k, f: turn.f };
  }
  return spaces;
}
