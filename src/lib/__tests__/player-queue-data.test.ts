// Daten für Genre-Wechsel und ganze Warteschlangen im Player (30.11.2026):
// Genre-Zusammenfassung, Bibliotheks-Abfrage und die Abfragen selbst gegen
// einen ersetzten Prisma-Client.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { libraryOrderBy, libraryQueueQuery, libraryWhere, parseLibrarySort } from '../library-query'

vi.mock('@/lib/db', () => ({
  default: {
    track: { groupBy: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  },
}))

const data = await import('../player-queue-data')

describe('mergeGenreCounts', () => {
  it('fasst Altwert und neuen Wert zusammen, feste Folge der Haus-Genres, Rest alphabetisch', () => {
    expect(
      data.mergeGenreCounts([
        { genre: 'Drift Phonk', count: 2 },
        { genre: 'Hardtek', count: 3 },
        { genre: 'Tekno', count: 4 },
        { genre: 'Brazilian Phonk', count: 1 },
        { genre: 'Phonk', count: 5 },
        { genre: 'Acid', count: 1 },
        { genre: null, count: 9 },
        { genre: '  ', count: 1 },
      ])
    ).toEqual([
      { genre: 'Phonk', count: 5 },
      { genre: 'Tekno', count: 7 },
      { genre: 'Brazilian Phonk', count: 1 },
      { genre: 'Acid', count: 1 },
      { genre: 'Drift Phonk', count: 2 },
    ])
  })

  it('zeigt nie „Hardtek"', () => {
    expect(data.mergeGenreCounts([{ genre: 'HARDTEK', count: 1 }]).map((g) => g.genre)).toEqual(['Tekno'])
  })
})

describe('Bibliotheks-Abfrage', () => {
  const none = { genre: null, pool: '', artist: '', humanOnly: false }

  it('Genre-Filter nimmt Altwerte mit', () => {
    const where = libraryWhere({ ...none, genre: 'Tekno' }) as { genre: { in: string[] } }
    expect(where.genre.in).toEqual(expect.arrayContaining(['Tekno', 'Hardtek']))
  })

  it('jede Reihenfolge endet eindeutig (gleiche Folge für Seite und Warteschlange)', () => {
    for (const sort of ['newest', 'oldest', 'alphabetical', 'plays'] as const) {
      const order = libraryOrderBy(sort)
      expect(Object.keys(order[order.length - 1])).toEqual(['id'])
    }
    expect(libraryOrderBy('newest')[1]).toEqual({ createdAt: 'desc' })
  })

  it('Suchparameter spiegeln die Auswahl', () => {
    expect(libraryQueueQuery(none, 'newest')).toBe('')
    expect(libraryQueueQuery({ genre: 'Tekno', pool: 'hardtek', artist: '4flow', humanOnly: true }, 'plays'))
      .toBe('genre=Tekno&pool=hardtek&artist=4flow&human=1&sort=plays')
    expect(parseLibrarySort('quatsch')).toBe('newest')
  })
})

describe('loadPlayerQueue und loadPlayerGenres', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    data.resetPlayerQueueCache()
  })

  it('lädt nur öffentliche abspielbare Tracks, höchstens 500, und meldet die volle Zahl', async () => {
    const prisma = (await import('@/lib/db')).default
    vi.mocked(prisma.track.findMany).mockResolvedValue([
      {
        id: 't1', title: 'Come Closer', duration: 180, coverUrl: null, aiDisclosure: 'ai_generated',
        artist: { username: 'boomy', displayName: 'Boomy' }, featuringArtist: null, artistProfile: null,
      },
    ] as never)
    vi.mocked(prisma.track.count).mockResolvedValue(612 as never)

    const result = await data.loadPlayerQueue({ genre: 'Tekno', pool: '', artist: '', humanOnly: false }, 'newest', 1000)
    expect(result.total).toBe(612)
    expect(result.tracks).toEqual([
      {
        id: 't1', title: 'Come Closer', artist: 'Boomy', duration: 180, url: '/api/tracks/t1/stream',
        coverUrl: undefined, isLocal: false, aiDisclosure: 'ai_generated',
      },
    ])
    const args = vi.mocked(prisma.track.findMany).mock.calls[0][0] as {
      where: { AND: Record<string, unknown>[] }; take: number
    }
    expect(args.take).toBe(data.PLAYER_QUEUE_MAX)
    expect(args.where.AND[0]).toMatchObject({ isPublic: true })
    expect(args.where.AND[1]).toEqual({ trackType: 'LOCAL', duration: { gt: 0 } })

    // Innerhalb von 30 s aus dem Speicher
    await data.loadPlayerQueue({ genre: 'Tekno', pool: '', artist: '', humanOnly: false }, 'newest', 1000 + 29_000)
    expect(prisma.track.findMany).toHaveBeenCalledTimes(1)
  })

  it('Genres aus den Daten, mit Gesamtzahl', async () => {
    const prisma = (await import('@/lib/db')).default
    vi.mocked(prisma.track.groupBy).mockResolvedValue([
      { genre: 'Hardtek', _count: { _all: 2 } },
      { genre: 'Phonk', _count: { _all: 3 } },
      { genre: null, _count: { _all: 1 } },
    ] as never)
    const result = await data.loadPlayerGenres(5000)
    expect(result).toEqual({
      genres: [{ genre: 'Phonk', count: 3 }, { genre: 'Tekno', count: 2 }],
      total: 6,
    })
  })
})
