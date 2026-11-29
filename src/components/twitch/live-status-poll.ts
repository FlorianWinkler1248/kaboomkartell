/**
 * Geteilter Poll auf `/api/twitch/live-status` (Phase 5, Plan 5.2).
 *
 * Live-Banner (Layout, jede Seite) und Artists-Karte (/artists) fragten den
 * Endpunkt bisher je für sich alle 30 s ab; auf /artists also doppelt. Jetzt
 * läuft ein Takt für beide, bei verdecktem Tab pausiert er.
 */

import { createSharedPoller } from '@/lib/shared-poller';

export const TWITCH_LIVE_POLL_MS = 30_000;

export type LiveStatusResult =
  | { ok: true; data: unknown }
  | { ok: false; error?: unknown };

export const twitchLiveStatusPoller = createSharedPoller<LiveStatusResult>(async () => {
  try {
    const res = await fetch('/api/twitch/live-status');
    if (!res.ok) return { ok: false };
    return { ok: true, data: await res.json() };
  } catch (error) {
    return { ok: false, error };
  }
}, TWITCH_LIVE_POLL_MS);
