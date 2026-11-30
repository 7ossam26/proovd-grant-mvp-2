import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FounderHomeMenu, type HomePage } from './FounderHomeMenu.js';
import { liveGsap } from './FounderHomeScreens.js';
import { SHOP_SECTIONS, ShopEditPage, type ShopSection } from './FounderHomeShopEdits.js';
import { useCampaignPageBridge, useFounderPageContent } from '../campaign-page/pageContent.js';
import { useHomeKit } from './home-kit.js';
import './founder-shop.css';
import { PageRail } from './FounderHomePageRail.js';

/*
 * Manage Shop: the same campaign page and editor the invite flow's campaign
 * reveal shows, filling the window, with "Edit my campaign" as it is there.
 * Hosted here (`host=home`), the editor also has a Pricing, FAQs & more button, which
 * opens this page's own screens for pricing, FAQs, updates and the community
 * link. Every edit, there or here, goes to the Proovd team for approval: the
 * first one says so in a toast, and both bars say "Updates not approved yet" after.
 * The homepage's menu button sits in each bar, which leaves room for it.
 */

/** How long the page has to say it's drawn before it's offered again. */
const LOAD_TIMEOUT = 18000;
/** How long the approval toast stays, unless closed. */
const TOAST_HOLD = 9000;

/**
 * Where a demo keeps the Founder's own page in the browser (the page's files keep their edits and their copy of
 * the content under the name they are opened with, `proovd-scope.js`): a name of its own, so that what is tried
 * in a demo is neither the sample campaign's nor carried into the Founder's real Manage Shop.
 */
export const DEMO_PAGE_SCOPE = 'demo';

const pendingKey = (campaignId: string) => `proovd:founder-home:${campaignId}:shop-pending`;
const targetKey = (campaignId: string) => `proovd:founder-home:${campaignId}:shop-target`;

/**
 * Where Manage Shop opens next (2026-11-29, the owner: Money Raised's tasks went to the setup flow): one of its own
 * screens, or the page in its editor. Said by the task as it opens Manage Shop, and read once as Manage Shop opens.
 */
export type ShopTarget = ShopSection | 'edit';
export function openShopAt(campaignId: string, target: ShopTarget) {
  write(() => window.sessionStorage, targetKey(campaignId), target);
}
function takeShopTarget(campaignId: string): ShopTarget | null {
  const said = read(() => window.sessionStorage, targetKey(campaignId));
  try { window.sessionStorage.removeItem(targetKey(campaignId)); } catch { /* nothing kept */ }
  return said === 'edit' || SHOP_SECTIONS.some(entry => entry.id === said) ? (said as ShopTarget) : null;
}
const toastKey = (campaignId: string) => `proovd:founder-home:${campaignId}:approval-toast`;
const read = (storage: () => Storage, key: string) => { try { return storage().getItem(key); } catch { return null; } };
const write = (storage: () => Storage, key: string, value: string) => { try { storage().setItem(key, value); } catch { /* this visit only */ } };

type Vars = Record<string, unknown>;
interface Gsap { fromTo: (target: unknown, from: Vars, to: Vars) => unknown; to: (target: unknown, vars: Vars) => unknown }
const gsapNow = () => liveGsap() as unknown as Gsap | null;

