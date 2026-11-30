/**
 * A picture for someone who has not chosen one (2026-11-30): the first letter of their
 * name on Proovd's pale green, as Your details and an affiliate's photo show it
 * (details.css `.ff-hl__art--initial`, creator-invite.css `.ci-photo__initial`).
 *
 * Returned as an image address so it fits every place that already takes a picture's
 * `src`, round or square. With no name it is the pale green alone.
 */
export function initialPicture(name: string | null | undefined): string {
  const letter = (Array.from((name ?? '').trim().replace(/^@/, ''))[0] ?? '').toUpperCase().replace(/[<>&"']/g, '');
  const text = letter
    ? `<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Satoshi, 'Segoe UI', Arial, sans-serif" font-weight="700" font-size="46" fill="#013f17">${letter}</text>`
    : '';
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e7efe9"/>${text}</svg>`)}`;
}
