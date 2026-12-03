import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { helpTopic } from './HelpDrawer.js';
import { usePhoneLayout, CHECKOUT_PHONE } from './usePhoneLayout.js';

/** `ink` is the colour of the words on its spine, white unless the cover is light. */
export interface SupportBook { page:string; file:string; cover?:string; title:string; color:string; ink?:string; keepSpread?:boolean }
export interface BookOrigin { x:number; y:number; height:number; spine:boolean }
/** A book's own two pages, for one that isn't a founder help topic. */
export interface BookPages { left:ReactNode; right:ReactNode }

/** What counts as the book: a click anywhere else closes it. */
const BOOK_PARTS = '.support-reader__page,.support-reader__board,.support-reader__side,.support-reader__case,.support-reader__close,.support-reader__download';

/** The book's words as plain text: headings and paragraphs on lines of their own, a link followed by its address. */
function plainText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element)) return '';
  const inner = Array.from(node.childNodes, plainText).join('');
  if (node instanceof HTMLAnchorElement && node.href) return `${inner} (${node.href})`;
  return /^(H[1-6]|P|LI|DIV|SECTION|OL|UL)$/.test(node.tagName) ? `\n${inner.trim()}\n` : inner;
}

/** Saves the book's words as a text file named after it (2026-11-30). */
function downloadBook(title: string, words: HTMLElement | null) {
  const body = (words ? plainText(words) : '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const url = URL.createObjectURL(new Blob([`${title}\n\n${body}\n`], { type: 'text/plain;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: `${title.replace(/[\\/:*?"<>|]+/g, '').trim() || 'Proovd guide'}.txt` });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reference choreography: lift/fly 560ms, open the cover 640ms;
 * close the cover 520ms, then turn and fly back to its shelf in 560ms. */
