import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { liveGsap } from './FounderHomeScreens.js';
import { BACKER_TABS, backersCsv, buildBackers, filterBackers, initials, type Backer, type BackerTab } from './founder-feedback-data.js';
import { useFeedback } from './home-kit.js';

/*
 * Backers Feedback's last screen: every backer and what they answered, in a
 * table that can be narrowed by tab or search, exported as a CSV, opened out to
 * fill the window, and paged six at a time.
 */

type Vars = Record<string, unknown>;
interface Gsap { fromTo: (target: unknown, from: Vars, to: Vars) => unknown }
const gsapNow = () => liveGsap() as unknown as Gsap | null;

export const BACKERS_PER_PAGE = 6;

/** The pastel each avatar takes, cycling through the design's five. */
const AVATAR_TONES = ['purple', 'orange', 'green', 'yellow', 'blue'] as const;

/** Which page numbers to show: the first three, the current one and its neighbours, and the last, with gaps marked. */
export function pageButtons(page: number, pages: number): (number | 'gap')[] {
  const wanted = new Set([1, 2, 3, page - 1, page, page + 1, pages].filter(number => number >= 1 && number <= pages));
  const sorted = [...wanted].sort((a, b) => a - b);
  return sorted.flatMap((number, index) => (index > 0 && number - sorted[index - 1]! > 1 ? ['gap' as const, number] : [number]));
}

function SearchIcon() {
  return <svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="7.8" cy="7.8" r="5.8" /><path d="m12.2 12.2 4.3 4.3" /></svg>;
}
function DownloadIcon() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5v9M4.2 7 8 10.8 11.8 7M1.8 14.5h12.4" /></svg>;
}
function ExpandIcon({ out }: { out: boolean }) {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d={out ? 'M9.5 1.5h5v5M14.5 1.5 9 7M6.5 14.5h-5v-5M1.5 14.5 7 9' : 'M14 2 9.5 6.5M9.5 2.5v4h4M2 14l4.5-4.5M6.5 13.5v-4h-4'} /></svg>;
}

function NeedPill({ need }: { need: Backer['need'] }) {
  return <span className={`home-fb-need home-fb-need--${need === 'Needs it' ? 'needs' : need === 'Nice to have' ? 'nice' : 'support'}`}>{need}</span>;
}

