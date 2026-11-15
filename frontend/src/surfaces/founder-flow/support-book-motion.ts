/** The cover/spine geometry and easing are adapted from the supplied bookshelf.html. */
export const BOOK_DELAY_MS = 1000;
/** Phones: the page settles a moment longer before the guide flies in. */
export const BOOK_DELAY_PHONE_MS = 1500;
export const BOOK_HOLD_MS = 2500;
export const BOOK_ENTER_MS = 420;
export const BOOK_RETURN_MS = 600;
/** Phones with reduced motion: long enough to read the title on the big cover, and no longer. */
export const BOOK_HOLD_PHONE_MS = 1200;
/** Phones: the guide's one unbroken flight, off the left edge, over the middle and into the corner. */
export const BOOK_FLIGHT_PHONE_MS = 1900;
/** Points sampled along the flight; the arc is drawn through them. */
const FLIGHT_STEPS = 48;
/** Share of the flight after which the big cover is on its way down and no longer the thing to tap. */
const FLIGHT_LEAVES_MIDDLE = .68;
/** Phones: how far each earlier guide peeks out from under the newest cover. */
const PEEK = 8;
/** Phones: a tapped pile spreads into a row of whole covers above the corner. */
const SPREAD_GAP = 10;
const SPREAD_LIFT = 56;
const SPREAD_MS = 360;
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
  let spreadOut = false;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  /*
    Phones (support-bookshelf.css sets `--book-rest: cover` there): the cover
    anchor is a big box in the middle of the screen, so the guide comes in big
    where its title can be read, then shrinks into the corner and rests there
    face-out (earlier guides peek out from under it) instead of turning to its
    spine. Elsewhere the anchor sits over the shelf and nothing changes.
  */
  const coverRest = () => getComputedStyle(root).getPropertyValue('--book-rest').trim() === 'cover';
  const pose = (index: number, front: boolean) => {
    const book = books[index]!;
    const width = book.offsetWidth, height = book.offsetHeight;
    if (front) {
      const shelf = root.getBoundingClientRect(), cover = anchor.getBoundingClientRect();
      // The book stands centred on the shelf and scales from its bottom edge,
      // so these put its bottom centre on the anchor's.
      const x = cover.left + cover.width / 2 - (shelf.left + shelf.width / 2);
      return { x, y:cover.bottom - shelf.bottom, scale:anchor.offsetHeight / height, turn:0 };
    }
    if (coverRest()) {
      // Resting: a pile, the newest on top. Spread: a row of whole covers,
      // each wide enough for its own fingertip, lifted clear of Back.
      const behind = books.length - 1 - index;
      return spreadOut
        ? { x:-behind * (width + SPREAD_GAP), y:-SPREAD_LIFT, scale:1, turn:0 }
        : { x:-behind * PEEK, y:0, scale:1, turn:0 };
    }
    const slot = -root.clientWidth * .2 + index * (width * .12 + 1);
    return { x:slot, y:0, scale:1, turn:90 };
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
      placeHit(index);
    });
  }
  /** The tap target for a resting book: the whole cover on phones, the spine elsewhere. */
  function placeHit(index: number) {
    const hit = root.querySelector<HTMLElement>(`[data-spine-hit="${index}"]`);
    if (!hit) return;
    const width = books[index]!.offsetWidth;
    const across = coverRest() ? width : width * .12;
    const p = pose(index,false);
    hit.style.left = `calc(50% + ${p.x - across / 2}px)`;
    hit.style.width = `${Math.max(12,across)}px`;
    hit.style.bottom = `${-p.y}px`;
  }
  /** Phones: spreads the resting pile into a row of covers, or gathers it back. */
  function spread(on: boolean) {
    if (spreadOut === on || (on && !coverRest())) return;
    const from = books.map((_book,index) => pose(index,false));
    spreadOut = on;
    books.forEach((book,index) => {
      setPose(index,false);
      placeHit(index);
      void animate(book,[{transform:outer(from[index]!)},{transform:outer(pose(index,false))}],SPREAD_MS,MOVE);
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
      animate(box,[{transform:inner(book,from.turn)},{transform:inner(book,to.turn)}],BOOK_RETURN_MS,MOVE),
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
    timer = setTimeout(() => { void shelve(); },coverRest() ? BOOK_HOLD_PHONE_MS : BOOK_HOLD_MS);
  }
  /*
    Phones: one flight that never stops. The guide sweeps in from off the
    left edge, a little low, rises to the middle of the screen at full size
    (slowing there so its title can be read, without pausing), then curves
    down and shrinks into its corner. The arc is two curves that meet level at
    the middle; the book leans into the turn and swings round in depth as it
    comes in.
  */
  async function fly() {
    if (disposed || interrupted || featured === null) return;
    const book = books[featured]!, box = book.querySelector<HTMLElement>('[data-book-box]')!;
    const mid = pose(featured,true), end = pose(featured,false);
    const shelf = root.getBoundingClientRect();
    const startScale = mid.scale * .8;
    const start = {
      x:-(shelf.left + shelf.width / 2) - book.offsetWidth * startScale / 2 - 24,
      y:window.innerHeight * .92 - shelf.bottom,
      scale:startScale,
    };
    const rise = { x:start.x + (mid.x - start.x) * .5, y:mid.y };
    const fall = { x:mid.x + (end.x - mid.x) * .55, y:mid.y };
    const curve = (a: number, c: number, b: number, t: number) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
    const between = (a: number, b: number, t: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);
    const smooth = (t: number) => t * t * (3 - 2 * t);
    // Time to distance along the arc: quick off the edge, slow over the middle, settling into the corner.
    const hermite = (t: number, p0: number, p1: number, m0: number, m1: number) =>
      (2 * t ** 3 - 3 * t ** 2 + 1) * p0 + (t ** 3 - 2 * t ** 2 + t) * .5 * m0 + (-2 * t ** 3 + 3 * t ** 2) * p1 + (t ** 3 - t ** 2) * .5 * m1;
    const along = (s: number) => s < .5 ? hermite(s / .5,0,.5,1.4,.4) : hermite((s - .5) / .5,.5,1,.4,0);
    const at = (u: number) => {
      if (u <= .5) {
        const t = u / .5;
        return { x:curve(start.x,rise.x,mid.x,t), y:curve(start.y,rise.y,mid.y,t), scale:between(start.scale,mid.scale,t), lean:-10 * (1 - t) ** 2, swing:-28 * (1 - t) };
      }
      const t = (u - .5) / .5;
      return { x:curve(mid.x,fall.x,end.x,t), y:curve(mid.y,fall.y,end.y,t), scale:between(mid.scale,end.scale,smooth(t)), lean:6 * Math.sin(Math.PI * t), swing:0 };
    };
    const steps = Array.from({ length:FLIGHT_STEPS + 1 },(_v,i) => i / FLIGHT_STEPS);
    const points = steps.map(s => at(along(s)));
    setPhase('entering'); setPose(featured,false);
    timer = setTimeout(() => { if (!disposed && !interrupted) setPhase('returning'); },BOOK_FLIGHT_PHONE_MS * FLIGHT_LEAVES_MIDDLE);
    await Promise.all([
      animate(book,points.map((p,i) => ({ offset:steps[i],transform:`translate(${p.x}px, ${p.y}px) rotate(${p.lean}deg) scale(${p.scale})` })),BOOK_FLIGHT_PHONE_MS,'linear'),
      animate(box,points.map((p,i) => ({ offset:steps[i],transform:inner(book,p.swing) })),BOOK_FLIGHT_PHONE_MS,'linear'),
    ]);
    if (disposed || interrupted) return;
    clearTimeout(timer);
    setPhase('shelved'); setPose(featured,false); placeHit(featured);
  }
  layout(); setPhase(phase);
  if (featured !== null) timer = setTimeout(() => { void (coverRest() && !reduced ? fly() : enter()); },coverRest() ? BOOK_DELAY_PHONE_MS : BOOK_DELAY_MS);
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
  return Object.assign(dispose, {
    settle: () => {
      interrupted = true;
      clearTimeout(timer);
      animations.forEach(animation => animation.cancel());
      spreadOut = false;
      setPhase('shelved');
      books.forEach((_book,index) => { setPose(index,false); placeHit(index); });
    },
    spread,
  });
}
