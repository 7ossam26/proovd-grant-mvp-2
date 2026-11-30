import { useState, type CSSProperties } from 'react';
import { FounderHomeFilter, METRIC_ROWS, RANGE_ROWS } from './FounderHomeFilter.js';
import {
  LEADERBOARD,
  METRIC_LABEL,
  RANGE_LABEL,
  axisStep,
  formatTick,
  formatTotal,
  seriesFor,
  type HomeSeries,
  type LeaderboardCreator,
  type Metric,
  type Range,
} from './founder-home-data.js';
import { useHomeDay } from './home-kit.js';

/*
 * The Performance tab: the homepage's chart card for one creator. Positions
 * are reference pixels from the card's top-left. The design's card is set at
 * the bonus card's width, which makes it about 85% of the size it's drawn at.
 */

/** Where each of the seven bar slots starts. */
const BAR_LEFT = [95.3, 180.4, 274, 360.8, 452.7, 545.5, 633.1];
const BAR_WIDTH = 66.4;
/** The height of one axis step; the axis is labelled at six of them. */
const STEP_HEIGHT = 51.06;
const TICKS = [1, 2, 3, 4, 5, 6];

/** The leaderboard figure each of the chart's metrics follows. */
const FIGURE: Record<Metric, 'views' | 'clicks' | 'sold'> = { views: 'views', clicks: 'clicks', sales: 'sold' };
const DRAWN_CREATOR = LEADERBOARD.find(creator => creator.id === 'charles')!;

/**
 * The design draws Charles's chart with the campaign's own figures. The other
 * creators keep its shape, scaled by how they compare with him on the leaderboard.
 */
export function creatorSeries(creator: LeaderboardCreator, metric: Metric, range: Range, day?: number): HomeSeries {
  const drawn = seriesFor(metric, range, day);
  const figure = FIGURE[metric];
  // How they compare over the whole campaign: on a sim's day the chart is already that day's, and so is their row.
  const place = LEADERBOARD.find(other => other.id === creator.id) ?? creator;
  const scale = place[figure] / DRAWN_CREATOR[figure];
  if (scale === 1) return drawn;
  const values = drawn.values.map(value => Math.round(value * scale));
  return { ...drawn, values, tips: values, total: values.reduce((sum, value) => sum + value, 0), step: axisStep(Math.max(...values)) };
}

export function CreatorPerformance({ creator }: { creator: LeaderboardCreator }) {
  const [metric, setMetric] = useState<Metric>('views');
  const [range, setRange] = useState<Range>('week');
  const series = creatorSeries(creator, metric, range, useHomeDay());
  const total = formatTotal(series.total);

  return <section className="home-perf home-manage__swap" aria-label="Creator performance">
    <div className="home-perf__chart" style={{ '--units-per-step': STEP_HEIGHT } as CSSProperties} role="img" aria-label={`${METRIC_LABEL[metric]}, ${RANGE_LABEL[range].toLowerCase()}: ${total} ${series.word}`}>
      <div aria-hidden="true">
        {TICKS.map(tick => <span key={tick} className="home-perf__y" style={{ '--y': tick * STEP_HEIGHT, '--level': tick } as CSSProperties}>{formatTick(tick * series.step)}</span>)}
        <span className="home-perf__y home-perf__y--zero">0</span>
        <span className="home-perf__axis" />
        <span className="home-perf__base" />
        {series.slots.map((slot, index) => <span
          key={slot}
          className="home-perf__bar"
          style={{ '--slot': slot, '--x': BAR_LEFT[slot], '--h': ((series.values[index] ?? 0) / series.step) * STEP_HEIGHT, '--i': index } as CSSProperties}
        ><span className="home-perf__fill" /></span>)}
        {series.slots.map((slot, index) => <span key={slot} className="home-perf__x" style={{ '--slot': slot, '--x': (BAR_LEFT[slot] ?? 0) + BAR_WIDTH / 2 } as CSSProperties}>{series.labels[index]}</span>)}
      </div>
    </div>
    <div className="home-perf__filters">
      <FounderHomeFilter kind="metric" pillClass="home-pill home-perf__pill" label="Metric" value={metric} rows={METRIC_ROWS} onPick={setMetric} />
      {/* Opens leftwards, so its menu stays inside the panel. */}
      <FounderHomeFilter kind="range" pillClass="home-pill home-perf__pill" align="end" label="Time range" value={range} rows={RANGE_ROWS} onPick={setRange} />
    </div>
    <p className="home-perf__total">{total}</p>
    <p className="home-perf__word">{series.word}</p>
  </section>;
}
