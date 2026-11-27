import { type CSSProperties, type ReactNode } from 'react';
import { usePhoneLayout } from './usePhoneLayout.js';
import './flow-heading.css';

/** Mobile reading order: title, saving, then the form; guides sit beside the title. */
export function FlowHeading({ children, discount, guides = 1 }: { children: ReactNode; discount?: ReactNode; guides?: number }) {
  const phone = usePhoneLayout();
  if (!phone) return <>{discount}{children}</>;
  return <div className="ff-guide-heading" data-flow-heading data-has-guides={guides > 0} style={{ '--guide-width': `${44 + (guides - 1) * 8}px` } as CSSProperties}>
    <div className="ff-guide-heading__copy">{children}{discount && <div className="ff-guide-heading__discount">{discount}</div>}</div>
    {guides > 0 && <span className="ff-guide-heading__dock" data-flow-guide-dock aria-hidden="true" />}
  </div>;
}
