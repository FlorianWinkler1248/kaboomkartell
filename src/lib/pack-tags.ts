/**
 * Rollen-Tags eines Pack-Mitglieds: dieselbe Zuordnung und dieselben Wörter
 * (Katalog home.wolfpack) wie die Pack-Karten auf der Startseite und auf
 * /artists. Boomy: KI, Mitglied, Verwalter; Rolle ADMIN (4Flow): Chef.
 *
 * Gibt Katalog-Schlüssel zurück, damit Server- und Client-Komponenten in der
 * gewählten Sprache übersetzen.
 */

import { isBotUser } from '@/lib/constants';

export type PackTagKey =
  | 'roleChief'
  | 'roleArtist'
  | 'roleMod'
  | 'roleWolf'
  | 'tagAi'
  | 'tagMember'
  | 'tagSteward';

export interface PackTag {
  key: PackTagKey;
  color: string;
  /** KI-Tag: trägt das Bot-Symbol. */
  ai?: boolean;
}

const GREEN = '#3FCF4A';
const RED = '#E63B2E';
const YELLOW = '#F5D02E';
/** Lila wie das KI-Tag im Mini-Player und auf der Startseite. */
export const AI_PURPLE = '#8B5CF6';

export function packTags(user: { username: string; role: string }): PackTag[] {
  if (isBotUser(user.username)) {
    return [
      { key: 'tagAi', color: AI_PURPLE, ai: true },
      { key: 'tagMember', color: GREEN },
      { key: 'tagSteward', color: YELLOW },
    ];
  }
  switch (user.role) {
    case 'ADMIN':
      return [{ key: 'roleChief', color: YELLOW }];
    case 'KUENSTLER':
      return [{ key: 'roleArtist', color: GREEN }];
    case 'HELFER':
      return [{ key: 'roleMod', color: YELLOW }];
    default:
      return [{ key: 'roleWolf', color: RED }];
  }
}

/** Akzentfarbe des Profils: Boomy lila, sonst die Farbe des ersten Rollen-Tags. */
export function packAccent(user: { username: string; role: string }): string {
  return isBotUser(user.username) ? AI_PURPLE : packTags(user)[0].color;
}
