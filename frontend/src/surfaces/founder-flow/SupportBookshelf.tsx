import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { SupportBookReader, type BookOrigin, type SupportBook } from './SupportBookReader.js';
import { supportBookMotion } from './support-book-motion.js';
import { observeSupportBookDock } from './support-book-dock.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import './support-bookshelf.css';

const BOOKS = [
  { page:'positioning', file:'competition', title:'Find your competition', color:'#143feb' },
  { page:'visuals', file:'visuals', title:"AI product visuals that don't suck", color:'#fc2415' },
  { page:'branding', file:'logos', title:"AI logos that don't suck", color:'#8915fe' },
  { page:'color', file:'colors', title:'What brand colors mean', color:'#fd175b' },
  { page:'story', file:'story', title:'How to tell your story', color:'#05d786' },
  { page:'threshold', file:'threshold', cover:'/assets/order-threshold-guide.webp', title:'How to set your order threshold', color:'#3bb7fd' },
] as const;

export function SupportBookshelf({pageId,param}:{pageId:string;param:string}) {
  const books = pageId === 'threshold' ? BOOKS.filter(book => book.page === 'threshold') : BOOKS;
  const current = books.findIndex(book => book.page === pageId);
  const count = current >= 0 ? current + 1 : 0;
  if (!count) return null;
  return <Shelf key={pageId} books={books} current={current >= 0 ? current : null} count={count} param={param} />;
}
/** Reuse the same entrance, float, turn and shelf interaction for a standalone guide. */
export function SingleSupportBook({book,param,animate=true}:{book:SupportBook;param:string;animate?:boolean}) {
  return <Shelf books={[book]} current={animate ? 0 : null} count={1} param={param} />;
}
function Shelf({books,current,count,param}:{books:readonly SupportBook[];current:number|null;count:number;param:string}) {
  const phone = usePhoneLayout();
  const root = useRef<HTMLElement>(null);
  const motion = useRef<ReturnType<typeof supportBookMotion> | null>(null);
  const [hot,setHot] = useState<number|null>(null);
  const [reader,setReader] = useState<{index:number;origin:BookOrigin}|null>(null);
  const [phase,setPhase] = useState(current === null ? 'shelved' : 'waiting');
  /*
    Phones rest the guides as a pile of covers in the corner, too close
    together for a fingertip to pick one. There a tap on the pile spreads it
    into a row of whole covers first; a tap on a cover in the row opens it,
    and a tap anywhere else (or Escape) gathers the pile back.
  */
  const [pile,setPile] = useState(false);
  const [spread,setSpread] = useState(false);
  useLayoutEffect(() => {
    const shelf = root.current;
    if (!shelf) return;
    const dock = shelf.closest('.ff')?.querySelector<HTMLElement>('[data-flow-guide-dock]');
    if (!dock) return;
    return observeSupportBookDock(shelf, dock, () => motion.current?.refresh());
  }, [books, current, phone]);
  useLayoutEffect(() => {
    if (root.current) {
      motion.current = supportBookMotion(root.current,current,setPhase);
      return () => {motion.current?.();motion.current=null;};
    }
  },[current,phone]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const check = () => setPile(count > 1 && getComputedStyle(el).getPropertyValue('--book-rest').trim() === 'cover');
    check();
    window.addEventListener('resize',check);
    return () => window.removeEventListener('resize',check);
  },[count]);
  useEffect(() => { if (!pile) setSpread(false); },[pile]);
  useEffect(() => { motion.current?.spread(spread); },[spread]);
  useEffect(() => {
    const shelf = root.current;
    if (!spread || !shelf) return;
    const previousFocus = document.activeElement;
    const siblings = Array.from(shelf.closest('.ff')?.children ?? [])
      .filter((el): el is HTMLElement => el instanceof HTMLElement && !el.contains(shelf))
      .map(el => ({el, inert:el.inert}));
    siblings.forEach(({el}) => { el.inert = true; });
    const targets = Array.from(shelf.querySelectorAll<HTMLButtonElement>('button:not([hidden])'));
    shelf.querySelector<HTMLButtonElement>('[data-spine-hit]')?.focus({preventScroll:true});
    const onKey = (event:KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setSpread(false); }
      if (event.key === 'Tab') {
        const next = targets[(targets.indexOf(document.activeElement as HTMLButtonElement) + (event.shiftKey ? targets.length - 1 : 1)) % targets.length];
        if (next) { event.preventDefault(); next.focus({preventScroll:true}); }
      }
    };
    document.addEventListener('keydown',onKey);
    return () => {
      document.removeEventListener('keydown',onKey);
      siblings.forEach(({el,inert}) => { el.inert = inert; });
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({preventScroll:true});
    };
  },[spread]);
  const closeReader = useCallback(() => setReader(null),[]);
  const returnTarget = useCallback(() => root.current?.querySelector<HTMLElement>(`[data-spine-hit="${reader?.index}"]`) ?? null,[reader?.index]);
  function openBook(index:number,trigger:HTMLElement,spine:boolean) {
    const rect = trigger.getBoundingClientRect();
    const origin = {x:rect.x+rect.width/2,y:rect.y+rect.height/2,height:rect.height,spine};
    setSpread(false);motion.current?.settle();setHot(null);setReader({index,origin});
  }
  function tapRested(index:number,trigger:HTMLElement) {
    if (pile && !spread) {
      if (phase !== 'shelved') motion.current?.settle();
      setHot(null);setSpread(true);
      return;
    }
    openBook(index,trigger,!phone);
  }
  const featured = current !== null && (phase === 'entering' || phase === 'featured');
  return <aside ref={root} className="support-shelf" role={spread ? 'dialog' : undefined} aria-modal={spread || undefined} aria-label={spread ? 'Choose a guide' : 'Proovd support bookshelf'} data-book-phase={phase} data-first={current === 0 || undefined} data-spread={spread || undefined}>
    {pile && <button type="button" className="support-shelf__scrim" aria-label="Close the guides" aria-hidden={!spread || undefined} tabIndex={spread ? 0 : -1} hidden={!spread} onClick={()=>setSpread(false)} />}
    <div className="support-shelf__anchor" data-cover-anchor />
    <div className="support-shelf__bar" />
    {books.slice(0,count).map((book,index) => <div key={book.page}>
      <div className="support-shelf__book" data-support-book data-hot={hot===index || undefined} data-floating={current===index && phase==='featured' || undefined} data-reading={reader?.index===index || undefined} style={{'--book-color':book.color,'--book-ink':book.ink,opacity:current === index ? 0 : 1} as CSSProperties} aria-hidden="true">
        <div className="support-shelf__perspective"><div className="support-shelf__box" data-book-box>
          <div className="support-shelf__front" data-book-front><img src={'cover' in book ? book.cover : `/assets/support-books/${book.file}.webp`} alt="" decoding="sync" /></div>
          <div className="support-shelf__spine" data-book-spine><span>{book.title}</span><small>Seif Shahin</small></div>
        </div></div>
      </div>
      <button type="button" className="support-shelf__spine-hit" data-spine-hit={index} aria-label={pile && !spread ? 'Show the guides' : `Open ${book.title}`} aria-expanded={pile ? spread : undefined} title={book.title} hidden={index === current && phase !== 'shelved'} onPointerEnter={()=>setHot(index)} onPointerLeave={()=>setHot(null)} onFocus={()=>setHot(index)} onBlur={()=>setHot(null)} onClick={event=>tapRested(index,event.currentTarget)} />
      {index === current && <button type="button" className="support-shelf__cover-hit" aria-label={`Read ${book.title}`} hidden={!featured} onClick={event=>openBook(index,event.currentTarget,false)}><span>(Click to open)</span></button>}
    </div>)}
    {reader && <SupportBookReader book={books[reader.index]!} origin={reader.origin} param={param} onClose={closeReader} returnTarget={returnTarget} />}
  </aside>;
}
