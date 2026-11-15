/**
 * Tests: Upload-Weg seit 15.11.2026.
 *
 * - boomyOnlyDefaults: ai_generated macht Boomy zum Hauptkünstler (Black Sky)
 * - ensureTrackCover: Cover entsteht bei der Anlage, Fremd-Artwork bleibt
 * - coverFieldsChanged: neues Sprite nur, wenn sich etwas darauf ändert
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const findUser = vi.fn();
const findTrack = vi.fn();
const updateTrack = vi.fn();
vi.mock('@/lib/db', () => ({
  default: {
    user: { findUnique: (...a: unknown[]) => findUser(...a) },
    track: {
      findUnique: (...a: unknown[]) => findTrack(...a),
      update: (...a: unknown[]) => updateTrack(...a),
    },
  },
}));

const generate = vi.fn();
vi.mock('@/lib/cover-generator', () => ({
  masterHubConfigured: () => true,
  generateCoverForTrack: (...a: unknown[]) => generate(...a),
}));

import { boomyOnlyDefaults } from '@/lib/boomy';
import { coverFieldsChanged, ensureTrackCover, isOwnCover } from '@/lib/track-cover';
import { AI_DISCLOSURE } from '@/lib/constants';

const basis = {
  id: 't1',
  title: 'Black Sky',
  genre: 'Phonk',
  aiDisclosure: AI_DISCLOSURE.AI_GENERATED,
  coverUrl: null as string | null,
  artist: { displayName: 'Boomy', username: 'boomy' },
};

describe('Boomy-only gehört Boomy', () => {
  beforeEach(() => findUser.mockReset());

  it('ai_generated setzt Boomy als Künstler und löscht das Featuring', async () => {
    findUser.mockResolvedValue({ id: 'boomy-id' });
    expect(await boomyOnlyDefaults(AI_DISCLOSURE.AI_GENERATED)).toEqual({
      artistId: 'boomy-id',
      featuringArtistId: null,
    });
  });

  it('Hybrid, Human und fehlende Angabe lassen den Künstler stehen', async () => {
    findUser.mockResolvedValue({ id: 'boomy-id' });
    expect(await boomyOnlyDefaults(AI_DISCLOSURE.AI_ASSISTED)).toEqual({});
    expect(await boomyOnlyDefaults(AI_DISCLOSURE.HUMAN)).toEqual({});
    expect(await boomyOnlyDefaults(undefined)).toEqual({});
    expect(findUser).not.toHaveBeenCalled();
  });

  it('ohne Boomy-Konto bleibt alles, wie es ist', async () => {
    findUser.mockResolvedValue(null);
    expect(await boomyOnlyDefaults(AI_DISCLOSURE.AI_GENERATED)).toEqual({});
  });
});

describe('Cover bei der Anlage', () => {
  beforeEach(() => {
    findTrack.mockReset();
    updateTrack.mockReset();
    generate.mockReset();
  });

  it('ein Track ohne Cover bekommt eines, mit Versions-Anhang und Künstlernamen', async () => {
    findTrack.mockResolvedValue(basis);
    generate.mockResolvedValue({ url: '/api/uploads/covers/track-t1.png' });
    const r = await ensureTrackCover('t1');
    expect(generate).toHaveBeenCalledWith(basis, 'Boomy');
    expect('coverUrl' in r && r.coverUrl).toMatch(/^\/api\/uploads\/covers\/track-t1\.png\?v=/);
    expect(updateTrack).toHaveBeenCalledTimes(1);
  });

  it('ein vorhandenes eigenes Cover bleibt ohne force, mit force wird es neu', async () => {
    findTrack.mockResolvedValue({ ...basis, coverUrl: '/api/uploads/covers/track-t1.png?v=a' });
    expect(await ensureTrackCover('t1')).toEqual({ skipped: 'Cover exists.' });
    generate.mockResolvedValue({ url: '/api/uploads/covers/track-t1.png' });
    expect('coverUrl' in (await ensureTrackCover('t1', { force: true }))).toBe(true);
  });

  it('SoundCloud-Artwork wird nie überschrieben', async () => {
    findTrack.mockResolvedValue({ ...basis, coverUrl: 'https://i1.sndcdn.com/x.jpg' });
    expect(await ensureTrackCover('t1', { force: true })).toEqual({ skipped: 'Foreign cover kept.' });
    expect(generate).not.toHaveBeenCalled();
  });

  it('ein Generator-Fehler bricht nichts ab und schreibt nichts', async () => {
    findTrack.mockResolvedValue(basis);
    generate.mockResolvedValue({ error: 'HTTP 502' });
    expect(await ensureTrackCover('t1')).toEqual({ error: 'HTTP 502' });
    expect(updateTrack).not.toHaveBeenCalled();
  });

  it('eigene Cover erkennt es auch mit voller Domain', () => {
    expect(isOwnCover('https://kaboomkartell.com/api/uploads/covers/boomy-a.png')).toBe(true);
    expect(isOwnCover(null)).toBe(true);
    expect(isOwnCover('https://i1.sndcdn.com/x.jpg')).toBe(false);
  });

  it('neues Sprite nur bei Titel, Genre, KI-Anteil oder Künstler', () => {
    const a = { title: 'A', genre: 'Phonk', aiDisclosure: 'ai_generated', artistId: 'u1' };
    expect(coverFieldsChanged(a, { ...a })).toBe(false);
    expect(coverFieldsChanged(a, { ...a, artistId: 'boomy' })).toBe(true);
    expect(coverFieldsChanged(a, { ...a, aiDisclosure: 'ai_assisted' })).toBe(true);
  });
});
