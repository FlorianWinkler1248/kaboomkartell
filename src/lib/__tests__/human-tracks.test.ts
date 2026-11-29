// Spec für menschliche Tracks: reine Ableitungen (human-tracks.ts, trackTag in
// track-display.ts) und die Datenbank-Seite (human-tracks-db.ts) gegen eine
// Wegwerf-SQLite, Muster radio-state.test.ts: Tabellen per better-sqlite3
// anlegen, DATABASE_URL setzen, dann die Module dynamisch importieren.

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import {
  isHumanTrack,
  humanFilterActive,
  showHumanContent,
  isPlaylistTypeVisible,
  publicPlaylistWhere,
  HUMAN_ONLY_PLAYLIST,
} from '../human-tracks'
import { trackTag, TRACK_TAGS } from '../track-display'

describe('isHumanTrack', () => {
  it('nur "human" ist menschlich', () => {
    expect(isHumanTrack({ aiDisclosure: 'human' })).toBe(true)
    expect(isHumanTrack({ aiDisclosure: 'ai_generated' })).toBe(false)
    expect(isHumanTrack({ aiDisclosure: 'ai_assisted' })).toBe(false)
    expect(isHumanTrack({ aiDisclosure: null })).toBe(false)
    expect(isHumanTrack({})).toBe(false)
    expect(isHumanTrack(null)).toBe(false)
  })
})

describe('trackTag', () => {
  it('leitet das Tag für alle drei Werte und null ab', () => {
    expect(trackTag('ai_generated')).toBe(TRACK_TAGS.ai)
    expect(trackTag('ai_assisted')).toBe(TRACK_TAGS.ai)
    expect(trackTag('human')).toBe(TRACK_TAGS.human)
    expect(trackTag(null)).toBeNull()
    expect(trackTag(undefined)).toBeNull()
    expect(trackTag('unbekannt')).toBeNull()
  })

  it('Labels unübersetzt, Farben aus der Palette', () => {
    expect(TRACK_TAGS.ai.label).toBe('AI')
    expect(TRACK_TAGS.ai.color).toBe('#8B5CF6')
    expect(TRACK_TAGS.human.label).toBe('HUMAN')
    expect(TRACK_TAGS.human.color).toBe('#3FCF4A')
  })
})

describe('Sichtbarkeit bei 0 und 1 menschlichem Track', () => {
  it('Bibliotheks-Filter', () => {
    expect(showHumanContent(0)).toBe(false)
    expect(showHumanContent(1)).toBe(true)
    // Parameter gesetzt, aber keine menschlichen Tracks: ignoriert
    expect(humanFilterActive('1', 0)).toBe(false)
    expect(humanFilterActive('1', 1)).toBe(true)
    expect(humanFilterActive('', 1)).toBe(false)
    expect(humanFilterActive(undefined, 1)).toBe(false)
  })

  it('Playlist-Typ', () => {
    expect(isPlaylistTypeVisible('human-only', 0)).toBe(false)
    expect(isPlaylistTypeVisible('human-only', 1)).toBe(true)
    expect(isPlaylistTypeVisible('weekly-rotation', 0)).toBe(true)
    expect(publicPlaylistWhere(0)).toEqual({ isActive: true, type: { not: 'human-only' } })
    expect(publicPlaylistWhere(1)).toEqual({ isActive: true })
  })
})

// --- Datenbank-Seite -------------------------------------------------------

const TEST_DB = path.resolve('./prisma/test-human.db')
let humanDb: typeof import('../human-tracks-db')
let prisma: typeof import('../db').default

function wipeDbFiles() {
  for (const f of [TEST_DB, `${TEST_DB}-wal`, `${TEST_DB}-shm`]) {
    if (fs.existsSync(f)) fs.unlinkSync(f)
  }
}

async function addTrack(id: string, aiDisclosure: string | null, isPublic: boolean, status = 'DRAFT', publishedAt: string | null = null) {
  await prisma.$executeRawUnsafe(
    'INSERT INTO "tracks"("id","aiDisclosure","isPublic","status","publishedAt") VALUES (?,?,?,?,?)',
    id, aiDisclosure, isPublic ? 1 : 0, status, publishedAt
  )
}

async function visiblePlaylistTypes(): Promise<string[]> {
  const count = await humanDb.countPublicHumanTracks()
  const rows = await prisma.playlist.findMany({ where: publicPlaylistWhere(count), select: { type: true } })
  return rows.map((r) => r.type)
}

async function humanPlaylistTrackIds(): Promise<string[]> {
  const rows = await prisma.playlistTrack.findMany({
    where: { playlist: { slug: HUMAN_ONLY_PLAYLIST.slug } },
    orderBy: { position: 'asc' },
    select: { trackId: true },
  })
  return rows.map((r) => r.trackId)
}

beforeAll(async () => {
  wipeDbFiles()
  const db = new Database(TEST_DB)
  db.exec(`
    CREATE TABLE "tracks" (
      "id" TEXT NOT NULL PRIMARY KEY, "aiDisclosure" TEXT,
      "isPublic" BOOLEAN NOT NULL DEFAULT false, "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "publishedAt" DATETIME, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE "playlists" (
      "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "slug" TEXT NOT NULL,
      "description" TEXT, "coverUrl" TEXT, "type" TEXT NOT NULL, "genre" TEXT,
      "bpmMin" INTEGER, "bpmMax" INTEGER, "rotationDays" INTEGER,
      "maxTracks" INTEGER NOT NULL DEFAULT 15, "isActive" BOOLEAN NOT NULL DEFAULT true,
      "isFeatured" BOOLEAN NOT NULL DEFAULT false, "lastRotatedAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL
    );
    CREATE UNIQUE INDEX "playlists_slug_key" ON "playlists"("slug");
    CREATE TABLE "playlist_tracks" (
      "id" TEXT NOT NULL PRIMARY KEY, "position" INTEGER NOT NULL,
      "addedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "playlistId" TEXT NOT NULL, "trackId" TEXT NOT NULL
    );
    CREATE UNIQUE INDEX "playlist_tracks_playlistId_trackId_key" ON "playlist_tracks"("playlistId","trackId");
    INSERT INTO "playlists"("id","name","slug","type","updatedAt")
      VALUES ('p-weekly','Weekly','weekly','weekly-rotation',CURRENT_TIMESTAMP);
  `)
  db.close()

  process.env.DATABASE_URL = `file:${TEST_DB}`
  humanDb = await import('../human-tracks-db')
  prisma = (await import('../db')).default
})

