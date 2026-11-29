/**
 * Genre-Umbenennung „Hardtek" → „Tekno" (29.11.2026): Die Datenbank kann bis
 * zur Migration genre_tekno noch den Altwert enthalten. Diese Tests sichern
 * die zentrale Normalisierung und alle Abbildungen, die an ihr hängen.
 */
import { describe, expect, it } from 'vitest';
import {
  GENRES,
  GENRE_CHANNEL,
  channelDisplayLabel,
  genreAccent,
  genreDbValues,
  genrePoolSlug,
  genreSubgenre,
  genreToChannel,
  isGenre,
  normalizeGenre,
  normalizeGenreText,
  toGenre,
} from '@/lib/constants';
import { createPoolSchema, createTrackSchema, updatePoolSchema, createStudioTrackSchema } from '@/lib/validations';
import { guessTrackFromFileName } from '@/lib/track-file-name';

describe('normalizeGenre', () => {
  it('bildet den Altwert Hardtek auf Tekno ab', () => {
    expect(normalizeGenre('Hardtek')).toBe('Tekno');
  });

  it('ignoriert Groß-/Kleinschreibung und Leerraum beim Altwert', () => {
    for (const v of ['hardtek', 'HARDTEK', 'HardTek', '  Hardtek  ', 'hArDtEk']) {
      expect(normalizeGenre(v)).toBe('Tekno');
    }
  });

  it('lässt den Neuwert Tekno stehen und bringt seine Schreibweisen in Form', () => {
    expect(normalizeGenre('Tekno')).toBe('Tekno');
    expect(normalizeGenre('tekno')).toBe('Tekno');
    expect(normalizeGenre('TEKNO')).toBe('Tekno');
  });

  it('lässt die übrigen Genres unverändert (Raggatek, Hardphonk, Phonk)', () => {
    expect(normalizeGenre('Raggatek')).toBe('Raggatek');
    expect(normalizeGenre('Phonk')).toBe('Phonk');
    expect(normalizeGenre('Brazilian Phonk')).toBe('Brazilian Phonk');
    // Hardphonk ist ein Set-/Slot-Name, kein Genre: bleibt, wie er ist.
    expect(normalizeGenre('Hardphonk')).toBe('Hardphonk');
    expect(normalizeGenre('Frenchcore')).toBe('Frenchcore');
  });

  it('gibt null für null und undefined zurück', () => {
    expect(normalizeGenre(null)).toBeNull();
    expect(normalizeGenre(undefined)).toBeNull();
  });
});

describe('GENRES und toGenre', () => {
  it('führt Tekno statt Hardtek', () => {
    expect(GENRES).toContain('Tekno');
    expect(GENRES as readonly string[]).not.toContain('Hardtek');
  });

  it('isGenre bleibt streng, toGenre nimmt den Altwert an', () => {
    expect(isGenre('Hardtek')).toBe(false);
    expect(toGenre('Hardtek')).toBe('Tekno');
    expect(toGenre('hardtek')).toBe('Tekno');
    expect(toGenre('Tekno')).toBe('Tekno');
    expect(toGenre('Techno')).toBeNull();
    expect(toGenre(null)).toBeNull();
    expect(toGenre(42)).toBeNull();
  });
});

describe('Channel-Zuordnung', () => {
  it('Tekno und der Altwert landen beide auf der internen Kennung hardtek', () => {
    expect(GENRE_CHANNEL.Tekno).toBe('hardtek');
    expect(genreToChannel('Tekno')).toBe('hardtek');
    expect(genreToChannel('Hardtek')).toBe('hardtek');
    expect(genreToChannel('HARDTEK')).toBe('hardtek');
    expect(genreToChannel('tekno')).toBe('hardtek');
  });

  it('Raggatek bleibt im Tekno-Channel, Brazilian Phonk im Phonk-Channel', () => {
    expect(genreToChannel('Raggatek')).toBe('hardtek');
    expect(genreToChannel('Brazilian Phonk')).toBe('phonk');
    expect(genreToChannel('Phonk')).toBe('phonk');
  });

  it('unbekannte Genres haben keinen Channel', () => {
    expect(genreToChannel('Hardphonk')).toBeNull();
    expect(genreToChannel(null)).toBeNull();
  });

  it('die Kennung hardtek heißt sichtbar TEKNO', () => {
    expect(channelDisplayLabel('hardtek')).toBe('TEKNO');
    expect(channelDisplayLabel('phonk')).toBe('PHONK');
    expect(channelDisplayLabel('live')).toBe('LIVE');
  });
});

