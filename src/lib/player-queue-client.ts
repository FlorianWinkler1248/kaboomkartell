/**
 * Abrufe des Player-Modus im Browser: Genres und ganze Warteschlangen.
 *
 * Gegenstück zu /api/player/genres und /api/player/queue. Ergebnisse bleiben
 * kurz im Speicher der Seite, damit ein zweiter Druck auf denselben
 * Genre-Reiter sofort spielt (ohne Netz, also noch in der Klick-Geste).
 *
 * Browser-tauglich: keine Server-Importe.
 */

import type { PlayerTrack } from '@/types';

/** Herkunfts-Kennung einer Genre-Warteschlange; leeres Genre heißt „Alle". */
export function genreSource(genre: string | null): string {
  return `genre:${genre ?? ''}`;
}

export interface PlayerGenreOption {
  /** Normalisierter Genre-Wert („Tekno", nie „Hardtek"), zugleich Filterwert. */
  genre: string;
  count: number;
}

const CACHE_MS = 30_000;

let genresCache: { at: number; promise: Promise<{ genres: PlayerGenreOption[]; total: number }> } | null = null;
const queueCache = new Map<string, { at: number; data: { tracks: PlayerTrack[]; total: number } }>();

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = (await res.json()) as { success?: boolean; data?: T };
  if (!res.ok || !json.success || !json.data) throw new Error(`Abruf fehlgeschlagen: ${url}`);
  return json.data;
}

/** Genres mit mindestens einem abspielbaren öffentlichen Track. */
export function fetchPlayerGenres(): Promise<{ genres: PlayerGenreOption[]; total: number }> {
  const now = Date.now();
  if (genresCache && now - genresCache.at < CACHE_MS) return genresCache.promise;
  const promise = getJson<{ genres: PlayerGenreOption[]; total: number }>('/api/player/genres');
  genresCache = { at: now, promise };
  // Ein Fehler soll nicht 30 s lang zwischengespeichert bleiben.
  promise.catch(() => {
    if (genresCache?.promise === promise) genresCache = null;
  });
  return promise;
}

/** Suchparameter für /api/player/queue zu einem Genre (leer = alle). */
export function genreQueueQuery(genre: string | null): string {
  return genre ? new URLSearchParams({ genre }).toString() : '';
}

/** Schon geladene Warteschlange, falls frisch; sonst null. */
export function peekPlayerQueue(query: string): { tracks: PlayerTrack[]; total: number } | null {
  const hit = queueCache.get(query);
  return hit && Date.now() - hit.at < CACHE_MS ? hit.data : null;
}

/** Warteschlange einer Auswahl (Parameter wie /library). */
export async function fetchPlayerQueue(query: string): Promise<{ tracks: PlayerTrack[]; total: number }> {
  const fresh = peekPlayerQueue(query);
  if (fresh) return fresh;
  const data = await getJson<{ tracks: PlayerTrack[]; total: number }>(
    query ? `/api/player/queue?${query}` : '/api/player/queue'
  );
  queueCache.set(query, { at: Date.now(), data });
  return data;
}
