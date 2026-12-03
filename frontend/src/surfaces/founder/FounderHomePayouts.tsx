import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Dialog } from 'radix-ui';
import { HomeHead } from './FounderHomeHead.js';
import { FounderHomeMenu, type HomePage } from './FounderHomeMenu.js';
import { YourMoney, buildMoneyReveal } from './FounderHomePayoutsBalance.js';
import { Copy, liveGsap, settleOnto, type Timeline } from './FounderHomeScreens.js';
import type { MoneyShareId } from './founder-home-data.js';
import { PAYOUT_SETUP_POINTS, STRIPE_DASHBOARD_URL } from './founder-payouts-data.js';
import { shareWords, useHomeKit } from './home-kit.js';
import './founder-payouts.css';
import { PageRail } from './FounderHomePageRail.js';

/*
 * Payouts, the side menu's last page: how much is the founder's (projected,
 * available, and what they've withdrawn), how they get paid (straight to
 * their own Stripe, and how each sale splits) and when (once the product
 * ships, in six steps). Until payouts are set up, the page waits dimmed under
 * a card that sends the founder to Stripe. A pitch build has no Stripe to send
 * them to, so the card goes straight on to "You're all set to get paid!", as
 * the Founder Flow's payouts step does. Positions are reference pixels from the
 * 2000 × 1239 designs.
 */

type Vars = Record<string, unknown>;
interface Gsap {
  to: (target: unknown, vars: Vars) => unknown;
  fromTo: (target: unknown, from: Vars, to: Vars) => unknown;
  set: (target: unknown, vars: Vars) => void;
  timeline: (vars?: Vars) => Timeline;
}
const gsapNow = () => liveGsap() as unknown as Gsap | null;

const ART = '/assets/founder-home';

/* Set up once a visit, so the card isn't asked for again on every return to the page. */
const readyKey = (campaignId: string) => `proovd:founder-home:${campaignId}:payouts`;
function payoutsReady(campaignId: string) {
  try {
    return window.sessionStorage.getItem(readyKey(campaignId)) === 'ready';
  } catch {
    return false;
  }
}
function rememberReady(campaignId: string) {
  try {
    window.sessionStorage.setItem(readyKey(campaignId), 'ready');
  } catch {
    // Nothing to keep it in; the card comes back on the next visit.
  }
}

/** Each cake as drawn, and where its percent and words sit under it. */
const CAKES: Record<MoneyShareId, { art: string; x: number; y: number; w: number; h: number; pct: number; word: number }> = {
  founder: { art: 'payout-cake-founder.webp', x: 288.4, y: 426.8, w: 297.5, h: 278.5, pct: 324, word: 451 },
  creators: { art: 'payout-cake-creators.webp', x: 898.9, y: 540.9, w: 261.8, h: 152.7, pct: 918, word: 1047 },
  proovd: { art: 'payout-cake-proovd.webp', x: 1451.2, y: 626.3, w: 260.7, h: 60.1, pct: 1492, word: 1592 },
};
/** The bar's three lengths as drawn: the smallest share is given room for its words. */
const BAR: Record<MoneyShareId, { x: number; w: number; base: number; size: number }> = {
  founder: { x: 207, w: 831, base: 52, size: 22.9 },
  creators: { x: 1043, w: 524, base: 50, size: 21.7 },
  proovd: { x: 1573, w: 160, base: 50, size: 21.7 },
};

