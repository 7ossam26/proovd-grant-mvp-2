import { useMemo } from 'react';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { useHomeKit } from './home-kit.js';

/* The menu's rows, as the Live Posts filters space theirs, in Figma units. */
const FIRST_BASELINE = 96;
const ROW_PITCH = 130;

/**
 * Which campaign Money made covers, when its homepage has more than one (a
 * Creator running several). Every screen of the page has one of these, and
 * they move together: picking on one changes them all. On a dark panel it's
 * drawn like the chart's own menus; on the page, like Live Posts' filters.
 */
export function CampaignPicker({ tone, align = 'start', className }: {
  tone: 'dark' | 'light';
  /** Which edge of the pill the menu lines up with. */
  align?: 'start' | 'end';
  className: string;
}) {
  const { campaigns } = useHomeKit().money;
  const rows = useMemo<FilterRow<string>[]>(
    () => (campaigns?.rows ?? []).map((row, index) => ({ ...row, baseline: FIRST_BASELINE + index * ROW_PITCH })),
    [campaigns?.rows],
  );
  if (!campaigns || rows.length < 2) return null;
  return <div className={`home-pick ${className}`}>
    <FounderHomeFilter
      kind="campaign"
      pillClass={tone === 'dark' ? 'home-pill home-pill--campaign' : 'home-live__filter is-current home-pick__pill'}
      align={align}
      label="Campaign"
      value={campaigns.value}
      rows={rows}
      onPick={campaigns.onPick}
    />
  </div>;
}
