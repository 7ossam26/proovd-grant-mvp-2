import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { CreatorHistory } from './FounderHomeHistory.js';
import { CreatorPerformance } from './FounderHomePerformance.js';
import { CreatorPosts } from './FounderHomePosts.js';
import { RelationshipExtras } from './FounderHomeRelationship.js';
import { ReviewRequests } from './FounderHomeReview.js';
import { liveGsap, useScrollThumb, type Timeline } from './FounderHomeScreens.js';
import {
  ordinal,
  type ArtCrop,
  type CreatorDetail,
  type CreatorPlatform,
  type LeaderboardCreator,
} from './founder-home-data.js';
import { useHomeGifts, useLeaderboard, useRealPosts } from './home-kit.js';

/** A line of text placed by its baseline, in reference pixels, as `home-copy` lays it out. */
const at = (x: number, base: number, size: number, weight: number) => ({ '--x': x, '--b': base, '--s': size, '--w': weight }) as CSSProperties;
/** The same, held by its right edge, for the figures that line up on the right of the screen. */
const fromRight = (right: number, base: number, size: number, weight: number) => ({ '--r': right, '--b': base, '--s': size, '--w': weight }) as CSSProperties;

const cropStyle = (crop?: ArtCrop) => (crop ? { '--aw': crop.width, '--al': crop.left, '--at': crop.top } : {}) as CSSProperties;

function Avatar({ creator, className }: { creator: LeaderboardCreator; className: string }) {
  return <span className={`${className}${creator.crop ? ' is-art' : ''}`} style={cropStyle(creator.crop?.card)}><img src={creator.image} alt="" /></span>;
}

/* Where each creator posts. The design only draws YouTube's mark; the rest follow its shape. */
const PLATFORM_MARKS: Record<CreatorPlatform, ReactNode> = {
  youtube: <svg viewBox="0 3.5 24 17" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" d="M8 7h9v10H8z" /><path fill="#f00" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" /></svg>,
  podcast: <svg viewBox="0 0 70 50" aria-hidden="true"><rect width="70" height="50" rx="11" fill="#8a3ffc" /><rect x="29" y="9" width="12" height="20" rx="6" fill="#fff" /><path d="M23 25a12 12 0 0 0 24 0M35 37v5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" /></svg>,
  blog: <svg viewBox="0 0 70 50" aria-hidden="true"><rect width="70" height="50" rx="11" fill="#ff8d28" /><path d="M21 16h28M21 25h28M21 34h17" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" /></svg>,
  tiktok: <svg viewBox="0 0 70 50" aria-hidden="true"><rect width="70" height="50" rx="11" fill="#012d10" /><path transform="translate(23 13) scale(1)" fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" /></svg>,
};

type ManageTab = 'relationship' | 'review' | 'performance' | 'history' | 'posts';

/** Where the Relationship tab's content ends, in screen pixels as if the panel weren't scrolled. */
const RELATIONSHIP_END = 2140;

const TABS: readonly { value: ManageTab; label: string; x: number }[] = [
  { value: 'relationship', label: 'Relationship', x: 490.25 },
  { value: 'review', label: 'Review', x: 752.2 },
  { value: 'performance', label: 'Performance', x: 939.2 },
  { value: 'history', label: 'History', x: 1213.2 },
  { value: 'posts', label: 'Posts', x: 1400.2 },
];

/** The Relationship tab's opening line, in the design's words. */
function overview(detail: CreatorDetail, brand: string, rank: number): string {
  return `${detail.name} Has been promoting ${brand} for ${detail.daysPromoting} days now, ${detail.pronoun} ranked ${ordinal(rank)} among all other creators.`;
}

const PLATFORM_NAMES: Record<CreatorPlatform, string> = { youtube: 'YouTube', podcast: 'Podcast', blog: 'Blog', tiktok: 'TikTok' };
const VIDEO_PLATFORMS: ReadonlySet<CreatorPlatform> = new Set(['youtube', 'tiktok']);

const matches = (creator: LeaderboardCreator, name: string, query: string) => {
  const wanted = query.trim().toLowerCase();
  return !wanted || `${creator.handle} ${creator.role} ${name}`.toLowerCase().includes(wanted);
};

