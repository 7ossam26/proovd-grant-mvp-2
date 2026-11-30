import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { liveGsap } from './FounderHomeScreens.js';
import { BACKER_TABS, backersCsv, buildBackers, filterBackers, initials, type Backer, type BackerTab } from './founder-feedback-data.js';
import type { FounderBackerRow } from './backers-api.js';
import type { RealFeedback } from './real-backers.js';
import { useFeedback } from './home-kit.js';

/*
 * Backers Feedback's last screen: every backer and what they answered, in a
 * table that can be narrowed by tab or search, exported as a CSV, opened out to
 * fill the window, and paged six at a time.
 *
 * The sample campaign and a demo draw the page's example; a real campaign draws
 * its own pre-orders (2026-11-29, `real-backers.ts`), in the same table with the
 * columns its checkout has: who, the plan, the amount, where it stands, when,
 * the affiliate it came through, and their answers where they allowed it.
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

/** Nothing in this cell: no answer, or none the backer allowed to be seen. */
const none = (label: string) => <span className="home-fb-table__none" aria-label={label}>—</span>;

function BackerCell({ name, email, tone, nameIsEmail = false }: { name: string; email: string | null; tone: number; nameIsEmail?: boolean }) {
  return <span className="home-fb-backer">
    <span className={`home-fb-backer__avatar is-${AVATAR_TONES[tone % AVATAR_TONES.length]}`} aria-hidden="true">{initials(name)}</span>
    {/* A real backer known only by their email: it stands on one line, whole on hover. */}
    <span className={`home-fb-backer__name${nameIsEmail ? ' is-email' : ''}`} title={nameIsEmail ? name : undefined}>{name}</span>
    {email && <span className="home-fb-backer__email">{email}</span>}
  </span>;
}

/* ── The table itself, whoever's backers are in it ────────────────────────── */

interface GridColumn<Row> {
  head: string;
  /** Reference pixels; a table's columns come to 1870 between them, as drawn. */
  width: number;
  className?: string;
  headClass?: string;
  cell: (row: Row) => ReactNode;
}
interface GridTab<Row, Tab extends string> { id: Tab; label: string; keep: (row: Row) => boolean }
type GridExport<Row> = { csv: (rows: readonly Row[]) => string; file: (tab: string) => string } | { href: string };

