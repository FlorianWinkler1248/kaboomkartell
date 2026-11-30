// publishedAt: Schreibregel (track-publish.ts), Rückfall-Sortierung
// (track-order.ts) und die Daten-Migration 20261130120000_published_at_backfill.
//
// Die Migration läuft gegen eine Wegwerf-SQLite (Muster human-tracks.test.ts),
// gelesen wird danach über den echten Prisma-Client mit better-sqlite3-Adapter.
// So ist belegt, dass Prisma die geschriebene Form richtig liest und dass sie
// als Text richtig gegen vom Adapter geschriebene Werte sortiert.

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { publishedAtOnCreate, publishedAtOnUpdate } from '../track-publish'
import { releaseDate, sortNewestFirst } from '../track-order'

describe('publishedAtOnCreate', () => {
  it('öffentlich angelegt bekommt jetzt, sonst leer', () => {
    const now = new Date('2026-11-30T10:00:00.000Z')
    expect(publishedAtOnCreate(true, now)).toEqual(now)
    expect(publishedAtOnCreate(false, now)).toBeNull()
  })
})

describe('publishedAtOnUpdate', () => {
  const now = new Date('2026-11-30T10:00:00.000Z')
  const before = new Date('2026-07-01T00:00:00.000Z')

  it('wird öffentlich ohne publishedAt: setzt jetzt', () => {
    expect(publishedAtOnUpdate({ publishedAt: null }, true, now)).toEqual({ publishedAt: now })
  })

  it('vorhandenes publishedAt bleibt beim erneuten Veröffentlichen', () => {
    expect(publishedAtOnUpdate({ publishedAt: before }, true, now)).toEqual({})
  })

  it('Zurücknehmen und Bearbeiten ohne isPublic lassen das Feld unberührt', () => {
    expect(publishedAtOnUpdate({ publishedAt: before }, false, now)).toEqual({})
    expect(publishedAtOnUpdate({ publishedAt: null }, false, now)).toEqual({})
    expect(publishedAtOnUpdate({ publishedAt: null }, undefined, now)).toEqual({})
  })
})

describe('releaseDate und sortNewestFirst', () => {
  it('fällt bei leerem publishedAt auf createdAt zurück', () => {
    const a = { id: 'a', publishedAt: new Date('2026-08-01'), createdAt: new Date('2026-07-01') }
    const b = { id: 'b', publishedAt: null, createdAt: new Date('2026-11-26') }
    const c = { id: 'c', publishedAt: new Date('2026-10-01'), createdAt: new Date('2026-01-01') }
    expect(releaseDate(b)).toEqual(b.createdAt)
    expect(sortNewestFirst([a, b, c]).map((t) => t.id)).toEqual(['b', 'c', 'a'])
  })
})

// --- Migration -------------------------------------------------------------

const TEST_DB = path.resolve('./prisma/test-published-at.db')
const MIGRATION = path.resolve('./prisma/migrations/20261130120000_published_at_backfill/migration.sql')
let prisma: typeof import('../db').default

function wipeDbFiles() {
  for (const f of [TEST_DB, `${TEST_DB}-wal`, `${TEST_DB}-shm`]) {
    if (fs.existsSync(f)) fs.unlinkSync(f)
  }
}

function runMigration(): number {
  const db = new Database(TEST_DB)
  const changes = db.prepare(
    fs.readFileSync(MIGRATION, 'utf8').replace(/^--.*$/gm, '').trim().replace(/;$/, '')
  ).run().changes
  db.close()
  return changes
}

beforeAll(async () => {
  wipeDbFiles()
  const db = new Database(TEST_DB)
  db.exec(`
    CREATE TABLE "tracks" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "isPublic" BOOLEAN NOT NULL DEFAULT false,
      "publishedAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME
    );
  `)
  const insert = db.prepare('INSERT INTO "tracks"("id","isPublic","publishedAt","createdAt") VALUES (?,?,?,?)')
  // Vorhandene Werte in der Form des Adapters
  insert.run('alt-iso', 1, '2026-10-02T11:41:45.918+00:00', '2026-10-02T11:41:45.918+00:00')
  insert.run('mitte-iso', 1, '2026-11-20T09:00:00.000+00:00', '2026-11-20T09:00:00.000+00:00')
  // Leer und öffentlich, drei Schreibweisen von createdAt
  insert.run('come-closer', 1, null, '2026-11-26T18:41:13.798+00:00')
  insert.run('sommer', 1, null, '2026-07-12 22:38:15.835')
  insert.run('ganzzahl', 1, null, Date.parse('2026-11-21T12:00:00.250Z'))
  // Leer, aber nicht öffentlich: bleibt leer
  insert.run('versteckt', 0, null, '2026-11-29T00:00:00.000+00:00')
  db.close()

  process.env.DATABASE_URL = `file:${TEST_DB}`
  prisma = (await import('../db')).default
})

afterAll(async () => {
  await prisma?.$disconnect?.()
  wipeDbFiles()
})

describe('Migration published_at_backfill', () => {
  it('füllt nur öffentliche leere Werte, in der Form des Adapters, und ist idempotent', async () => {
    expect(runMigration()).toBe(3)
    expect(runMigration()).toBe(0)

    const db = new Database(TEST_DB, { readonly: true })
    const raw = Object.fromEntries(
      (db.prepare('SELECT "id", "publishedAt" FROM "tracks"').all() as { id: string; publishedAt: string | null }[])
        .map((r) => [r.id, r.publishedAt])
    )
    db.close()
    expect(raw['come-closer']).toBe('2026-11-26T18:41:13.798+00:00')
    expect(raw['sommer']).toBe('2026-07-12T22:38:15.835+00:00')
    expect(raw['ganzzahl']).toBe('2026-11-21T12:00:00.250+00:00')
    expect(raw['versteckt']).toBeNull()
    expect(raw['alt-iso']).toBe('2026-10-02T11:41:45.918+00:00')
  })

  it('Prisma liest die Werte als richtige Zeitpunkte und sortiert „Neu" richtig', async () => {
    const rows = await prisma.track.findMany({
      where: { isPublic: true },
      select: { id: true, publishedAt: true },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    })
    expect(rows.map((r) => r.id)).toEqual(['come-closer', 'ganzzahl', 'mitte-iso', 'alt-iso', 'sommer'])
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.publishedAt?.toISOString()]))
    expect(byId['come-closer']).toBe('2026-11-26T18:41:13.798Z')
    expect(byId['sommer']).toBe('2026-07-12T22:38:15.835Z')
    expect(byId['ganzzahl']).toBe('2026-11-21T12:00:00.250Z')
  })

  it('ein vom Adapter geschriebener Wert sortiert mit den nachgetragenen zusammen', async () => {
    await prisma.$executeRawUnsafe('INSERT INTO "tracks"("id","isPublic","createdAt") VALUES (?,?,?)',
      'neu-ueber-prisma', 1, '2026-11-30T08:00:00.000+00:00')
    await prisma.track.update({
      where: { id: 'neu-ueber-prisma' },
      data: { publishedAt: new Date('2026-11-26T18:41:13.799Z') },
      select: { id: true },
    })
    const rows = await prisma.track.findMany({
      where: { isPublic: true },
      select: { id: true },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }],
      take: 2,
    })
    // 1 ms nach „Come Closer": steht davor, als Text wie als Zeitpunkt.
    expect(rows.map((r) => r.id)).toEqual(['neu-ueber-prisma', 'come-closer'])
  })
})
