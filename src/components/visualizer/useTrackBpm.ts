'use client';

/**
 * useTrackBpm — Tempo des laufenden Radio-Titels für den Visualizer.
 *
 * /api/radio/now-playing liefert `bpm` am laufenden und am nächsten Titel.
 * Bis in `audio.currentTrack` kommt das Feld nicht, weil useRadioSync die
 * Titel-Felder einzeln übernimmt und dort nicht angefasst wird. Deshalb
 * fragt dieser Hook die Route selbst, aber sparsam:
 *  - höchstens eine Anfrage je Channel gleichzeitig (Leiste und Hero teilen
 *    sie sich), Ergebnisse in einem Speicher auf Modulebene;
 *  - der nächste Titel kommt in derselben Antwort mit, sodass beim
 *    Titelwechsel meist gar keine Anfrage nötig ist;
 *  - nur im Radio-Modus mit bekannter Titel-Kennung, nie für den
 *    Live-Channel.
 * Fehlt die BPM, gilt der Standard des Channels (resolveBpm).
 */

import { useEffect, useState } from 'react';
import { resolveBpm } from './visualizer-core';

const bpmByTrackId = new Map<string, number | null>();
const pendingByChannel = new Map<string, Promise<void>>();
/** Obergrenze des Speichers; danach wird er geleert (Titel wiederholen sich
 *  selten genug, dass das nichts kostet). */
const CACHE_LIMIT = 500;

interface NowPlayingTrackBpm {
  id?: unknown;
  bpm?: unknown;
}

function remember(track: NowPlayingTrackBpm | null | undefined): void {
  if (!track || typeof track.id !== 'string') return;
  if (bpmByTrackId.size >= CACHE_LIMIT) bpmByTrackId.clear();
  bpmByTrackId.set(track.id, typeof track.bpm === 'number' ? track.bpm : null);
}

function loadChannel(channel: string): Promise<void> {
  const pending = pendingByChannel.get(channel);
  if (pending) return pending;
  const request = fetch(`/api/radio/now-playing?channel=${encodeURIComponent(channel)}`, { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((json: { data?: { track?: NowPlayingTrackBpm; nextTrack?: NowPlayingTrackBpm } | null } | null) => {
      remember(json?.data?.track);
      remember(json?.data?.nextTrack);
    })
    .catch(() => {
      // Ohne Antwort bleibt der Channel-Standard; kein Fehler nach außen.
    })
    .finally(() => {
      pendingByChannel.delete(channel);
    });
  pendingByChannel.set(channel, request);
  return request;
}

/**
 * @param trackId Kennung des laufenden Radio-Titels (null außerhalb des Radios)
 * @param channel Channel-Kennung (phonk, hardtek, live …)
 * @returns BPM des Titels oder der Standard des Channels
 */
export function useTrackBpm(trackId: string | null | undefined, channel: string | null | undefined): number {
  // Zähler nur, um nach einer Antwort einmal neu zu rendern.
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (!trackId || !channel || channel === 'live') return;
    if (bpmByTrackId.has(trackId)) return;
    let cancelled = false;
    loadChannel(channel).then(() => {
      if (cancelled) return;
      // Unbekannt geblieben (z.B. Platzhalter beim Wiederverbinden): als
      // „ohne BPM" merken, damit nicht immer wieder gefragt wird.
      if (!bpmByTrackId.has(trackId)) remember({ id: trackId, bpm: null });
      setVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [trackId, channel]);

  const raw = trackId ? (bpmByTrackId.get(trackId) ?? null) : null;
  return resolveBpm(raw, channel);
}
