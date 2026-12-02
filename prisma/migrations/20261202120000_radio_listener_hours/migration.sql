-- Hörer-Messung des Radios (02.12.2026): ein Eimer je Channel und Stunde.
--
-- Rein additiv: eine neue Tabelle, keine Änderung an Bestehendem. Der Code
-- verträgt die fehlende Tabelle (der Schreiber meldet es einmal und schweigt,
-- das Admin zeigt eine leere Liste), die Migration darf also jederzeit nach
-- dem Deploy laufen. Rollback: DROP TABLE "radio_listener_hours".

CREATE TABLE "radio_listener_hours" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "channel" TEXT NOT NULL,
  "hour" DATETIME NOT NULL,
  "peak" INTEGER NOT NULL DEFAULT 0,
  "listenerSeconds" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "radio_listener_hours_channel_hour_key" ON "radio_listener_hours"("channel", "hour");
CREATE INDEX "radio_listener_hours_hour_idx" ON "radio_listener_hours"("hour");