describe('Farbe, Subgenre und Pool-Slug', () => {
  it('Altwert und Neuwert bekommen dasselbe Gelb', () => {
    expect(genreAccent('Tekno')).toBe('#F5D02E');
    expect(genreAccent('Hardtek')).toBe('#F5D02E');
    expect(genreAccent('unbekannt')).toBeNull();
  });

  it('Tekno ist Channel-Hauptgenre ohne Subgenre-Override', () => {
    expect(genreSubgenre('Tekno')).toBeNull();
    expect(genreSubgenre('Hardtek')).toBeNull();
    expect(genreSubgenre('raggatek')).toBe('raggatek');
  });

  it('der Tekno-Pool behält den internen Slug hardtek', () => {
    expect(genrePoolSlug('Tekno')).toBe('hardtek');
    expect(genrePoolSlug('Hardtek')).toBe('hardtek');
    expect(genrePoolSlug('Brazilian Phonk')).toBe('brazilian-phonk');
    expect(genrePoolSlug('Phonk')).toBe('phonk');
  });
});

describe('genreDbValues (DB-Filter)', () => {
  it('ein Tekno-Filter findet auch alle üblichen Schreibweisen des Altwerts', () => {
    const v = genreDbValues('Tekno');
    expect(v).toEqual(expect.arrayContaining(['Tekno', 'Hardtek', 'hardtek', 'HARDTEK']));
  });

  it('ein Filter mit dem Altwert findet auch neue Zeilen', () => {
    expect(genreDbValues('Hardtek')).toEqual(expect.arrayContaining(['Tekno', 'Hardtek']));
  });

  it('andere Genres filtern nur auf sich selbst', () => {
    expect(genreDbValues('Raggatek')).toEqual(['Raggatek']);
  });
});

describe('normalizeGenreText', () => {
  it('ersetzt das Ganzwort Hardtek und hält GROSS-Schreibung', () => {
    expect(normalizeGenreText('Hardtek')).toBe('Tekno');
    expect(normalizeGenreText('Hardtek Sessions')).toBe('Tekno Sessions');
    expect(normalizeGenreText('★ HARDTEK ★')).toBe('★ TEKNO ★');
  });

  it('lässt Hardphonk, Raggatek und null unberührt', () => {
    expect(normalizeGenreText('Hardphonk')).toBe('Hardphonk');
    expect(normalizeGenreText('Raggatek Night')).toBe('Raggatek Night');
    expect(normalizeGenreText(null)).toBeNull();
  });
});

describe('API-Eingaben mit dem Altwert', () => {
  it('createTrackSchema nimmt Hardtek an und liefert Tekno', () => {
    const r = createTrackSchema.safeParse({ title: 'X', genre: 'Hardtek' });
    expect(r.success).toBe(true);
    expect(r.success && r.data.genre).toBe('Tekno');
  });

  it('createTrackSchema lehnt unbekannte Genres weiter ab', () => {
    expect(createTrackSchema.safeParse({ title: 'X', genre: 'Techno' }).success).toBe(false);
  });

  it('Pool-Schemas normalisieren und lassen null/weggelassen durch', () => {
    const c = createPoolSchema.safeParse({ name: 'P', genre: 'hardtek' });
    expect(c.success && c.data.genre).toBe('Tekno');
    expect(createPoolSchema.safeParse({ name: 'P' }).success).toBe(true);
    const u = updatePoolSchema.safeParse({ genre: null });
    expect(u.success && u.data.genre).toBeNull();
  });

  it('Studio-Freitext speichert den Altwert als Tekno', () => {
    const r = createStudioTrackSchema.safeParse({
      title: 'X',
      genre: 'HARDTEK',
      aiDisclosure: 'human',
      fileName: 'x.mp3',
      filePath: 'tracks/x.mp3',
      fileSize: 1,
    });
    expect(r.success && r.data.genre).toBe('Tekno');
  });
});

describe('Dateiname mit Altwert', () => {
  it('erkennt (Hardtek) als Tekno', () => {
    expect(guessTrackFromFileName('Come Closer (Hardtek).mp3')).toEqual({
      title: 'Come Closer',
      genre: 'Tekno',
    });
  });
});
