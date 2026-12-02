/**
 * Hörer-Messung des Radios: reine Rechenregeln, ohne Datenbank und ohne Uhr.
 *
 * Gemessen wird am Sender (`radio-broadcaster.ts`): Jede offene Verbindung zum
 * Dauerstrom ist ein Hörer. Einmal je Minute schreibt `radio-listener-log.ts`
 * den Stand je Channel in den Stunden-Eimer `RadioListenerHour`.
 *
 * WAS DIE ZAHL IST UND WAS NICHT
 * ------------------------------
 * Gezählt werden Verbindungen, keine Menschen: wer das Radio in zwei Tabs offen
 * hat, zählt doppelt; der Discord-Bot im Sprachkanal zählt als einer, ganz
 * gleich, wie viele dort sitzen. Es wird nichts über den Hörer gespeichert,
 * keine Adresse und keine Kennung.
 *
 * Zwei Maße je Stunde:
 *   peak            größte gleichzeitige Hörerzahl
 *   listenerSeconds gehörte Zeit aller Hörer zusammen (Hörer mal Sekunden)
 */

/** Abstand der Messungen in Sekunden. */
export const SAMPLE_SECONDS = 60

export interface ListenerHour {
  channel: string
  /** Beginn der Stunde (UTC). */
  hour: Date
  peak: number
  listenerSeconds: number
}

/** Beginn der Stunde in UTC, in der `at` liegt. */
export function hourStart(at: Date): Date {
  const ms = at.getTime()
  return new Date(ms - (ms % 3_600_000))
}

/**
 * Eine Messung in den Stunden-Eimer rechnen. `prev` ist der bisherige Stand
 * der Stunde oder null. Liefert null, wenn es nichts zu schreiben gibt
 * (kein Hörer und noch kein Eimer): leere Stunden bleiben ohne Zeile.
 */
export function mergeSample(
  prev: { peak: number; listenerSeconds: number } | null,
  count: number,
  seconds: number = SAMPLE_SECONDS,
): { peak: number; listenerSeconds: number } | null {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
  if (n === 0) return prev ? { peak: prev.peak, listenerSeconds: prev.listenerSeconds } : null
  return {
    peak: Math.max(prev?.peak ?? 0, n),
    listenerSeconds: (prev?.listenerSeconds ?? 0) + n * seconds,
  }
}

export interface ListenerDay {
  /** Tag in UTC, `JJJJ-MM-TT`. */
  day: string
  /** Größte gleichzeitige Hörerzahl des Tages, je Channel. */
  peakByChannel: Record<string, number>
  /** Größte Stunden-Spitze über alle Channels. */
  peak: number
  /** Gehörte Stunden aller Hörer zusammen, auf eine Nachkommastelle. */
  listenerHours: number
}

/** Stunden-Eimer zu Tagen verdichten, neuester Tag zuerst. */
export function summarizeDays(rows: readonly ListenerHour[]): ListenerDay[] {
  const days = new Map<string, { peakByChannel: Record<string, number>; seconds: number }>()
  for (const row of rows) {
    const day = row.hour.toISOString().slice(0, 10)
    let entry = days.get(day)
    if (!entry) {
      entry = { peakByChannel: {}, seconds: 0 }
      days.set(day, entry)
    }
    entry.peakByChannel[row.channel] = Math.max(entry.peakByChannel[row.channel] ?? 0, row.peak)
    entry.seconds += row.listenerSeconds
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, entry]) => ({
      day,
      peakByChannel: entry.peakByChannel,
      peak: Math.max(0, ...Object.values(entry.peakByChannel)),
      listenerHours: Math.round(entry.seconds / 360) / 10,
    }))
}
