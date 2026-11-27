/**
 * What the Founder sees of an affiliate, drawn for Admin while it is being set
 * (2026-11-20).
 *
 * Admin typed an affiliate's numbers into one place and their audience into
 * another, and could not tell that a Founder was then shown the same figure
 * twice. So the Founder's own view (`AffiliatePreview`, the same component the
 * Founder's screen draws) stands beside the form in "Add affiliate" and on an
 * affiliate's record, and changes as things are typed and picked: what would
 * show twice shows twice here first.
 *
 * `founderMatch` puts what Admin holds into the shape that view reads: what a
 * Founder may see of an affiliate, with no answer given by either side and the
 * fixed share of each sale.
 */

import { useState } from 'react';
import { cardStatVisible, withCardStatOrder, withCardStatVisibility, TOTAL_STAT_OPTIONS, type CardStatKey, type AffiliateShowcase } from '@proovd/shared';
import { matchCreator, metricRows, orderCardStats } from '../../../surfaces/founder-flow/CreatorMatchesStep.js';
import { AffiliatePreview } from '../../../surfaces/founder-flow/AffiliatePreview.js';
import { useChannelTotalRows } from '../../../components/ChannelTotals.js';
import type { FounderMatch } from '../../../surfaces/founder/api.js';
import { AFFILIATE_SHARE_PERCENT } from './api.js';

/** What Admin holds of an affiliate that a Founder is shown. */
export interface FounderViewOf {
  handle: string | null;
  /** Their profile picture, a small data URL. */
  photo: string | null;
  /** Their main platform: a channel tile's id, or the type Proovd recorded. */
  platform: string | null;
  /** Their main link. */
  link: string | null;
  /** Their audience on their main platform, as it is written: `250K subscribers`. */
  audience: string | null;
  niche: string | null;
  bio: string | null;
  /** What they have to show, as it would be saved: their other platforms are rows of it. */
  showcase: AffiliateShowcase;
}

const said = (value: string | null): string | null => value?.trim() || null;

/** An affiliate as a Founder is shown them before either side has answered. */
export function founderMatch(of: FounderViewOf): FounderMatch {
  return {
    associationId: 'preview',
    handle: said(of.handle),
    photo: of.photo,
    platform: of.platform,
    profileUrl: said(of.link),
    audience: said(of.audience),
    niche: said(of.niche),
    bio: said(of.bio),
    percent: AFFILIATE_SHARE_PERCENT,
    decision: null,
    affiliateDecision: null,
    state: 'waiting',
    showcase: of.showcase,
  };
}

export function withStatVisibility(showcase: AffiliateShowcase, metric: CardStatKey, visible: boolean): AffiliateShowcase {
  return { ...showcase, reach: withCardStatVisibility(showcase.reach, metric, visible) };
}

export function withStatOrder(showcase: AffiliateShowcase, order: CardStatKey[]): AffiliateShowcase {
  return { ...showcase, reach: withCardStatOrder(showcase.reach, order) };
}

interface StatPickerProps {
  onToggle: (metric: CardStatKey, visible: boolean) => void;
  onReorder: (order: CardStatKey[]) => void;
  disabled?: boolean;
}

function StatPicker({ options, reach, onToggle, onReorder, disabled }: StatPickerProps & {
  options: { key: CardStatKey; label: string }[]; reach: AffiliateShowcase['reach'];
}) {
  const [dragging, setDragging] = useState<CardStatKey | null>(null);
  const [over, setOver] = useState<CardStatKey | null>(null);
  const rows = orderCardStats(options, reach?.statOrder);

  function move(key: CardStatKey, to: number) {
    const order = rows.map(row => row.key);
    const from = order.indexOf(key);
    if (disabled || from < 0 || from === to || to < 0 || to >= order.length) return;
    order.splice(from, 1);
    order.splice(to, 0, key);
    onReorder(order);
  }
  function endDrag() { setDragging(null); setOver(null); }

  return <details className="founder-view__stat-picker">
    <summary>Choose stats</summary>
    <div role="group" aria-label="Statistics shown to the founder">
      <p className="founder-view__stat-hint">Drag a stat or choose its position.</p>
      <ol className="founder-view__stat-list">
        {rows.map(({ key, label }, index) => {
          const visible = cardStatVisible(reach, key);
          return <li key={key} data-drop={dragging !== key && over === key || undefined}
            onDragOver={event => {
              if (dragging && !disabled) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(key); }
            }}
            onDrop={event => {
              if (!dragging || disabled) return;
              event.preventDefault(); move(dragging, index); endDrag();
            }}>
            <span className="founder-view__grip" aria-hidden="true" title="Drag to reorder" draggable={!disabled}
              onDragStart={event => { event.dataTransfer.setData('text/plain', key); event.dataTransfer.effectAllowed = 'move'; setDragging(key); }}
              onDragEnd={endDrag}>⠿</span>
            <button type="button" disabled={disabled} aria-pressed={visible} onClick={() => onToggle(key, !visible)}>
              <span aria-hidden="true">{visible ? '✓' : '+'}</span> {label}
            </button>
            <select aria-label={`Position for ${label}`} disabled={disabled} value={index + 1}
              onChange={event => move(key, Number(event.target.value) - 1)}>
              {rows.map((row, at) => <option key={row.key} value={at + 1}>{at + 1}</option>)}
            </select>
          </li>;
        })}
      </ol>
    </div>
  </details>;
}

export function FounderView({ of, title = 'What the Founder sees', lead, onToggle, onReorder, disabled }: StatPickerProps & {
  of: FounderViewOf; title?: string; lead: string;
}) {
  const match = founderMatch(of);
  const standard = metricRows(matchCreator(match, 0));
  const totals = useChannelTotalRows({ audience: of.audience, primaryUrl: of.link, primaryType: of.platform, showcase: of.showcase });
  const computed = totals.filter(row => row.key.startsWith('stat:'));
  const options = [...standard.slice(0, -1).filter(item => !computed.some(row => row.key === item.key)),
    ...TOTAL_STAT_OPTIONS, ...computed, standard[standard.length - 1]!];
  return (
    <aside className="founder-view" aria-label={title}>
      <div className="founder-view__head">
        <h3>{title}</h3>
        <p>{lead}</p>
        <StatPicker options={options} reach={of.showcase.reach} disabled={disabled} onToggle={onToggle} onReorder={onReorder} />
      </div>
      <div className="founder-view__frame">
        <AffiliatePreview match={match} />
      </div>
    </aside>
  );
}
