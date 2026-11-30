/**
 * Prisma Client Singleton (Prisma 7)
 *
 * Nutzt den better-sqlite3 Adapter. Stellt sicher, dass nur eine Instanz
 * existiert (Hot-Reload-sicher in Dev, eine Connection pro Prozess in Prod).
 *
 * SQLite-Concurrency (gegen SQLITE_BUSY → HTTP 503 bei parallelen Reads während
 * eines Writes, z.B. unter RSC-Prefetch-Wellen):
 *  - `timeout: 5000` (= better-sqlite3 busy_timeout): ein Reader wartet bis zu 5s
 *    auf einen Lock, statt sofort SQLITE_BUSY zu werfen. Direkt als Adapter-Option
 *    (BetterSQLite3InputParams erbt better-sqlite3 Options).
 *  - WAL-Journal-Modus: erlaubt parallele Reads während eines Writes. Wird per
 *    PRAGMA nach Client-Erstellung gesetzt (der Adapter bietet keine PRAGMA-Option).
 *    WAL ist PERSISTENT in der DB-Datei und erzeugt zusätzliche `-wal`/`-shm`-Files
 *    — bei Server-Reset/Backup mittragen (siehe pflicht/server-reset-db-migration).
 *
 * `timestampFormat` bleibt bewusst auf dem Adapter-Default (keine Datums-Semantik
 * ändern — wäre eine Regression auf Bestandsdaten).
 */

import { PrismaClient, Prisma } from '@/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { normalizeGenre, normalizeGenreText } from '@/lib/constants';

/**
 * Genre-Umbenennung „Hardtek" → „Tekno" (29.11.2026), sicherer Übergang:
 * Solange die Migration genre_tekno auf dem Server nicht gelaufen ist, stehen
 * in der DB noch Altwerte. Diese Result-Extension liefert sie beim LESEN schon
 * im neuen Namen aus — für jede Abfrage über diesen Client, auch verschachtelt
 * (include/select) und in Transaktionen. Damit fällt kein Track, Pool oder Slot
 * aus Radio, Bibliothek, Filtern oder Farbzuordnung.
 *
 * Nicht abgedeckt (dort wird explizit normalisiert): WHERE-Filter
 * (genreDbValues), groupBy/distinct-Ergebnisse und Raw-Queries.
 * Nach der Migration ist die Extension wirkungslos, aber harmlos.
 */
const genreCompatExtension = Prisma.defineExtension({
  name: 'genre-compat',
  result: {
    track: {
      genre: { needs: { genre: true }, compute: (t: { genre: string | null }) => normalizeGenre(t.genre) },
    },
    playlist: {
      genre: { needs: { genre: true }, compute: (p: { genre: string | null }) => normalizeGenre(p.genre) },
    },
    pool: {
      genre: { needs: { genre: true }, compute: (p: { genre: string | null }) => normalizeGenre(p.genre) },
      name: { needs: { name: true }, compute: (p: { name: string }) => normalizeGenreText(p.name) },
    },
    timetableSlot: {
      label: { needs: { label: true }, compute: (s: { label: string | null }) => normalizeGenreText(s.label) },
    },
    timetableEvent: {
      title: { needs: { title: true }, compute: (e: { title: string }) => normalizeGenreText(e.title) },
    },
    // Runde 2: freie Texte zeigen nie „Hardtek" (Bio im Profil, Missionen auf /plan).
    user: {
      bio: { needs: { bio: true }, compute: (u: { bio: string | null }) => normalizeGenreText(u.bio) },
    },
    artistProfile: {
      bio: { needs: { bio: true }, compute: (a: { bio: string | null }) => normalizeGenreText(a.bio) },
    },
    mission: {
      title: { needs: { title: true }, compute: (m: { title: string }) => normalizeGenreText(m.title) },
      summary: { needs: { summary: true }, compute: (m: { summary: string }) => normalizeGenreText(m.summary) },
      body: { needs: { body: true }, compute: (m: { body: string }) => normalizeGenreText(m.body) },
      translations: {
        needs: { translations: true },
        compute: (m: { translations: string | null }) => normalizeGenreText(m.translations),
      },
    },
  },
});

function createPrismaClient() {
  const adapter = new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL || 'file:./prisma/dev.db',
    timeout: 5000,
  });
  const client = new PrismaClient({ adapter });
  // WAL einmalig + idempotent setzen (persistent in der DB-Datei). Fire-and-forget,
  // da der Modul-Export synchron ist; $queryRawUnsafe, weil PRAGMA journal_mode eine
  // Zeile zurückgibt. Fehler hier dürfen den Start nicht blockieren.
  void client.$queryRawUnsafe('PRAGMA journal_mode = WAL;').catch(() => {});
  return client.$extends(genreCompatExtension);
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

/** Client innerhalb von prisma.$transaction(async (tx) => …) — mit Extension.
 *  Ersetzt Prisma.TransactionClient, das die Extension nicht kennt. */
export type DbTransactionClient = Omit<
  ExtendedPrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'
>;

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Singleton auch in Production memoisieren: garantiert genau EINE
// better-sqlite3-Connection pro Prozess → weniger Lock-Contention.
globalForPrisma.prisma = prisma;

export default prisma;
