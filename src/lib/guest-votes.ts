/**
 * Gast-Stimmen für Crowd Control — Stimmen ohne Anmeldung, stark gesichert.
 *
 * SERVER-ONLY (node:crypto, process.env). Kein prisma: Gast-Stimmen schreiben NIE in
 * die Datenbank, sie leben je Fenster (channel + decisionSeq) im Arbeitsspeicher dieses
 * einen Node-Prozesses und verfallen mit dem Fenster. Doku: prozesse/kbk-crowd-control.md
 *
 * Schichten (siehe auch guest-vote-flow.ts für die Reihenfolge im Handler):
 *  1. Speicher je Fenster, nie DB; ein Eimer je Channel, Fensterwechsel ersetzt ihn.
 *  2. Fester Deckel je Fenster (GUEST_VOTES_MAX_PER_WINDOW); Umentscheiden bleibt möglich.
 *  3. Signierter Kurzzeit-Schein (HMAC-SHA256 über channel, decisionSeq, Ablauf).
 *  4. Eine Stimme je Client-Adresse; die Adresse nur als gesalzener Hash (Salz je Fenster).
 *  5. Drosseln (global + je Adresse), O(1) und ohne Body/DB/HMAC.
 *  6. Gleiche Herkunft + harte Body-Grenze.
 *  7. Gedeckeltes Gewicht (weightedVoteCounts in radio-probability.ts).
 *  8. Eigener Schalter RADIO_GUEST_VOTES, Zahlen per Umgebungsvariable überschreibbar.
 *
 * Nie loggen: Adressen, Adress-Hashes, Scheine.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// ----------------------------------------------------------------------------
// Konfiguration (benannte Standardwerte, per Umgebungsvariable überschreibbar)
// ----------------------------------------------------------------------------

/** Höchstens so viele verschiedene Gäste je Fenster; darüber 429. */
export const GUEST_VOTES_MAX_PER_WINDOW = 2000
/** Gewicht einer Gast-Stimme (Mitglied = 1). */
export const GUEST_VOTE_WEIGHT = 0.5
/** Deckel für das Gesamtgewicht aller Gast-Stimmen eines Fensters. */
export const GUEST_WEIGHT_CAP = 10
/** Gast-POSTs je Adresse und Minute. */
export const GUEST_VOTES_PER_IP_PER_MINUTE = 12
/** Gast-POSTs je Sekunde über alle Adressen. */
export const GUEST_VOTES_GLOBAL_PER_SECOND = 40
/** Längste Gültigkeit eines Scheins (zusätzlich nie über das Fensterende hinaus). */
export const GUEST_TOKEN_MAX_TTL_MS = 3 * 60_000
/** Harte Body-Grenze für Gast-POSTs in Byte. */
export const GUEST_BODY_MAX_BYTES = 512
/** So lange überlebt ein Fenster-Eimer sein Fensterende (Lock/Advance lesen ihn noch). */
export const GUEST_BUCKET_GRACE_MS = 5 * 60_000
/** Defensiver Deckel für die Zahl der Eimer (Channels sind per Schema auf zwei begrenzt). */
export const GUEST_MAX_BUCKETS = 8
/** Defensiver Deckel für die Schlüssel der Adress-Drossel. */
export const GUEST_IP_THROTTLE_MAX_KEYS = 10_000

/** Fester Kontext für die Ableitung des Schein-Schlüssels (eigener Namensraum, damit
 *  die Signatur mit keiner anderen HMAC im Haus verwechselt werden kann). */
const TOKEN_KEY_CONTEXT = 'kbk:radio:guest-vote-token:v1'
/** Version im signierten Inhalt (Formatwechsel macht alte Scheine ungültig). */
const TOKEN_PAYLOAD_VERSION = 'gv1'
/** Obergrenze für die Schein-Länge, bevor irgendetwas gerechnet wird. */
export const GUEST_TOKEN_MAX_LENGTH = 96