function ArrowUpRight() {
  return <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 9.5 9.5 2.5M4 2.5h5.5V8" /></svg>;
}
function ArrowLeft() {
  return <svg viewBox="0 0 24 20" aria-hidden="true"><path d="M23 10H2M10.5 1.5 2 10l8.5 8.5" /></svg>;
}
function StripeMark() {
  return <svg className="home-setup__mark" viewBox="0 0 40 37" aria-hidden="true">
    <rect width="40" height="37" rx="5" />
    <text x="20" y="29.2" textAnchor="middle">S</text>
  </svg>;
}
function PointIcon({ icon }: { icon: (typeof PAYOUT_SETUP_POINTS)[number]['icon'] }) {
  if (icon === 'bank') return <svg className="home-setup__icon home-setup__icon--bank" viewBox="0 0 32 28" aria-hidden="true"><path d="M2.5 10 16 2.5 29.5 10ZM6 13.5v8.5M11.3 13.5v8.5M16 13.5v8.5M20.7 13.5v8.5M26 13.5v8.5M2.5 25.5h27" /></svg>;
  if (icon === 'id') return <svg className="home-setup__icon home-setup__icon--id" viewBox="0 0 33 26" aria-hidden="true"><rect x="1.5" y="1.5" width="30" height="23" rx="4" /><circle cx="10.5" cy="10.5" r="3" /><path d="M5.8 19.5c.8-2.6 2.6-4 4.7-4s3.9 1.4 4.7 4M19.5 9.5h7.5M19.5 14.5h7.5" /></svg>;
  return <svg className="home-setup__icon home-setup__icon--lock" viewBox="0 0 25 29" aria-hidden="true"><rect x="2" y="12.5" width="21" height="15" rx="4" /><path d="M6.5 12.5V8.3a6 6 0 0 1 12 0v4.2" /></svg>;
}

/**
 * A real account's own Stripe setup, on the same card (a Creator's, 2026-11-29:
 * the owner wanted their payouts page to be the Founder's). The button opens
 * their Stripe instead of the sample's stand-in "all set"; what Stripe needs or
 * is doing, or why it couldn't be opened, takes the note's place.
 */
export interface StripeSetup {
  /** The button's words: "Setup with Stripe", "Finish with Stripe", "Opening Stripe…". */
  label: string;
  /** Opens Stripe; absent while there's nothing to do there (still being read, or under review). */
  onStart?: () => void;
  /** Where to ask a person instead, when Stripe has restricted the account. */
  contact?: string;
  /** What Stripe needs or is doing, or why it couldn't open. */
  status?: string | null;
  /** The status is a problem, said out loud. */
  alert?: boolean;
}

export function FounderPayoutsScreen({ campaignId, shopName, onPage, onBack, stripe }: {
  campaignId: string;
  shopName: string;
  onPage: (page: HomePage) => void;
  /** Leaves the page without setting up, for wherever the founder came from. */
  onBack: () => void;
  /** An account not yet set up with Stripe: the setup card stays up, its button opening their own Stripe. */
  stripe?: StripeSetup;
}) {
  if (stripe) return <PayoutsPage campaignId={campaignId} shopName={shopName} onPage={onPage} ready={false} onSetUp={() => undefined} onBack={onBack} stripe={stripe} />;
  return <SamplePayoutsScreen campaignId={campaignId} shopName={shopName} onPage={onPage} onBack={onBack} />;
}

function SamplePayoutsScreen({ campaignId, shopName, onPage, onBack }: {
  campaignId: string;
  shopName: string;
  onPage: (page: HomePage) => void;
  onBack: () => void;
}) {
  const setUpBefore = useHomeKit().payouts.alreadySetUp ?? false;
  const [ready, setReady] = useState(() => setUpBefore || payoutsReady(campaignId));
  const [allSet, setAllSet] = useState(false);
  const setUp = () => {
    rememberReady(campaignId);
    setReady(true);
    setAllSet(true);
  };
  if (allSet) return <PayoutsAllSet onDone={() => setAllSet(false)} />;
  return <PayoutsPage campaignId={campaignId} shopName={shopName} onPage={onPage} ready={ready} onSetUp={setUp} onBack={onBack} />;
}

