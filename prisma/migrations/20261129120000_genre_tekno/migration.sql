-- Genre-Umbenennung (29.11.2026): „Hardtek" heißt jetzt „Tekno".
--
-- Setzt alle gespeicherten Genre-Werte und Genre-Beschriftungen von „Hardtek"
-- auf „Tekno". Idempotent: ein zweiter Lauf findet nichts mehr und ändert
-- nichts. Der Code liest den Altwert bis dahin weiter richtig (normalizeGenre
-- in src/lib/constants.ts, genreCompatExtension in src/lib/db.ts), die
-- Migration darf also jederzeit nach dem Deploy laufen.
--
-- BEWUSST UNVERÄNDERT (interne Kennungen, siehe Entscheidung von Flow):
--   pools.slug = 'hardtek'                         (Pool-Slug, ?pool=hardtek)
--   radio_heads.channel, radio_plays.channel,
--   radio_votes.channel = 'hardtek'                (Channel-Kennung)
--   timetable_*.subgenre                           (nur raggatek/brazilian-phonk)
--   users.bio und andere Nutzertexte               (gehören den Nutzern)
--
-- Prod-Ablauf laut docs/DEPLOYMENT.md: Service-Stop -> DB-Backup inkl. WAL
-- -> prisma migrate deploy -> Start. Rollback: die UPDATEs mit vertauschten
-- Werten zurückspielen (der Code liest beide Werte).

-- Genre-Werte (exakter Altwert, jede Schreibweise, Leerraum egal)
UPDATE "tracks"    SET "genre" = 'Tekno' WHERE lower(trim("genre")) = 'hardtek';
UPDATE "playlists" SET "genre" = 'Tekno' WHERE lower(trim("genre")) = 'hardtek';
UPDATE "pools"     SET "genre" = 'Tekno' WHERE lower(trim("genre")) = 'hardtek';

-- Pool-Namen: der KBK-Pool heißt genau „Hardtek"
UPDATE "pools" SET "name" = 'Tekno' WHERE lower(trim("name")) = 'hardtek';

-- Sichtbare Beschriftungen, in denen das Genre-Wort vorkommt
-- (Pool-Name/-Beschreibung, Slot-Label, Event-Titel, Startseiten-Texte).
-- „Hardphonk" und „Raggatek" enthalten das Wort nicht und bleiben.
UPDATE "pools" SET "name" = replace(replace("name", 'Hardtek', 'Tekno'), 'HARDTEK', 'TEKNO')
  WHERE "name" LIKE '%hardtek%';
UPDATE "pools" SET "description" = replace(replace("description", 'Hardtek', 'Tekno'), 'HARDTEK', 'TEKNO')
  WHERE "description" LIKE '%hardtek%';
UPDATE "timetable_slots" SET "label" = replace(replace("label", 'Hardtek', 'Tekno'), 'HARDTEK', 'TEKNO')
  WHERE "label" LIKE '%hardtek%';
UPDATE "timetable_events" SET "title" = replace(replace("title", 'Hardtek', 'Tekno'), 'HARDTEK', 'TEKNO')
  WHERE "title" LIKE '%hardtek%';
UPDATE "site_settings" SET "heroSubtitle" = replace(replace("heroSubtitle", 'Hardtek', 'Tekno'), 'HARDTEK', 'TEKNO')
  WHERE "heroSubtitle" LIKE '%hardtek%';
UPDATE "site_settings" SET "aboutText" = replace(replace("aboutText", 'Hardtek', 'Tekno'), 'HARDTEK', 'TEKNO')
  WHERE "aboutText" LIKE '%hardtek%';

-- Neuer Standardwert für site_settings.heroSubtitle (schema.prisma).
-- SQLite kann einen DEFAULT nicht ändern, daher Tabellen-Neuaufbau wie von
-- `prisma migrate diff` erzeugt. Daten bleiben vollständig erhalten.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_site_settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "siteName" TEXT NOT NULL DEFAULT 'KaboomKartell',
    "siteTagline" TEXT NOT NULL DEFAULT 'Underground broadcast by 4Flow',
    "heroTitle" TEXT NOT NULL DEFAULT 'Make Noise Together',
    "heroSubtitle" TEXT NOT NULL DEFAULT 'Phonk · Tekno · Raggatek',
    "aboutText" TEXT NOT NULL DEFAULT '',
    "socialLinks" TEXT,
    "twitchChannel" TEXT,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_site_settings" ("aboutText", "heroSubtitle", "heroTitle", "id", "siteName", "siteTagline", "socialLinks", "twitchChannel", "updatedAt") SELECT "aboutText", "heroSubtitle", "heroTitle", "id", "siteName", "siteTagline", "socialLinks", "twitchChannel", "updatedAt" FROM "site_settings";
DROP TABLE "site_settings";
ALTER TABLE "new_site_settings" RENAME TO "site_settings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
