-- publishedAt nachtragen (30.11.2026).
--
-- Befund: öffentliche Tracks ohne publishedAt (Upload und Bearbeiten setzten
-- es nicht, siehe src/lib/track-publish.ts). Die Bibliothek sortiert „Neu"
-- nach publishedAt, leere Werte landen am Ende; neue Tracks wie „Come Closer"
-- standen dadurch ganz hinten.
--
-- Setzt publishedAt = createdAt für öffentliche Tracks mit leerem publishedAt.
-- Idempotent: ein zweiter Lauf findet keine leeren Werte mehr und ändert nichts.
-- Nur UPDATE, kein Schema-Wechsel.
--
-- Datumsform: createdAt steht in drei Schreibweisen in der Datenbank,
--   '2026-11-26T18:41:13.798+00:00'  (Prisma 7, better-sqlite3-Adapter, iso8601)
--   '2026-07-12 22:38:15.835'        (ältere Schreibwege, ohne Zone = UTC)
--   1752359895835                    (Ganzzahl in Millisekunden, frühere Prisma-Engine)
-- Geschrieben wird immer die Form des Adapters ('YYYY-MM-DDTHH:MM:SS.SSS+00:00',
-- Date.toISOString mit +00:00 statt Z). Die liest Prisma richtig und sie sortiert
-- als Text richtig gegen die publishedAt-Werte, die der Adapter selbst schreibt.
-- Belegt in src/lib/__tests__/published-at-backfill.test.ts.
--
-- Ein Wert, den SQLite nicht als Datum lesen kann, ergibt NULL; der Track
-- bleibt dann wie bisher ohne publishedAt (nichts geht verloren).

UPDATE "tracks"
SET "publishedAt" = CASE
    WHEN typeof("createdAt") IN ('integer', 'real')
      THEN strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt" / 1000.0, 'unixepoch')
    ELSE strftime('%Y-%m-%dT%H:%M:%f+00:00', "createdAt")
  END
WHERE "isPublic" = 1
  AND "publishedAt" IS NULL;