function PayoutsPage({ campaignId, shopName, onPage, ready, onSetUp, onBack, stripe }: {
  campaignId: string;
  shopName: string;
  onPage: (page: HomePage) => void;
  ready: boolean;
  onSetUp: () => void;
  onBack: () => void;
  stripe?: StripeSetup;
}) {
  const root = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lit, setLit] = useState<MoneyShareId | null>(null);
  const { split: PAYOUT_SPLIT, fee: STRIPE_CARD_FEE, whenTitle, steps: PAYOUT_STEPS, stepNow: PAYOUT_STEP_NOW } = useHomeKit().payouts;
  // Whose page this is, said on its root as Money Raised says it: the Founder's own phone sizes are theirs alone.
  const creatorKit = !!useHomeKit().head;

  useEffect(() => {
    if (!root.current) return;
    return watchPayouts(root.current, ready);
  }, [ready]);

  // Pointing at a cake or its part of the bar gives the cake a little hop and lights both.
  const hop = (id: MoneyShareId) => {
    setLit(id);
    const cake = root.current?.querySelector(`.home-pay__cake--${id} img`);
    if (cake) gsapNow()?.fromTo(cake, { y: 0, rotation: 0 }, { keyframes: [{ y: -16, rotation: -4, duration: 0.16, ease: 'power2.out' }, { y: 0, rotation: 2, duration: 0.2, ease: 'power2.in' }, { rotation: 0, duration: 0.25, ease: 'back.out(3)' }] });
  };

  return <div className="home home--payouts" ref={root} data-kit={creatorKit ? 'creator' : undefined}>
    <PageRail />
    <div className="home__stage home__stage--payouts">
      <div className="home__pins">
        <HomeHead campaignId={campaignId} shopName={shopName} menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
        <div className="home__dock">
          <a className="home__help" href="/support" aria-label="Get help"><span>?</span></a>
        </div>
        <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page="payouts" onPage={onPage} />
      </div>

      {/* The page's own name, for whoever reads it by headings; its questions are the visible titles. */}
      <h1 className="sr-only">Payouts</h1>
      <section className="home-pay home-pay--money" aria-label="How much you have">
        <YourMoney />
      </section>

      <section className="home-pay home-pay--how" aria-label="How you get paid">
        <Copy x={201} base={201} size={20.9} weight={400} className="home-pay__kicker">“How do I get paid?”</Copy>
        <h2 className="home-pay__title">Straight to your own Stripe account.</h2>
        <a className="home-pay__stripe" href={STRIPE_DASHBOARD_URL} target="_blank" rel="noreferrer">Open Stripe<ArrowUpRight /></a>
        <Copy x={207} base={348} size={22.4} weight={400} className="home-pay__sub">Stripe sends it on to your bank. Proovd never holds your money.</Copy>
        <ul className="home-pay__cakes" aria-label="How each sale splits">
          {PAYOUT_SPLIT.map(slice => {
            const cake = CAKES[slice.id];
            return <li
              key={slice.id}
              className={`home-pay__cake home-pay__cake--${slice.id}${lit === slice.id ? ' is-lit' : ''}`}
              style={{ '--x': cake.x, '--y': cake.y, '--w': cake.w, '--h': cake.h } as CSSProperties}
              onPointerEnter={() => hop(slice.id)}
              onPointerLeave={() => setLit(null)}
            >
              <img src={`${ART}/${cake.art}`} alt="" draggable={false} />
              <Copy x={cake.pct - cake.x} base={795 - cake.y} size={51.2} weight={700} className="home-pay__pct" countTo={slice.share}>{`${slice.share}%`}</Copy>
              <Copy x={cake.word - cake.x} base={795 - cake.y} size={29.5} weight={400} className="home-pay__word">{slice.label}</Copy>
            </li>;
          })}
        </ul>
        <div className="home-pay__bar" role="img" aria-label={PAYOUT_SPLIT.map(slice => `${slice.bar} ${slice.share}%`).join(', ')}>
          {PAYOUT_SPLIT.map(slice => {
            const part = BAR[slice.id];
            return <span
              key={slice.id}
              className={`home-pay__part home-pay__part--${slice.id}${lit === slice.id ? ' is-lit' : ''}`}
              style={{ '--x': part.x, '--w': part.w } as CSSProperties}
              onPointerEnter={() => hop(slice.id)}
              onPointerLeave={() => setLit(null)}
            >
              <Copy x={part.x === 207 ? 28 : 24} base={part.base} size={part.size} weight={700} className="home-pay__part-label">{`${slice.bar} ${slice.share}%`}</Copy>
            </span>;
          })}
        </div>
        <Copy x={207} base={1069} size={20.4} weight={400} className="home-pay__foot">{STRIPE_CARD_FEE}</Copy>
      </section>

      <section className="home-pay home-pay--when" aria-label="When you get paid">
        <div className="home-pay__card">
          <Copy x={58} base={472 - 385} size={28.8} weight={400} className="home-pay__kicker home-pay__kicker--soft">“When do I get paid?”</Copy>
          <h2 className="home-pay__title home-pay__title--when">{whenTitle}</h2>
          <ol className="home-pay__steps">
            {PAYOUT_STEPS.map((step, index) => <li
              key={step.title}
              className={`home-pay__step${index <= PAYOUT_STEP_NOW ? ' is-done' : ''}${index === PAYOUT_STEP_NOW ? ' is-now' : ''}`}
              style={{ '--col': index < 3 ? 0 : 1 } as CSSProperties}
              aria-current={index === PAYOUT_STEP_NOW ? 'step' : undefined}
            >
              <span className="home-pay__num" aria-hidden="true">{index + 1}</span>
              <span className="home-pay__step-title">{step.title}</span>
              <span className="home-pay__step-detail">{step.detail}</span>
              {index === PAYOUT_STEP_NOW && <span className="home-pay__now">Now</span>}
            </li>)}
          </ol>
        </div>
      </section>
    </div>
    {!ready && <SetupPayouts onSetUp={onSetUp} onBack={onBack} stripe={stripe} />}
  </div>;
}

