'use client';

import { useEffect, useState } from 'react';
import { useSessionContext } from '@/contexts/SessionContext';
import { AppPreloader } from './AppPreloader';

// Must match `duration-400` in AppPreloader.
const FADE_MS = 400;

/**
 * Curtain over the whole app surface until the guest session is ready. Renders
 * children underneath the whole time, so the app hydrates and its panels start
 * fetching behind the splash — when the curtain lifts, content is already warm.
 * Lives inside the `(app)` route group only, so the public `/r` share route
 * (no session providers) is never gated.
 */
export function PreloaderGate({ children }: { children: React.ReactNode }) {
  const { isLoading, userId, sessionFailed } = useSessionContext();
  // A failed anonymous sign-in never produces a userId — without sessionFailed
  // as an escape hatch, `ready` would never flip and the splash would stay up
  // forever. Unblock the app either way; it just falls back to a signed-out state.
  const ready = !isLoading && (!!userId || sessionFailed);

  const [unmounted, setUnmounted] = useState(false);

  // Keep the splash mounted through the fade, then drop it entirely.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setUnmounted(true), FADE_MS);
    return () => clearTimeout(t);
  }, [ready]);

  return (
    <>
      {children}
      {!unmounted && <AppPreloader hidden={ready} />}
    </>
  );
}
