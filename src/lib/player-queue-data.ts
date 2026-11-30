/**
 * Warteschlangen für den Player-Modus (nur Server).
 *
 * Wunsch des Inhabers (30.11.2026): im Player zwischen den Genres wechseln und
 * die ganze Auswahl als Liste haben, nicht nur die eine Bibliotheks-Seite.
 * Hier entstehen beide Daten:
 *
 *  - `loadPlayerGenres()`: alle Genres mit mindestens einem öffentlichen,
 *    abspielbaren Track, aus den Daten (Altwert „Hardtek" zählt bei „Tekno").
 *  - `loadPlayerQueue()`: die öffentlichen, abspielbaren Tracks einer
 *    Bibliotheks-Auswahl, schlank als `PlayerTrack`, höchstens PLAYER_QUEUE_MAX.
 *
 * Beide halten ihr Ergebnis kurz im Speicher; Track-Listen ändern sich selten,
 * und ein Genre-Wechsel soll nicht jedes Mal die Datenbank treffen.
 */

import prisma from '@/lib/db';
import type { Prisma } from '@/generated/prisma/client';
import { GENRES, normalizeGenre } from '@/lib/constants';
import { formatArtistDisplay } from '@/lib/track-display';
import {
  libraryOrderBy,
  libraryWhere,
  PLAYABLE_TRACK_WHERE,
  type LibraryFilter,
  type LibrarySort,
} from '@/lib/library-query';
import type { PlayerTrack } from '@/types';
import type { PlayerGenreOption } from '@/lib/player-queue-client';

export type { PlayerGenreOption };

/** Obergrenze einer geladenen Warteschlange. */
export const PLAYER_QUEUE_MAX = 500;
/** Lebensdauer der Zwischenspeicher. */
export const PLAYER_QUEUE_CACHE_MS = 30_000;
const CACHE_MAX_ENTRIES = 100;

/** Genau die Felder, die ein `PlayerTrack` braucht. */
export const PLAYER_TRACK_SELECT = {
  id: true,
  title: true,
  duration: true,
  coverUrl: true,
  aiDisclosure: true,
  artist: { select: { username: true, displayName: true } },
  featuringArtist: { select: { username: true, displayName: true } },
  // ADR-041: Profil-Name externer Künstler (Anzeige-Priorität)
  artistProfile: { select: { name: true } },
} satisfies Prisma.TrackSelect;

type PlayerTrackRow = Prisma.TrackGetPayload<{ select: typeof PLAYER_TRACK_SELECT }>;

export function toPlayerTrack(t: PlayerTrackRow): PlayerTrack {
  return {
    id: t.id,
    title: t.title,
    artist: formatArtistDisplay(t),
    duration: t.duration,
    url: `/api/tracks/${t.id}/stream`,
    coverUrl: t.coverUrl || undefined,
    isLocal: false,
    aiDisclosure: (t.aiDisclosure as PlayerTrack['aiDisclosure']) ?? null,
  };
}

/**
 * Normalisiert und fasst zusammen. Reihenfolge: die KBK-Genres in ihrer
 * festen Folge, danach weitere Genres alphabetisch. Eine feste Folge hält die
 * Reiter an ihrem Platz, auch wenn sich Zahlen ändern.
 */
export function mergeGenreCounts(rows: { genre: string | null; count: number }[]): PlayerGenreOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.genre || !row.genre.trim() || row.count <= 0) continue;
    const g = normalizeGenre(row.genre).trim();
    counts.set(g, (counts.get(g) ?? 0) + row.count);
  }
  const rank = (g: string) => {
    const i = (GENRES as readonly string[]).indexOf(g);
    return i < 0 ? GENRES.length : i;
  };
  return Array.from(counts, ([genre, count]) => ({ genre, count })).sort(
    (a, b) => rank(a.genre) - rank(b.genre) || a.genre.localeCompare(b.genre)
  );
}

// ── Zwischenspeicher ────────────────────────────────────────────────────────

const cache = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, now: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && now - hit.at < PLAYER_QUEUE_CACHE_MS) return hit.value as T;
  const value = await load();
  // Fremde Parameter dürfen den Speicher nicht endlos füllen.
  if (cache.size >= CACHE_MAX_ENTRIES) cache.clear();
  cache.set(key, { at: now, value });
  return value;
}

/** Nur für Tests. */
export function resetPlayerQueueCache(): void {
  cache.clear();
}

// ── Abfragen ────────────────────────────────────────────────────────────────

export async function loadPlayerGenres(
  now: number = Date.now()
): Promise<{ genres: PlayerGenreOption[]; total: number }> {
  return cached('genres', now, async () => {
    const groups = await prisma.track.groupBy({
      by: ['genre'],
      where: { isPublic: true, ...PLAYABLE_TRACK_WHERE },
      _count: { _all: true },
    });
    // groupBy läuft an der Genre-Extension vorbei; mergeGenreCounts normalisiert.
    const rows = groups.map((g) => ({ genre: g.genre, count: g._count._all }));
    return {
      genres: mergeGenreCounts(rows),
      total: rows.reduce((sum, r) => sum + r.count, 0),
    };
  });
}

export async function loadPlayerQueue(
  filter: LibraryFilter,
  sort: LibrarySort,
  now: number = Date.now()
): Promise<{ tracks: PlayerTrack[]; total: number }> {
  const key = `queue:${JSON.stringify([filter.genre, filter.pool, filter.artist, filter.humanOnly, sort])}`;
  return cached(key, now, async () => {
    const where: Prisma.TrackWhereInput = { AND: [libraryWhere(filter), PLAYABLE_TRACK_WHERE] };
    const [rows, total] = await Promise.all([
      prisma.track.findMany({
        where,
        select: PLAYER_TRACK_SELECT,
        orderBy: libraryOrderBy(sort),
        take: PLAYER_QUEUE_MAX,
      }),
      prisma.track.count({ where }),
    ]);
    return { tracks: rows.map(toPlayerTrack), total };
  });
}
