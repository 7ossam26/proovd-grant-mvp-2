/**
 * Proovd's check mark (2026-12-03, the owner: "make all checkmarks in both dashboards this, you can change the colors
 * but don't change it … if its a check mark its this and it doesn't have a circle behind it").
 *
 * The owner's drawing in two parts: its edge, and the inside the edge goes round. Both are the colour of the text
 * around it unless the page says otherwise: `--check` colours it, and `--check-edge` its edge alone where the two
 * differ (a mint check edged in white over a photo, say). It is drawn filled, never stroked, so a stroke a page gives
 * the icons beside it never thickens it.
 *
 * The square it is drawn in leaves room round it, as the line checks it replaced did, so it sits where they sat at
 * the same size of box.
 */
const EDGE = 'M155.493 0L189.528 34.035L64.034 159.69L0 93.8679L27.5931 68.4195L64.034 102.159L155.493 0ZM155.493 22.5825L64.034 114.203L29.999 80.5711L18.6271 91.5397L64.034 136.866L166.865 34.035L155.493 22.5825Z';
const INSIDE = 'M155.493 22.5825L64.034 114.203L29.999 80.5711L18.6271 91.5397L64.034 136.866L166.865 34.035L155.493 22.5825Z';

/** The drawing is 190 by 160; set in a square of 288 it is about two-thirds as wide as its box, as the old ones were. */
const ROOMY = '-49 -64 288 288';
/** Edge to edge, for a place that sizes the check itself. */
const TIGHT = '0 0 190 160';

export function CheckMark({ className, tight = false }: { className?: string; tight?: boolean }) {
  return <svg className={className ? `check-mark ${className}` : 'check-mark'} viewBox={tight ? TIGHT : ROOMY} aria-hidden="true" focusable="false">
    <path d={EDGE} fillRule="evenodd" style={{ fill: 'var(--check-edge, var(--check, currentColor))', stroke: 'none' }} />
    <path d={INSIDE} style={{ fill: 'var(--check, currentColor)', stroke: 'none' }} />
  </svg>;
}
