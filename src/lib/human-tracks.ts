/**
 * Menschliche Tracks — zentrale Quelle der Wahrheit (reine Funktionen).
 *
 * Die Playlist „HUMAN ONLY" ist immer sichtbar, auch leer: der freie Platz
 * zeigt das Ziel (Entscheidung E-2, 01.12.2026; davor versteckt bis zum
 * ersten Track). Der Mensch-Filter der Bibliothek erscheint weiter erst ab
 * einem öffentlichen menschlichen Track, weil ein leerer Filter nichts zeigt.
 *
 * Dieses Modul ist bewusst frei von Datenbank-Zugriffen, damit auch
 * Client-Komponenten es nutzen können. Zählen, Zwischenspeicher und der
 * Abgleich der Playlist liegen in human-tracks-db.ts.
 */

import type { Prisma } from '@/generated/prisma/client';
import { AI_DISCLOSURE, PLAYLIST_TYPES, TRACK_STATUS } from '@/lib/constants';

/** Ein Track ist menschlich, wenn seine Kennzeichnung ausdrücklich "human" ist.
 *  Tracks ohne Angabe (null) zählen nicht dazu. */
export function isHumanTrack(
  track: { aiDisclosure?: string | null } | null | undefined
): boolean {
  return track?.aiDisclosure === AI_DISCLOSURE.HUMAN;
}

/**
 * Prisma-Bedingung „öffentlicher menschlicher Track".
 *
 * Öffentlich heißt wie in der Bibliothek: isPublic=true. Zusätzlich fallen
 * archivierte Tracks heraus (wie in canAccessTrackAudio); das Archivieren
 * setzt zwar schon isPublic=false, die Bedingung verlässt sich aber nicht
 * darauf. Kein Genre-Filter: die Genre-Normalisierung bleibt unberührt.
 */
export const PUBLIC_HUMAN_TRACK_WHERE = {
  isPublic: true,
  status: { not: TRACK_STATUS.ARCHIVED },
  aiDisclosure: AI_DISCLOSURE.HUMAN,
} satisfies Prisma.TrackWhereInput;

/** Die eine automatische Playlist mit genau den öffentlichen menschlichen
 *  Tracks. Name und Slug sind Daten wie bei jeder Playlist, nicht übersetzt. */
export const HUMAN_ONLY_PLAYLIST = {
  slug: 'human-only',
  name: 'HUMAN ONLY',
  type: PLAYLIST_TYPES.HUMAN_ONLY,
} as const;

/** Der Mensch-Filter der Bibliothek erscheint erst ab einem öffentlichen
 *  menschlichen Track. */
export function showHumanContent(publicHumanCount: number): boolean {
  return publicHumanCount > 0;
}

/** Bibliotheks-Filter: der URL-Parameter wirkt nur, wenn es menschliche
 *  Tracks gibt; sonst wird er ignoriert. */
export function humanFilterActive(
  param: string | null | undefined,
  publicHumanCount: number
): boolean {
  return Boolean(param) && showHumanContent(publicHumanCount);
}

/** Bedingung für öffentliche Playlist-Listen: aktiv. Die Mensch-Playlist
 *  gehört immer dazu, auch ohne Tracks. */
export function publicPlaylistWhere(): Prisma.PlaylistWhereInput {
  return { isActive: true };
}
