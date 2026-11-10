import { useMemo, useState } from 'react';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';

/*
 * The History tab: what has happened between the founder and the creator,
 * oldest first, with a search box and date and type menus. The design draws
 * Charles's three moments; other creators get the same three under their name.
 */

export type HistoryType = 'match' | 'post' | 'sale';

export interface HistoryEvent {
  id: string;
  /** The day it happened, as YYYY-MM-DD. */
  date: string;
  type: HistoryType;
  label: string;
  text: string;
  /** Ends the line with a link to the creator's posts. */
  linksToPosts?: boolean;
}

export function historyFor(name: string): HistoryEvent[] {
  return [
    { id: 'match', date: '2026-10-12', type: 'match', label: 'It’s a match', text: `You and ${name} accepted each others pitches` },
    { id: 'first-post', date: '2026-10-12', type: 'post', label: 'First post!', text: `${name} posted the first post of this campaign, you can check it out`, linksToPosts: true },
    { id: 'first-sale', date: '2026-10-13', type: 'sale', label: 'First sale', text: `You just made your first sale through ${name}, more to come!` },
  ];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tues', 'Wed', 'Thurs', 'Fri', 'Sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A day as the design sets it over two lines: "Mon, 12" then "oct 2026". */
export function historyDay(date: string): [string, string] {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return [`${WEEKDAYS[weekday]}, ${day}`, `${MONTHS[month - 1]} ${year}`];
}

const TYPE_LABEL: Record<HistoryType, string> = { match: 'Matches', post: 'Posts', sale: 'Sales' };
const ANY = 'any';
/* The same menu as the Live Posts filters, whose rows are 130 Figma units apart. */
const MENU_FIRST_BASELINE = 96;
const MENU_ROW_PITCH = 130;

function menuRows(allLabel: string, pill: string, options: readonly { value: string; label: string }[]): FilterRow<string>[] {
  return [{ value: ANY, label: allLabel, pill }, ...options].map((row, index) => ({ ...row, baseline: MENU_FIRST_BASELINE + index * MENU_ROW_PITCH }));
}

const unique = (values: readonly string[]) => [...new Set(values)];
const pillClass = (value: string) => `home-history__filter${value === ANY ? '' : ' is-current'}`;

export function CreatorHistory({ name, onShowPosts }: { name: string; onShowPosts: () => void }) {
  const events = useMemo(() => historyFor(name), [name]);
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(ANY);
  const [type, setType] = useState(ANY);

  const dateRows = useMemo(() => menuRows('Any date', 'select date', unique(events.map(event => event.date)).map(value => ({ value, label: historyDay(value).join(' ') }))), [events]);
  const typeRows = useMemo(() => menuRows('Any type', 'type', unique(events.map(event => event.type)).map(value => ({ value, label: TYPE_LABEL[value as HistoryType] }))), [events]);

  const wanted = query.trim().toLowerCase();
  const shown = events.filter(event => (date === ANY || event.date === date)
    && (type === ANY || event.type === type)
    && (!wanted || `${event.label} ${event.text}${event.linksToPosts ? ' here' : ''} ${historyDay(event.date).join(' ')}`.toLowerCase().includes(wanted)));

  return <section className="home-history home-manage__swap" aria-label="History">
    <div className="home-history__tools">
      <label className="home-history__search">
        <svg viewBox="64 251 26 26" aria-hidden="true"><circle cx="75.5" cy="262.5" r="7" /><path d="M80.6 267.8 85.6 273.6" /></svg>
        <input type="search" placeholder="Search" aria-label="Search history" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {/* Both open leftwards, so their menus stay inside the panel. */}
      <div className="home-history__filters">
        <FounderHomeFilter kind="live-platform" pillClass={pillClass(date)} align="end" label="Filter by date" value={date} rows={dateRows} onPick={setDate} />
        <FounderHomeFilter kind="live-creator" pillClass={pillClass(type)} align="end" label="Filter by type" value={type} rows={typeRows} onPick={setType} />
      </div>
    </div>

    <ol className="home-history__list">
      {shown.map(event => {
        const [day, monthYear] = historyDay(event.date);
        return <li key={event.id} className="home-history__event">
          <time className="home-history__date" dateTime={event.date}><span>{day}</span><span>{monthYear}</span></time>
          <div className="home-history__card">
            <p className="home-history__label">{event.label}</p>
            <p className="home-history__text">
              {event.text}
              {event.linksToPosts && <> <button type="button" className="home-history__link" onClick={onShowPosts}>here</button></>}
            </p>
          </div>
        </li>;
      })}
    </ol>
    {shown.length === 0 && <p className="home-history__empty">Nothing in {name}’s history matches that.</p>}
  </section>;
}
