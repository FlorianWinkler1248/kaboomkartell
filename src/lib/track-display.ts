/**
 * Track-Display-Helpers (v2.8 Track-Featuring)
 *
 * Zentrale Single-Source-of-Truth für Artist-Display-Strings, damit
 * "4Flow feat. Boomy" konsistent in allen ~22 Render-Stellen rauskommt.
 *
 * Schreibweise: "feat." (mit Punkt) — laut Boomy-Persona-O-Ton aus Memory
 * `project_boomy_persona_und_mission`. Nicht "ft.", nicht "feat" ohne Punkt.
 *
 * Anwendungs-Pattern:
 *   const displayName = formatArtistDisplay(track);
 *   // 4Flow                     (kein Featuring)
 *   // 4Flow feat. Boomy          (mit Featuring)
 */

import { AI_DISCLOSURE } from '@/lib/constants';
import { isHumanTrack } from '@/lib/human-tracks';

interface ArtistLike {
  displayName?: string | null;
  username?: string | null;
}

interface TrackLike {
  artist?: ArtistLike | null;
  featuringArtist?: ArtistLike | null;
  /** ADR-041: externes Künstler-Profil — hat Anzeige-Priorität vor artist. */
  artistProfile?: { name?: string | null } | null;
}

/**
 * Liefert den Display-Namen für einen einzelnen Artist (displayName ODER
 * username als Fallback). Niemals leer — bei null-Werten gibt's "Unknown".
 */
function nameOf(artist: ArtistLike | null | undefined): string {
  if (!artist) return 'Unknown';
  return artist.displayName?.trim() || artist.username?.trim() || 'Unknown';
}

/**
 * "4Flow" oder "4Flow feat. Boomy" — für alle UI-Render-Stellen.
 * Akzeptiert sowohl voll-ausgeladene als auch flachere Track-Shapes.
 */
export function formatArtistDisplay(track: TrackLike): string {
  // ADR-041: Tracks externer Künstler zeigen den Profil-Namen — der
  // Account-Artist (meist Flow als Owner/Fallback) ist dann nur Verwaltung.
  const profileName = track.artistProfile?.name?.trim();
  if (profileName) return profileName;
  const main = nameOf(track.artist);
  if (track.featuringArtist) {
    return `${main} feat. ${nameOf(track.featuringArtist)}`;
  }
  return main;
}

/**
 * JSON-LD `byArtist`-Property: Array of { @type, name } wenn Featuring,
 * sonst Single-Object. Schema.org-konform.
 */
export function jsonLdArtist(track: TrackLike): unknown {
  const main = { '@type': 'MusicGroup', name: nameOf(track.artist) };
  if (track.featuringArtist) {
    return [main, { '@type': 'MusicGroup', name: nameOf(track.featuringArtist) }];
  }
  return main;
}

/**
 * Track-Tag (KI- oder Mensch-Tag) — eine Ableitung für alle Render-Stellen
 * (Bibliothek, Mini-Player, Hero, Playlist-Karte). HUMAN bleibt in jeder
 * Sprache gleich; das KI-Tag zeigen die Render-Stellen über player.tagAi in
 * der gewählten Sprache (AI/KI/IA), `label` ist nur der Rückfall. Farben aus der bestehenden Palette:
 * KI = Boomy-Lila, Mensch = Venom-Grün. Tracks ohne Angabe bekommen kein Tag.
 */
export type TrackTagKind = 'ai' | 'human';

export interface TrackTag {
  kind: TrackTagKind;
  label: 'AI' | 'HUMAN';
  /** Akzentfarbe als Hex. */
  color: string;
  /** Dieselbe Farbe als „r,g,b" für rgba(). */
  rgb: string;
  /** Schriftfarbe auf vollflächiger Pille. */
  ink: string;
}

export const TRACK_TAGS: Record<TrackTagKind, TrackTag> = {
  ai: { kind: 'ai', label: 'AI', color: '#8B5CF6', rgb: '139,92,246', ink: '#fff' },
  human: { kind: 'human', label: 'HUMAN', color: '#3FCF4A', rgb: '63,207,74', ink: '#0A0B0C' },
};

/** ai_generated/ai_assisted → KI-Tag, human → Mensch-Tag, sonst kein Tag. */
export function trackTag(aiDisclosure: string | null | undefined): TrackTag | null {
  if (aiDisclosure === AI_DISCLOSURE.AI_GENERATED || aiDisclosure === AI_DISCLOSURE.AI_ASSISTED) {
    return TRACK_TAGS.ai;
  }
  if (isHumanTrack({ aiDisclosure })) return TRACK_TAGS.human;
  return null;
}
