/**
 * Liest aus einem MP3-Dateinamen einen Vorschlag für Titel und Genre.
 *
 * SUNO-Exporte tragen das Genre oft in Klammern am Ende
 * ("Come Closer (Hardtek).mp3"). Der Upload-Dialog nimmt beides nur als
 * Vorbelegung; gespeichert wird erst, was der Mensch im Dialog bestätigt.
 */

import { GENRES, type Genre } from '@/lib/constants';
import { trackNameFromFile } from '@/lib/utils';

export interface TrackFileNameGuess {
  title: string;
  genre: Genre | null;
}

// Längstes Genre zuerst, damit "Brazilian Phonk" nicht als "Phonk" endet.
const GENRES_LONGEST_FIRST = [...GENRES].sort((a, b) => b.length - a.length);

/**
 * @example
 * guessTrackFromFileName("Come Closer (Hardtek).mp3")
 * // { title: "Come Closer", genre: "Hardtek" }
 */
export function guessTrackFromFileName(fileName: string): TrackFileNameGuess {
  const name = trackNameFromFile(fileName);

  for (const genre of GENRES_LONGEST_FIRST) {
    const escaped = genre.replace(/\s+/g, '[\\s_-]+');
    const pattern = new RegExp(`\\s*[\\(\\[]\\s*${escaped}\\s*[\\)\\]]`, 'i');
    if (pattern.test(name)) {
      const title = name.replace(pattern, '').replace(/\s{2,}/g, ' ').trim();
      // Bleibt ohne die Klammer nichts übrig, ist das Genre der Titel.
      return { title: title || name, genre };
    }
  }

  return { title: name, genre: null };
}
