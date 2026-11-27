import { useEffect, useState } from 'react';

/** The flow's phone breakpoint, the same 600px its phone CSS uses. */
const PHONE = '(max-width: 600px)';
// Keep the checkout layouts and keyboard interactions together when a phone rotates.
export const CHECKOUT_PHONE = PHONE + ', (pointer:coarse) and (max-height:500px) and (max-width:960px)';

/**
 * True at phone width. For controls that should be the phone's own native
 * control there (a wheel picker, one formatted number field) rather than a
 * restyled desktop one. Without matchMedia (tests) it is false.
 */
export function usePhoneLayout(media = PHONE): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(media).matches === true);
  useEffect(() => {
    const query = window.matchMedia?.(media);
    if (!query) return;
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, [media]);
  return phone;
}
