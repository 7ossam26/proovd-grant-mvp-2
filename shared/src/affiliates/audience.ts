/**
 * Audience sizes the way people say them: 250000 → 250K, 1250000 → 1.2M.
 *
 * A stored audience is free text — what the affiliate or Proovd typed:
 * "250000", "250,000", "184K followers", "1.5m", "10k+". `compactAudience`
 * reads the leading figure (with its K/M/B, if any), keeps a trailing "+", and
 * writes it back short enough for the places a size is shown. Anything it
 * cannot read comes back as typed rather than as a wrong number.
 *
 * Sizes round DOWN at the precision shown (1,259,000 → 1.2M, 999,999 → 999K),
 * so an audience is never shown bigger than it is.
 */

const UNITS = [
  { size: 1e9, suffix: 'B' },
  { size: 1e6, suffix: 'M' },
  { size: 1e3, suffix: 'K' },
] as const;

const SCALE: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

/** A whole count in at most four characters before any suffix: 850, 12.5K, 250K, 1.2M. */
export function compactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '';
  const whole = Math.floor(count);
  if (whole < 1000) return String(whole);
  const unit = UNITS.find(({ size }) => whole >= size)!;
  const scaled = whole / unit.size;
  // One decimal under 100 of a unit (12.5K, 1.2M); none from 100 up (250K).
  const shown = scaled >= 100 ? Math.floor(scaled) : Math.floor(scaled * 10) / 10;
  return `${String(shown)}${unit.suffix}`;
}

/** The number a typed figure means, or null when it isn't one. */
export function parseAudience(stored: string | null | undefined): { count: number; plus: boolean } | null {
  // A K, M or B counts only when it stands alone: the "m" of "240 members" is a word, not a million (2026-11-19).
  const match = (stored ?? '').trim().match(/^(\d[\d.,\s]*?)\s*(thousand|million|billion|[kmb](?![a-z]))?\s*(\+)?(?!\s*[\d.,])/i);
  if (!match) return null;
  let digits = match[1]!.replace(/\s+/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(digits)) digits = digits.replace(/,/g, ''); // 250,000
  else if (/^\d+,\d{1,2}$/.test(digits)) digits = digits.replace(',', '.'); // 1,5m
  else digits = digits.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(digits)) return null;
  const unit = match[2]?.toLowerCase();
  const count = Number(digits) * (unit ? SCALE[unit === 'thousand' ? 'k' : unit[0]!]! : 1);
  return Number.isFinite(count) ? { count, plus: Boolean(match[3]) } : null;
}

/** "250000" → "250K", "184K followers" → "184K", "10k+" → "10K+"; unreadable text comes back trimmed. */
export function compactAudience(stored: string | null | undefined): string {
  const parsed = parseAudience(stored);
  if (!parsed) return (stored ?? '').trim();
  return `${compactCount(parsed.count)}${parsed.plus ? '+' : ''}`;
}
