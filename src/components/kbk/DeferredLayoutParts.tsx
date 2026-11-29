'use client';

/**
 * Teile des Grundgerüsts, die im ersten Bild nichts zeigen (Handy-Gewicht,
 * Phase 5). Alle drei liefern auf dem Server und beim ersten Client-Render
 * `null` und erscheinen erst nach einem Ereignis:
 *
 *  - ChannelAutoSwitchNotice: wenn der PlayerProvider einen Channel-Wechsel ankündigt
 *  - TwitchLiveBanner: wenn die Live-Abfrage einen laufenden Stream meldet
 *  - RefBeacon: rendert nie etwas, feuert nur bei ?ref= einmal
 *
 * Deshalb lädt der Browser ihren Code erst nach dem ersten Hydrieren, in
 * eigenen Teilen. Das HTML ist dasselbe wie vorher (dort standen sie nie).
 */

import dynamic from 'next/dynamic';

export const ChannelAutoSwitchNotice = dynamic(() => import('./ChannelAutoSwitchNotice'), {
  ssr: false,
});

export const TwitchLiveBanner = dynamic(
  () => import('@/components/twitch/TwitchLiveBanner').then((m) => m.TwitchLiveBanner),
  { ssr: false },
);

export const RefBeacon = dynamic(() => import('./RefBeacon'), { ssr: false });
