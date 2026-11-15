import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import './payment-welcome.css';

export function PaymentWelcome({ businessName, onContinue }: { businessName?: string | null; onContinue: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const fit = () => {
      if (stage.current) stage.current.style.setProperty('--welcome-scale', String(Math.min(window.innerWidth / 2048, window.innerHeight / 1268)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setReady(true), reduced ? 700 : 2200);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <section className="ff-payment-welcome" aria-label="Payment received" data-ready={ready}
      onPointerMove={(event) => {
        const el = cursor.current;
        if (!el) return;
        el.style.left = `${event.clientX}px`;
        el.style.top = `${event.clientY}px`;
        el.dataset.visible = String(event.pointerType === 'mouse' && !(event.target as HTMLElement).closest('a,button'));
      }}
      onPointerLeave={() => { if (cursor.current) cursor.current.dataset.visible = 'false'; }}
      onClick={(event) => {
        if (ready && !(event.target as HTMLElement).closest('a,button')) onContinue();
      }}>
      <div ref={stage} className="ff-payment-welcome__stage">
        {/* The line lands a word at a time, the last with a little more spring, then lifts away. */}
        <div className="ff-payment-welcome__receipt" aria-hidden={ready}>
          <span className="sr-only">We got your payment!</span>
          {['We', 'got', 'your', 'payment!'].map((word, i) => <span key={word} className="ff-payment-welcome__word" aria-hidden="true" style={{ '--i': i } as CSSProperties}>{word}</span>)}
        </div>
        <article className="ff-payment-welcome__card" aria-hidden={!ready} inert={!ready}>
          <h1>Time to setup {businessName ? businessName + '’s' : 'your'} pre-order page for launch</h1>
          <p>This is where 80% fo the campaign happens, but don’t worry we’ve set a bunch<br className="ff-payment-welcome__break" /> of guides to help you convert</p>
          <p className="ff-payment-welcome__contact">you can always email me for help: &nbsp;<a href="mailto:seif@proovd.co">seif@proovd.co</a></p>
          <button className="ff-payment-welcome__continue" aria-label="Continue to campaign setup" onClick={onContinue}>
            <span className="ff-payment-welcome__continue-text">SETUP →</span>
            {/* Touch screens: the same mint sticker the desktop cursor wears. */}
            <span className="ff-payment-welcome__sticker" aria-hidden="true">
              <span className="ff-payment-welcome__cursor-outline">SETUP →</span>
              <span className="ff-payment-welcome__cursor-fill">SETUP →</span>
              <span className="ff-payment-welcome__cursor-shine">SETUP →</span>
            </span>
          </button>
        </article>
      </div>
      <div ref={cursor} className="ff-payment-welcome__cursor" aria-hidden="true">
        <span className="ff-payment-welcome__cursor-outline">SETUP →</span>
        <span className="ff-payment-welcome__cursor-fill">SETUP →</span>
        <span className="ff-payment-welcome__cursor-shine">SETUP →</span>
      </div>
    </section>
  );
}
