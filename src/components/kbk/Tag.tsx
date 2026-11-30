/**
 * Tag: der eine Tag-Baustein der Seite (Sichtung 30.11.2026, Funde 15 bis 18).
 *
 * Drei Arten, eine Form: eckig, immer mit Rahmen, 18 px hoch, Mono 9 px fett,
 * Großbuchstaben. Kein Ort setzt eigene Tag-Maße; wer ein Tag braucht, nimmt
 * diesen Baustein. Läuft in Server- und Client-Komponenten (keine Hooks), die
 * Beschriftung übersetzt der Aufrufer.
 *
 * Verwendung:
 *   <Tag kind="genre" genre={track.genre} />
 *       Genre-Tag. Farbe aus GENRE_ACCENT (lib/constants.ts): Phonk rot,
 *       Tekno gelb, Brazilian Phonk und Raggatek grün, alles andere neutral.
 *       Der Altwert „Hardtek" erscheint als TEKNO. `label` ist optional.
 *   <Tag kind="role" label={t('roleChief')} />
 *       Rollen-Tag (CHEF, MITGLIED, VERWALTER …), neutral weiß, damit es nicht
 *       mit den Genre-Farben verwechselt wird. Schlüssel: home.wolfpack.*,
 *       Zuordnung aus lib/pack.ts (packRoleKeys). Optional `icon` (Pixel-Satz),
 *       etwa discordLogo für den verknüpften Discord-Namen im Profil.
 *   <Tag kind="origin" origin="ai" label={t('tagAi')} />
 *       Herkunfts-Tag mit Symbol. KI-Wort je Sprache aus player.tagAi
 *       (AI, KI, IA); HUMAN bleibt in jeder Sprache gleich (Rückfall, wenn
 *       `label` fehlt). Farben aus TRACK_TAGS (lib/track-display.ts).
 *
 * Gemeinsame Props: `title` (Tooltip), `className`, `style` (nur für Abstände,
 * nicht für Maße oder Farben).
 */

import type { CSSProperties } from 'react';
import { genreAccent, normalizeGenre } from '@/lib/constants';
import { TRACK_TAGS, trackTag, type TrackTagKind } from '@/lib/track-display';
import { PixelIcon } from '@/components/kbk/icons';

/**
 * Neutrale Farbe für Rollen und unbekannte Genres. Als Hex (Weiß zu 78 % auf
 * Schwarz), damit Aufrufer einen Alpha-Anhang setzen können (`${farbe}40`).
 */
export const TAG_NEUTRAL = '#C7C7C7';

/** Höhe aller Tags in px, für Zeilen, die sich danach ausrichten. */
export const TAG_HEIGHT = 18;

/** Farbe eines Genres, neutral bei unbekanntem Wert. Eine Quelle für die ganze Seite. */
export function genreColor(genre: string | null | undefined): string {
  return genreAccent(genre) ?? TAG_NEUTRAL;
}

interface Common {
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export type TagProps = Common &
  (
    | { kind: 'genre'; genre: string; label?: string }
    | { kind: 'role'; label: string; icon?: string }
    | { kind: 'origin'; origin: TrackTagKind; label?: string }
  );

/** Herkunfts-Art aus aiDisclosure (ai_generated, ai_assisted, human), sonst null. */
export function originOf(aiDisclosure: string | null | undefined): TrackTagKind | null {
  return trackTag(aiDisclosure)?.kind ?? null;
}

const ORIGIN_ICON: Record<TrackTagKind, string> = { ai: 'bot', human: 'user' };

export function Tag(props: TagProps) {
  let color: string;
  let text: string;
  let icon: string | null = null;

  if (props.kind === 'genre') {
    color = genreColor(props.genre);
    text = props.label ?? normalizeGenre(props.genre) ?? props.genre;
  } else if (props.kind === 'role') {
    color = TAG_NEUTRAL;
    text = props.label;
    icon = props.icon ?? null;
  } else {
    const def = TRACK_TAGS[props.origin];
    color = def.color;
    text = props.label ?? def.label;
    icon = ORIGIN_ICON[props.origin];
  }

  return (
    <span
      className={props.className ? `kbk-tag ${props.className}` : 'kbk-tag'}
      title={props.title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        boxSizing: 'border-box',
        height: TAG_HEIGHT,
        padding: '0 6px',
        border: `1px solid ${color}`,
        borderRadius: 0,
        background: 'transparent',
        color,
        fontFamily: 'var(--font-mono)',
        fontSize: 9,
        fontWeight: 700,
        lineHeight: 1,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        ...props.style,
      }}
    >
      {icon && <PixelIcon name={icon} size={11} alt="" />}
      {text}
    </span>
  );
}

export default Tag;