function envNumber(name: string, fallback: number, opts: { min?: number; integer?: boolean } = {}): number {
  const raw = process.env[name]
  if (raw == null || raw.trim() === '') return fallback
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  if (opts.integer && !Number.isInteger(n)) return fallback
  if (opts.min != null && n < opts.min) return fallback
  return n
}

export interface GuestVoteConfig {
  maxPerWindow: number
  weight: number
  weightCap: number
  perIpPerMinute: number
  globalPerSecond: number
  tokenMaxTtlMs: number
}

/** Liest die Zahlenwerte (bei jedem Aufruf, billig) — ungültige Werte fallen auf den Standard. */
export function guestVoteConfig(): GuestVoteConfig {
  return {
    maxPerWindow: envNumber('GUEST_VOTES_MAX_PER_WINDOW', GUEST_VOTES_MAX_PER_WINDOW, { min: 0, integer: true }),
    weight: envNumber('GUEST_VOTE_WEIGHT', GUEST_VOTE_WEIGHT, { min: 0 }),
    weightCap: envNumber('GUEST_WEIGHT_CAP', GUEST_WEIGHT_CAP, { min: 0 }),
    perIpPerMinute: envNumber('GUEST_VOTES_PER_IP_PER_MINUTE', GUEST_VOTES_PER_IP_PER_MINUTE, { min: 0, integer: true }),
    globalPerSecond: envNumber('GUEST_VOTES_GLOBAL_PER_SECOND', GUEST_VOTES_GLOBAL_PER_SECOND, { min: 0, integer: true }),
    tokenMaxTtlMs: envNumber('GUEST_TOKEN_MAX_TTL_MS', GUEST_TOKEN_MAX_TTL_MS, { min: 1000, integer: true }),
  }
}

/** Eigener Schalter: Standard an, `off` schaltet NUR die Gäste ab (unabhängig vom
 *  Crowd-Control-Kill-Switch RADIO_CROWD_CONTROL). */
export function isGuestVotingSwitchOn(): boolean {
  return process.env.RADIO_GUEST_VOTES !== 'off'
}

// ----------------------------------------------------------------------------
// Schicht 3: Signierter Kurzzeit-Schein
// ----------------------------------------------------------------------------

let cachedKey: { base: string; key: Buffer } | null = null

/** Schein-Schlüssel, per HMAC aus dem Server-Geheimnis abgeleitet (AUTH_SECRET, sonst
 *  NEXTAUTH_SECRET). null, wenn kein Geheimnis da ist → Gast-Stimmen aus (fail closed). */
export function guestTokenKey(): Buffer | null {
  const base = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || ''
  if (!base) return null
  if (cachedKey && cachedKey.base === base) return cachedKey.key
  const key = createHmac('sha256', base).update(TOKEN_KEY_CONTEXT).digest()
  cachedKey = { base, key }
  return key
}

/** Gast-Stimmen sind nur aktiv, wenn der Schalter an ist UND ein Geheimnis existiert. */
export function isGuestVotingEnabled(): boolean {
  return isGuestVotingSwitchOn() && guestTokenKey() !== null
}

function tokenSignature(key: Buffer, channel: string, decisionSeq: number, expSec: number): Buffer {
  return createHmac('sha256', key)
    .update(`${TOKEN_PAYLOAD_VERSION}|${channel}|${decisionSeq}|${expSec}`)
    .digest()
}

/** Baut einen Schein „<exp>.<sig>": exp = Ablauf in Unix-Sekunden (Basis 36),
 *  sig = base64url(HMAC-SHA256). Der Schein ist KEIN Geheimnis je Nutzer — er beweist
 *  nur, dass die Kandidaten dieses Fensters kurz zuvor geladen wurden. */
export function signGuestToken(key: Buffer, channel: string, decisionSeq: number, expMs: number): string {
  const expSec = Math.floor(expMs / 1000)
  return `${expSec.toString(36)}.${tokenSignature(key, channel, decisionSeq, expSec).toString('base64url')}`
}

/** Stellt einen Schein für das laufende Fenster aus: Ablauf = Fensterende, höchstens
 *  maxTtlMs ab jetzt. null, wenn Gäste aus sind oder das Fenster schon zu ist. */
