/**
 * Liest aus einem MP3-Dateinamen einen Vorschlag für Titel und Genre.
 *
 * SUNO-Exporte tragen das Genre oft in Klammern am Ende
 * ("Come Closer (Tekno).mp3"). Ältere Exporte tragen noch den Altnamen
 * „Hardtek"; der wird als „Tekno" erkannt. Der Upload-Dialog nimmt beides nur als
 * Vorbelegung; gespeichert wird erst, was der Mensch im Dialog bestätigt.
 */

import { GENRES, LEGACY_GENRE_ALIASES, type Genre } from '@/lib/constants';
import { trackNameFromFile } from '@/lib/utils';

export interface TrackFileNameGuess {
  title: string;
  genre: Genre | null;
}

// Suchbegriffe: kanonische Genres plus Altnamen (z. B. „Hardtek" → Tekno).
// Längster Begriff zuerst, damit "Brazilian Phonk" nicht als "Phonk" endet.
const GENRE_TERMS_LONGEST_FIRST: ReadonlyArray<{ term: string; genre: Genre }> = [
  ...GENRES.map((g) => ({ term: g as string, genre: g })),
  ...Object.entries(LEGACY_GENRE_ALIASES).map(([term, genre]) => ({ term, genre })),
].sort((a, b) => b.term.length - a.term.length);

/**
 * @example
 * guessTrackFromFileName("Come Closer (Tekno).mp3")
 * // { title: "Come Closer", genre: "Tekno" }
 */
export function guessTrackFromFileName(fileName: string): TrackFileNameGuess {
  const name = trackNameFromFile(fileName);

  for (const { term, genre } of GENRE_TERMS_LONGEST_FIRST) {
    const escaped = term.replace(/\s+/g, '[\\s_-]+');
    const pattern = new RegExp(`\\s*[\\(\\[]\\s*${escaped}\\s*[\\)\\]]`, 'i');
    if (pattern.test(name)) {
      const title = name.replace(pattern, '').replace(/\s{2,}/g, ' ').trim();
      // Bleibt ohne die Klammer nichts übrig, ist das Genre der Titel.
      return { title: title || name, genre };
    }
  }

  return { title: name, genre: null };
}
