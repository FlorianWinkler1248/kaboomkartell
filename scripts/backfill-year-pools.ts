/**
 * Nachfüll-Skript: Jahres-Pools für den Bestand (E-4)
 *
 * Hängt jeden Track, der in einem Genre-Pool liegt, zusätzlich in den
 * Jahres-Pool seines Genres (Erscheinungsjahr, lib/year-pools.ts). Fehlende
 * Jahres-Pools entstehen dabei. IDEMPOTENT: ein zweiter Lauf ändert nichts.
 * Sendeplan und Genre-Pools bleiben unberührt.
 *
 * Ausführen (Server, nach der Migration `year_pools` und `prisma generate`):
 *   pnpm tsx scripts/backfill-year-pools.ts
 */

import prisma from '../src/lib/db';
import { syncTrackYearPool } from '../src/lib/boomy';

async function main() {
  const rows = await prisma.poolTrack.findMany({
    where: { pool: { year: null, ownerArtistId: null } },
    select: { trackId: true },
    distinct: ['trackId'],
  });

  const perPool = new Map<string, number>();
  let none = 0;
  for (const row of rows) {
    const slug = await syncTrackYearPool(row.trackId);
    if (slug) perPool.set(slug, (perPool.get(slug) ?? 0) + 1);
    else none += 1;
  }

  console.log(`Tracks in Genre-Pools: ${rows.length}`);
  for (const [slug, count] of [...perPool.entries()].sort()) {
    console.log(`  ${slug}: ${count}`);
  }
  if (none > 0) console.log(`  ohne Jahres-Pool (Genre passt nicht zum Pool): ${none}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
