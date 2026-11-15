import { useEffect, useState } from 'react';

/** The flow's phone breakpoint, the same 600px its phone CSS uses. */
const PHONE = '(max-width: 600px)';

/**
 * True at phone width. For controls that should be the phone's own native
 * control there (a wheel picker, one formatted number field) rather than a
 * restyled desktop one. Without matchMedia (tests) it is false.
 */
export function usePhoneLayout(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(PHONE).matches === true);
  useEffect(() => {
    const query = window.matchMedia?.(PHONE);
    if (!query) return;
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return phone;
}
