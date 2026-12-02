import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  track: { findUnique: vi.fn() },
  pool: { findUnique: vi.fn(), upsert: vi.fn() },
  poolTrack: { findUnique: vi.fn(), deleteMany: vi.fn(), upsert: vi.fn() },
}));

vi.mock('@/lib/db', () => ({ default: db, prisma: db }));

import { syncTrackYearPool } from '@/lib/boomy';

const track = {
  genre: 'Brazilian Phonk',
  releasedAt: new Date('2026-10-30T00:00:00Z'),
  publishedAt: new Date('2027-01-05T00:00:00Z'),
  createdAt: new Date('2027-01-04T00:00:00Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  db.track.findUnique.mockResolvedValue(track);
  db.pool.findUnique.mockResolvedValue({ id: 'genre-pool' });
  db.poolTrack.findUnique.mockResolvedValue({ id: 'pt1' });
  db.pool.upsert.mockResolvedValue({ id: 'year-pool' });
});

describe('syncTrackYearPool', () => {
  it('hängt den Track in den Jahres-Pool seines Erscheinungsjahrs', async () => {
    const slug = await syncTrackYearPool('t1');

    expect(slug).toBe('brazilian-phonk-2026');
    expect(db.pool.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: 'brazilian-phonk-2026' },
        create: { name: 'Brazilian Phonk 2026', slug: 'brazilian-phonk-2026', genre: 'Brazilian Phonk', year: 2026 },
      })
    );
    // Andere Jahres-Pools verlässt er, den gewollten nicht.
    expect(db.poolTrack.deleteMany).toHaveBeenCalledWith({
      where: { trackId: 't1', pool: { year: { not: null } }, poolId: { not: 'year-pool' } },
    });
    expect(db.poolTrack.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { poolId: 'year-pool', trackId: 't1' } })
    );
  });

  it('räumt alle Jahres-Pools, wenn der Track nicht im Genre-Pool liegt', async () => {
    db.poolTrack.findUnique.mockResolvedValue(null);

    expect(await syncTrackYearPool('t1')).toBeNull();
    expect(db.pool.upsert).not.toHaveBeenCalled();
    expect(db.poolTrack.deleteMany).toHaveBeenCalledWith({
      where: { trackId: 't1', pool: { year: { not: null } } },
    });
    expect(db.poolTrack.upsert).not.toHaveBeenCalled();
  });

  it('legt für ein fremdes Genre keinen Jahres-Pool an', async () => {
    db.track.findUnique.mockResolvedValue({ ...track, genre: 'Schlager' });

    expect(await syncTrackYearPool('t1')).toBeNull();
    expect(db.pool.upsert).not.toHaveBeenCalled();
  });

  it('tut nichts, wenn es den Track nicht gibt', async () => {
    db.track.findUnique.mockResolvedValue(null);

    expect(await syncTrackYearPool('weg')).toBeNull();
    expect(db.poolTrack.deleteMany).not.toHaveBeenCalled();
  });
});
