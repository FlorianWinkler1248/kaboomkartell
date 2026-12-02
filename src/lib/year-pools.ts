/**
 * Jahres-Pools (E-4): je Genre ein Pool pro Erscheinungsjahr, neben dem
 * allgemeinen Genre-Pool. Sie ordnen nur ein und bekommen keine Sendeplätze.
 *
 * Hier stehen nur reine Funktionen; das Einhängen in die Datenbank macht
 * `syncTrackYearPool` in lib/boomy.ts.
 */

import { genrePoolSlug, toGenre } from '@/lib/constants';

export interface ReleaseDates {
  releasedAt?: Date | null;
  publishedAt?: Date | null;
  createdAt: Date;
}

/**
 * Erscheinungsjahr eines Tracks. Ein eigenes Erscheinungsdatum gewinnt (Track
 * erschien schon woanders); sonst zählt die Veröffentlichung bei KBK, sonst
 * das Anlegen. Gerechnet in UTC wie der Server.
 */
export function releaseYear(track: ReleaseDates): number {
  const date = track.releasedAt ?? track.publishedAt ?? track.createdAt;
  return date.getUTCFullYear();
}

/** Slug des Jahres-Pools, z. B. "brazilian-phonk-2026" oder "hardtek-2026". */
export function yearPoolSlug(genre: string, year: number): string {
  return `${genrePoolSlug(genre)}-${year}`;
}

/** Name des Jahres-Pools, z. B. "Brazilian Phonk 2026"; null ohne KBK-Genre. */
export function yearPoolName(genre: string, year: number): string | null {
  const g = toGenre(genre);
  return g ? `${g} ${year}` : null;
}

/**
 * Liest ein Erscheinungsdatum aus einer Eingabe "JJJJ-MM-TT". Leer oder
 * ungültig ergibt null; ein Datum in der Zukunft ebenfalls.
 */
export function parseReleaseDate(value: unknown, now: Date = new Date()): Date | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (
    date.getUTCFullYear() !== Number(m[1]) ||
    date.getUTCMonth() !== Number(m[2]) - 1 ||
    date.getUTCDate() !== Number(m[3])
  ) {
    return null;
  }
  if (date.getTime() > now.getTime()) return null;
  if (date.getUTCFullYear() < 1900) return null;
  return date;
}
