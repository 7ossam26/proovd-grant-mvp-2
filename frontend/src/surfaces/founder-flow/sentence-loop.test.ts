import { describe, expect, it } from 'vitest';
import { MOST, ON_SCREEN, SPLIT_GO, TURN, burstSpaces, model, sentenceAt, splitAt, turnAt } from './sentence-loop.js';

/** Every face and space on screen at t: which spaces are open, and whose faces show. */
function onScreen(m: ReturnType<typeof model>, t: number) {
  const now = sentenceAt(m, t), open: number[] = [], faces: number[] = [];
  now.spaces.forEach((s, g) => {
    const showing = s.faces.slice(0, s.k).filter(f => f > 0.01).length;
    if (s.k && (Math.abs(s.open) > 0.01 || showing)) open.push(g);
    for (let j = 0; j < s.k; j++) if (s.faces[j]! > 0.01) faces.push((s.f + j) % m.count);
  });
  if (now.split) now.split.faces.forEach((f, j) => { if (f > 0.01) faces.push(j); });
  return { open, faces };
}

// 2026-11-27, the owner: the faces in the spaces between the headline's words, on a loop; from three, "two or more
// ... in the same space"; four and more open with every space full, one to three with the lines parting.
describe('the affiliates’ sentence on a computer', () => {
  it('never shows a face twice at once, never opens a space twice at once, and once looping never more than five faces', () => {
    for (const count of [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 20, 30, 60]) for (const spaces of [4, 6]) {
      const m = model(count, spaces);
      for (let t = 0; t < m.loopFrom + 120; t += 0.05) {
        const { faces } = onScreen(m, t);
        expect(new Set(faces).size).toBe(faces.length);
        // The opening may fill every space; the loop shows five at most.
        expect(faces.length).toBeLessThanOrEqual(Math.min(count, t < m.loopFrom ? spaces : ON_SCREEN));
      }
      // The loop's own turns: no space taken again while it is still open.
      for (let e = 0; e < m.turns.length; e++) {
        const overlap = Math.ceil(TURN / m.every);
        for (let d = 1; d < overlap && e - d >= 0; d++) expect(m.turns[e - d]!.g).not.toBe(m.turns[e]!.g);
      }
    }
  });

  it('puts two or three faces in one space only from three affiliates, and every affiliate comes round', () => {
    for (const count of [1, 2]) expect(model(count, 6).turns.every(turn => turn.k === 1)).toBe(true);
    for (const count of [3, 11, 30]) {
      const m = model(count, 6), sizes = new Set(m.turns.map(turn => turn.k));
      expect(sizes.has(2)).toBe(true);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(MOST);
      const seen = new Set(m.turns.flatMap(turn => Array.from({ length: turn.k }, (_, j) => (turn.f + j) % count)));
      expect(seen.size).toBe(count);
    }
    expect(new Set(model(11, 6).turns.map(turn => turn.k)).has(3)).toBe(true);
  });

  it('opens four and more with their spaces full, spread evenly when there are fewer faces than spaces', () => {
    expect(burstSpaces(6, 11)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(burstSpaces(6, 4)).toEqual([0, 2, 3, 5]);
    for (const count of [4, 5, 11]) {
      const m = model(count, 6), held = sentenceAt(m, 1.4);
      expect(m.split).toBe(false);
      expect(held.spaces.filter(s => s.k && s.open > 0.99 && s.faces[0] > 0.99)).toHaveLength(Math.min(count, 6));
      // All of them closed again before the loop starts.
      const before = sentenceAt(m, m.loopFrom - 0.001);
      for (const s of before.spaces) expect(Math.abs(s.open)).toBeLessThan(0.02);
    }
  });

  it('opens one to three with the lines parting round them, closing again before the loop', () => {
    for (const k of [1, 2, 3]) {
      const m = model(k, 6);
      expect(m.split).toBe(true);
      expect(splitAt(0, k).room).toBe(0);
      const held = splitAt(1.4, k);
      expect(held.room).toBeGreaterThan(2);
      expect(held.faces.slice(0, k).every(f => f > 0.99)).toBe(true);
      expect(Math.abs(splitAt(m.loopFrom, k).room)).toBeLessThan(0.05);
      expect(m.loopFrom).toBeGreaterThan(SPLIT_GO);
    }
  });

  it('opens a space smoothly and closes it with a soft wobble that settles', () => {
    expect(turnAt(0, 1).open).toBeCloseTo(0, 6);
    expect(turnAt(1, 1).open).toBe(1);
    let dipped = false, last = 1;
    for (let q = 1.95; q < TURN; q += 0.01) { const o = turnAt(q, 1).open; if (o < 0) dipped = true; expect(Math.abs(o - last)).toBeLessThan(0.15); last = o; }
    expect(dipped).toBe(true);
    expect(Math.abs(turnAt(TURN - 0.001, 1).open)).toBeLessThan(0.02);
  });

  it('holds the opening still when there is no motion: the faces in place, no loop', () => {
    const many = sentenceAt(model(11, 6), 999, true), few = sentenceAt(model(2, 6), 999, true);
    expect(many.spaces.every(s => s.open > 0.99 && s.faces[0] > 0.99)).toBe(true);
    expect(few.split!.faces.slice(0, 2).every(f => f > 0.99)).toBe(true);
    expect(sentenceAt(model(0, 6), 5).spaces.every(s => s.open === 0)).toBe(true);
  });
});