function BackerGrid<Row, Tab extends string>({ rows, keyOf, columns, tabs, filter, exportAs, label, nobody }: {
  rows: readonly Row[];
  keyOf: (row: Row) => string | number;
  columns: readonly GridColumn<Row>[];
  tabs: readonly GridTab<Row, Tab>[];
  /** The rows a tab and a search leave showing. */
  filter: (rows: readonly Row[], tab: Tab, search: string) => Row[];
  /** A file made here from the rows showing, or one Proovd composes. */
  exportAs: GridExport<Row>;
  /** Said once, over the table. */
  label?: string | undefined;
  /** What the table says with no rows at all; a search that matches none says so itself. */
  nobody: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>(tabs[0]!.id);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const shown = useMemo(() => filter(rows, tab, search), [filter, rows, tab, search]);
  const counts = useMemo(() => Object.fromEntries(tabs.map(entry => [entry.id, filter(rows, entry.id, '').length])) as Record<Tab, number>, [filter, rows, tabs]);
  const pages = Math.max(1, Math.ceil(shown.length / BACKERS_PER_PAGE));
  const current = Math.min(page, pages);
  const pageRows = shown.slice((current - 1) * BACKERS_PER_PAGE, current * BACKERS_PER_PAGE);
  const body = useRef<HTMLTableSectionElement>(null);
  const tabRow = useRef<HTMLDivElement>(null);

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
    const row = tabRow.current;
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

  const exportCsv = (made: { csv: (rows: readonly Row[]) => string; file: (tab: string) => string }) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([made.csv(shown)], { type: 'text/csv' }));
    link.download = made.file(tab);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return <div className={`home-fb-table${expanded ? ' is-expanded' : ''}`} role={expanded ? 'dialog' : undefined} aria-label={expanded ? 'All backers' : undefined}>
    {label && <p className="home-fb-example">{label}</p>}
    <div className="home-fb-table__bar">
      <div className="home-fb-table__tabs" role="tablist" aria-label="Backers" ref={tabRow}>
        {tabs.map(entry => <button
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
      {'href' in exportAs
        ? <a className="home-fb-table__action" href={exportAs.href} download><DownloadIcon />Export CSV</a>
        : <button type="button" className="home-fb-table__action" onClick={() => exportCsv(exportAs)}><DownloadIcon />Export CSV</button>}
      <button type="button" className="home-fb-table__action home-fb-table__action--expand" onClick={() => setExpanded(value => !value)} aria-pressed={expanded}>
        <ExpandIcon out={!expanded} />{expanded ? 'Collapse table' : 'Expand table'}
      </button>
    </div>
    <div className="home-fb-table__scroll">
      <table className="home-fb-table__grid">
        <colgroup>{columns.map((column, index) => <col key={index} style={{ '--w': column.width } as CSSProperties} />)}</colgroup>
        <thead>
          <tr>{columns.map(column => <th key={column.head} scope="col" className={column.headClass}>{column.head}</th>)}</tr>
        </thead>
        <tbody ref={body}>
          {pageRows.map(row => <tr key={keyOf(row)}>
            {columns.map(column => <td key={column.head} className={column.className}>{column.cell(row)}</td>)}
          </tr>)}
          {pageRows.length === 0 && <tr><td colSpan={columns.length} className="home-fb-table__empty">{rows.length === 0 ? nobody : 'No backers match that.'}</td></tr>}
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

/* ── The page's example ───────────────────────────────────────────────────── */

const SAMPLE_COLUMNS: readonly GridColumn<Backer>[] = [
  { head: 'Backer', width: 358.5, cell: backer => <BackerCell name={backer.name} email={backer.email} tone={backer.id} /> },
  { head: 'Profession', width: 155.5, className: 'is-soft', cell: backer => backer.profession },
  { head: 'Age', width: 84, className: 'is-number is-soft', headClass: 'is-number', cell: backer => backer.age },
  { head: 'Needs it?', width: 181, cell: backer => <NeedPill need={backer.need} /> },
  { head: 'Currently uses', width: 183.5, className: 'is-soft', cell: backer => backer.uses },
  { head: 'Reason to back', width: 223, className: 'is-soft', cell: backer => backer.reason },
  { head: 'Request', width: 231, cell: backer => backer.request },
  { head: 'Question', width: 234.5, cell: backer => backer.question ?? none('No question') },
  { head: 'Comment', width: 219, cell: backer => backer.comment ?? none('No comment') },
];
const SAMPLE_EXPORT: GridExport<Backer> = { csv: backersCsv, file: tab => `backers-${tab}.csv` };

function SampleBackers() {
  const { content, label } = useFeedback();
  const backers = useMemo(() => buildBackers(content), [content]);
  return <BackerGrid<Backer, BackerTab>
    rows={backers}
    keyOf={backer => backer.id}
    columns={SAMPLE_COLUMNS}
    tabs={BACKER_TABS}
    filter={filterBackers}
    exportAs={SAMPLE_EXPORT}
    label={label}
    nobody="No backers match that."
  />;
}

/* ── A real campaign's own ────────────────────────────────────────────────── */

type RealTab = 'all' | 'backing' | 'via' | 'ended';
const REAL_TABS: readonly GridTab<FounderBackerRow, RealTab>[] = [
  { id: 'all', label: 'All', keep: () => true },
  { id: 'backing', label: 'Backing', keep: row => row.backing },
  { id: 'via', label: 'Through an affiliate', keep: row => row.via !== null },
  { id: 'ended', label: 'No longer backing', keep: row => !row.backing },
];

/** "$25.00", in the currency they reserved in. */
export function backerAmount(row: Pick<FounderBackerRow, 'amountCents' | 'currency'>): string {
  const cents = Number(row.amountCents);
  if (!Number.isFinite(cents)) return '';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: row.currency || 'USD' }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}
/** "Nov 29", with the year only when it is not this one (a campaign runs fourteen days). */
export const backerDay = (iso: string, now: Date = new Date()): string => {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
};
/** Who the row is: the name they allowed to be seen, else their email. */
const whoOf = (row: FounderBackerRow): string => row.name ?? row.email ?? 'A backer';

/** Charged is green, as money that has come in; a pre-order still to be charged is grey; one that ended is just said. */
function StatusPill({ row }: { row: FounderBackerRow }) {
  if (!row.backing) return <span className="home-fb-status">{row.statusLabel}</span>;
  return <span className={`home-fb-need home-fb-need--${row.status === 'charged' ? 'needs' : 'quiet'}`}>{row.statusLabel}</span>;
}
const FEELING_TONE = { very: 'needs', somewhat: 'nice', support: 'support' } as const;

const NOT_SHARED = 'Not shared';
/** The Backer cell: their name over their email where they allowed the name to be seen, else their email alone. */
const backerCell = (row: FounderBackerRow, tone: number) => <BackerCell name={whoOf(row)} email={row.name ? row.email : null} tone={tone} nameIsEmail={!row.name && !!row.email} />;
const REAL_COLUMNS: readonly GridColumn<FounderBackerRow>[] = [
  { head: 'Backer', width: 300, cell: row => backerCell(row, 0) },
  { head: 'Plan', width: 180, cell: row => row.plan ?? none('No plan') },
  { head: 'Amount', width: 135, className: 'is-number is-nowrap', headClass: 'is-number', cell: row => backerAmount(row) },
  { head: 'Status', width: 165, cell: row => <StatusPill row={row} /> },
  { head: 'Reserved', width: 145, className: 'is-soft is-nowrap', cell: row => backerDay(row.reservedAt) },
  { head: 'Affiliate', width: 175, className: 'is-clip', cell: row => (row.via ? <span title={row.via}>{row.via}</span> : <span className="home-fb-status">Direct</span>) },
  { head: 'Needs it?', width: 175, cell: row => (row.answers ? <span className={`home-fb-need home-fb-need--${FEELING_TONE[row.answers.feeling.id] ?? 'nice'}`}>{row.answers.feeling.label}</span> : none(NOT_SHARED)) },
  { head: 'Currently uses', width: 185, className: 'is-soft', cell: row => row.answers?.uses ?? none(NOT_SHARED) },
  { head: 'Request', width: 205, cell: row => row.answers?.want ?? none(NOT_SHARED) },
  { head: 'Question', width: 205, cell: row => row.answers?.note ?? none(row.answers ? 'No question' : NOT_SHARED) },
];

/** What a search reads of a real row: every column. */
const realWords = (row: FounderBackerRow): string => [
  row.name ?? '', row.email ?? '', row.plan ?? '', backerAmount(row), row.statusLabel, backerDay(row.reservedAt), row.via ?? 'Direct',
  row.answers?.feeling.label ?? '', row.answers?.uses ?? '', row.answers?.want ?? '', row.answers?.describes ?? '', row.answers?.note ?? '',
].join(' ').toLowerCase();
function filterReal(rows: readonly FounderBackerRow[], tab: RealTab, search: string): FounderBackerRow[] {
  const keep = REAL_TABS.find(entry => entry.id === tab)?.keep ?? (() => true);
  const wanted = search.trim().toLowerCase();
  return rows.filter(row => keep(row) && (!wanted || realWords(row).includes(wanted)));
}

/** With no rows: still being read, not read this time, or nobody yet. */
function Nobody({ real }: { real: RealFeedback }) {
  if (real.state === 'loading') return <>Reading your backers…</>;
  if (real.state === 'failed') {
    return <>Your backers could not be read just now. <button type="button" className="home-fb-table__retry" onClick={real.refresh}>Try again</button></>;
  }
  return <>Nobody has reserved yet. Backers show here as they reserve on your campaign page.</>;
}

function RealBackers({ real }: { real: RealFeedback }) {
  // Every row its own colour, the newest first, as the sample's are.
  const tones = useMemo(() => new Map(real.rows.map((row, index) => [row.reference, index])), [real.rows]);
  const columns = useMemo(() => [
    { ...REAL_COLUMNS[0]!, cell: (row: FounderBackerRow) => backerCell(row, tones.get(row.reference) ?? 0) },
    ...REAL_COLUMNS.slice(1),
  ], [tones]);
  const exportAs = useMemo(() => ({ href: real.exportHref }), [real.exportHref]);
  return <BackerGrid<FounderBackerRow, RealTab>
    rows={real.rows}
    keyOf={row => row.reference}
    columns={columns}
    tabs={REAL_TABS}
    filter={filterReal}
    exportAs={exportAs}
    label={real.rows.length > 0 ? 'Names and answers show where a backer allowed it' : undefined}
    nobody={<Nobody real={real} />}
  />;
}

export function BackersTable() {
  const { real } = useFeedback();
  return real ? <RealBackers real={real} /> : <SampleBackers />;
}