export function issueGuestToken(
  channel: string,
  decisionSeq: number,
  windowEndMs: number,
  nowMs: number,
  key: Buffer | null = guestTokenKey(),
  maxTtlMs: number = guestVoteConfig().tokenMaxTtlMs,
): string | null {
  if (!key) return null
  const expMs = Math.min(windowEndMs, nowMs + maxTtlMs)
  // Mindestens eine Sekunde Restlaufzeit, sonst lohnt der Schein nicht (Sekunden-Raster).
  if (expMs - nowMs < 1000) return null
  return signGuestToken(key, channel, decisionSeq, expMs)
}

export type GuestTokenCheck = 'ok' | 'missing' | 'malformed' | 'expired' | 'bad-signature'

const EXP_RE = /^[0-9a-z]{1,8}$/
const SIG_RE = /^[A-Za-z0-9_-]{43}$/

/** Prüft einen Schein gegen das Fenster. Konstante Zeit beim Signatur-Vergleich
 *  (timingSafeEqual auf gleich langen Puffern); Format und Ablauf werden vorher billig
 *  geprüft, damit Müll keine HMAC kostet. */
export function verifyGuestToken(
  token: unknown,
  channel: string,
  decisionSeq: number,
  nowMs: number,
  key: Buffer | null = guestTokenKey(),
  maxTtlMs: number = guestVoteConfig().tokenMaxTtlMs,
): GuestTokenCheck {
  if (!key) return 'missing'
  if (typeof token !== 'string' || token.length === 0) return 'missing'
  if (token.length > GUEST_TOKEN_MAX_LENGTH) return 'malformed'
  const dot = token.indexOf('.')
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return 'malformed'
  const expPart = token.slice(0, dot)
  const sigPart = token.slice(dot + 1)
  if (!EXP_RE.test(expPart) || !SIG_RE.test(sigPart)) return 'malformed'
  const expSec = parseInt(expPart, 36)
  if (!Number.isSafeInteger(expSec)) return 'malformed'
  const expMs = expSec * 1000
  if (expMs <= nowMs) return 'expired'
  // Ein Schein, der weiter in der Zukunft endet, als wir je ausstellen, ist gefälscht
  // oder aus einer anderen Konfiguration (Toleranz: eine Sekunde Raster).
  if (expMs > nowMs + maxTtlMs + 1000) return 'malformed'
  const given = Buffer.from(sigPart, 'base64url')
  const expected = tokenSignature(key, channel, decisionSeq, expSec)
  if (given.length !== expected.length) return 'bad-signature'
  return timingSafeEqual(given, expected) ? 'ok' : 'bad-signature'
}

// ----------------------------------------------------------------------------
// Schicht 5: Drosseln (O(1), konstant billig)
// ----------------------------------------------------------------------------

export interface Throttle {
  /** true = durchlassen (und mitzählen), false = ablehnen (ohne weitere Arbeit). */
  take(nowMs?: number): boolean
}

/** Globale Drossel: festes Zeitfenster, ein Zähler. Ablehnung kostet zwei Vergleiche. */
export function createGlobalThrottle(opts: {
  limit: () => number
  intervalMs: number
  now?: () => number
}): Throttle {
  const clock = opts.now ?? Date.now
  let windowStart = 0
  let count = 0
  return {
    take(nowMs = clock()) {
      if (nowMs - windowStart >= opts.intervalMs || nowMs < windowStart) {
        windowStart = nowMs
        count = 0
      }
      if (count >= opts.limit()) return false
      count++
      return true
    },
  }
}

export interface KeyedThrottle {
  take(key: string, nowMs?: number): boolean
  /** Anzahl gehaltener Schlüssel (für Tests/Beobachtung). */
  size(): number
}

/** Drossel je Schlüssel: festes Zeitfenster je Schlüssel, gedeckelte Schlüsselzahl.
 *  Der Schlüssel ist bereits ein Hash (nie die Klartext-Adresse). */
