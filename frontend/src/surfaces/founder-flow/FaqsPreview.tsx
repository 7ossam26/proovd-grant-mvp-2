import './faqs-preview.css';

interface PreviewFaq { key: string; t: string; b: string }

export function FaqsPreview({ faqs }: { faqs: readonly PreviewFaq[] }) {
  return <div className="faqs-preview">
    <h2>A few things<br />worth knowing.</h2>
    <div className="faqs-preview__list">
      {faqs.length ? faqs.map(faq => <details key={faq.key} className="faqs-preview__item">
        <summary>
          <span>{faq.t || 'Your question'}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 12h14" /><path className="faqs-preview__plus" d="M12 5v14" />
          </svg>
        </summary>
        <p>{faq.b || 'Your answer will appear here.'}</p>
      </details>) : <p className="faqs-preview__empty">Add a question and answer to preview your FAQs.</p>}
    </div>
  </div>;
}
