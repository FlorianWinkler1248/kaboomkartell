/**
 * Hörer-Messung des Radios: der Schreiber (SERVER-ONLY: prisma, Timer).
 *
 * Einmal je Minute fragt er den Sender nach der Hörerzahl je Channel und
 * rechnet sie in den Stunden-Eimer `RadioListenerHour`. Die Regeln stehen in
 * `radio-listeners.ts`. Ohne Hörer schreibt er nichts.
 *
 * Der Schreiber darf das Radio nie stören: Jeder Fehler (etwa eine noch nicht
 * eingespielte Migration) wird einmal gemeldet und sonst verschluckt.
 */

import prisma from './db'
import { SAMPLE_SECONDS, hourStart, mergeSample } from './radio-listeners'

type CountSource = () => Iterable<readonly [channel: string, count: number]>

const globalForLog = globalThis as unknown as {
  kbkListenerLog?: { timer: ReturnType<typeof setInterval>; source: CountSource }
}

let warned = false

/** Eine Messung schreiben. Eigene Funktion, damit sie ohne Timer prüfbar ist. */
export async function recordListenerSample(
  source: CountSource,
  at: Date = new Date(),
): Promise<void> {
  const hour = hourStart(at)
  for (const [channel, count] of source()) {
    if (count <= 0) continue
    try {
      const key = { channel_hour: { channel, hour } }
      const prev = await prisma.radioListenerHour.findUnique({ where: key })
      const next = mergeSample(prev, count)
      if (!next) continue
      await prisma.radioListenerHour.upsert({
        where: key,
        create: { channel, hour, ...next },
        update: next,
      })
    } catch (err) {
      if (!warned) {
        warned = true
        console.error('[radio-listener-log] Messung nicht geschrieben:', err)
      }
    }
  }
}

/**
 * Den Minuten-Takt starten. Mehrfacher Aufruf ist unschädlich: Es läuft immer
 * genau ein Timer, über Modul-Neuladen hinweg (HMR im Dev).
 */
export function ensureListenerLog(source: CountSource): void {
  const running = globalForLog.kbkListenerLog
  if (running) {
    running.source = source
    return
  }
  const state = {
    source,
    timer: setInterval(() => {
      void recordListenerSample(() => state.source())
    }, SAMPLE_SECONDS * 1000),
  }
  // Der Timer hält den Prozess nicht am Leben (Tests, Bau).
  state.timer.unref?.()
  globalForLog.kbkListenerLog = state
}