export function BackersTable() {
  const { content, label } = useFeedback();
  const backers = useMemo(() => buildBackers(content), [content]);
  const [tab, setTab] = useState<BackerTab>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const shown = useMemo(() => filterBackers(backers, tab, search), [backers, tab, search]);
  const counts = useMemo(() => Object.fromEntries(BACKER_TABS.map(entry => [entry.id, filterBackers(backers, entry.id, '').length])) as Record<BackerTab, number>, [backers]);
  const pages = Math.max(1, Math.ceil(shown.length / BACKERS_PER_PAGE));
  const current = Math.min(page, pages);
  const rows = shown.slice((current - 1) * BACKERS_PER_PAGE, current * BACKERS_PER_PAGE);
  const body = useRef<HTMLTableSectionElement>(null);
  const tabs = useRef<HTMLDivElement>(null);

  // A new tab, search or page: the rows come in one after another.
  const shownKey = `${tab}|${search}|${current}`;
  const lastKey = useRef(shownKey);
  useLayoutEffect(() => {
    if (lastKey.current === shownKey || !body.current) return;
    lastKey.current = shownKey;
    // Cleared after, so no row is left as a layer above the sticky header.
    gsapNow()?.fromTo(body.current.children, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.04, ease: 'expo.out', clearProps: 'transform' });
  }, [shownKey]);

  // The underline slides to the tab picked.
  useLayoutEffect(() => {
    const row = tabs.current;
    const active = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !active) return;
    row.style.setProperty('--line-x', `${active.offsetLeft}px`);
    row.style.setProperty('--line-w', `${active.offsetWidth}px`);
  }, [tab, expanded]);

  // Opened out, Escape puts the table back.
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [expanded]);

  const exportCsv = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([backersCsv(shown)], { type: 'text/csv' }));
    link.download = `backers-${tab}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return <div className={`home-fb-table${expanded ? ' is-expanded' : ''}`} role={expanded ? 'dialog' : undefined} aria-label={expanded ? 'All backers' : undefined}>
    {/* Said once, where the page opens: none of these answers is anybody's yet. */}
    {label && <p className="home-fb-example">{label}</p>}
    <div className="home-fb-table__bar">
      <div className="home-fb-table__tabs" role="tablist" aria-label="Backers" ref={tabs}>
        {BACKER_TABS.map(entry => <button
          key={entry.id}
          type="button"
          role="tab"
          aria-selected={entry.id === tab}
          className="home-fb-table__tab"
          onClick={() => { setTab(entry.id); setPage(1); }}
        >{entry.label}<span>{counts[entry.id].toLocaleString('en-US')}</span></button>)}
      </div>
      <label className="home-fb-table__search">
        <SearchIcon />
        <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search backers or answers" aria-label="Search backers or answers" />
      </label>
      <button type="button" className="home-fb-table__action" onClick={exportCsv}><DownloadIcon />Export CSV</button>
      <button type="button" className="home-fb-table__action home-fb-table__action--expand" onClick={() => setExpanded(value => !value)} aria-pressed={expanded}>
        <ExpandIcon out={!expanded} />{expanded ? 'Collapse table' : 'Expand table'}
      </button>
    </div>
    <div className="home-fb-table__scroll">
      <table className="home-fb-table__grid">
        <colgroup>{[358.5, 155.5, 84, 181, 183.5, 223, 231, 234.5, 219].map((width, index) => <col key={index} style={{ '--w': width } as CSSProperties} />)}</colgroup>
        <thead>
          <tr>{['Backer', 'Profession', 'Age', 'Needs it?', 'Currently uses', 'Reason to back', 'Request', 'Question', 'Comment'].map(head => <th key={head} scope="col" className={head === 'Age' ? 'is-number' : undefined}>{head}</th>)}</tr>
        </thead>
        <tbody ref={body}>
          {rows.map(backer => <tr key={backer.id}>
            <td>
              <span className="home-fb-backer">
                <span className={`home-fb-backer__avatar is-${AVATAR_TONES[backer.id % AVATAR_TONES.length]}`} aria-hidden="true">{initials(backer.name)}</span>
                <span className="home-fb-backer__name">{backer.name}</span>
                <span className="home-fb-backer__email">{backer.email}</span>
              </span>
            </td>
            <td className="is-soft">{backer.profession}</td>
            <td className="is-number is-soft">{backer.age}</td>
            <td><NeedPill need={backer.need} /></td>
            <td className="is-soft">{backer.uses}</td>
            <td className="is-soft">{backer.reason}</td>
            <td>{backer.request}</td>
            <td>{backer.question ?? <span className="home-fb-table__none" aria-label="No question">—</span>}</td>
            <td>{backer.comment ?? <span className="home-fb-table__none" aria-label="No comment">—</span>}</td>
          </tr>)}
          {rows.length === 0 && <tr><td colSpan={9} className="home-fb-table__empty">No backers match that.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="home-fb-table__foot">
      <p className="home-fb-table__count">{`Showing ${shown.length.toLocaleString('en-US')} backer${shown.length === 1 ? '' : 's'}`}</p>
      <nav className="home-fb-table__pages" aria-label="Pages">
        <button type="button" className="home-fb-table__page is-step" disabled={current === 1} onClick={() => setPage(current - 1)}>‹ Prev</button>
        {pageButtons(current, pages).map((number, index) => number === 'gap'
          ? <span key={`gap-${index}`} className="home-fb-table__gap" aria-hidden="true">...</span>
          : <button key={number} type="button" className={`home-fb-table__page${number === current ? ' is-current' : ''}`} aria-current={number === current ? 'page' : undefined} onClick={() => setPage(number)}>{number}</button>)}
        <button type="button" className="home-fb-table__page is-step is-next" disabled={current === pages} onClick={() => setPage(current + 1)}>Next ›</button>
      </nav>
    </div>
  </div>;
}
