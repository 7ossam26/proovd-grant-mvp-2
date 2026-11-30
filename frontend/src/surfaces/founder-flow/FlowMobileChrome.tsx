import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { HelpDrawer } from './HelpDrawer.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import './flow-mobile-chrome.css';

type Slot = 'back' | 'header';
const Chrome = createContext<{
  target: HTMLElement | null;
  active: boolean;
  sharedHeader: boolean;
  register: (slot: Slot) => () => void;
} | null>(null);

/** Keep the phone navbar outside the animated page, with the page's own actions. */
export function FlowMobileChrome({ enabled, pageId, param, children }: {
  enabled: boolean; pageId: string; param: string; children: ReactNode;
}) {
  const phone = usePhoneLayout();
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [slots, setSlots] = useState({ back: 0, header: 0 });
  const register = useCallback((slot: Slot) => {
    setSlots(current => ({ ...current, [slot]: current[slot] + 1 }));
    return () => setSlots(current => ({ ...current, [slot]: current[slot] - 1 }));
  }, []);
  const active = enabled && phone && slots.back > 0;
  const sharedHeader = !phone && ['fee', 'threshold', 'voice', 'rewards'].includes(pageId);
  const context = useMemo(() => ({ target, active, sharedHeader, register }), [target, active, sharedHeader, register]);
  return <Chrome.Provider value={context}>
    {children}
    <nav className={sharedHeader ? 'ff-setup-nav' : 'ff-mobile-nav'} aria-label="Page navigation" ref={setTarget} hidden={!active && !(sharedHeader && slots.header > 0)}>
      {active && slots.header === 0 && <div className="ff-mobile-nav__main">
        <img src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer pageId={pageId} param={param} trigger={<button type="button">Help</button>} />
      </div>}
    </nav>
  </Chrome.Provider>;
}

/** Portals preserve each page's save-before-leaving, disabled state and destination. */
export function FlowBackButton({ children, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const chrome = useContext(Chrome);
  const register = chrome?.register;
  useLayoutEffect(() => register?.('back'), [register]);
  if (!chrome?.active || !chrome.target) return <button type="button" className={className} {...props}>{children}</button>;
  return createPortal(<button type="button" {...props} className="ff-mobile-nav__previous" hidden={props.hidden || props.inert}>
    <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>Back</span>
  </button>, chrome.target);
}

/** Preserve custom Help drawers as well as the ordinary Help link. */
export function FlowPageHeader({ children, as: Tag = 'div', ...props }: HTMLAttributes<HTMLElement> & { as?: 'div' | 'header' }) {
  const chrome = useContext(Chrome);
  const register = chrome?.register;
  useLayoutEffect(() => register?.('header'), [register]);
  if (!chrome?.target || !(chrome.active || chrome.sharedHeader)) return <Tag {...props}>{children}</Tag>;
  return createPortal(<div className="ff-mobile-nav__main" inert={props.inert} hidden={props.hidden || props.inert}>{children}</div>, chrome.target);
}