afterAll(async () => {
  await prisma?.$disconnect?.()
  wipeDbFiles()
})

beforeEach(async () => {
  await prisma.playlistTrack.deleteMany({})
  await prisma.playlist.deleteMany({ where: { slug: HUMAN_ONLY_PLAYLIST.slug } })
  await prisma.$executeRawUnsafe('DELETE FROM "tracks"')
  humanDb.resetHumanTracksCache()
  // Rauschen: nichts davon ist ein öffentlicher menschlicher Track
  await addTrack('ai-gen', 'ai_generated', true)
  await addTrack('ai-ass', 'ai_assisted', true)
  await addTrack('ohne', null, true)
  await addTrack('h-versteckt', 'human', false)
  await addTrack('h-archiv', 'human', true, 'ARCHIVED')
})

describe('PUBLIC_HUMAN_TRACK_WHERE und countPublicHumanTracks', () => {
  it('zählt nur öffentliche, nicht archivierte menschliche Tracks', async () => {
    expect(await humanDb.countPublicHumanTracks()).toBe(0)
    humanDb.resetHumanTracksCache()
    await addTrack('h1', 'human', true)
    expect(await humanDb.countPublicHumanTracks()).toBe(1)
  })

  it('speichert die Zahl 60 s zwischen', async () => {
    const t0 = 1_000_000
    expect(await humanDb.countPublicHumanTracks(t0)).toBe(0)
    await addTrack('h1', 'human', true)
    expect(await humanDb.countPublicHumanTracks(t0 + 59_000)).toBe(0)
    expect(await humanDb.countPublicHumanTracks(t0 + 60_000)).toBe(1)
  })
})

describe('syncHumanOnlyPlaylist', () => {
  it('bei 0 menschlichen Tracks: nichts angelegt, nichts sichtbar', async () => {
    expect(await humanDb.syncHumanOnlyPlaylist({ force: true })).toBe('hidden')
    expect(await prisma.playlist.count({ where: { slug: HUMAN_ONLY_PLAYLIST.slug } })).toBe(0)
    expect(await visiblePlaylistTypes()).toEqual(['weekly-rotation'])
  })

  it('bei 1 menschlichem Track: angelegt mit genau diesem Track und sichtbar', async () => {
    await addTrack('h1', 'human', true)
    expect(await humanDb.syncHumanOnlyPlaylist({ force: true })).toBe('synced')
    expect(await humanPlaylistTrackIds()).toEqual(['h1'])
    expect((await visiblePlaylistTypes()).sort()).toEqual(['human-only', 'weekly-rotation'])
    const p = await prisma.playlist.findUnique({
      where: { slug: HUMAN_ONLY_PLAYLIST.slug },
      select: { name: true, type: true, rotationDays: true, isActive: true },
    })
    expect(p).toEqual({ name: 'HUMAN ONLY', type: 'human-only', rotationDays: null, isActive: true })
    // Zweiter Lauf ohne Änderung schreibt nicht
    expect(await humanDb.syncHumanOnlyPlaylist({ force: true })).toBe('unchanged')
  })

  it('folgt der Menge, neueste zuerst', async () => {
    await addTrack('h-alt', 'human', true, 'DRAFT', '2026-01-01T00:00:00.000Z')
    await humanDb.syncHumanOnlyPlaylist({ force: true })
    await addTrack('h-neu', 'human', true, 'DRAFT', '2026-06-01T00:00:00.000Z')
    expect(await humanDb.syncHumanOnlyPlaylist({ force: true })).toBe('synced')
    expect(await humanPlaylistTrackIds()).toEqual(['h-neu', 'h-alt'])
  })

  it('fällt die Zahl auf 0: nicht gelöscht, nur nicht mehr gezeigt', async () => {
    await addTrack('h1', 'human', true)
    await humanDb.syncHumanOnlyPlaylist({ force: true })
    await prisma.$executeRawUnsafe('UPDATE "tracks" SET "isPublic" = 0 WHERE "id" = ?', 'h1')
    expect(await humanDb.syncHumanOnlyPlaylist({ force: true })).toBe('hidden')
    expect(await prisma.playlist.count({ where: { slug: HUMAN_ONLY_PLAYLIST.slug } })).toBe(1)
    expect(await visiblePlaylistTypes()).toEqual(['weekly-rotation'])
  })

  it('ist ohne force gedrosselt', async () => {
    const t0 = 5_000_000
    expect(await humanDb.syncHumanOnlyPlaylist({ now: t0 })).toBe('hidden')
    await addTrack('h1', 'human', true)
    expect(await humanDb.syncHumanOnlyPlaylist({ now: t0 + 1_000 })).toBe('throttled')
    expect(await humanDb.syncHumanOnlyPlaylist({ now: t0 + 60_000 })).toBe('synced')
  })
})
