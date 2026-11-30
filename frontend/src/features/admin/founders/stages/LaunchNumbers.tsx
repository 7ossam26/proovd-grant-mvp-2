/**
 * The Founder dashboard's numbers chart, in Admin's Ready to launch (2026-12-01).
 *
 * The owner: "I want to be able to see all affiliates and the numbers chart copy from the founder dashboard". So it
 * is the dashboard's own chart, drawn from the same figures: `seriesFor` (founder-home-data.ts) on the campaign's
 * dashboard-sim day, the day Admin moves on the affiliates' posts (`SimDay`, CampaignMatches). With no day yet the
 * dashboard shows its drawn week, and so does this, said under it. The metric and the range are the dashboard's own
 * two menus, as pills; the total sits beside the bars as it does there.
 */

import { useMemo, useState } from 'react';
import {
  METRIC_LABEL,
  RANGE_LABEL,
  seriesFor,
  type Metric,
  type Range,
} from '../../../../surfaces/founder/founder-home-data.js';

const METRICS: readonly Metric[] = ['sales', 'views', 'clicks'];
const RANGES: readonly Range[] = ['week', '3day', 'today'];
/** As the dashboard's own scale: the tallest bar may rise a little past the top tick. */
const TICKS = 6;
const TOP = 6.6;

/** 3500 → "3.5K", 270000 → "270K", 980 → "980". */
const short = (value: number) =>
  value >= 1_000_000 ? `${trim(value / 1_000_000)}M` : value >= 1000 ? `${trim(value / 1000)}K` : String(Math.round(value));
const trim = (value: number) => (value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, ''));

export function LaunchNumbers({ simDay }: { simDay: number | null }) {
  const [metric, setMetric] = useState<Metric>('sales');
  const [range, setRange] = useState<Range>('week');
  const series = useMemo(() => seriesFor(metric, range, simDay ?? undefined), [metric, range, simDay]);
  const scale = series.step * TOP;
  const word = `total ${METRIC_LABEL[metric].toLowerCase()}`;

  return (
    <div className="launch-numbers">
      <div className="launch-numbers__menus">
        <div role="group" aria-label="What the chart counts">
          {METRICS.map((one) => (
            <button key={one} type="button" aria-pressed={metric === one} onClick={() => setMetric(one)}>
              {METRIC_LABEL[one]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Over how long">
          {RANGES.map((one) => (
            <button key={one} type="button" aria-pressed={range === one} onClick={() => setRange(one)}>
              {RANGE_LABEL[one]}
            </button>
          ))}
        </div>
      </div>
      <div className="launch-numbers__panel">
        <div className="launch-numbers__chart" role="img" aria-label={`${METRIC_LABEL[metric]}, ${RANGE_LABEL[range].toLowerCase()}: ${series.labels.map((label, index) => `${label} ${short(series.values[index] ?? 0)}`).join(', ')}`}>
          <div className="launch-numbers__ticks" aria-hidden="true">
            {Array.from({ length: TICKS + 1 }, (_, index) => (
              <span key={index}>{short(series.step * (TICKS - index))}</span>
            ))}
          </div>
          <div className="launch-numbers__bars" aria-hidden="true">
            {series.values.map((value, index) => (
              <div className="launch-numbers__slot" key={`${series.labels[index]}-${index}`}>
                <span className="launch-numbers__bar" style={{ height: `${Math.min(100, (value / scale) * 100)}%` }} />
                <span className="launch-numbers__label">{series.labels[index]}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="launch-numbers__total">
          <b>{short(series.total)}</b>
          <span>{word}</span>
        </p>
      </div>
      <p className="launch-numbers__note">
        {simDay
          ? `What the Founder's dashboard shows on day ${simDay} of its sim.`
          : "No post has been accepted yet, so the Founder's dashboard shows its drawn example week, as this does."}
      </p>
    </div>
  );
}
