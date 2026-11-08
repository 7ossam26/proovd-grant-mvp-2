/** The cover/spine geometry and easing are adapted from the supplied bookshelf.html. */
export const BOOK_DELAY_MS = 1000;
export const BOOK_HOLD_MS = 2500;
export const BOOK_ENTER_MS = 420;
export const BOOK_RETURN_MS = 600;
type Phase = 'waiting' | 'entering' | 'featured' | 'returning' | 'shelved';
const MOVE = 'cubic-bezier(.3, 0, .05, 1)';
const ENTER = 'cubic-bezier(.2, 0, 0, 1)';

export function supportBookMotion(root: HTMLElement, featured: number | null, onPhase: (phase: Phase) => void) {
  const books = Array.from(root.querySelectorAll<HTMLElement>('[data-support-book]'));
  const anchor = root.querySelector<HTMLElement>('[data-cover-anchor]')!;
  const animations = new Set<Animation>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let interrupted = false;
  let phase: Phase = featured === null ? 'shelved' : 'waiting';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const pose = (index: number, front: boolean) => {
    const book = books[index]!;
    const width = book.offsetWidth, height = book.offsetHeight;
    const slot = -root.clientWidth * .2 + index * (width * .12 + 1);
    const rise = root.getBoundingClientRect().bottom - anchor.getBoundingClientRect().bottom;
    return { x:front ? 0 : slot, y:front ? -rise : 0, scale:front ? anchor.offsetHeight / height : 1, turn:front ? 0 : 90 };
  };
  const outer = (p: ReturnType<typeof pose>) => `translate(${p.x}px, ${p.y}px) scale(${p.scale})`;
  const inner = (book: HTMLElement, angle: number) => `translateZ(${-book.offsetWidth * .06}px) rotateY(${angle}deg)`;
  function setPhase(next: Phase) { phase = next; root.dataset.bookPhase = next; onPhase(next); }
  function setPose(index: number, front: boolean) {
    const book = books[index]!, p = pose(index, front);
    book.style.transform = outer(p);
    book.querySelector<HTMLElement>('[data-book-box]')!.style.transform = inner(book,p.turn);
    book.style.opacity = index === featured && phase === 'waiting' ? '0' : '1';
  }
  function layout() {
    books.forEach((book,index) => {
      const width = book.offsetWidth, height = book.offsetHeight, thickness = width * .12;
      const pivot = (thickness - width) / 4;
      const box = book.querySelector<HTMLElement>('[data-book-box]')!;
      box.style.transformOrigin = `${width / 2 + pivot}px ${height / 2}px ${pivot}px`;
      book.querySelector<HTMLElement>('[data-book-front]')!.style.transform = `translateZ(${thickness / 2}px)`;
      const spine = book.querySelector<HTMLElement>('[data-book-spine]')!;
      spine.style.width = `${thickness}px`;
      spine.style.left = `${(width - thickness) / 2}px`;
      spine.style.transform = `rotateY(-90deg) translateZ(${width / 2}px)`;
      setPose(index,index === featured && (phase === 'featured' || phase === 'entering'));
      const hit = root.querySelector<HTMLElement>(`[data-spine-hit="${index}"]`);
      if (hit) { hit.style.left = `calc(50% + ${pose(index,false).x - thickness / 2}px)`; hit.style.width = `${Math.max(12,thickness)}px`; }
    });
  }
  function animate(element: HTMLElement, frames: Keyframe[], duration: number, easing: string) {
    if (reduced || !element.animate) return Promise.resolve();
    const animation = element.animate(frames,{ duration,easing,fill:'backwards' });
    animations.add(animation);
    return animation.finished.catch(() => {}).then(() => { animations.delete(animation); });
  }
  async function shelve() {
    if (disposed || interrupted || featured === null) return;
    const book = books[featured]!, box = book.querySelector<HTMLElement>('[data-book-box]')!;
    const from = pose(featured,true), to = pose(featured,false);
    setPhase('returning'); setPose(featured,false);
    await Promise.all([
      animate(book,[{transform:outer(from)},{transform:outer(to)}],BOOK_RETURN_MS,MOVE),
      animate(box,[{transform:inner(book,0)},{transform:inner(book,90)}],BOOK_RETURN_MS,MOVE),
    ]);
    if (!disposed && !interrupted) setPhase('shelved');
  }
  async function enter() {
    if (disposed || interrupted || featured === null) return;
    const book = books[featured]!, box = book.querySelector<HTMLElement>('[data-book-box]')!;
    const to = pose(featured,true), from = { ...to, x:to.x + root.clientWidth * .14, y:to.y + 24, scale:to.scale * .96 };
    setPhase('entering'); setPose(featured,true);
    await Promise.all([
      animate(book,[{transform:outer(from),opacity:0},{transform:outer(to),opacity:1}],BOOK_ENTER_MS,ENTER),
      animate(box,[{transform:inner(book,-12)},{transform:inner(book,0)}],BOOK_ENTER_MS,ENTER),
    ]);
    if (disposed || interrupted) return;
    setPhase('featured');
    timer = setTimeout(() => { void shelve(); },BOOK_HOLD_MS);
  }
  layout(); setPhase(phase);
  if (featured !== null) timer = setTimeout(() => { void enter(); },BOOK_DELAY_MS);
  const resize = () => {
    animations.forEach(animation => animation.finish());
    layout();
  };
  window.addEventListener('resize',resize);
  const dispose = () => {
    disposed = true;
    clearTimeout(timer);
    animations.forEach(animation => animation.cancel());
    window.removeEventListener('resize',resize);
  };
  // Opening a book takes ownership of the animation; do not let the intro timer
  // pull it back while the reader is open.
  return Object.assign(dispose, { settle: () => {
    interrupted = true;
    clearTimeout(timer);
    animations.forEach(animation => animation.cancel());
    setPhase('shelved');
    books.forEach((_book,index) => setPose(index,false));
  } });
}
