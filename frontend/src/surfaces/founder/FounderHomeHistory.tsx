import { useMemo, useState } from 'react';
import type { MatchHistoryItem } from './api.js';
import { FounderHomeFilter, type FilterRow } from './FounderHomeFilter.js';
import { useHomeKit } from './home-kit.js';

/*
 * The History tab: what has happened between the founder and the creator,
 * oldest first, with a search box and date and type menus. The design draws
 * Charles's three moments; other creators get the same three under their name.
 */

export type HistoryType = 'match' | 'post' | 'sale' | 'bonus' | 'request';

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

/**
 * A real campaign's (2026-11-29, the owner: "make these actually work"): what Proovd has on record between the
 * Founder and this affiliate, in the design's words. The match, the first post Proovd accepted, the first sale
 * through their link, a bonus the Founder gifted, and each thing they asked.
 */
export function realHistory(name: string, items: readonly MatchHistoryItem[]): HistoryEvent[] {
  // The first bonus is gifted; each one after it is the same bonus raised (2026-11-29).
  let gifted = false;
  return items.map((item): HistoryEvent => {
    const date = item.at.slice(0, 10);
    if (item.type === 'match') return { id: item.id, date, type: 'match', label: 'It’s a match', text: `You and ${name} accepted each others pitches` };
    if (item.type === 'post') return { id: item.id, date, type: 'post', label: 'First post!', text: `${name} posted the first post of this campaign, you can check it out`, linksToPosts: true };
    if (item.type === 'sale') return { id: item.id, date, type: 'sale', label: 'First sale', text: `You just made your first sale through ${name}, more to come!` };
    if (item.type === 'bonus') {
      const raised = gifted;
      gifted = true;
      return raised
        ? { id: item.id, date, type: 'bonus', label: 'Bonus raised', text: `You raised ${name}’s bonus to an extra ${item.detail ?? ''}% on every sale they bring in` }
        : { id: item.id, date, type: 'bonus', label: 'Bonus gifted', text: `You gifted ${name} an extra ${item.detail ?? ''}% on every sale they bring in` };
    }
    const tone = item.detail?.startsWith('tone:') ? item.detail.slice(5) : null;
    const text = tone !== null ? `${name} asked to change the brand tone to ${tone || 'something new'}`
      : item.detail === 'meeting' ? `${name} asked for a meeting with you` : `${name} sent you a message`;
    return { id: item.id, date, type: 'request', label: 'A request', text };
  });
}

const WEEKDAYS = ['Sun', 'Mon', 'Tues', 'Wed', 'Thurs', 'Fri', 'Sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A day as the design sets it over two lines: "Mon, 12" then "oct 2026". */
export function historyDay(date: string): [string, string] {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return [`${WEEKDAYS[weekday]}, ${day}`, `${MONTHS[month - 1]} ${year}`];
}

const TYPE_LABEL: Record<HistoryType, string> = { match: 'Matches', post: 'Posts', sale: 'Sales', bonus: 'Bonuses', request: 'Requests' };
const ANY = 'any';
/* The same menu as the Live Posts filters, whose rows are 130 Figma units apart. */
const MENU_FIRST_BASELINE = 96;
const MENU_ROW_PITCH = 130;

function menuRows(allLabel: string, pill: string, options: readonly { value: string; label: string }[]): FilterRow<string>[] {
  return [{ value: ANY, label: allLabel, pill }, ...options].map((row, index) => ({ ...row, baseline: MENU_FIRST_BASELINE + index * MENU_ROW_PITCH }));
}

const unique = (values: readonly string[]) => [...new Set(values)];
const pillClass = (value: string) => `home-history__filter${value === ANY ? '' : ' is-current'}`;

export function CreatorHistory({ name, creatorId, onShowPosts }: { name: string; creatorId?: string; onShowPosts: () => void }) {
  const talk = useHomeKit().talk;
  const real = talk && creatorId !== undefined ? talk.history[creatorId] ?? [] : null;
  const events = useMemo(() => (real ? realHistory(name, real) : historyFor(name)), [name, real]);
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
    {shown.length === 0 && <p className="home-history__empty">{events.length === 0 ? `Nothing has happened with ${name} yet. Your match, their first post and their first sale show up here.` : `Nothing in ${name}’s history matches that.`}</p>}
  </section>;
}
