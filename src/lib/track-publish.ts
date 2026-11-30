/**
 * Veröffentlichungs-Zeitpunkt eines Tracks (`publishedAt`).
 *
 * Befund 30.11.2026: 19 öffentliche Tracks hatten kein `publishedAt`, darunter
 * „Come Closer" (direkt öffentlich hochgeladen). Die Bibliothek sortiert „Neu"
 * nach `publishedAt`, leere Werte stehen dort am Ende: der neueste Track war
 * unsichtbar. Ursache: der Upload (POST /api/tracks) und das Bearbeiten
 * (PUT /api/tracks/[id]) machten Tracks öffentlich, ohne das Feld zu setzen.
 *
 * Regel: Wer öffentlich wird und noch kein `publishedAt` hat, bekommt es jetzt.
 * Ein vorhandener Wert bleibt; auch Zurücknehmen (isPublic=false) und
 * erneutes Veröffentlichen lassen das erste Datum stehen, so bleibt die
 * Reihenfolge der Bibliothek stabil.
 *
 * Release-Slots, Einreichungen und der Boomy-Auto-Publish setzen das Feld
 * schon selbst (dort ist der Release-Zeitpunkt der Moment der Freigabe).
 */

/** `publishedAt` beim Anlegen: wer öffentlich angelegt wird, ist jetzt veröffentlicht. */
export function publishedAtOnCreate(isPublic: boolean, now: Date = new Date()): Date | null {
  return isPublic ? now : null;
}

/**
 * Ergänzung der Update-Daten: Wird ein Track öffentlich und hat noch kein
 * `publishedAt`, kommt es dazu. Sonst bleibt das Feld unberührt.
 */
export function publishedAtOnUpdate(
  existing: { publishedAt: Date | null },
  nextIsPublic: boolean | undefined,
  now: Date = new Date()
): { publishedAt?: Date } {
  if (nextIsPublic !== true || existing.publishedAt) return {};
  return { publishedAt: now };
}
