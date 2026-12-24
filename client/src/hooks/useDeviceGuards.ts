import { useEffect } from 'react';

/** Keeps the screen awake while `active`: a sleeping phone misses its turn and loses its connection. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;

    let released = false;
    let sentinel: WakeLockSentinel | null = null;

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (released) {
          void next.release();
          return;
        }
        sentinel = next;
      } catch {
        // Denied (for example in low-power mode): the game still works without it
      }
    };

    // The browser drops the lock whenever the page is hidden
    const handleVisibilityChange = () => void acquire();
    void acquire();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      released = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void sentinel?.release();
    };
  }, [active]);
}

/** Absorbs an accidental browser Back / edge swipe while `active`, instead of leaving the page. */
export function useBackGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const pushGuard = () => window.history.pushState({ howlingGuard: true }, '');

    if (!window.history.state?.howlingGuard) pushGuard();
    window.addEventListener('popstate', pushGuard);
    return () => window.removeEventListener('popstate', pushGuard);
  }, [active]);
}
