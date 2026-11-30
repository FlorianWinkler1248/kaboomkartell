/**
 * Pack: Daten-Form und Kartenfarbe der Mitglieder (Sichtung 30.11.2026, Fund 16).
 *
 * Startseite und /artists zeigen dieselben Karten (components/kbk/PackCard.tsx)
 * aus derselben Abfrage (lib/home-data.ts: getPackMembers). Die Farbe hängt am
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
  /** Genres der öffentlichen Titel in fester Reihenfolge (Phonk, Brazilian Phonk, Tekno, Raggatek). */
  genres: string[];
  /** Kartenfarbe als Hex. */
  accent: string;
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
