/**
 * Auswahl der Bibliothek als Datenbank-Abfrage.
 *
 * Die Bibliothek (/library) zeigt eine Seite von 25 Tracks; der Player soll
 * dieselbe Auswahl vollständig als Warteschlange bekommen (/api/player/queue).
 * Beide bauen Filter und Reihenfolge hier, damit Seite und Warteschlange
 * dieselben Tracks in derselben Reihenfolge haben.
 */

import type { Prisma } from '@/generated/prisma/client';
import { genreDbValues } from '@/lib/constants';
import { PUBLIC_HUMAN_TRACK_WHERE } from '@/lib/human-tracks';
import { NEWEST_TRACK_ORDER, OLDEST_TRACK_ORDER } from '@/lib/track-order';

export type LibrarySort = 'newest' | 'oldest' | 'alphabetical' | 'plays';

export function parseLibrarySort(s: string | null | undefined): LibrarySort {
  if (s === 'oldest' || s === 'alphabetical' || s === 'plays') return s;
  return 'newest';
}

export interface LibraryFilter {
  /** Normalisiertes Genre („Tekno", nie „Hardtek") oder null für alle. */
  genre: string | null;
  pool: string;
  artist: string;
  humanOnly: boolean;
}

/** Öffentliche Tracks der Auswahl. */
export function libraryWhere(filter: LibraryFilter): Prisma.TrackWhereInput {
  return {
    isPublic: true,
    // Neuer Wert und Altwert („Tekno" findet auch noch „Hardtek"-Zeilen).
    ...(filter.genre && { genre: { in: genreDbValues(filter.genre) } }),
    ...(filter.artist && {
      OR: [
        { artist: { username: filter.artist } },
        { featuringArtist: { username: filter.artist } },
      ],
    }),
    ...(filter.pool && {
      poolTracks: { some: { pool: { slug: filter.pool } } },
    }),
    ...(filter.humanOnly && PUBLIC_HUMAN_TRACK_WHERE),
  };
}

/**
 * Reihenfolge. Jede endet auf eindeutigen Feldern, sonst könnten Seite und
 * Warteschlange gleichrangige Tracks verschieden anordnen.
 */
export function libraryOrderBy(sort: LibrarySort): Prisma.TrackOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest':
      return OLDEST_TRACK_ORDER;
    case 'alphabetical':
      return [{ title: 'asc' }, { id: 'asc' }];
    case 'plays':
      return [{ playCount: 'desc' }, ...NEWEST_TRACK_ORDER];
    case 'newest':
    default:
      return NEWEST_TRACK_ORDER;
  }
}

/** Im Player abspielbar: eigene Audiodatei mit bekannter Länge. SoundCloud-
 *  Tracks laufen über ihre Detailseite (der Embed braucht eigene Fläche). */
export const PLAYABLE_TRACK_WHERE = {
  trackType: 'LOCAL',
  duration: { gt: 0 },
} satisfies Prisma.TrackWhereInput;

/** Suchparameter für /api/player/queue, die genau diese Auswahl laden. */
export function libraryQueueQuery(filter: LibraryFilter, sort: LibrarySort): string {
  const sp = new URLSearchParams();
  if (filter.genre) sp.set('genre', filter.genre);
  if (filter.pool) sp.set('pool', filter.pool);
  if (filter.artist) sp.set('artist', filter.artist);
  if (filter.humanOnly) sp.set('human', '1');
  if (sort !== 'newest') sp.set('sort', sort);
  return sp.toString();
}
