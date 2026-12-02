-- E-4: Erscheinungsdatum am Track, Jahres-Pools je Genre.
ALTER TABLE "tracks" ADD COLUMN "releasedAt" DATETIME;
ALTER TABLE "pools" ADD COLUMN "year" INTEGER;
CREATE INDEX "pools_year_idx" ON "pools"("year");