export function CreatorManagement({ sectionRef, brand }: { sectionRef: RefObject<HTMLElement | null>; brand: string }) {
  // Every creator, best seller first, and the details of each: the sample's, with a Founder's own affiliates in
  // the top places in their preview (home-kit).
  const { creators: everyone, details } = useLeaderboard();
  const [selectedId, setSelectedId] = useState(everyone[0]!.id);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ManageTab>('relationship');
  // Each creator keeps the bonus set for them while the page is open.
  const [bonuses, setBonuses] = useState<Record<string, number>>({});
  // …and the bonus gifted to each, once the Founder confirms it (2026-11-17). The homepage keeps those, so that
  // Money Raised and Payouts count them too (home-kit, 2026-11-20); drawn on its own, this screen keeps them itself.
  const kept = useHomeGifts();
  const [ownGifts, setOwnGifts] = useState<Record<string, number>>({});
  const gifts = kept?.gifts ?? ownGifts;
  const gift = kept?.gift ?? ((creatorId: string, percent: number | null) => setOwnGifts(current => {
    const next = { ...current };
    if (percent === null) delete next[creatorId]; else next[creatorId] = percent;
    return next;
  }));
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listThumb = useRef<HTMLSpanElement>(null);
  const listed = useMemo(() => everyone.filter(creator => matches(creator, details[creator.id]?.name ?? '', query)), [everyone, details, query]);
  // The creators list scrolls on its own, so it carries the screen's scrollbar; it hides when every card fits.
  const placeListThumb = useScrollThumb(list, listThumb, [listed]);
  const creator = everyone.find(entry => entry.id === selectedId)!;
  const detail = details[creator.id]!;
  // Their place by sales in the list that is showing: the sample's eight, or a real campaign's own creators.
  const rank = everyone.indexOf(creator) + 1;
  // On a real campaign's own homepage the Posts tab shows this creator's accepted posts, each with its own still.
  const realPosts = useRealPosts();
  const ownPosts = useMemo(() => realPosts?.filter(post => post.place === rank - 1).map(post => ({ still: post.still, stillX: post.stillX ?? null, url: post.url, article: post.article ?? null, caption: post.caption ?? null, description: post.description ?? null })), [realPosts, rank]);
  // Where they post: one of the four the design has a mark for, or, for one of a Founder's own who posts
  // somewhere else, the place by name and no mark.
  const mark = detail.platform ? PLATFORM_MARKS[detail.platform] : null;
  const where = detail.where ?? (detail.platform ? PLATFORM_NAMES[detail.platform] : 'Social');

  // A newly picked creator's details rise into place, and the money counts from the last one's.
  const shownCreator = useRef(selectedId);
  const shownEarned = useRef(detail.earned);
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || shownCreator.current === selectedId) return;
    shownCreator.current = selectedId;
    const gsap = liveGsap();
    const money = section.querySelector<HTMLElement>('.home-manage__money');
    const from = shownEarned.current;
    shownEarned.current = detail.earned;
    if (!gsap) return;
    gsap.fromTo(section.querySelectorAll('.home-manage__swap'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.035, ease: 'expo.out', overwrite: true });
    if (money) {
      const count = { value: from };
      gsap.to(count, { value: detail.earned, duration: 0.8, ease: 'power2.out', onUpdate: () => { money.textContent = `$${Math.round(count.value)}`; } });
    }
  }, [selectedId, detail.earned, sectionRef]);

  // The underline slides from the tab it was under to the one picked.
  const lineFrom = useRef<DOMRect | null>(null);
  const shownTab = useRef(tab);
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || shownTab.current === tab) return;
    shownTab.current = tab;
    const line = section.querySelector<HTMLElement>('.home-manage__tab-line');
    const was = lineFrom.current;
    const gsap = liveGsap();
    if (!line || !was || !gsap) return;
    const now = line.getBoundingClientRect();
    // The tab row is drawn scaled, so screen distances are turned back into its own.
    const scale = now.width / line.offsetWidth || 1;
    gsap.fromTo(line, { x: (was.left - now.left) / scale, scaleX: was.width / now.width, transformOrigin: '0 50%' }, { x: 0, scaleX: 1, duration: 0.5, ease: 'expo.out' });
    gsap.fromTo(section.querySelectorAll('.home-manage__track > *'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.05, ease: 'power3.out' });
  }, [tab, sectionRef]);

  // The wheel anywhere on this screen scrolls the open tab, not just over the
  // panel itself: beside it, above it, over the right column. The creators list
  // keeps scrolling itself, and once the panel reaches its end the page carries
  // on as usual. Only while the page is resting on this screen.
  const panelGlide = useRef<{ kill: () => void } | null>(null);
  const panelAim = useRef<number | null>(null);
  const stopPanelGlide = () => {
    panelGlide.current?.kill();
    panelGlide.current = null;
    panelAim.current = null;
  };
  useEffect(() => {
    const section = sectionRef.current;
    const node = panel.current;
    const page = section?.closest<HTMLElement>('.home');
    if (!section || !node || !page) return;
    const onWheel = (event: WheelEvent) => {
      const target = event.target as Element;
      if (target.closest('.home-manage__panel')) {
        stopPanelGlide();
        return;
      }
      if (event.ctrlKey || event.deltaY === 0 || target.closest('.home-manage__list, .home-filter-anchor, .home-menu')) return;
      if (Math.abs(page.scrollTop - section.offsetTop) > 2) return;
      const room = node.scrollHeight - node.clientHeight;
      if (room <= 0) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * node.clientHeight : event.deltaY;
      const from = panelAim.current ?? node.scrollTop;
      const next = Math.min(room, Math.max(0, from + delta));
      if (Math.abs(next - from) < 0.5) {
        stopPanelGlide();
        return;
      }
      event.preventDefault();
      panelAim.current = next;
      const gsap = liveGsap();
      if (!gsap) {
        node.scrollTop = next;
        panelAim.current = null;
        return;
      }
      panelGlide.current?.kill();
      panelGlide.current = gsap.to(node, { scrollTop: next, duration: 0.3, ease: 'power2.out', onComplete: () => { panelGlide.current = null; panelAim.current = null; } });
    };
    section.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      section.removeEventListener('wheel', onWheel);
      stopPanelGlide();
    };
  }, [sectionRef]);

  const pickTab = (next: ManageTab) => {
    lineFrom.current = sectionRef.current?.querySelector('.home-manage__tab-line')?.getBoundingClientRect() ?? null;
    stopPanelGlide();
    panel.current?.scrollTo?.({ top: 0 });
    setTab(next);
  };

  return <section className="home-manage" ref={sectionRef} aria-label="Creator management">
    <h2 className="home-copy home-manage__title" style={at(49.8, 262.9, 26.6, 500)}>Manage your creators</h2>
    <label className="home-manage__search">
      <svg viewBox="64 251 26 26" aria-hidden="true"><circle cx="75.5" cy="262.5" r="7" /><path d="M80.6 267.8 85.6 273.6" /></svg>
      <input type="search" placeholder="Search" aria-label="Search creators" value={query} onChange={event => setQuery(event.target.value)} />
    </label>

    <ul className="home-manage__list" aria-label="Creators" ref={list} onScroll={placeListThumb}>
      {listed.map(entry => <li key={entry.id}>
        <button type="button" className="home-manage__card" aria-pressed={entry.id === selectedId} onClick={() => setSelectedId(entry.id)}>
          <Avatar creator={entry} className="home-manage__card-avatar" />
          <span className="home-copy home-copy--center home-manage__card-role" style={at(0, 151.5, 20.4, 400)}>{entry.role}</span>
          <span className={`home-copy home-copy--center home-manage__card-handle${entry.own ? ' is-own' : ''}`} style={at(0, 180.5, 20, 500)}>{entry.handle}</span>
          {/* A bonus the Founder gifted them, on their card in the list too (2026-11-29, the owner: "I wanna see it on my dashboard"). */}
          {(gifts[entry.id] ?? 0) > 0 && <span className="home-manage__card-bonus"><span className="sr-only">Gifted bonus: </span>+{gifts[entry.id]}%</span>}
        </button>
      </li>)}
      {listed.length === 0 && <li className="home-manage__empty">No creators match “{query.trim()}”</li>}
    </ul>
    {/* Beside the list rather than in it, so it stays put as the list scrolls. */}
    <span className="home-manage__rail" aria-hidden="true"><span className="home-manage__thumb" ref={listThumb} /></span>

    {/* Drawn at the design's sizes, then set a touch smaller as a whole. */}
    <div className="home-manage__profile">
      <Avatar creator={creator} className="home-manage__avatar home-manage__swap" />
      {mark &&<span className="home-manage__platform home-manage__swap">{mark}</span>}
      {/* With no mark before it, what they are starts where the mark would. */}
      <p className="home-copy home-manage__role home-manage__swap" style={at(mark ? 772.7 : 708.5, 257.5, 33.6, 500)}>
        <span className="home-manage__role-text">{creator.role}</span>
        <svg className="home-manage__role-link" viewBox="0 0 22 23" aria-hidden="true"><path d="M9 1.5H2v19h18v-8M12.5 9.5 20 2M14 1.5h6.5v6.5" /></svg>
      </p>
      <h3 className="home-copy home-manage__handle home-manage__swap" style={at(708.5, 317.5, 32.65, 700)}>
        {creator.handle}<span className="home-manage__badge">Active</span>
      </h3>
    </div>

    <div className="home-manage__tabs" role="tablist" aria-label="About this creator">
      {TABS.map(option => <button
        key={option.value}
        type="button"
        role="tab"
        aria-selected={option.value === tab}
        className={`home-copy home-manage__tab${option.value === tab ? ' is-current' : ''}`}
        style={at(option.x, 436.5, 33.1, 500)}
        onClick={() => { if (option.value !== tab) pickTab(option.value); }}
      >{option.label}{option.value === tab && <span className="home-manage__tab-line" />}</button>)}
    </div>

    {/* Scrolls under the tabs. The track inside puts things back in screen coordinates. */}
    <div className="home-manage__panel" role="tabpanel" aria-label={TABS.find(option => option.value === tab)?.label} ref={panel}>
      <div className="home-manage__track" style={{ '--end': tab === 'relationship' ? RELATIONSHIP_END : 0 } as CSSProperties}>
        {tab === 'relationship' && <>
          <h3 className="home-copy home-manage__swap" style={at(488.9, 586.5, 34, 400)}>Relationship Overview</h3>
          <p className="home-manage__body home-manage__swap">{overview(detail, brand, rank)}</p>
          <RelationshipExtras
            key={creator.id}
            name={detail.name}
            pronoun={detail.pronoun}
            bonus={bonuses[creator.id] ?? detail.bonus}
            onBonus={next => setBonuses(current => ({ ...current, [creator.id]: next }))}
            gifted={gifts[creator.id] ?? null}
            onGift={percent => gift(creator.id, percent)}
            final={kept?.final ?? false}
            problem={kept?.problems?.[creator.id] ?? null}
          />
        </>}
        {tab === 'review' && <ReviewRequests key={creator.id} name={detail.name} creatorId={creator.id} />}
        {tab === 'performance' && <CreatorPerformance creator={creator} />}
        {tab === 'history' && <CreatorHistory key={creator.id} name={detail.name} creatorId={creator.id} onShowPosts={() => pickTab('posts')} />}
        {tab === 'posts' && <CreatorPosts
          key={creator.id}
          creator={creator}
          name={detail.name}
          postsLive={detail.postsLive}
          platform={where}
          mark={mark}
          video={!!detail.platform && VIDEO_PLATFORMS.has(detail.platform)}
          own={ownPosts}
        />}
      </div>
    </div>

    {/* The right column starts on the same line as the sidebar's title and the photo. */}
    <p className="home-manage__right home-manage__swap" style={fromRight(1959.3, 258.4, 20.4, 600)}>{`Ranked ${ordinal(rank)}`}</p>
    <p className="home-manage__right home-manage__among home-manage__swap" style={fromRight(1964.9, 292, 19.9, 400)}>among all other creators.</p>
    <p className="home-manage__right home-manage__green home-manage__swap" style={fromRight(1955, 362, 19.7, 600)}>{`Money ${detail.name} Made`}</p>
    {/* The design draws the amount narrower than the font's own shapes. */}
    <p className="home-manage__right home-manage__green home-manage__money" data-to={detail.earned} style={fromRight(1957, 452.5, 92.6, 650)}>{`$${detail.earned}`}</p>
    <button type="button" className="home-manage__terminate" aria-disabled="true">Terminate Relationship</button>
    {/* Under the button with room between them, and a little larger than it was beside the picture (2026-11-20).
        A gifted bonus is part of what they get on every sale, so it is counted in. */}
    <p className="home-manage__right home-manage__green home-manage__cut home-manage__swap" style={fromRight(1959, 612.5, 22.4, 500)}>{`Creator cut is currently ${detail.cut + (gifts[creator.id] ?? 0)}%`}</p>
  </section>;
}

