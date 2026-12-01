/**
 * Pack: die eine Quelle für Mitglieder-Daten, Rollen, Genres und Kartenfarbe
 * (Sichtung 30.11.2026, Fund 16; zusammengeführt mit lib/pack-tags in Runde 2).
 *
 * Startseite, /artists und Profil zeigen dieselben Rollen und Genres aus
 * derselben Abfrage (lib/home-data.ts: getPackMembers). Die Farbe hängt am
 * Mitglied, nicht an der Position auf der Seite: 4Flow grün, Boomy lila wie das
 * KI-Tag, alle weiteren abwechselnd gelb und rot.
 *
 * Client-tauglich: keine Server-Importe.
 */

import { BOOMY_PURPLE } from '@/lib/constants';

export interface PackMember {
  username: string;
  /** Anzeigename, sonst Benutzername. */
  name: string;
  avatarUrl: string | null;
  /** ADMIN, HELFER, KUENSTLER oder MITGLIED. */
  role: string;
  /** KI-Mitglied (Boomy). */
  isBot: boolean;
  /** Genres der öffentlichen Titel in fester Reihenfolge (packGenres). */
  genres: string[];
  /** Kartenfarbe als Hex. */
  accent: string;
}

/**
 * Rollen-Schlüssel im Katalog home.wolfpack. Das KI-Tag ist kein Rollen-Tag,
 * sondern ein Herkunfts-Tag (Tag kind="origin") und steht davor.
 */
export type PackRoleKey = 'roleChief' | 'roleArtist' | 'roleMod' | 'roleWolf' | 'tagMember' | 'tagSteward';

/**
 * Rollen eines Mitglieds. Boomy: Mitglied und Verwalter (Flows Vorgabe);
 * ADMIN (4Flow): Chef; HELFER: Mod; wer öffentliche Tracks hat: Künstler;
 * sonst Wolf.
 */
export function packRoleKeys(m: { role: string; isBot: boolean }, hasTracks = true): PackRoleKey[] {
  if (m.isBot) return ['tagMember', 'tagSteward'];
  if (m.role === 'ADMIN') return ['roleChief'];
  if (m.role === 'HELFER') return ['roleMod'];
  if (m.role === 'KUENSTLER' || hasTracks) return ['roleArtist'];
  return ['roleWolf'];
}

/** Feste Reihenfolge der Genre-Tags, an jedem Ort gleich. */
export const PACK_GENRE_ORDER: readonly string[] = ['Phonk', 'Brazilian Phonk', 'Tekno', 'Raggatek'];

/** Genres in fester Reihenfolge, unbekannte alphabetisch dahinter, ohne Doppel. */
export function packGenres(genres: Iterable<string>): string[] {
  const set = new Set(genres);
  return PACK_GENRE_ORDER.filter((g) => set.has(g)).concat(
    [...set].filter((g) => !PACK_GENRE_ORDER.includes(g)).sort(),
  );
}

/**
 * Freie Plätze für menschliche Mitglieder (Entscheidung E-2): je Genre des
 * Packs einer, solange dort kein öffentlicher menschlicher Track von außerhalb
 * des Packs läuft (`humanGenres`, Abfrage in app/artists/page.tsx).
 * Reihenfolge wie packGenres.
 */
export function freeHumanSlots(packGenreList: Iterable<string>, humanGenres: Iterable<string>): string[] {
  const taken = new Set(humanGenres);
  return packGenres(packGenreList).filter((g) => !taken.has(g));
}

const GREEN = '#3FCF4A';
const YELLOW = '#F5D02E';
const RED = '#E63B2E';
const OTHERS = [YELLOW, RED] as const;

/** Feste Kartenfarbe eines Mitglieds. `index` ist der Platz in der sortierten Liste. */
export function packAccent(m: { role: string; isBot: boolean }, index: number): string {
  if (m.isBot) return BOOMY_PURPLE;
  if (m.role === 'ADMIN') return GREEN;
  return OTHERS[index % OTHERS.length];
}
