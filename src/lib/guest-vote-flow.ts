/**
 * Gast-Weg von POST /api/radio/vote als reine, einspeisbare Funktion (testbar ohne Next).
 *
 * Reihenfolge (jede Stufe läuft nur, wenn alle davor bestanden sind; die Route hat
 * Kill-Switch und Gast-Schalter schon geprüft):
 *   1. globale Drossel      → 429  (ein Zähler, kein Hash, kein Body, keine DB)
 *   2. Adress-Drossel       → 429  (ein SHA-256 über die Adresse, eine Map-Abfrage)
 *   3. Herkunft             → 403  (Origin/Referer gegen die eigene Seite)
 *   4. Content-Length       → 413  (> 512 Byte, ohne zu lesen)
 *   5. Body lesen, begrenzt → 413/400
 *   6. Schein prüfen        → 403  (Format/Ablauf billig, dann eine HMAC)
 *   7. Fenster/Kandidat     → 409/400 (gecachter Kopf-Blick, höchstens ein kleiner
 *                                      Lesezugriff je Channel und Cache-Periode)
 *   8. zählen               → 200/429 (Arbeitsspeicher, nie DB)
 *
 * Nie loggen: Adresse, Hash, Schein.
 */

import { z } from 'zod'
import {
  GUEST_BODY_MAX_BYTES,
  GUEST_TOKEN_MAX_LENGTH,
  isSameOrigin,
  readBodyLimited,
  throttleKeyForAddress,
  validateGuestVote,
  verifyGuestToken,
  type GuestVoteStore,
  type GuestWindowSnapshot,
  type KeyedThrottle,
  type Throttle,
} from './guest-votes'

export const guestVoteSchema = z.object({
  channel: z.enum(['phonk', 'hardtek']),
  decisionSeq: z.number().int().nonnegative(),
  candidateTrackId: z.string().min(1).max(64),
  guestToken: z.string().min(1).max(GUEST_TOKEN_MAX_LENGTH).optional(),
})

export interface GuestFlowDeps {
  now: () => number
  globalThrottle: Throttle
  ipThrottle: KeyedThrottle
  store: GuestVoteStore
  /** Gecachter Kopf-Blick (radio-state.getGuestWindowSnapshot). */
  loadSnapshot: (channel: string, nowMs: number) => Promise<GuestWindowSnapshot | null>
  /** Getter, damit nichts davon vor der globalen Drossel ausgewertet wird. */
  tokenKey: () => Buffer | null
  tokenMaxTtlMs: () => number
  allowedOrigins: () => string[]
  allowLocalhost: boolean
}

export interface GuestFlowResult {
  status: number
  body: { success: boolean; error?: string }
  headers?: Record<string, string>
}

const SLOW_DOWN: GuestFlowResult = {
  status: 429,
  body: { success: false, error: 'Too many requests. Slow down.' },
}

function fail(status: number, error: string, headers?: Record<string, string>): GuestFlowResult {
  return { status, body: { success: false, error }, headers }
}

/** Verarbeitet eine Gast-Stimme. `ip` ist die Client-Adresse (getClientIp); sie wird
 *  hier nur gehasht weitergegeben und nirgends gespeichert oder geloggt. */
export async function handleGuestVote(request: Request, ip: string, deps: GuestFlowDeps): Promise<GuestFlowResult> {
  const nowMs = deps.now()

  // 1. Globale Drossel — vor allem anderen, konstant billig.
  if (!deps.globalThrottle.take(nowMs)) return { ...SLOW_DOWN, headers: { 'Retry-After': '1' } }

  // 2. Drossel je Adresse (Schlüssel = gesalzener Hash).
  if (!deps.ipThrottle.take(throttleKeyForAddress(ip), nowMs)) {
    return { ...SLOW_DOWN, headers: { 'Retry-After': '60' } }
  }

  // 3. Gleiche Herkunft.
  const sameOrigin = isSameOrigin({
    origin: request.headers.get('origin'),
    referer: request.headers.get('referer'),
    host: request.headers.get('x-forwarded-host') ?? request.headers.get('host'),
    allowedOrigins: deps.allowedOrigins(),
    allowLocalhost: deps.allowLocalhost,
  })
  if (!sameOrigin) return fail(403, 'Cross-origin votes are not allowed.')

  // 4. Größe ansagen lassen, bevor gelesen wird.
  const declared = request.headers.get('content-length')
  if (declared != null) {
    const n = Number(declared)
    if (!Number.isFinite(n) || n < 0) return fail(400, 'Invalid JSON body.')
    if (n > GUEST_BODY_MAX_BYTES) return fail(413, 'Request body too large.')
  }

  // 5. Body lesen — auch beim Lesen hart begrenzt (Chunked ohne Content-Length).
  const raw = await readBodyLimited(request, GUEST_BODY_MAX_BYTES)
  if (raw === null) return fail(413, 'Request body too large.')
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return fail(400, 'Invalid JSON body.')
  }
  const parsed = guestVoteSchema.safeParse(body)
  if (!parsed.success) return fail(400, 'Validation error')
  const { channel, decisionSeq, candidateTrackId, guestToken } = parsed.data

  // 6. Schein: passt er zu genau diesem Fenster und ist er nicht abgelaufen?
  const check = verifyGuestToken(guestToken, channel, decisionSeq, nowMs, deps.tokenKey(), deps.tokenMaxTtlMs())
  if (check !== 'ok') {
    return fail(403, check === 'expired' ? 'Guest pass expired, reload.' : 'Invalid guest pass, reload.')
  }

  // 7. Fenster und Kandidat (gecachter Kopf-Blick, nie Schreiben).
  const snap = await deps.loadSnapshot(channel, nowMs)
  const verdict = validateGuestVote(snap, decisionSeq, candidateTrackId, nowMs)
  if (verdict.status !== 200 || !snap) return fail(verdict.status, verdict.error ?? 'Vote rejected.')

  // 8. Zählen — im Arbeitsspeicher, je Adresse genau eine Stimme (Umentscheiden überschreibt).
  const rec = deps.store.record(channel, decisionSeq, ip, candidateTrackId, snap.windowEndMs, nowMs)
  if (rec.status !== 200) return fail(rec.status, rec.error)
  return { status: 200, body: { success: true } }
}
