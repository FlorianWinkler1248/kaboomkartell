/**
 * Menschliche Tracks — zentrale Quelle der Wahrheit (reine Funktionen).
 *
 * Heute trägt die Seite nur KI-Songs. Alles für menschliche Tracks ist
 * vorbereitet, bleibt aber unsichtbar, bis es mindestens einen öffentlichen
 * menschlichen Track gibt; dann schaltet es sich von selbst sichtbar
 * (Mensch-Filter in der Bibliothek, Playlist „HUMAN ONLY").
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

/** Mensch-Bereiche (Filter, Playlist) erscheinen erst ab einem öffentlichen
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

/** Darf eine Playlist dieses Typs öffentlich erscheinen? */
export function isPlaylistTypeVisible(type: string, publicHumanCount: number): boolean {
  return type !== PLAYLIST_TYPES.HUMAN_ONLY || showHumanContent(publicHumanCount);
}

/** Bedingung für öffentliche Playlist-Listen: aktiv, und die Mensch-Playlist
 *  nur, solange es öffentliche menschliche Tracks gibt (sie wird nie gelöscht). */
export function publicPlaylistWhere(publicHumanCount: number): Prisma.PlaylistWhereInput {
  return showHumanContent(publicHumanCount)
    ? { isActive: true }
    : { isActive: true, type: { not: PLAYLIST_TYPES.HUMAN_ONLY } };
}