export function SupportBookReader({book,origin,param,onClose,returnTarget,returnSpine=true,face,pages,singlePageMedia=CHECKOUT_PHONE,className}: {
  book:SupportBook; origin:BookOrigin; param:string; onClose:()=>void; returnTarget:()=>HTMLElement|null; returnSpine?:boolean;
  /** Drawn in place of the cover image: a cover made on the page. */
  face?:ReactNode;
  /** The book's own pages, in place of its help topic and "Need a hand?". */
  pages?:BookPages;
  singlePageMedia?:string;
  className?:string;
}) {
  const single = usePhoneLayout(singlePageMedia) && !book.keepSpread;
  const [page,setPage] = useState(1);
  const [element,setElement] = useState<HTMLDivElement|null>(null);
  const close = useRef<()=>void>(() => {});
  const words = useRef<HTMLDivElement>(null);
  // Both pages' words are drawn (hidden) only for the moment of a download, so the page that is not showing stays out of the page.
  const [saving,setSaving] = useState(false);
  useEffect(() => { if (!saving) return; downloadBook(book.title,words.current); setSaving(false); },[saving,book.title]);
  const topic = helpTopic(book.page);
  useLayoutEffect(() => {
    if (!element) return;
    const reader = element;
    const flight = element.querySelector<HTMLElement>('[data-reader-flight]')!;
    const box = element.querySelector<HTMLElement>('[data-reader-case]')!;
    const spread = element.querySelector<HTMLElement>('[data-reader-spread]')!;
    const leaf = element.querySelector<HTMLElement>('[data-reader-leaf]')!;
    const shade = element.querySelector<HTMLElement>('[data-reader-shade]')!;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const running = new Set<Animation>();
    let disposed = false, state = 'opening', closeRequested = false;
    const move = 'cubic-bezier(.3,0,.05,1)', turn = 'cubic-bezier(.45,0,.15,1)';
    const transform = (x:number,y:number,scale:number) => `translate(${x}px,${y}px) scale(${scale})`;
    const position = (o:BookOrigin) => ({x:o.x-innerWidth/2,y:o.y-innerHeight/2,scale:o.height/flight.offsetHeight});
    const boxTurn = (angle:number) => `translateZ(${-flight.offsetWidth*.06}px) rotateY(${angle}deg)`;
    const p = position(origin);
    const width = flight.offsetWidth, height = flight.offsetHeight, thickness = width*.12, pivot = (thickness-width)/4;
    box.style.transformOrigin = `${width/2+pivot}px ${height/2}px ${pivot}px`;
    const front = box.querySelector<HTMLElement>('.support-reader__case-front')!;
    const spine = box.querySelector<HTMLElement>('.support-reader__case-spine')!;
    front.style.transform = `translateZ(${thickness/2}px)`;
    spine.style.width = `${thickness}px`; spine.style.left = `${(width-thickness)/2}px`;
    spine.style.transform = `rotateY(-90deg) translateZ(${width/2}px)`;
    async function animate(el:HTMLElement,frames:Keyframe[],duration:number,easing=move) {
      if (disposed || reduced || !el.animate) return;
      const a = el.animate(frames,{duration,easing,fill:'backwards'});
      running.add(a);
      await a.finished.catch(() => {});
      running.delete(a);
    }
    async function shut() {
      if (disposed || state === 'closing') return;
      if (state === 'opening') { closeRequested = true; return; }
      state = 'closing'; reader.dataset.readerState = state;
      leaf.style.transform = 'rotateY(0deg)';
      spread.style.transform = 'translateX(-50%)';
      await Promise.all([
        animate(leaf,[{transform:'rotateY(-180deg)'},{transform:'rotateY(0deg)'}],520,turn),
        single ? undefined : animate(spread,[{transform:'translateX(0%)'},{transform:'translateX(-50%)'}],520,turn),
        animate(shade,[{opacity:.16},{opacity:0}],520,turn),
      ]);
      if (disposed) return;
      spread.style.visibility = 'hidden'; box.style.visibility = 'visible';
      const rect = returnTarget()?.getBoundingClientRect();
      const destination = rect ? {x:rect.x+rect.width/2,y:rect.y+rect.height/2,height:rect.height,spine:returnSpine} : origin;
      const end = position(destination);
      const endAngle = destination.spine ? 90 : 0;
      flight.style.transform = transform(end.x,end.y,end.scale);
      box.style.transform = boxTurn(endAngle);
      await Promise.all([
        animate(flight,[{transform:transform(0,0,1),easing:move},{transform:transform(end.x,end.y-destination.height*.22,end.scale),offset:.72,easing:'cubic-bezier(.3,0,.2,1)'},{transform:transform(end.x,end.y,end.scale)}],560,'linear'),
        animate(box,[{transform:boxTurn(0),easing:move},{transform:boxTurn(endAngle),offset:.72},{transform:boxTurn(endAngle)}],560,'linear'),
      ]);
      if (!disposed) onClose();
    }
    close.current = () => { void shut(); };
    async function open() {
      flight.style.transform = transform(0,0,1); box.style.transform = boxTurn(0);
      await Promise.all([
        animate(flight,[{transform:transform(p.x,p.y,p.scale),easing:'cubic-bezier(.2,0,.4,1)'},{transform:transform(p.x,p.y-origin.height*.22,p.scale),offset:.24,easing:move},{transform:transform(0,0,1)}],560,'linear'),
        animate(box,[{transform:boxTurn(origin.spine?90:0)},{transform:boxTurn(origin.spine?90:0),offset:.24,easing:move},{transform:boxTurn(0)}],560,'linear'),
      ]);
      if (disposed) return;
      box.style.visibility = 'hidden'; spread.style.visibility = 'visible';
      spread.style.transform = single ? 'translateX(-50%)' : 'translateX(0%)'; leaf.style.transform = 'rotateY(-180deg)';
      await Promise.all([
        single ? undefined : animate(spread,[{transform:'translateX(-50%)'},{transform:'translateX(0%)'}],640,turn),
        animate(leaf,[{transform:'rotateY(0deg)'},{transform:'rotateY(-180deg)'}],640,turn),
        animate(shade,[{opacity:0},{opacity:.16}],640,turn),
      ]);
      if (disposed) return;
      state = 'open'; reader.dataset.readerState = state;
      if (closeRequested) void shut();
    }
    void open();
    return () => {disposed=true;running.forEach(a=>a.cancel());close.current=()=>{};};
  },[element,book,origin,onClose,returnTarget,returnSpine,single]);
  const art = face ?? <img src={book.cover ?? `/assets/support-books/${book.file}.webp`} alt="" />;
  const title = <Dialog.Title>{book.title}</Dialog.Title>;
  const leftBody = pages ? pages.left : topic.body;
  const leftWords = pages ? <div id="support-reader-description">{leftBody}</div> : <p id="support-reader-description">{leftBody}</p>;
  const rightWords = pages ? pages.right : <><h3>Need a hand?</h3><p>Contact Proovd support for help with this step.</p><a href={`/support?reference=${encodeURIComponent(param)}`}>Contact Proovd support</a></>;
  return <Dialog.Root open onOpenChange={open => {if(!open)close.current();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="support-reader__scrim" />
      {/* The content box covers the screen (Radix gives it pointer events), so a click
          beside the book lands on it rather than "outside": anything but the book
          itself closes it, as the X does. */}
      <Dialog.Content ref={setElement} className={className ? `support-reader ${className}` : 'support-reader'} data-single={single || undefined} style={{'--book-color':book.color,'--book-ink':book.ink} as CSSProperties} aria-describedby={single ? undefined : 'support-reader-description'} onCloseAutoFocus={event=>{event.preventDefault();returnTarget()?.focus();}}
        onClick={event=>{if(!(event.target as Element).closest(BOOK_PARTS))close.current();}}>
        <button className="support-reader__close" type="button" aria-label="Close book" onClick={()=>close.current()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        <button className="support-reader__download" type="button" aria-label="Download this guide" title="Download this guide" onClick={()=>setSaving(true)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19h14" /></svg></button>
        {saving && <div ref={words} hidden><div>{pages ? leftBody : <p>{leftBody}</p>}</div><div>{rightWords}</div></div>}
        <div className="support-reader__flight" data-reader-flight>
          <div className="support-reader__case-position"><div className="support-reader__case" data-reader-case aria-hidden="true">
            <div className="support-reader__case-front">{art}</div>
            <div className="support-reader__case-spine"><span>{book.title}</span></div>
          </div></div>
          <div className="support-reader__spread" data-reader-spread>
            <div className="support-reader__board" />
            <section className="support-reader__page support-reader__page--right">{single ? <>
              <div className="support-reader__words" key={page} tabIndex={0}>
                <div hidden={page !== 1}>{title}{page === 1 && leftWords}</div>
                {page === 2 && rightWords}
              </div>
              <nav className="support-reader__pager" aria-label="Book pages">
                <button type="button" disabled={page === 1} onClick={()=>setPage(1)} aria-label="Previous page">←</button>
                <span aria-live="polite" aria-atomic="true">Page {page} of 2</span>
                <button type="button" disabled={page === 2} onClick={()=>setPage(2)} aria-label="Next page">→</button>
              </nav>
            </> : <>{rightWords}<span className="support-reader__folio">2</span></>}</section>
            <div className="support-reader__leaf" data-reader-leaf>
              <div className="support-reader__side support-reader__side--front" aria-hidden="true">{art}<i data-reader-shade /></div>
              <div className="support-reader__side support-reader__side--back">{single ? <section className="support-reader__page support-reader__page--left" aria-hidden="true" /> : <section className="support-reader__page support-reader__page--left">{title}{leftWords}<span className="support-reader__folio">1</span></section>}</div>
            </div>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