/** The card that asks for payouts to be set up, over the dimmed page. */
function SetupPayouts({ onSetUp, onBack, stripe }: { onSetUp: () => void; onBack: () => void; stripe?: StripeSetup | undefined }) {
  const overlay = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const setupButton = useRef<HTMLButtonElement>(null);
  const leaving = useRef(false);

  // It arrives with a little bounce: the card rises and settles, then its lines and the button follow.
  useLayoutEffect(() => {
    const gsap = gsapNow();
    const box = frame.current;
    if (!gsap || !box || !overlay.current) return;
    const all = (selector: string) => Array.from(box.querySelectorAll(selector));
    const timeline = gsap.timeline({ defaults: { ease: 'expo.out' } });
    timeline
      .fromTo(overlay.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, ease: 'power2.out' }, 0)
      .fromTo(all('.home-setup__card'), { opacity: 0, y: 70, scale: 0.92, rotation: -2 }, { opacity: 1, y: 0, scale: 1, rotation: 0, duration: 0.85, ease: 'back.out(1.5)', clearProps: 'transform' }, 0.08)
      .fromTo(all('.home-setup__title'), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.7, clearProps: 'transform' }, 0.22)
      .fromTo(all('.home-setup__point'), { autoAlpha: 0, x: -30 }, { autoAlpha: 1, x: 0, duration: 0.6, stagger: 0.08, clearProps: 'transform' }, 0.34)
      // Opacity alone, not visibility: the button takes the focus as the card opens.
      .fromTo(all('.home-setup__stripe'), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, clearProps: 'transform' }, 0.55)
      .fromTo(all('.home-setup__note, .home-setup__back'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, stagger: 0.08 }, 0.7);
    return () => timeline.kill();
  }, []);

  // A press squashes the button; the card lifts away and the dimness turns to white for the next screen.
  const setUp = () => {
    // A real account's: the press, then off to their own Stripe; the card stays until the page goes.
    if (stripe) {
      gsapNow()?.fromTo(setupButton.current, { scale: 1 }, { keyframes: [{ scale: 0.95, duration: 0.09 }, { scale: 1.02, duration: 0.14 }, { scale: 1, duration: 0.1 }] });
      stripe.onStart?.();
      return;
    }
    if (leaving.current) return;
    leaving.current = true;
    const gsap = gsapNow();
    const box = frame.current;
    if (!gsap || !box || !overlay.current) {
      onSetUp();
      return;
    }
    gsap.timeline({ defaults: { ease: 'power2.inOut' }, onComplete: onSetUp })
      .fromTo(setupButton.current, { scale: 1 }, { keyframes: [{ scale: 0.95, duration: 0.09 }, { scale: 1.02, duration: 0.14 }, { scale: 1, duration: 0.1 }] }, 0)
      .to(box.querySelectorAll('.home-setup__card, .home-setup__back'), { autoAlpha: 0, y: -40, scale: 0.96, duration: 0.4, ease: 'power2.in', stagger: 0.04 }, 0.24)
      .to(overlay.current, { backgroundColor: 'rgba(255, 255, 255, 1)', backdropFilter: 'blur(0px)', duration: 0.45 }, 0.34);
  };

  return <Dialog.Root open onOpenChange={open => { if (!open) onBack(); }}>
    <Dialog.Overlay forceMount ref={overlay} className="home-setup__overlay" />
    <Dialog.Content
      forceMount
      className="home-setup"
      aria-describedby={undefined}
      // The card takes the focus, not its button, so nothing on it looks pressed as it opens; Tab reaches the button next.
      onOpenAutoFocus={event => { event.preventDefault(); (event.currentTarget as HTMLElement | null)?.focus({ preventScroll: true }); }}
      onInteractOutside={event => event.preventDefault()}
    >
      <div className="home-setup__frame" ref={frame}>
        <div className="home-setup__card">
          <Dialog.Title className="home-setup__title"><span>Setup payouts</span></Dialog.Title>
          <ul className="home-setup__points">
            {PAYOUT_SETUP_POINTS.map((point, index) => <li key={point.icon} className="home-setup__point" style={{ '--row': index } as CSSProperties}>
              <PointIcon icon={point.icon} />
              <p>{point.text}</p>
            </li>)}
          </ul>
          {stripe?.contact
            ? <a className="home-setup__stripe" href={stripe.contact}>Contact Proovd</a>
            : <button type="button" ref={setupButton} className="home-setup__stripe" onClick={setUp} disabled={stripe ? !stripe.onStart : undefined}><StripeMark />{stripe?.label ?? 'Setup with Stripe'}</button>}
          {stripe?.status
            ? <p className="home-setup__note is-status" role={stripe.alert ? 'alert' : 'status'}>{stripe.status}</p>
            : <p className="home-setup__note">US bank accounts only, for now.</p>}
        </div>
        <button type="button" className="home-setup__back" onClick={onBack}><ArrowLeft />Back</button>
      </div>
    </Dialog.Content>
  </Dialog.Root>;
}

