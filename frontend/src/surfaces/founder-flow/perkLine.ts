/**
 * A plan's "What's included" is stored one perk per line (`contents`). A perk
 * can carry a short description after " — " on the same line (2026-11-16), so
 * nothing about storage changes and anything that does not know about
 * descriptions still reads the line as "Perk — what it means".
 */
export const PERK_DETAIL_SEPARATOR = ' — ';

export function splitPerk(line: string): { name: string; detail: string } {
  const at = line.indexOf(PERK_DETAIL_SEPARATOR);
  if (at < 0) return { name: line, detail: '' };
  return { name: line.slice(0, at), detail: line.slice(at + PERK_DETAIL_SEPARATOR.length) };
}

/** One line again: a description never holds a line break, which would make it a second perk. */
export function joinPerk(name: string, detail: string): string {
  const flat = detail.replace(/\s*\r?\n\s*/g, ' ');
  return flat.trim() ? `${name}${PERK_DETAIL_SEPARATOR}${flat}` : name;
}
