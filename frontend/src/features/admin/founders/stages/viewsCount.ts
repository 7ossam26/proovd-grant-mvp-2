/**
 * The Number of views Admin types (2026-12-01).
 *
 * A count is written the way people write one: `12000`, `12,000`, `12k`, `1.2M`. An empty field is "nobody recorded
 * one" (`null`), never `0`. Anything else is not a count, and is said to be so rather than saved as nothing: before
 * this, `1,000` or `1.5` cleared the saved number and the panel said it was saved.
 */

export const VIEWS_HELP = 'Enter a whole number of views, like 12000, 12,000 or 12k.';

/** The count, `null` for none, or `undefined` when what was typed is not a count. */
export function parseViews(raw: string): number | null | undefined {
  const text = raw.trim().replace(/[\s,_]/g, '');
  if (text === '') return null;
  const match = /^(\d+(?:\.\d+)?)([kKmM]?)$/.exec(text);
  if (!match) return undefined;
  const scale = match[2] === '' ? 1 : match[2]!.toLowerCase() === 'k' ? 1_000 : 1_000_000;
  const value = Number(match[1]) * scale;
  // `1.5` views is not a count; `1.5k` is 1500.
  const whole = Math.round(value);
  return Math.abs(value - whole) < 1e-6 && whole <= Number.MAX_SAFE_INTEGER ? whole : undefined;
}