export function createKeyedThrottle(opts: {
  limit: () => number
  intervalMs: number
  maxKeys: number
  now?: () => number
}): KeyedThrottle {
  const clock = opts.now ?? Date.now
  const entries = new Map<string, { start: number; count: number }>()

  function evict(nowMs: number) {
    // Zuerst abgelaufene Fenster räumen (Map iteriert in Einfüge-Reihenfolge).
    for (const [k, e] of entries) {
      if (entries.size < opts.maxKeys) return
      if (nowMs - e.start >= opts.intervalMs) entries.delete(k)
      else break
    }
    // Reicht das nicht: die ältesten Einträge verwerfen.
    while (entries.size >= opts.maxKeys) {
      const oldest = entries.keys().next().value
      if (oldest === undefined) break
      entries.delete(oldest)
    }
  }

  return {
    take(key, nowMs = clock()) {
      const e = entries.get(key)
      if (e && nowMs - e.start < opts.intervalMs && nowMs >= e.start) {
        if (e.count >= opts.limit()) return false
        e.count++
        return true
      }
      if (e) entries.delete(key) // abgelaufen → neu einsortieren (ans Ende)
      if (opts.limit() <= 0) return false
      if (entries.size >= opts.maxKeys) evict(nowMs)
      entries.set(key, { start: nowMs, count: 1 })
      return true
    },
    size() {
      return entries.size
    },
  }
}

/** Prozess-Salz für die Schlüssel der Adress-Drossel (nur im Speicher, je Start neu). */
const THROTTLE_SALT = randomBytes(16)

/** Drossel-Schlüssel einer Adresse: gesalzener Hash, nie die Adresse selbst. */
export function throttleKeyForAddress(ip: string, salt: Buffer = THROTTLE_SALT): string {
  return createHash('sha256').update(salt).update(ip).digest('base64url').slice(0, 22)
}

// ----------------------------------------------------------------------------
// Schichten 1, 2, 4: Speicher je Fenster
// ----------------------------------------------------------------------------

interface GuestBucket {
  channel: string
  decisionSeq: number
  /** Zufälliges Salz je Fenster, nur im Speicher. */
  salt: Buffer
  expiresAtMs: number
  /** Adress-Hash → candidateTrackId. */
  votes: Map<string, string>
}

export type GuestRecordResult =
  | { status: 200 }
  | { status: 409; error: string }
  | { status: 429; error: string }

/** Gast-Stimmen im Arbeitsspeicher. Ein Eimer je Channel (das laufende Fenster); ein
 *  neueres Fenster ersetzt ihn samt Salz, ein abgelaufener verfällt beim nächsten
 *  Zugriff. Damit wächst nichts über viele Fenster hinweg. */
export class GuestVoteStore {
  private buckets = new Map<string, GuestBucket>()
  private readonly clock: () => number
  private readonly random: (n: number) => Buffer
  private readonly maxPerWindow: () => number
  private readonly graceMs: number
  private readonly maxBuckets: number

  constructor(opts: {
    now?: () => number
    random?: (n: number) => Buffer
    maxPerWindow?: () => number
    graceMs?: number
    maxBuckets?: number
  } = {}) {
    this.clock = opts.now ?? Date.now
    this.random = opts.random ?? randomBytes
    this.maxPerWindow = opts.maxPerWindow ?? (() => guestVoteConfig().maxPerWindow)
    this.graceMs = opts.graceMs ?? GUEST_BUCKET_GRACE_MS
    this.maxBuckets = opts.maxBuckets ?? GUEST_MAX_BUCKETS
  }

  private hash(bucket: GuestBucket, ip: string): string {
    return createHmac('sha256', bucket.salt).update(ip).digest('base64url').slice(0, 22)
  }

  /** Eimer fürs Fenster lesen (null, wenn anderes Fenster oder abgelaufen). */
  private live(channel: string, decisionSeq: number, nowMs: number): GuestBucket | null {
    const b = this.buckets.get(channel)
    if (!b) return null
    if (nowMs >= b.expiresAtMs) {
      this.buckets.delete(channel)
      return null
    }
    return b.decisionSeq === decisionSeq ? b : null
  }

