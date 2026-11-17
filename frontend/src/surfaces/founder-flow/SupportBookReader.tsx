import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { helpTopic } from './HelpDrawer.js';

export interface SupportBook { page:string; file:string; cover?:string; title:string; color:string }
export interface BookOrigin { x:number; y:number; height:number; spine:boolean }
/** A book's own two pages, for one that isn't a founder help topic. */
export interface BookPages { left:ReactNode; right:ReactNode }

/** What counts as the book: a click anywhere else closes it. */
const BOOK_PARTS = '.support-reader__page,.support-reader__board,.support-reader__side,.support-reader__case,.support-reader__close';

/** Reference choreography: lift/fly 560ms, open the cover 640ms;
 * close the cover 520ms, then turn and fly back to its shelf in 560ms. */
export function SupportBookReader({book,origin,param,onClose,returnTarget,returnSpine=true,face,pages,single=false,className}: {
  book:SupportBook; origin:BookOrigin; param:string; onClose:()=>void; returnTarget:()=>HTMLElement|null; returnSpine?:boolean;
  /** Drawn in place of the cover image: a cover made on the page. */
  face?:ReactNode;
  /** The book's own pages, in place of its help topic and "Need a hand?". */
  pages?:BookPages;
  /** One page, for a narrow screen: the cover swings away and the page stays where the book landed, holding both pages' words. */
  single?:boolean;
  className?:string;
}) {
  const [element,setElement] = useState<HTMLDivElement|null>(null);
  const close = useRef<()=>void>(() => {});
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
  const leftWords = pages ? <div id="support-reader-description">{pages.left}</div> : <p id="support-reader-description">{topic.body}</p>;
  const rightWords = pages ? pages.right : <><h3>Need a hand?</h3><p>Contact Proovd support for help with this step.</p><a href={`/support?reference=${encodeURIComponent(param)}`}>Contact Proovd support</a></>;
  return <Dialog.Root open onOpenChange={open => {if(!open)close.current();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="support-reader__scrim" />
      {/* The content box covers the screen (Radix gives it pointer events), so a click
          beside the book lands on it rather than "outside": anything but the book
          itself closes it, as the X does. */}
      <Dialog.Content ref={setElement} className={className ? `support-reader ${className}` : 'support-reader'} data-single={single || undefined} style={{'--book-color':book.color} as CSSProperties} aria-describedby="support-reader-description" onCloseAutoFocus={event=>{event.preventDefault();returnTarget()?.focus();}}
        onClick={event=>{if(!(event.target as Element).closest(BOOK_PARTS))close.current();}}>
        <button className="support-reader__close" type="button" aria-label="Close book" onClick={()=>close.current()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        <div className="support-reader__flight" data-reader-flight>
          <div className="support-reader__case-position"><div className="support-reader__case" data-reader-case aria-hidden="true">
            <div className="support-reader__case-front">{art}</div>
            <div className="support-reader__case-spine"><span>{book.title}</span></div>
          </div></div>
          <div className="support-reader__spread" data-reader-spread>
            <div className="support-reader__board" />
            <section className="support-reader__page support-reader__page--right">{single ? <>{title}{leftWords}{rightWords}</> : rightWords}<span className="support-reader__folio">{single ? 1 : 2}</span></section>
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
