/**
 * The checkout as a page of its own (2026-11-20).
 *
 * The owner: "the checkout form should not be a drawer and this shouldn't look
 * like proovd it should look simple and minimal and made by apple like the
 * campaign page template and should work with the founders own", and "the
 * checkout should have its full page". So Preorder takes the whole window
 * over. What shows is the Founder's own mark at the top with a quiet way back,
 * a hairline of progress, and one column holding the steps
 * (`CheckoutSteps.tsx`), in the campaign page's own colours and font
 * (`pageBrand.ts`, `checkout-page.css`). Nothing of Proovd's look is in it.
 *
 * ── A page, though the campaign page stays underneath ───────────────────────
 * The campaign page is still mounted under it, because the brand is read off
 * its frame; so this is a layer over the window and not a route of its own.
 * It is made to behave as a page does:
 *
 *  · Opening it adds an entry to the browser's history (`useCheckoutEntry`),
 *    so the browser's Back button returns to the campaign page, and Forward
 *    comes back here.
 *  · It scrolls as a page does, the whole window.
 *  · To assistive technology it is a dialog with a name: focus moves into it
 *    and stays in it, and goes back to where it was when it closes.
 *
 * ── Leaving it never asks, because it never loses anything ──────────────────
 * Escape, "Back to …" and the browser's Back button all go back to the
 * campaign page at once, on any step. What was typed is kept for the visit
 * (`CheckoutDraft`, held by whatever opened the checkout), so pressing Preorder
 * again finds it there. A question asked on the way out ("discard what you
 * typed?") would be the louder way to protect it; keeping it is the calmer one.
 * Only a card number is not kept: that is Stripe's field, never ours to hold.
 */

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Dialog } from 'radix-ui';
import { TEMPLATE_BRAND, type PageBrand } from '../../../surfaces/campaign-page/pageBrand.js';
import { CHECKOUT_STEPS, CheckoutSteps, type CheckoutDraft, type CheckoutStep, type CheckoutStepsProps } from './CheckoutSteps.js';
import './checkout-page.css';

/* ── Its place in the browser's history ────────────────────────────────────── */

/** Where the open checkout is kept: on the history entry it added, so Back takes it away and Forward brings it back. */
const ENTRY = 'proovdCheckout';

/**
 * The checkout's history entry. `open(what)` adds one, on the address the page
 * already has, that says what the checkout is open for (a plan's id); `at` is
 * that while the entry is the current one; `close()` goes back off it. The
 * browser's own Back button does the same as `close()`.
 */
export function useCheckoutEntry(): { at: string | null; open: (what: string) => void; close: () => void } {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as Record<string, unknown> | null;
  const held = state?.[ENTRY];
  const at = typeof held === 'string' ? held : null;
  const { pathname, search, hash } = location;
  // A press that has not reached the history yet: until it has, another press is the same press.
  const opening = useRef(false);
  useEffect(() => {
    opening.current = false;
  }, [location.key]);
  const open = useCallback(
    (what: string) => {
      // One checkout at a time: a second press while it is open, or on its way open, adds no second entry.
      if (at !== null || opening.current) return;
      opening.current = true;
      void navigate({ pathname, search, hash }, { state: { ...(state ?? {}), [ENTRY]: what } });
    },
    // `state` is read as it stands when the checkout opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [at, navigate, pathname, search, hash],
  );
  const close = useCallback(() => {
    if (at !== null) void navigate(-1);
  }, [at, navigate]);
  return { at, open, close };
}

/* ── The page ──────────────────────────────────────────────────────────────── */

/** `Omit` for each kind of steps apart, so a preview stays a preview. */
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type CheckoutPageProps = Without<CheckoutStepsProps, 'onStep' | 'onLeave' | 'product'> & {
  /** The product's name: where "Back to …" goes, and the text logo where there is no picture. */
  product: string;
  /** The Founder's logo, where their page has a picture for one. */
  logo?: { src: string; alt: string } | null;
  /** The text logo where it is not the product's name as written (the sample's is set in its own way). */
  wordmark?: string;
  /** The campaign page's brand; the template's own defaults without one. */
  brand?: PageBrand;
  /** Goes back to the campaign page. */
  onClose: () => void;
};

export function CheckoutPage(props: CheckoutPageProps) {
  const { product, logo, wordmark, brand = TEMPLATE_BRAND, onClose, ...steps } = props;
  const [step, setStep] = useState<CheckoutStep>('you');
  const column = useRef<HTMLElement>(null);
  const done = step === 'done' ? CHECKOUT_STEPS.length : CHECKOUT_STEPS.indexOf(step) + 1;
  // An Idea campaign's last step and saved page use the window's width: what it is on the left, the paying on the
  // right (the checkout remake, 2026-11-29). Steps 1 and 2 keep their one narrow column.
  const wide = !steps.preview && steps.model === 'idea' && (step === 'review' || step === 'done');

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Content
          className="co-page"
          data-wide={wide ? 'true' : undefined}
          // Everything under it is out of reach while it is open, and it says so.
          aria-modal="true"
          style={brand.vars as CSSProperties}
          data-brand-mode={brand.mode}
          data-brand-gradient={brand.gradient ? 'true' : undefined}
          // Its name is its title; nothing else describes the whole page.
          aria-describedby={undefined}
          // Focus starts on the column, so the first thing read is the step and not the way out of it.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            column.current?.focus();
          }}
          // It fills the window: there is no outside to press.
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <Dialog.Title className="co-sr">
            {steps.preview ? 'Preview: pre-order' : 'Pre-order'} {steps.reward.title}
          </Dialog.Title>

          <header className="co-top">
            <div className="co-top__inner">
              {logo ? <img className="co-logo" src={logo.src} alt={logo.alt} /> : <span className="co-logo co-logo--text">{wordmark ?? product}</span>}
              <button type="button" className="co-top__back" onClick={onClose}>
                Back to {product}
              </button>
            </div>
            {/* Decorative: the step is said in words in the column, which is what a screen reader reads. */}
            {/* Saved: the three parts close into one line. Finished, not a fourth step. */}
            <div className="co-progress" aria-hidden="true" data-finished={step === 'done' ? 'true' : undefined}>
              {CHECKOUT_STEPS.map((name, index) => (
                <span key={name} data-done={index < done ? 'true' : 'false'} />
              ))}
            </div>
          </header>

          <main className="co-main" ref={column} tabIndex={-1}>
            <CheckoutSteps {...steps} product={product} onLeave={onClose} onStep={setStep} />
          </main>

          {/* Proovd is named here, small and plain, and nowhere above but where the law's own words name it. */}
          <footer className="co-foot">
            <p>Pre-orders on this page are run by Proovd. Card details are handled by Stripe.</p>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ── From a button on a page that has no frame to press one in ─────────────── */

/**
 * A button that opens the checkout page, for a campaign page drawn here rather
 * than in a frame (`CampaignPage`, the older page). The button is the caller's,
 * so it looks like the page it is on; the checkout it opens wears the
 * template's defaults, there being no framed page to take a brand from.
 */
export function CheckoutPageButton({
  trigger,
  ...page
}: Without<CheckoutPageProps, 'onClose' | 'draft'> & {
  /** The button, given its press. */
  trigger: (open: () => void) => ReactElement;
}) {
  const entry = useCheckoutEntry();
  // Which button opened it: a page may show more than one, and only that one's checkout is open.
  const id = useId();
  const draft = useRef<CheckoutDraft>({});
  return (
    <>
      {trigger(() => entry.open(id))}
      {entry.at === id ? <CheckoutPage {...page} draft={draft.current} onClose={entry.close} /> : null}
    </>
  );
}