/** One paused timeline, played the first time the screen is reached. */
export function buildManagementReveal(section: HTMLElement): Timeline | null {
  const gsap = liveGsap();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(section.querySelectorAll<HTMLElement>(selector));
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } })
    .fromTo(all('.home-manage__title, .home-manage__search'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.75, stagger: 0.07 }, 0)
    .fromTo(all('.home-manage__card'), { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.85, stagger: 0.07 }, 0.12)
    .fromTo(all('.home-manage__avatar'), { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, duration: 0.9, ease: 'back.out(1.6)' }, 0.18)
    .fromTo(all('.home-manage__platform, .home-manage__role, .home-manage__handle'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06 }, 0.28)
    .fromTo(all('.home-manage__tab'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.05 }, 0.42)
    .fromTo(all('.home-manage__track > *'), { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08 }, 0.55)
    .fromTo(all('.home-manage__right, .home-manage__terminate'), { autoAlpha: 0, x: 30 }, { autoAlpha: 1, x: 0, duration: 0.75, stagger: 0.06 }, 0.35)
    .fromTo(all('.home-manage__rail'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.8);
  // Counts to whichever creator is showing when the screen arrives, not the one shown when this was built.
  const money = section.querySelector<HTMLElement>('.home-manage__money');
  if (money) {
    const count = { progress: 0 };
    const write = () => { money.textContent = `$${Math.round(count.progress * Number(money.dataset.to))}`; };
    timeline.fromTo(count, { progress: 0 }, { progress: 1, duration: 1.1, ease: 'power2.out', onUpdate: write }, 0.6);
  }
  return timeline;
}
