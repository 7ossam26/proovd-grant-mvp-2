/**
 * Where a bonus step (visuals, branding, colour, interview, story, socials)
 * goes back to when it was opened from a summary rather than walked through.
 *
 *   ?from=review  Last look's answer list: Next returns to Last look.
 *   ?from=fee     the listing fee's "Help your affiliates and your wallet"
 *                 list (2026-11-16): Next returns to the fee page, so a bonus
 *                 added from there lands back where the saving shows.
 *
 * Both pages are headed "Last look.", so the steps' own labels hold for both.
 */
export type BonusReturnPage = 'last-look' | 'fee';

export function bonusReturn(params: URLSearchParams): { fromReview: boolean; backPage: BonusReturnPage; backQuery: string } {
  const from = params.get('from');
  if (from === 'fee') return { fromReview: true, backPage: 'fee', backQuery: '?from=fee' };
  return { fromReview: from === 'review', backPage: 'last-look', backQuery: '?from=review' };
}
