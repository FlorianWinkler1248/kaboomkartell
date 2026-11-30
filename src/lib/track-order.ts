/**
 * „Neueste zuerst" für Tracks.
 *
 * Gemeint ist der Veröffentlichungs-Zeitpunkt (`publishedAt`), bei leerem Feld
 * der Anlage-Zeitpunkt (`createdAt`). Prisma kann im orderBy kein COALESCE;
 * deshalb drei Bausteine:
 *
 *  - `NEWEST_TRACK_ORDER` für Datenbank-Abfragen mit Blättern. Sie stimmt,
 *    solange öffentliche Tracks ein `publishedAt` haben; dafür sorgen die
 *    Schreibwege (lib/track-publish.ts) und die Migration
 *    20261130120000_published_at_backfill. `createdAt` und `id` lösen
 *    Gleichstände, damit zwei Abfragen (Seite und Warteschlange) dieselbe
 *    Reihenfolge liefern.
 *  - `releaseDate` und `sortNewestFirst` für Listen im Speicher, die echt auf
 *    `createdAt` zurückfallen.
 */

import type { Prisma } from '@/generated/prisma/client';

export const NEWEST_TRACK_ORDER: Prisma.TrackOrderByWithRelationInput[] = [
  { publishedAt: { sort: 'desc', nulls: 'last' } },
  { createdAt: 'desc' },
  { id: 'desc' },
];

export const OLDEST_TRACK_ORDER: Prisma.TrackOrderByWithRelationInput[] = [
  { publishedAt: { sort: 'asc', nulls: 'last' } },
  { createdAt: 'asc' },
  { id: 'asc' },
];

/** Veröffentlichungs-Zeitpunkt, ersatzweise Anlage-Zeitpunkt. */
export function releaseDate(track: { publishedAt: Date | null; createdAt: Date }): Date {
  return track.publishedAt ?? track.createdAt;
}

/** Neueste zuerst nach `releaseDate`; die Eingabe bleibt unverändert. */
export function sortNewestFirst<T extends { publishedAt: Date | null; createdAt: Date }>(tracks: readonly T[]): T[] {
  return [...tracks].sort((a, b) => releaseDate(b).getTime() - releaseDate(a).getTime());
}
