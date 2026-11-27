import { useState } from 'react';
import { useNavigate } from 'react-router';
import { signOut } from '../surfaces/auth/api.js';
import { invalidateSession } from './session.js';

export function useSignOut(destination: string, onSignedOut?: () => void) {
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await signOut();
    } catch {
      setError('We couldn’t confirm you signed out. Try again.');
      setPending(false);
      return;
    }
    invalidateSession();
    onSignedOut?.();
    await navigate(destination, { replace: true });
  }

  return { submit, pending, error };
}