/** How long "You're all set" stays before Payouts opens, in milliseconds. */
const ALL_SET_HOLD = 2600;

/**
 * Back from Stripe: the piggy bank swells in, the line rises under it, and the
 * screen gives way to Payouts on its own; a click or a key gets there sooner.
 */
function PayoutsAllSet({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    const gsap = gsapNow();
    if (gsap && root.current) gsap.to(root.current, { autoAlpha: 0, duration: 0.35, ease: 'power2.in', onComplete: onDone });
    else onDone();
  };

  useLayoutEffect(() => {
    const gsap = gsapNow();
    const box = root.current;
    if (gsap && box) {
      gsap.timeline({ defaults: { ease: 'expo.out' } })
        .fromTo(box.querySelector('.home-paid__piggy'), { autoAlpha: 0, scale: 0.12 }, { autoAlpha: 1, scale: 1, duration: 1, ease: 'back.out(2.2)', clearProps: 'transform' }, 0)
        .fromTo(box.querySelector('.home-paid__title'), { autoAlpha: 0, y: 34 }, { autoAlpha: 1, y: 0, duration: 0.6, clearProps: 'transform' }, 0.55)
        .fromTo(box.querySelectorAll('.home-paid__logo, .home-paid__help'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.3);
    }
    // The screen itself takes the focus, so a key can move on without a button showing.
    box?.focus({ preventScroll: true });
    const timer = window.setTimeout(finish, ALL_SET_HOLD);
    return () => window.clearTimeout(timer);
    // `finish` only reads refs and the callback it was first given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div
    className="home-paid"
    ref={root}
    tabIndex={-1}
    onClick={finish}
    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') { event.preventDefault(); finish(); } }}
    role="status"
    aria-live="polite"
  >
    <img className="home-paid__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
    <a className="home-paid__help" href="/support" onClick={event => event.stopPropagation()}>Help</a>
    <h1 className="home-paid__title">You’re all set to get paid!</h1>
    <img className="home-paid__piggy" src="/assets/piggy-mint.webp" alt="" />
    <button type="button" className="home-paid__continue" onClick={finish}>Continue to Payouts</button>
  </div>;
}

/**
 * The page's scrolling: it settles onto each screen, each plays its arrival
 * the first time it's reached, and an open menu or the setup card holds the
 * page still. Behind the setup card the page waits as it is, without arriving.
 */
function watchPayouts(scroller: HTMLElement, ready: boolean): () => void {
  const wide = window.matchMedia?.('(min-width:901px)');
  const screens = Array.from(scroller.querySelectorAll<HTMLElement>('.home-pay'));
  const reveals = ready ? new Map(screens.map(screen => [screen, buildPayoutsReveal(screen)])) : new Map<HTMLElement, Timeline | null>();
  const arrival = typeof IntersectionObserver === 'undefined' || !ready ? null : new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      reveals.get(entry.target as HTMLElement)?.play();
      arrival?.unobserve(entry.target);
    });
  }, { root: scroller, rootMargin: '0px 0px -30% 0px' });
  screens.forEach(screen => arrival?.observe(screen));
  const held = () => Boolean(scroller.querySelector('.home-menu, .home-setup'));
  const stopSettling = settleOnto(scroller, {
    stops: () => screens.map(screen => screen.offsetTop),
    free: () => [],
    paused: () => !wide?.matches || held(),
  });
  return () => {
    arrival?.disconnect();
    stopSettling();
    reveals.forEach(reveal => reveal?.kill());
  };
}

