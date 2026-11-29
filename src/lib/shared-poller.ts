/**
 * Ein Poll für viele Abnehmer (Phase 5, Plan 5.2).
 *
 * Mehrere Komponenten fragten denselben Endpunkt im selben Takt getrennt ab
 * (etwa `/api/twitch/live-status` aus Live-Banner und Artists-Karte). Ein
 * geteilter Poller hält genau einen Zeitgeber, solange jemand zuhört, liefert
 * allen dasselbe Ergebnis und setzt bei verdecktem Tab aus. Wird der Tab
 * wieder sichtbar und ist das letzte Ergebnis älter als ein Takt, wird sofort
 * nachgeholt.
 */

export interface SharedPollerEnv {
  now: () => number;
  isHidden: () => boolean;
  /** Meldet Sichtbarkeitswechsel; gibt die Abmeldung zurück. */
  onVisibilityChange: (cb: () => void) => () => void;
}

const browserEnv: SharedPollerEnv = {
  now: () => Date.now(),
  isHidden: () => typeof document !== 'undefined' && document.hidden,
  onVisibilityChange: (cb) => {
    if (typeof document === 'undefined') return () => {};
    document.addEventListener('visibilitychange', cb);
    return () => document.removeEventListener('visibilitychange', cb);
  },
};

export interface SharedPoller<T> {
  /** Meldet einen Abnehmer an; gibt die Abmeldung zurück. */
  subscribe: (listener: (result: T) => void) => () => void;
}

export function createSharedPoller<T>(
  load: () => Promise<T>,
  intervalMs: number,
  env: SharedPollerEnv = browserEnv,
): SharedPoller<T> {
  const listeners = new Set<(result: T) => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let offVisibility: (() => void) | null = null;
  let inFlight: Promise<void> | null = null;
  let last: { at: number; result: T } | null = null;

  const poll = (): Promise<void> => {
    if (inFlight) return inFlight;
    inFlight = load()
      .then((result) => {
        last = { at: env.now(), result };
        for (const l of [...listeners]) {
          // Ein fehlerhafter Abnehmer darf die anderen nicht leer ausgehen lassen.
          try {
            l(result);
          } catch (err) {
            console.error('[shared-poller] Abnehmer-Fehler:', err);
          }
        }
      })
      .catch(() => {
        // `load` soll Fehler selbst als Ergebnis melden; wirft es doch, bleibt
        // der letzte Stand stehen und der nächste Takt versucht es neu.
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };

  const isStale = () => !last || env.now() - last.at >= intervalMs;

  const start = () => {
    timer = setInterval(() => {
      if (env.isHidden()) return;
      void poll();
    }, intervalMs);
    offVisibility = env.onVisibilityChange(() => {
      if (!env.isHidden() && isStale()) void poll();
    });
  };

  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    offVisibility?.();
    offVisibility = null;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) start();
      if (!isStale() && last) {
        listener(last.result);
      } else {
        void poll();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
  };
}
