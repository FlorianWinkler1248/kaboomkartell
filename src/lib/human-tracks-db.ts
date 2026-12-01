/**
 * Menschliche Tracks — Datenbank-Seite (nur Server).
 *
 * - countPublicHumanTracks(): Zahl der öffentlichen menschlichen Tracks mit
 *   kurzem Speicher-Cache, damit nicht jeder Seitenaufruf zählt.
 * - syncHumanOnlyPlaylist(): legt die Playlist „HUMAN ONLY" an, auch ohne
 *   Tracks, und hält ihren Inhalt gleich der Menge der öffentlichen
 *   menschlichen Tracks. Fällt die Zahl auf 0, bleibt sie leer sichtbar.
 *
 * Aufrufer: /playlists und /playlists/[slug] (gedrosselt) sowie der
 * Boomy-Cron /api/boomy/rotate-playlists (erzwungen). Für Flow ist kein
 * Handgriff nötig außer dem Hochladen eines menschlichen Tracks.
 */

import prisma from '@/lib/db';
import { HUMAN_ONLY_PLAYLIST, PUBLIC_HUMAN_TRACK_WHERE } from '@/lib/human-tracks';

/** Lebensdauer des Zählers und Mindestabstand zwischen zwei Abgleichen. */
export const HUMAN_TRACKS_CACHE_MS = 60_000;

/** Untergrenze für maxTracks, wie der Schema-Default. */
const MIN_MAX_TRACKS = 15;

let countCache: { value: number; at: number } | null = null;
let lastSyncAt = 0;

/** Nur für Tests: Zähler und Drossel zurücksetzen. */
export function resetHumanTracksCache(): void {
  countCache = null;
  lastSyncAt = 0;
}

/**
 * Anzahl öffentlicher menschlicher Tracks, höchstens 60 s alt.
 * Bei einem Datenbankfehler gilt der letzte bekannte Wert, sonst 0
 * (im Zweifel bleibt der Filter der Bibliothek unsichtbar).
 */
export async function countPublicHumanTracks(now: number = Date.now()): Promise<number> {
  if (countCache && now - countCache.at < HUMAN_TRACKS_CACHE_MS) return countCache.value;
  try {
    const value = await prisma.track.count({ where: PUBLIC_HUMAN_TRACK_WHERE });
    countCache = { value, at: now };
    return value;
  } catch (error) {
    console.error('countPublicHumanTracks:', error);
    return countCache?.value ?? 0;
  }
}

export type HumanPlaylistSyncResult = 'throttled' | 'foreign' | 'unchanged' | 'synced' | 'error';

/**
 * Gleicht die Playlist „HUMAN ONLY" mit den öffentlichen menschlichen Tracks ab.
 * Ohne `force` höchstens einmal je HUMAN_TRACKS_CACHE_MS. Schreibt nur, wenn
 * sich die Menge oder Reihenfolge geändert hat (neueste zuerst). Wirft nie.
 *
 * Ergebnisse: 'synced' = angelegt oder Inhalt geändert; 'foreign' = der Slug
 * gehört einer anderen Playlist, nicht angefasst.
 */
export async function syncHumanOnlyPlaylist(
  opts: { force?: boolean; now?: number } = {}
): Promise<HumanPlaylistSyncResult> {
  const now = opts.now ?? Date.now();
  if (!opts.force && now - lastSyncAt < HUMAN_TRACKS_CACHE_MS) return 'throttled';
  lastSyncAt = now;

  try {
    const tracks = await prisma.track.findMany({
      where: PUBLIC_HUMAN_TRACK_WHERE,
      select: { id: true },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    });
    // Der Abgleich zählt ohnehin: Zähler gleich mit auffrischen.
    countCache = { value: tracks.length, at: now };

    const select = {
      id: true,
      type: true,
      tracks: { select: { trackId: true }, orderBy: { position: 'asc' as const } },
    };
    let playlist = await prisma.playlist.findUnique({
      where: { slug: HUMAN_ONLY_PLAYLIST.slug },
      select,
    });
    if (playlist && playlist.type !== HUMAN_ONLY_PLAYLIST.type) return 'foreign';

    const maxTracks = Math.max(MIN_MAX_TRACKS, tracks.length);
    const created = !playlist;
    if (!playlist) {
      playlist = await prisma.playlist.create({
        data: {
          name: HUMAN_ONLY_PLAYLIST.name,
          slug: HUMAN_ONLY_PLAYLIST.slug,
          type: HUMAN_ONLY_PLAYLIST.type,
          maxTracks,
          rotationDays: null,
        },
        select,
      });
    }

    const current = playlist.tracks.map((pt) => pt.trackId);
    const wanted = tracks.map((t) => t.id);
    const same =
      current.length === wanted.length && current.every((id, i) => id === wanted[i]);
    if (same) return created ? 'synced' : 'unchanged';

    const playlistId = playlist.id;
    await prisma.$transaction([
      prisma.playlistTrack.deleteMany({ where: { playlistId } }),
      ...wanted.map((trackId, position) =>
        prisma.playlistTrack.create({ data: { playlistId, trackId, position }, select: { id: true } })
      ),
      prisma.playlist.update({
        where: { id: playlistId },
        data: { lastRotatedAt: new Date(now), maxTracks },
        select: { id: true },
      }),
    ]);
    return 'synced';
  } catch (error) {
    console.error('syncHumanOnlyPlaylist:', error);
    return 'error';
  }
}
