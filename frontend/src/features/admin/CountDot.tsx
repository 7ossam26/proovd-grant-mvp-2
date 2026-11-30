/**
 * A round dot with a number in it (2026-11-29): how many things wait on Admin,
 * beside the place they wait. The look is the Founder homepage's own count
 * (`.home-menu__count`): a blue pill whose number is the only thing in it.
 * Nothing is drawn at zero. The number is for the eye; a screen reader is told
 * what it counts.
 */

export function CountDot({ count, label }: { count: number | null | undefined; label: string }) {
  if (!count || count <= 0) return null;
  return (
    <span className="count-dot">
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      {/* Read straight after the name it sits beside, so it starts as a new phrase. */}
      <span className="sr-only">{`, ${label}`}</span>
    </span>
  );
}