  /** Zählt (oder überschreibt) die Stimme einer Adresse. windowEndMs bestimmt den Verfall. */
  record(
    channel: string,
    decisionSeq: number,
    ip: string,
    candidateTrackId: string,
    windowEndMs: number,
    nowMs: number = this.clock(),
  ): GuestRecordResult {
    let b = this.buckets.get(channel) ?? null
    if (b && nowMs >= b.expiresAtMs) {
      this.buckets.delete(channel)
      b = null
    }
    if (b && b.decisionSeq > decisionSeq) {
      // Veralteter (gecachter) Blick auf den Kopf: nie das neuere Fenster verdrängen.
      return { status: 409, error: 'Voting window changed — reload' }
    }
    if (!b || b.decisionSeq < decisionSeq) {
      if (!b && this.buckets.size >= this.maxBuckets) {
        const oldest = this.buckets.keys().next().value
        if (oldest !== undefined) this.buckets.delete(oldest)
      }
      b = {
        channel,
        decisionSeq,
        salt: this.random(16),
        expiresAtMs: windowEndMs + this.graceMs,
        votes: new Map(),
      }
      this.buckets.set(channel, b)
    }
    const h = this.hash(b, ip)
    if (!b.votes.has(h) && b.votes.size >= this.maxPerWindow()) {
      return { status: 429, error: 'Too many guest votes in this round.' }
    }
    b.votes.set(h, candidateTrackId)
    return { status: 200 }
  }

  /** Rohe Gast-Anzahl je Kandidat für ein Fenster. */
  tally(channel: string, decisionSeq: number, nowMs: number = this.clock()): Record<string, number> {
    const b = this.live(channel, decisionSeq, nowMs)
    const counts: Record<string, number> = {}
    if (!b) return counts
    for (const id of b.votes.values()) counts[id] = (counts[id] ?? 0) + 1
    return counts
  }

  /** Die Gast-Stimme einer Adresse in diesem Fenster (oder null). */
  voteOf(channel: string, decisionSeq: number, ip: string, nowMs: number = this.clock()): string | null {
    const b = this.live(channel, decisionSeq, nowMs)
    if (!b) return null
    return b.votes.get(this.hash(b, ip)) ?? null
  }

  /** Nur für Tests: alles verwerfen. */
  clear(): void {
    this.buckets.clear()
  }

  /** Beobachtung/Tests: Zahl der Eimer und der Einträge insgesamt. */
  stats(): { buckets: number; entries: number } {
    let entries = 0
    for (const b of this.buckets.values()) entries += b.votes.size
    return { buckets: this.buckets.size, entries }
  }
}

/** Der eine Speicher dieses Prozesses (ein Node-Prozess hinter Caddy, siehe rate-limit.ts). */
export const guestVoteStore = new GuestVoteStore()

// ----------------------------------------------------------------------------
// Schicht 6: Herkunft und Größe
// ----------------------------------------------------------------------------

/** Liegt ein Session-Cookie von NextAuth vor (auch gestückelt `.0`, `.1` …)? Reine
 *  Textprüfung der Kopfzeile, kein Entschlüsseln, keine DB. */
export function hasSessionCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false
  for (const part of cookieHeader.split(';')) {
    const name = part.slice(0, part.indexOf('=') >>> 0).trim()
    if (/^(__Secure-|__Host-)?(authjs|next-auth)\.session-token(\.\d+)?$/.test(name)) return true
  }
  return false
}

function originOf(value: string | null): string | null {
  if (!value) return null
  try {
    const u = new URL(value)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    return u.origin
  } catch {
    return null
  }
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const h = new URL(origin).hostname
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost')
  } catch {
    return false
  }
}

/** Die erlaubten Herkünfte: aus AUTH_URL/NEXTAUTH_URL (sonst kaboomkartell.com) plus
 *  optional RADIO_GUEST_ALLOWED_ORIGINS (kommagetrennt). */
