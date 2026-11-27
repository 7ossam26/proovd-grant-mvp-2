import { useLayoutEffect, useRef, type MouseEvent } from 'react';
import { faqAnswerClose, faqAnswerOpen, faqPreviewIn, motionLive } from '../../components/anim.js';
import './faqs-preview.css';

interface PreviewFaq { key: string; t: string; b: string }

/**
 * `motion` (phones in the flow, 2026-11-26; the owner found the preview
 * "so instant and stiff"): the headline and questions arrive one after
 * another, and an answer slides open and folds shut instead of snapping, its
 * "+" turning into "−" (faqs-phone.css). Without it, or with reduced motion,
 * the questions open and close at once, as <details> do.
 */
export function FaqsPreview({ faqs, motion = false }: { faqs: readonly PreviewFaq[]; motion?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (motion ? faqPreviewIn(root.current) : undefined), [motion]);
  const toggle = (event: MouseEvent<HTMLElement>) => {
    const item = event.currentTarget.parentElement;
    const panel = item?.querySelector<HTMLElement>('.faqs-preview__answer');
    if (!motion || !(item instanceof HTMLDetailsElement) || !panel || !motionLive()) return;
    event.preventDefault();
    if (item.hasAttribute('data-closing')) return;
    if (item.open) {
      item.removeAttribute('data-expanded');
      item.setAttribute('data-closing', '');
      faqAnswerClose(panel, () => { item.open = false; item.removeAttribute('data-closing'); });
    } else {
      item.open = true;
      item.setAttribute('data-expanded', '');
      faqAnswerOpen(panel, () => {});
    }
  };
  return <div className="faqs-preview" ref={root}>
    <h2>A few things<br />worth knowing.</h2>
    <div className="faqs-preview__list">
      {faqs.length ? faqs.map(faq => <details key={faq.key} className="faqs-preview__item">
        <summary onClick={toggle}>
          <span>{faq.t || 'Your question'}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 12h14" /><path className="faqs-preview__plus" d="M12 5v14" />
          </svg>
        </summary>
        <div className="faqs-preview__answer"><p>{faq.b || 'Your answer will appear here.'}</p></div>
      </details>) : <p className="faqs-preview__empty">Add a question and answer to preview your FAQs.</p>}
    </div>
  </div>;
}
