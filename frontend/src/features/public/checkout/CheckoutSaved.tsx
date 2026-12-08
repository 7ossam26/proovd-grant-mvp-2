/**
 * The pre-order terms sheet and the saved page of an Idea campaign's checkout (2026-11-29, the checkout remake).
 *
 * The owner: the old review step and saved page were "walls of text and 4 check marks … this will absolutely kill
 * conversion rates". The remake (approved from a mockup) says the money in three lines: nothing today, $3 only if the
 * goal is reached, the plan only when the app is out and working, unless they cancel. The full terms are one tap
 * away, in this sheet; the saved page repeats the three lines with today's checked off, gives the one way to check or
 * cancel, and keeps the record under Details. The two optional asks (the founder's updates, Proovd's monthly email)
 * live here now, each its own, nothing chosen until tapped, each with Undo.
 */

import { useEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import {
  saveOptionalConsent as defaultSaveConsent,
  type OptionalConsent,
  type PreorderSuccess,
  type PreorderTerms,
  type Quote,
} from './api.js';

/** "yo" → "yo plan"; a title that already says plan is left as it is. */
export const planLabel = (title: string): string => (/\bplan\b/i.test(title) ? title : `${title} plan`);

/** "$392.00" from "392.00": the page's money, with no "US". */
export const dollars = (amount: string): string => `$${amount}`;

/**
 * The full pre-order terms, over the page (one tap from "pre-order terms"). Drawn in place, inside the checkout, so
 * it wears the campaign's colours; Escape closes it alone, and focus goes back to what opened it.
 */
export function TermsSheet({ terms, open, onOpenChange }: { terms: PreorderTerms; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {open ? (
        <>
          <Dialog.Overlay className="co-sheet__backdrop" />
          <Dialog.Content className="co-sheet" aria-describedby={undefined}>
            <div className="co-sheet__head">
              <Dialog.Title className="co-sheet__title">{terms.title}</Dialog.Title>
              <Dialog.Close className="co-sheet__close" aria-label={`Close ${terms.title.toLowerCase()}`}>
                Close
              </Dialog.Close>
            </div>
            <div className="co-sheet__body">
              {terms.paragraphs.map((paragraph, index) => (
                <p key={index} className={index === 0 ? 'co-sheet__lead' : undefined}>
                  {paragraph.heading ? (
                    <>
                      <b>{paragraph.heading}</b>{' '}
                    </>
                  ) : null}
                  {paragraph.text}
                </p>
              ))}
            </div>
          </Dialog.Content>
        </>
      ) : null}
    </Dialog.Root>
  );
}

const CHECK = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12.6l3.3 3.2 6.8-7.4" /></svg>;
const SMALL_CHECK = <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.2 7.3 5.8 9.8 10.8 4.4" /></svg>;

/** Whether the page may move (the app's own switch and the person's own setting). */
const stillPlease = () =>
  typeof window === 'undefined' ||
  document.documentElement.classList.contains('no-motion') ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true ||
  typeof Element.prototype.animate !== 'function';

/** One optional ask on the saved page: its question, a one-tap yes, and what was said with Undo. */
function OptionalAsk({
  question,
  more,
  yes,
  said,
  onSave,
}: {
  question: string;
  more?: string;
  yes: string;
  said: string;
  onSave: (value: boolean) => Promise<boolean>;
}) {
  const [chosen, setChosen] = useState(false);
  const [failed, setFailed] = useState(false);
  const yesButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  // Focus follows the choice (to Undo, or back to the yes), but only once somebody has made one.
  const touched = useRef(false);
  const choose = async (value: boolean) => {
    touched.current = true;
    setFailed(false);
    setChosen(value);
    const ok = await onSave(value);
    if (!ok) {
      // Said where it happened, and put back as it was.
      setChosen(!value);
      setFailed(true);
    }
  };
  useEffect(() => {
    if (!touched.current) return;
    (chosen ? undoButton.current : yesButton.current)?.focus({ preventScroll: true });
  }, [chosen]);
  return (
    <div className="co-ask">
      <p className="co-ask__q">{question}</p>
      {more ? <p className="co-ask__more">{more}</p> : null}
      {chosen ? (
        <p className="co-ask__done">
          <span className="co-ask__mark" aria-hidden="true">{SMALL_CHECK}</span>
          <span className="co-ask__said">{said}</span>
          <button type="button" ref={undoButton} className="co-ask__undo" onClick={() => void choose(false)}>
            Undo
          </button>
        </p>
      ) : (
        <button type="button" ref={yesButton} className="co-ask__yes" onClick={() => void choose(true)}>
          {yes}
        </button>
      )}
      {failed ? (
        <p className="co-ask__failed" role="alert">
          That didn’t save. Try again.
        </p>
      ) : null}
    </div>
  );
}

/**
 * B.2 for an Idea campaign: saved, not charged, what happens next and when, the way to check or cancel, the record
 * under Details, then the optional asks. Focus lands on the headline, which says the pre-order is saved.
 */
export function SavedState({
  success,
  quote,
  email,
  saveConsentFn = defaultSaveConsent,
}: {
  success: PreorderSuccess;
  quote: Quote;
  email: string;
  saveConsentFn?: typeof defaultSaveConsent;
}) {
  const magicToken = success.magicLinkUrl.split('/backer/')[1] ?? '';
  const backerPage = magicToken ? `/backer/${magicToken}` : success.magicLinkUrl;
  const headline = useRef<HTMLHeadingElement>(null);
  const today = useRef<HTMLSpanElement>(null);
  const [termsOpen, setTermsOpen] = useState(false);
  const charges = success.chargeLater ?? quote.chargeLater ?? null;
  const hold = charges?.rows.find((row) => row.key === 'hold');
  const rest = charges?.rows.find((row) => row.key === 'rest');
  const seller = success.founderLegalName || quote.founderLegalName;
  const product = success.campaignTitle || quote.campaignTitle;

  useEffect(() => {
    // Saved starts at the top of the page, under the logo: the review step above it may have been scrolled.
    headline.current?.closest<HTMLElement>('.co-page')?.scrollTo?.({ top: 0 });
    headline.current?.focus({ preventScroll: true });
    // Today's row checks itself off: the dot goes, the check springs in, one ring goes out. Nothing suggests money moved.
    const mark = today.current;
    if (!mark || stillPlease()) return;
    const check = mark.querySelector<HTMLElement>('.co-next__check');
    const path = mark.querySelector<SVGPathElement>('.co-next__check path');
    const ring = mark.querySelector<HTMLElement>('.co-next__ring');
    check?.animate(
      [
        { transform: 'scale(.2)', opacity: 0 },
        { transform: 'scale(1.24)', opacity: 1, offset: 0.5 },
        { transform: 'scale(.92)', offset: 0.76 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 560, delay: 200, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' },
    );
    path?.animate([{ strokeDashoffset: 18 }, { strokeDashoffset: 0 }], { duration: 240, delay: 360, easing: 'ease-out', fill: 'backwards' });
    ring?.animate([{ transform: 'scale(1)', opacity: 0.7 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: 640, delay: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }, []);

  const save = (consent: OptionalConsent, shownText: string) => async (value: boolean) =>
    (await saveConsentFn(magicToken, success.reservationId, { consent, value, shownText })).ok;

  const askFounder = `Hear from ${seller} about ${product}?`;
  const askFounderMore = `News, offers, research and surveys. ${seller} would also see your answers with your name. If not, ${seller} sees your answers without it.`;
  const askMonthly = 'A monthly email from Proovd about new apps?';

  return (
    <div className="co-steps">
      <section className="co-saved" aria-labelledby="co-saved-title">
        <div className="co-saved__head co-arrive" style={{ ['--i' as string]: 0 }}>
          <h2 className="co-saved__title" id="co-saved-title" ref={headline} tabIndex={-1}>
            Pre-order saved&nbsp;— you were not charged.
          </h2>
          {email ? (
            <p className="co-saved__mail">
              We emailed <b>{email}</b> a link to check or cancel.
            </p>
          ) : (
            <p className="co-saved__mail">We emailed you a link to check or cancel.</p>
          )}
        </div>

        <div className="co-saved__left">
          <ol className="co-next co-arrive" style={{ ['--i' as string]: 1 }} aria-label="What happens next">
            <li className="co-next__row" data-done="true">
              <span className="co-next__mark" ref={today} aria-hidden="true">
                <span className="co-next__ring" />
                <span className="co-next__check">{CHECK}</span>
              </span>
              <span className="co-next__amt">$0</span>
              <span className="co-next__text">
                today. Your card is saved.<span className="co-sr"> Done.</span>
              </span>
            </li>
            {hold ? (
              <li className="co-next__row">
                <span className="co-next__mark" aria-hidden="true"><span className="co-next__dot" /></span>
                <span className="co-next__amt">{hold.amount}</span>
                <span className="co-next__text">{hold.condition}</span>
              </li>
            ) : null}
            {rest ? (
              <li className="co-next__row">
                <span className="co-next__mark" aria-hidden="true"><span className="co-next__dot" /></span>
                <span className="co-next__amt">{rest.amount}</span>
                <span className="co-next__text">for your plan, {rest.condition}</span>
              </li>
            ) : null}
          </ol>

          <details className="co-details co-arrive" style={{ ['--i' as string]: 3 }}>
            <summary>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg>Details
            </summary>
            <dl className="co-dl">
              <div><dt>Sold by</dt><dd>{seller}</dd></div>
              <div><dt>Plan</dt><dd>{success.rewardTitle}</dd></div>
              <div><dt>Price</dt><dd>{dollars(success.rewardSubtotal)}</dd></div>
              <div><dt>Sales tax</dt><dd>{dollars(success.salesTax)}</dd></div>
              <div><dt>Total</dt><dd>{dollars(success.totalAuthorized)}</dd></div>
              <div><dt>On your statement</dt><dd>{success.statementDescriptor}</dd></div>
              {success.closeLocalLong ?? quote.closeLocalLong ? (
                <div>
                  <dt>Pre-orders close</dt>
                  <dd>
                    {success.closeLocalLong ?? quote.closeLocalLong}
                    {success.closeUtc ?? quote.closeUtc ? <span className="co-dl__utc">{success.closeUtc ?? quote.closeUtc}</span> : null}
                  </dd>
                </div>
              ) : null}
              <div><dt>Release</dt><dd>{success.releaseMonth ?? quote.releaseMonth ?? 'No date yet'}</dd></div>
            </dl>
            {quote.terms ? (
              <button type="button" className="co-dl__terms" onClick={() => setTermsOpen(true)}>
                Pre-order terms
              </button>
            ) : null}
          </details>
        </div>

        <div className="co-saved__right">
          <a className="co-manage co-arrive" style={{ ['--i' as string]: 2 }} href={backerPage}>
            Review or cancel pre-order
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" /></svg>
          </a>
          <p className="co-help co-arrive" style={{ ['--i' as string]: 3 }}>
            Questions? <a href="mailto:support@proovd.co">support@proovd.co</a>
          </p>

          <section className="co-extras co-arrive" style={{ ['--i' as string]: 4 }} aria-labelledby="co-extras-title">
            <h3 className="co-extras__title" id="co-extras-title">Optional</h3>
            <OptionalAsk
              question={askFounder}
              more={askFounderMore}
              yes="Yes, keep me posted"
              said={`${seller} will keep you posted and see your answers with your name.`}
              onSave={save('founder_marketing', `${askFounder} ${askFounderMore}`)}
            />
            <OptionalAsk
              question={askMonthly}
              yes="Yes, email me monthly"
              said="Proovd will email you once a month."
              onSave={save('newsletter', askMonthly)}
            />
          </section>
        </div>
      </section>
      {quote.terms ? <TermsSheet terms={quote.terms} open={termsOpen} onOpenChange={setTermsOpen} /> : null}
    </div>
  );
}