/**
 * How: the words rise, the cakes drop in biggest first and bounce, each
 * percent counts up as its cake lands, and the bar fills left to right.
 * When: the card swells into place and the steps follow in order, the
 * current one last to settle, with its circle left gently pulsing.
 */
function buildPayoutsReveal(screen: HTMLElement): Timeline | null {
  const gsap = gsapNow();
  if (!gsap) return null;
  const all = (selector: string) => Array.from(screen.querySelectorAll<HTMLElement>(selector));
  if (screen.classList.contains('home-pay--money')) return buildMoneyReveal(screen);
  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
  if (screen.classList.contains('home-pay--how')) {
    timeline
      .fromTo(all('.home-pay__kicker, .home-pay__title, .home-pay__sub'), { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.07, clearProps: 'transform' }, 0)
      .fromTo(all('.home-pay__stripe'), { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'back.out(2.4)', clearProps: 'transform' }, 0.2)
      .fromTo(all('.home-pay__cake img'), { autoAlpha: 0, y: -90, rotation: -10 }, { autoAlpha: 1, y: 0, rotation: 0, duration: 0.9, stagger: 0.14, ease: 'bounce.out' }, 0.3)
      .fromTo(all('.home-pay__pct, .home-pay__word'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05, clearProps: 'transform' }, 0.62)
      .fromTo(all('.home-pay__part'), { scaleX: 0 }, { scaleX: 1, duration: 0.7, stagger: 0.12, ease: 'power3.out', clearProps: 'transform' }, 0.9)
      .fromTo(all('.home-pay__part-label'), { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.45, stagger: 0.12, clearProps: 'transform' }, 1.15)
      .fromTo(all('.home-pay__foot'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 }, 1.4);
    all('.home-pay__pct').forEach((node, index) => {
      const to = Number(node.dataset.to);
      const state = { value: 0 };
      node.textContent = '0%';
      timeline.fromTo(state, { value: 0 }, { value: to, duration: 0.9, ease: 'power2.out', onUpdate: () => { node.textContent = shareWords(state.value, to); } }, 0.62 + index * 0.14);
    });
  } else {
    timeline
      .fromTo(all('.home-pay__card'), { autoAlpha: 0, scale: 0.88, y: 40 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.9, clearProps: 'transform' }, 0)
      .fromTo(all('.home-pay__kicker, .home-pay__title'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08, clearProps: 'transform' }, 0.2)
      .fromTo(all('.home-pay__num'), { scale: 0 }, { scale: 1, duration: 0.55, stagger: 0.09, ease: 'back.out(2.6)', clearProps: 'transform' }, 0.38)
      .fromTo(all('.home-pay__step-title, .home-pay__step-detail'), { autoAlpha: 0, x: -18 }, { autoAlpha: 1, x: 0, duration: 0.55, stagger: 0.045, clearProps: 'transform' }, 0.42)
      .fromTo(all('.home-pay__now'), { autoAlpha: 0, x: 14 }, { autoAlpha: 1, x: 0, duration: 0.5, clearProps: 'transform' }, 0.9);
  }
  return timeline;
}