export function FounderShopScreen({ campaignId, onPage }: {
  campaignId: string;
  onPage: (page: HomePage) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  // In a Founder's demo the homepage is on the sample campaign, and the page shown is still their own (home-kit, `pageOf`).
  const theirs = useHomeKit().pageOf;
  // The page Proovd wrote from the Founder's setup, from approval for payment on. A read that fails is asked again
  // by itself before anything is said of it.
  const page = useFounderPageContent(theirs ?? campaignId, { again: 2 });
  // A real campaign's page opens only once it has been read. Until then, and if it could not be read, nothing
  // stands in for it: never the sample's page (the owner, 2026-11-20: "the campaign page should be the actual
  // campaign page the admin approved that is the founders not clipzy"). It used to open at once on whatever the
  // browser had, which is the sample's page when the read is slow or fails.
  const own = page.approved === true && page.content !== undefined;
  // The sample campaign's page is the page's own example: nothing is read for it.
  const example = page.approved === true && page.content === undefined;
  // A demo for a Founder with no page of their own yet (not approved) shows the sample's instead of a wait: there
  // is always a page to look round.
  const borrowed = theirs !== undefined && page.approved === false;
  const opened = own || example || borrowed;
  const scope = theirs !== undefined && own ? DEMO_PAGE_SCOPE : campaignId;
  const sendContent = useCampaignPageBridge(frame, own ? page.content : undefined);
  const notYet = theirs === undefined && page.approved === false;
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Opened from a task on Money Raised (2026-11-29): at the screen the task is about, once.
  const [target] = useState(() => takeShopTarget(campaignId));
  const [view, setView] = useState<'campaign' | 'manage'>(target && target !== 'edit' ? 'manage' : 'campaign');
  const [section, setSection] = useState<ShopSection>(target && target !== 'edit' ? target : 'pricing');
  // Edits waiting on approval: the editor's own (it reports how many) or this page's.
  const [editorEdits, setEditorEdits] = useState(0);
  const [shopEdited, setShopEdited] = useState(() => read(() => window.sessionStorage, pendingKey(campaignId)) === '1');
  const [toast, setToast] = useState(false);
  const pending = editorEdits > 0 || shopEdited;

  // The first edit ever says where edits go; after that the bars' chips say it.
  const edited = useCallback(() => {
    if (read(() => window.localStorage, toastKey(campaignId)) === 'seen') return;
    write(() => window.localStorage, toastKey(campaignId), 'seen');
    setToast(true);
  }, [campaignId]);
  const shopChanged = useCallback(() => {
    write(() => window.sessionStorage, pendingKey(campaignId), '1');
    setShopEdited(true);
    edited();
  }, [campaignId, edited]);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      const data = event.data as { type?: unknown; count?: unknown } | null;
      if (data?.type === 'proovd:campaign:ready') {
        setReady(true);
        setFailed(false);
        if (typeof data.count === 'number') setEditorEdits(data.count);
      }
      if (data?.type === 'proovd:campaign:edited') {
        if (typeof data.count === 'number') setEditorEdits(data.count);
        edited();
      }
      if (data?.type === 'proovd:campaign:manage') setView('manage');
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [edited]);

  // The editor shows the same chip as this page's bar.
  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:approval', pending }, window.location.origin);
  }, [ready, pending, view]);
  // A task about the page itself (its hero visual, its story) opens it in its editor, as Edit my campaign does.
  const editOpened = useRef(false);
  useEffect(() => {
    if (!ready || target !== 'edit' || editOpened.current) return;
    editOpened.current = true;
    frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:mode', mode: 'edit' }, window.location.origin);
  }, [ready, target]);

  useEffect(() => {
    if (ready || !opened) return;
    const timeout = window.setTimeout(() => setFailed(true), LOAD_TIMEOUT);
    return () => window.clearTimeout(timeout);
  }, [ready, opened, attempt]);
  // Could not be read, or could not be drawn: either way it says so, and Reload asks again for whichever it was.
  const stuck = failed || page.failed;
  const reload = () => {
    setFailed(false);
    if (page.failed) page.retry(); else setAttempt(value => value + 1);
  };

  return <div className="home home--shop" data-view={view}>
    <PageRail />
    <div className="home-shop__campaign" inert={view !== 'campaign'}>
      {/* 2026-11-16: no "being written" wait. Proovd writes the page while it
          approves the Founder for payment, so it is written by the time the
          dashboard is reached; a Founder not approved yet has no page to show. */}
      {notYet ? <div className="home-shop__loading" role="status">
        <img src="/assets/proovd-logo.svg" alt="Proovd" />
        <h1>Your campaign page opens once you’re approved.</h1>
        <p>It opens here as soon as Proovd approves your application for payment.</p>
      </div> : null}
      {opened && <iframe
        key={`${scope}:${attempt}`}
        ref={frame}
        className="home-shop__frame"
        title="Your campaign page and editor"
        allow="fullscreen"
        src={`/campaign-reference/editor.html?campaign=${encodeURIComponent(scope)}&host=home`}
        onLoad={() => { frame.current?.contentWindow?.postMessage({ type: 'proovd:campaign:ping' }, window.location.origin); sendContent(); }}
      />}
      {!notYet && !ready && <div className="home-shop__loading" role="status">
        <img src="/assets/proovd-logo.svg" alt="Proovd" />
        <h1>{stuck ? 'Your shop couldn’t open.' : 'Opening your shop…'}</h1>
        <p>{stuck ? 'Try loading it again. Your saved edits stay on this device.' : 'Your campaign page is on its way.'}</p>
        {stuck && <button type="button" onClick={reload}>Reload</button>}
      </div>}
    </div>
    {view === 'manage' && <ShopEditPage
      campaignId={campaignId}
      section={section}
      pending={pending}
      onSection={setSection}
      onDone={() => setView('campaign')}
      onEdited={shopChanged}
    />}
    <div className="home__pins home-shop__pins">
      <button type="button" className="home__toggle home-shop__toggle" ref={menuButton} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
        <img src="/assets/founder-home/sidebar-toggle.svg" alt="" />
      </button>
      <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page="shop" onPage={onPage} />
    </div>
    {toast && <ApprovalToast onClose={() => setToast(false)} />}
  </div>;
}

/** Said once, on the first edit: where edits go, and what comes back. */
function ApprovalToast({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const gsap = gsapNow();
    if (gsap && box.current) gsap.to(box.current, { autoAlpha: 0, y: 24, duration: 0.3, ease: 'power2.in', onComplete: onClose });
    else onClose();
  }, [onClose]);

  useLayoutEffect(() => {
    if (box.current) gsapNow()?.fromTo(box.current, { autoAlpha: 0, y: 40, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.8)', clearProps: 'transform' });
    const timer = window.setTimeout(close, TOAST_HOLD);
    return () => window.clearTimeout(timer);
  }, [close]);

  return <div className="home-shop-toast" ref={box} role="status" aria-live="polite">
    <span className="home-shop-toast__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg></span>
    <p><b>Edits go to the Proovd team for approval first.</b> You’ll get an email and a notification confirming your edit.</p>
    <button type="button" className="home-shop-toast__close" aria-label="Close" onClick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg></button>
  </div>;
}
