import { describe, expect, it } from 'vitest';
import { parseReleaseDate, releaseYear, yearPoolName, yearPoolSlug } from '@/lib/year-pools';
import { mapPoolTracks } from '@/lib/radio';

const d = (iso: string) => new Date(iso);

describe('releaseYear', () => {
  it('nimmt das eigene Erscheinungsdatum vor allem anderen', () => {
    expect(
      releaseYear({
        releasedAt: d('2026-10-30T00:00:00Z'),
        publishedAt: d('2027-01-05T10:00:00Z'),
        createdAt: d('2027-01-04T10:00:00Z'),
      })
    ).toBe(2026);
  });

  it('fällt auf die Veröffentlichung bei KBK zurück, dann auf das Anlegen', () => {
    expect(releaseYear({ publishedAt: d('2027-01-05T10:00:00Z'), createdAt: d('2026-12-30T10:00:00Z') })).toBe(2027);
    expect(releaseYear({ releasedAt: null, publishedAt: null, createdAt: d('2026-12-30T10:00:00Z') })).toBe(2026);
  });

  it('rechnet in UTC', () => {
    expect(releaseYear({ createdAt: d('2026-12-31T23:30:00Z') })).toBe(2026);
    expect(releaseYear({ createdAt: d('2027-01-01T00:30:00Z') })).toBe(2027);
  });
});

describe('yearPoolSlug und yearPoolName', () => {
  it('hängt das Jahr an den Slug des Genre-Pools', () => {
    expect(yearPoolSlug('Brazilian Phonk', 2026)).toBe('brazilian-phonk-2026');
    expect(yearPoolSlug('Phonk', 2027)).toBe('phonk-2027');
  });

  it('behält die interne Kennung des Tekno-Pools, zeigt aber den Genre-Namen', () => {
    expect(yearPoolSlug('Tekno', 2026)).toBe('hardtek-2026');
    expect(yearPoolSlug('Hardtek', 2026)).toBe('hardtek-2026');
    expect(yearPoolName('Hardtek', 2026)).toBe('Tekno 2026');
  });

  it('kennt nur KBK-Genres', () => {
    expect(yearPoolName('Schlager', 2026)).toBeNull();
  });
});

describe('parseReleaseDate', () => {
  const now = d('2026-12-02T12:00:00Z');

  it('liest einen Tag als UTC-Datum', () => {
    expect(parseReleaseDate('2026-10-30', now)?.toISOString()).toBe('2026-10-30T00:00:00.000Z');
  });

  it('lehnt Unsinn, erfundene Tage und die Zukunft ab', () => {
    expect(parseReleaseDate('', now)).toBeNull();
    expect(parseReleaseDate('30.10.2026', now)).toBeNull();
    expect(parseReleaseDate('2026-02-30', now)).toBeNull();
    expect(parseReleaseDate('2027-01-01', now)).toBeNull();
    expect(parseReleaseDate(undefined, now)).toBeNull();
  });
});

describe('mapPoolTracks mit externem Künstler', () => {
  const base = {
    id: 't1',
    title: 'SEM PARAR',
    duration: 120,
    isPublic: true,
    trackType: 'LOCAL',
    artist: { username: '4flow', displayName: '4Flow' },
  };

  it('zeigt den Profil-Namen statt des verwaltenden Kontos', () => {
    const [track] = mapPoolTracks([{ track: { ...base, artistProfile: { name: 'DJ T-MAC' } } }]);
    expect(track.artist).toBe('DJ T-MAC');
  });

  it('bleibt ohne Profil beim Konto und beim Featuring', () => {
    const [track] = mapPoolTracks([
      { track: { ...base, featuringArtist: { username: 'boomy', displayName: 'Boomy' } } },
    ]);
    expect(track.artist).toBe('4Flow feat. Boomy');
  });
});