export function configuredOrigins(): string[] {
  const out = new Set<string>()
  const site = originOf(process.env.AUTH_URL ?? null) ?? originOf(process.env.NEXTAUTH_URL ?? null)
  out.add(site ?? 'https://kaboomkartell.com')
  for (const raw of (process.env.RADIO_GUEST_ALLOWED_ORIGINS ?? '').split(',')) {
    const o = originOf(raw.trim())
    if (o) out.add(o)
  }
  return [...out]
}

/** Gleiche Herkunft? Origin zählt, ohne Origin der Referer. Erlaubt ist die eigene Seite
 *  (konfigurierte Herkünfte oder der Host der Anfrage selbst), im Entwicklungsmodus
 *  zusätzlich localhost. Fehlt beides → nein. Schützt vor fremden Seiten, die Browser
 *  ihrer Besucher als Stimm-Schleuder benutzen; gegen curl schützt es nicht. */
export function isSameOrigin(input: {
  origin: string | null
  referer: string | null
  host: string | null
  allowedOrigins: string[]
  allowLocalhost: boolean
}): boolean {
  const o = originOf(input.origin) ?? (input.origin ? null : originOf(input.referer))
  if (!o) return false
  if (input.allowedOrigins.includes(o)) return true
  if (input.host) {
    try {
      if (new URL(o).host === input.host.trim().toLowerCase()) return true
    } catch {
      /* fällt durch */
    }
  }
  return input.allowLocalhost && isLocalhostOrigin(o)
}

/** Liest den Body höchstens bis maxBytes. null = zu groß (Lesen wird abgebrochen). */
export async function readBodyLimited(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString('utf8')
}

// ----------------------------------------------------------------------------
// Fenster-Prüfung (dieselben Regeln wie castVote, auf einem gecachten Kopf-Blick)
// ----------------------------------------------------------------------------

/** Billiger Blick auf das laufende Fenster eines Channels (aus radio-state, gecacht). */
export interface GuestWindowSnapshot {
  decisionSeq: number
  locked: boolean
  candidateIds: string[]
  votable: boolean
  windowStartMs: number
  windowEndMs: number
}

/** Prüft eine Gast-Stimme gegen den Kopf-Blick — Regeln und Texte wie castVote, dazu
 *  streng: nach dem Fensterende (= Lock-Zeitpunkt) nie mehr, auch wenn der Lock noch
 *  nicht geschrieben ist. */
export function validateGuestVote(
  snap: GuestWindowSnapshot | null,
  decisionSeq: number,
  candidateTrackId: string,
  nowMs: number,
): { status: number; error?: string } {
  if (!snap) return { status: 409, error: 'No active window' }
  if (snap.decisionSeq !== decisionSeq) return { status: 409, error: 'Voting window changed — reload' }
  if (snap.locked || nowMs >= snap.windowEndMs) return { status: 409, error: 'Voting closed for this track' }
  if (!snap.votable) return { status: 409, error: 'This drop is too short to vote — the booth picks' }
  if (nowMs < snap.windowStartMs) return { status: 409, error: 'Voting opens shortly after the track starts' }
  if (!snap.candidateIds.includes(candidateTrackId)) return { status: 400, error: 'Not a current candidate' }
  return { status: 200 }
}

// ----------------------------------------------------------------------------
// Die Drosseln dieses Prozesses
// ----------------------------------------------------------------------------

/** Globale Drossel für Gast-POSTs (Standard 40 je Sekunde über alle Adressen). */
export const guestGlobalThrottle = createGlobalThrottle({
  limit: () => envNumber('GUEST_VOTES_GLOBAL_PER_SECOND', GUEST_VOTES_GLOBAL_PER_SECOND, { min: 0, integer: true }),
  intervalMs: 1000,
})

/** Drossel je Adresse für Gast-POSTs (Standard 12 je Minute). */
export const guestIpThrottle = createKeyedThrottle({
  limit: () => envNumber('GUEST_VOTES_PER_IP_PER_MINUTE', GUEST_VOTES_PER_IP_PER_MINUTE, { min: 0, integer: true }),
  intervalMs: 60_000,
  maxKeys: GUEST_IP_THROTTLE_MAX_KEYS,
})
