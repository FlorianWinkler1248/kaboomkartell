// Gast-Stimmen (guest-votes.ts, guest-vote-flow.ts, weightedVoteCounts): je Schicht
// mindestens ein Test. Ohne echte Wartezeiten — Uhr und Zufall sind eingespeist.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  GuestVoteStore,
  createGlobalThrottle,
  createKeyedThrottle,
  guestTokenKey,
  hasSessionCookie,
  isGuestVotingEnabled,
  isSameOrigin,
  issueGuestToken,
  readBodyLimited,
  signGuestToken,
  throttleKeyForAddress,
  validateGuestVote,
  verifyGuestToken,
  guestVoteConfig,
  type GuestWindowSnapshot,
} from '../guest-votes'
import { handleGuestVote, type GuestFlowDeps } from '../guest-vote-flow'
import { resolveWinner, weightedVoteCounts } from '../radio-probability'

const KEY = Buffer.alloc(32, 7)
const T0 = 1_900_000_000_000

function counter(start = 0) {
  let n = start
  return (size: number) => {
    n++
    return Buffer.alloc(size, n)
  }
}

// ----------------------------------------------------------------------------
// Schicht 3: Schein
// ----------------------------------------------------------------------------

describe('Gast-Schein (Schicht 3)', () => {
  it('gültiger Schein passt genau zu seinem Fenster', () => {
    const tok = signGuestToken(KEY, 'phonk', 42, T0 + 60_000)
    expect(tok).toMatch(/^[0-9a-z]+\.[A-Za-z0-9_-]{43}$/)
    expect(verifyGuestToken(tok, 'phonk', 42, T0, KEY)).toBe('ok')
  })

  it('abgelaufener Schein → expired', () => {
    const tok = signGuestToken(KEY, 'phonk', 42, T0 + 5_000)
    expect(verifyGuestToken(tok, 'phonk', 42, T0 + 5_000, KEY)).toBe('expired')
    expect(verifyGuestToken(tok, 'phonk', 42, T0 + 60_000, KEY)).toBe('expired')
  })

  it('falsches Fenster (decisionSeq oder Channel) → bad-signature', () => {
    const tok = signGuestToken(KEY, 'phonk', 42, T0 + 60_000)
    expect(verifyGuestToken(tok, 'phonk', 43, T0, KEY)).toBe('bad-signature')
    expect(verifyGuestToken(tok, 'hardtek', 42, T0, KEY)).toBe('bad-signature')
  })

  it('manipulierter Schein (Signatur, Ablauf, fremder Schlüssel, Müll) → abgelehnt', () => {
    const tok = signGuestToken(KEY, 'phonk', 42, T0 + 60_000)
    const [exp, sig] = tok.split('.')
    const flipped = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A')
    expect(verifyGuestToken(`${exp}.${flipped}`, 'phonk', 42, T0, KEY)).toBe('bad-signature')
    // Ablauf verlängert, Signatur alt → passt nicht mehr.
    const longer = (parseInt(exp, 36) + 30).toString(36)
    expect(verifyGuestToken(`${longer}.${sig}`, 'phonk', 42, T0, KEY)).toBe('bad-signature')
    expect(verifyGuestToken(tok, 'phonk', 42, T0, Buffer.alloc(32, 8))).toBe('bad-signature')
    expect(verifyGuestToken('', 'phonk', 42, T0, KEY)).toBe('missing')
    expect(verifyGuestToken(undefined, 'phonk', 42, T0, KEY)).toBe('missing')
    expect(verifyGuestToken('a.b.c', 'phonk', 42, T0, KEY)).toBe('malformed')
    expect(verifyGuestToken('x'.repeat(500), 'phonk', 42, T0, KEY)).toBe('malformed')
    expect(verifyGuestToken(`${exp}.${sig}=`, 'phonk', 42, T0, KEY)).toBe('malformed')
  })

  it('Ablauf weit jenseits dessen, was je ausgestellt wird → malformed', () => {
    const tok = signGuestToken(KEY, 'phonk', 42, T0 + 24 * 3600_000)
    expect(verifyGuestToken(tok, 'phonk', 42, T0, KEY, 180_000)).toBe('malformed')
  })

  it('Ausstellung: Ablauf = Fensterende, höchstens maxTtl; geschlossenes Fenster → null', () => {
    const shortTok = issueGuestToken('phonk', 1, T0 + 30_000, T0, KEY, 180_000)!
    expect(parseInt(shortTok.split('.')[0], 36) * 1000).toBe(T0 + 30_000)
    const longTok = issueGuestToken('phonk', 1, T0 + 600_000, T0, KEY, 180_000)!
    expect(parseInt(longTok.split('.')[0], 36) * 1000).toBe(T0 + 180_000)
    expect(issueGuestToken('phonk', 1, T0 + 500, T0, KEY, 180_000)).toBeNull()
    expect(issueGuestToken('phonk', 1, T0 + 60_000, T0, null, 180_000)).toBeNull()
  })
})

// ----------------------------------------------------------------------------
// Schicht 8: Schalter und Geheimnis
// ----------------------------------------------------------------------------

describe('Schalter RADIO_GUEST_VOTES und Geheimnis (Schicht 8)', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
  })

  it('ohne Geheimnis aus (fail closed), mit Geheimnis an, mit Schalter off aus', () => {
    delete process.env.AUTH_SECRET
    delete process.env.NEXTAUTH_SECRET
    delete process.env.RADIO_GUEST_VOTES
    expect(guestTokenKey()).toBeNull()
    expect(isGuestVotingEnabled()).toBe(false)

    process.env.NEXTAUTH_SECRET = 'geheim'
    expect(isGuestVotingEnabled()).toBe(true)
    // Abgeleiteter Schlüssel ist nicht das Geheimnis selbst.
    expect(guestTokenKey()!.toString('utf8')).not.toContain('geheim')

    process.env.RADIO_GUEST_VOTES = 'off'
    expect(isGuestVotingEnabled()).toBe(false)
  })

  it('Zahlenwerte per Umgebung überschreibbar, Unsinn fällt auf den Standard', () => {
    process.env.GUEST_VOTES_MAX_PER_WINDOW = '50'
    process.env.GUEST_VOTE_WEIGHT = 'abc'
    const cfg = guestVoteConfig()
    expect(cfg.maxPerWindow).toBe(50)
    expect(cfg.weight).toBe(0.5)
    expect(cfg.weightCap).toBe(10)
    expect(cfg.perIpPerMinute).toBe(12)
    expect(cfg.globalPerSecond).toBe(40)
  })
})

// ----------------------------------------------------------------------------
// Schichten 1, 2, 4: Speicher
// ----------------------------------------------------------------------------

describe('Gast-Speicher (Schichten 1, 2, 4)', () => {
  let store: GuestVoteStore
  beforeEach(() => {
    store = new GuestVoteStore({ now: () => T0, random: counter(), maxPerWindow: () => 3 })
  })

  it('eine Stimme je Adresse; Umentscheiden überschreibt', () => {
    expect(store.record('phonk', 1, '1.1.1.1', 'a', T0 + 60_000).status).toBe(200)
    expect(store.record('phonk', 1, '1.1.1.1', 'b', T0 + 60_000).status).toBe(200)
    expect(store.record('phonk', 1, '2.2.2.2', 'b', T0 + 60_000).status).toBe(200)
    expect(store.tally('phonk', 1)).toEqual({ b: 2 })
    expect(store.voteOf('phonk', 1, '1.1.1.1')).toBe('b')
    expect(store.voteOf('phonk', 1, '9.9.9.9')).toBeNull()
  })

  it('Adresse liegt nie im Klartext im Speicher', () => {
    store.record('phonk', 1, '203.0.113.77', 'a', T0 + 60_000)
    const buckets = (store as unknown as { buckets: Map<string, { votes: Map<string, string> }> }).buckets
    const keys = [...buckets.get('phonk')!.votes.keys()]
    expect(keys.join('|')).not.toContain('203.0.113.77')
  })

  it('Deckel je Fenster: neuer Gast darüber → 429, Umentscheiden bleibt möglich', () => {
    for (const ip of ['1', '2', '3']) expect(store.record('phonk', 1, ip, 'a', T0 + 60_000).status).toBe(200)
    expect(store.record('phonk', 1, '4', 'a', T0 + 60_000).status).toBe(429)
    expect(store.record('phonk', 1, '2', 'b', T0 + 60_000).status).toBe(200)
    expect(store.tally('phonk', 1)).toEqual({ a: 2, b: 1 })
  })

  it('Verfall beim Fensterwechsel: neues Fenster ersetzt das alte samt Salz', () => {
    store.record('phonk', 1, '1.1.1.1', 'a', T0 + 60_000)
    store.record('phonk', 2, '1.1.1.1', 'x', T0 + 120_000)
    expect(store.tally('phonk', 1)).toEqual({})
    expect(store.tally('phonk', 2)).toEqual({ x: 1 })
    expect(store.stats()).toEqual({ buckets: 1, entries: 1 })
  })

  it('veralteter Kopf-Blick verdrängt nie das neuere Fenster (409)', () => {
    store.record('phonk', 5, '1.1.1.1', 'a', T0 + 60_000)
    expect(store.record('phonk', 4, '2.2.2.2', 'a', T0 + 60_000).status).toBe(409)
    expect(store.tally('phonk', 5)).toEqual({ a: 1 })
  })

  it('Verfall spätestens nach Fensterende + Gnadenfrist', () => {
    let now = T0
    const s = new GuestVoteStore({ now: () => now, random: counter(), graceMs: 1000 })
    s.record('phonk', 1, '1.1.1.1', 'a', T0 + 10_000)
    now = T0 + 10_999
    expect(s.tally('phonk', 1)).toEqual({ a: 1 })
    now = T0 + 11_000
    expect(s.tally('phonk', 1)).toEqual({})
    expect(s.stats().buckets).toBe(0)
  })

  it('Speicher wächst über viele Fenster nicht', () => {
    const s = new GuestVoteStore({ now: () => T0, random: counter(), maxPerWindow: () => 2000 })
    for (let seq = 1; seq <= 500; seq++) {
      for (let i = 0; i < 20; i++) {
        s.record('phonk', seq, `10.0.${seq % 256}.${i}`, 'a', T0 + 60_000)
        s.record('hardtek', seq, `10.1.${seq % 256}.${i}`, 'b', T0 + 60_000)
      }
    }
    expect(s.stats()).toEqual({ buckets: 2, entries: 40 })
  })

  it('Eimer-Deckel greift auch bei unerwarteten Channel-Namen', () => {
    const s = new GuestVoteStore({ now: () => T0, random: counter(), maxBuckets: 2 })
    for (const ch of ['a', 'b', 'c', 'd']) s.record(ch, 1, '1', 'x', T0 + 60_000)
    expect(s.stats().buckets).toBe(2)
  })
})

// ----------------------------------------------------------------------------
// Schicht 5: Drosseln
// ----------------------------------------------------------------------------

describe('Drosseln (Schicht 5)', () => {
  it('global: 40 je Sekunde, danach sofort nein, nächste Sekunde wieder ja', () => {
    const g = createGlobalThrottle({ limit: () => 40, intervalMs: 1000, now: () => T0 })
    for (let i = 0; i < 40; i++) expect(g.take(T0 + i)).toBe(true)
    expect(g.take(T0 + 500)).toBe(false)
    expect(g.take(T0 + 999)).toBe(false)
    expect(g.take(T0 + 1000)).toBe(true)
  })

  it('je Adresse: 12 je Minute, andere Adresse unberührt, nach einer Minute wieder frei', () => {
    const k = createKeyedThrottle({ limit: () => 12, intervalMs: 60_000, maxKeys: 100, now: () => T0 })
    const a = throttleKeyForAddress('1.1.1.1')
    for (let i = 0; i < 12; i++) expect(k.take(a, T0)).toBe(true)
    expect(k.take(a, T0 + 30_000)).toBe(false)
    expect(k.take(throttleKeyForAddress('2.2.2.2'), T0)).toBe(true)
    expect(k.take(a, T0 + 60_000)).toBe(true)
  })

  it('Schlüssel-Zahl bleibt gedeckelt; Schlüssel ist ein Hash, nicht die Adresse', () => {
    const k = createKeyedThrottle({ limit: () => 12, intervalMs: 60_000, maxKeys: 50, now: () => T0 })
    for (let i = 0; i < 1000; i++) k.take(throttleKeyForAddress(`10.0.${i >> 8}.${i & 255}`), T0)
    expect(k.size()).toBeLessThanOrEqual(50)
    expect(throttleKeyForAddress('1.1.1.1')).not.toContain('1.1.1.1')
  })
})

// ----------------------------------------------------------------------------
// Schicht 6: Herkunft, Größe, Kandidat
// ----------------------------------------------------------------------------

describe('Herkunft, Größe, Fenster (Schicht 6)', () => {
  const base = { allowedOrigins: ['https://kaboomkartell.com'], allowLocalhost: false }

  it('Origin gleich → ja; fremd, fehlend oder "null" → nein; Referer als Ersatz', () => {
    expect(isSameOrigin({ ...base, origin: 'https://kaboomkartell.com', referer: null, host: null })).toBe(true)
    expect(isSameOrigin({ ...base, origin: 'https://www.kaboomkartell.com', referer: null, host: 'www.kaboomkartell.com' })).toBe(true)
    expect(isSameOrigin({ ...base, origin: 'https://evil.example', referer: null, host: 'kaboomkartell.com' })).toBe(false)
    expect(isSameOrigin({ ...base, origin: null, referer: null, host: 'kaboomkartell.com' })).toBe(false)
    expect(isSameOrigin({ ...base, origin: 'null', referer: 'https://kaboomkartell.com/x', host: null })).toBe(false)
    expect(isSameOrigin({ ...base, origin: null, referer: 'https://kaboomkartell.com/radio', host: null })).toBe(true)
  })

  it('localhost nur im Entwicklungsmodus', () => {
    const o = { origin: 'http://localhost:3000', referer: null, host: 'kaboomkartell.com', allowedOrigins: [] }
    expect(isSameOrigin({ ...o, allowLocalhost: false })).toBe(false)
    expect(isSameOrigin({ ...o, allowLocalhost: true })).toBe(true)
  })

  it('Session-Cookie-Erkennung rein textuell (auch gestückelt)', () => {
    expect(hasSessionCookie(null)).toBe(false)
    expect(hasSessionCookie('theme=dark; NEXT_LOCALE=de')).toBe(false)
    expect(hasSessionCookie('a=1; __Secure-authjs.session-token=xyz')).toBe(true)
    expect(hasSessionCookie('authjs.session-token.0=xyz')).toBe(true)
    expect(hasSessionCookie('next-auth.session-token=xyz')).toBe(true)
    expect(hasSessionCookie('authjs.csrf-token=xyz')).toBe(false)
  })

  it('Body-Lesen bricht über der Grenze ab', async () => {
    const small = new Request('http://x/', { method: 'POST', body: 'x'.repeat(512) })
    expect(await readBodyLimited(small, 512)).toBe('x'.repeat(512))
    const big = new Request('http://x/', { method: 'POST', body: 'x'.repeat(513) })
    expect(await readBodyLimited(big, 512)).toBeNull()
  })

  it('Fenster-Regeln wie castVote, plus streng nach Fensterende', () => {
    const snap: GuestWindowSnapshot = {
      decisionSeq: 3, locked: false, candidateIds: ['a', 'b'], votable: true,
      windowStartMs: T0 + 20_000, windowEndMs: T0 + 80_000,
    }
    expect(validateGuestVote(null, 3, 'a', T0 + 30_000).status).toBe(409)
    expect(validateGuestVote(snap, 2, 'a', T0 + 30_000).status).toBe(409)
    expect(validateGuestVote({ ...snap, locked: true }, 3, 'a', T0 + 30_000).status).toBe(409)
    expect(validateGuestVote(snap, 3, 'a', T0 + 80_000).status).toBe(409)
    expect(validateGuestVote({ ...snap, votable: false }, 3, 'a', T0 + 30_000).status).toBe(409)
    expect(validateGuestVote(snap, 3, 'a', T0 + 10_000).status).toBe(409)
    expect(validateGuestVote(snap, 3, 'zzz', T0 + 30_000).status).toBe(400)
    expect(validateGuestVote(snap, 3, 'a', T0 + 30_000).status).toBe(200)
  })
})

// ----------------------------------------------------------------------------
// Schicht 7: Gewichtung
// ----------------------------------------------------------------------------

describe('Gedeckeltes Gewicht (Schicht 7)', () => {
  const opts = { guestWeight: 0.5, guestCap: 10 }
  const cands = [
    { trackId: 'a', probability: 0.3 },
    { trackId: 'b', probability: 0.2 },
    { trackId: 'c', probability: 0.2 },
  ]

  it('ohne Gäste identisch zu vorher (dasselbe Objekt, derselbe Gewinner)', () => {
    for (const member of [{}, { a: 1 }, { a: 2, b: 2 }, { c: 5, b: 1 }]) {
      const out = weightedVoteCounts(member, {}, opts)
      expect(out).toBe(member)
      expect(resolveWinner(cands, out, 'seed_7')).toBe(resolveWinner(cands, member, 'seed_7'))
    }
    // Wirkungslose Gäste (Gewicht 0) ebenfalls bitgenau gleich.
    const m = { a: 1 }
    expect(weightedVoteCounts(m, { b: 3 }, { guestWeight: 0, guestCap: 10 })).toBe(m)
  })

  it('Gast zählt 0,5: zwei Gäste wiegen ein Mitglied auf, drei schlagen es', () => {
    expect(weightedVoteCounts({ a: 1 }, { b: 2 }, opts)).toEqual({ a: 1, b: 1 })
    const out = weightedVoteCounts({ a: 1 }, { b: 3 }, opts)
    expect(out).toEqual({ a: 1, b: 1.5 })
    expect(resolveWinner(cands, out, 's')).toBe('b')
  })

  it('Deckel: Gesamtgewicht der Gäste nie über 10, proportional verteilt', () => {
    const out = weightedVoteCounts({ a: 11 }, { b: 300, c: 100 }, opts)
    expect(out.b + out.c).toBeCloseTo(10, 10)
    expect(out.b / out.c).toBeCloseTo(3, 10)
    // 11 Mitglieder schlagen beliebig viele Gäste.
    expect(resolveWinner(cands, out, 's')).toBe('a')
    // Unter dem Deckel volles Gewicht.
    expect(weightedVoteCounts({}, { b: 20 }, opts)).toEqual({ b: 10 })
  })
})

// ----------------------------------------------------------------------------
// Gast-Weg im Ganzen: Reihenfolge und Kosten
// ----------------------------------------------------------------------------

describe('Gast-Weg handleGuestVote (Reihenfolge)', () => {
  let now: number
  let store: GuestVoteStore
  let loadSnapshot: ReturnType<typeof vi.fn>
  let tokenKey: ReturnType<typeof vi.fn>
  let deps: GuestFlowDeps
  const snap: GuestWindowSnapshot = {
    decisionSeq: 9, locked: false, candidateIds: ['a', 'b', 'c'], votable: true,
    windowStartMs: T0 - 10_000, windowEndMs: T0 + 100_000,
  }

  beforeEach(() => {
    now = T0
    store = new GuestVoteStore({ now: () => now, random: counter(), maxPerWindow: () => 2 })
    loadSnapshot = vi.fn().mockResolvedValue(snap)
    tokenKey = vi.fn(() => KEY)
    deps = {
      now: () => now,
      globalThrottle: createGlobalThrottle({ limit: () => 40, intervalMs: 1000 }),
      ipThrottle: createKeyedThrottle({ limit: () => 12, intervalMs: 60_000, maxKeys: 100 }),
      store,
      loadSnapshot,
      tokenKey,
      tokenMaxTtlMs: () => 180_000,
      allowedOrigins: () => ['https://kaboomkartell.com'],
      allowLocalhost: false,
    }
  })

  function req(body: unknown, headers: Record<string, string> = {}): Request {
    return new Request('https://kaboomkartell.com/api/radio/vote', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://kaboomkartell.com', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  }
  const token = () => issueGuestToken('phonk', 9, snap.windowEndMs, now, KEY, 180_000)!
  const good = () => ({ channel: 'phonk', decisionSeq: 9, candidateTrackId: 'a', guestToken: token() })

  it('gültige Gast-Stimme → 200, gezählt, myVote abrufbar; Umentscheiden überschreibt', async () => {
    expect((await handleGuestVote(req(good()), '1.1.1.1', deps)).status).toBe(200)
    expect(store.voteOf('phonk', 9, '1.1.1.1')).toBe('a')
    expect((await handleGuestVote(req({ ...good(), candidateTrackId: 'b' }), '1.1.1.1', deps)).status).toBe(200)
    expect(store.tally('phonk', 9)).toEqual({ b: 1 })
  })

  it('globale Drossel greift vor allem anderen: kein Body, kein Schein, kein Kopf-Blick', async () => {
    deps.globalThrottle = createGlobalThrottle({ limit: () => 3, intervalMs: 1000 })
    deps.store = new GuestVoteStore({ now: () => now, random: counter(), maxPerWindow: () => 100 })
    for (let i = 0; i < 3; i++) await handleGuestVote(req(good()), `10.0.0.${i}`, deps)
    loadSnapshot.mockClear()
    tokenKey.mockClear()
    const r = req(good())
    const res = await handleGuestVote(r, '10.0.0.99', deps)
    expect(res.status).toBe(429)
    expect(r.bodyUsed).toBe(false)
    expect(loadSnapshot).not.toHaveBeenCalled()
    expect(tokenKey).not.toHaveBeenCalled()
    now += 1000
    expect((await handleGuestVote(req(good()), '10.0.0.99', deps)).status).toBe(200)
  })

  it('Adress-Drossel: 13. Aufruf derselben Adresse in der Minute → 429 ohne Body', async () => {
    for (let i = 0; i < 12; i++) {
      now = T0 + i * 1000 // nie mehr als 40/s → globale Drossel bleibt still
      await handleGuestVote(req(good()), '1.1.1.1', deps)
    }
    loadSnapshot.mockClear()
    const r = req(good())
    expect((await handleGuestVote(r, '1.1.1.1', deps)).status).toBe(429)
    expect(r.bodyUsed).toBe(false)
    expect(loadSnapshot).not.toHaveBeenCalled()
  })

  it('fremde oder fehlende Herkunft → 403 vor dem Body', async () => {
    const r = req(good(), { origin: 'https://evil.example' })
    expect((await handleGuestVote(r, '1.1.1.1', deps)).status).toBe(403)
    expect(r.bodyUsed).toBe(false)
    const noOrigin = new Request('https://kaboomkartell.com/api/radio/vote', { method: 'POST', body: JSON.stringify(good()) })
    expect((await handleGuestVote(noOrigin, '1.1.1.2', deps)).status).toBe(403)
  })

  it('zu großer Body → 413 (angesagt und beim Lesen)', async () => {
    const declared = req(good(), { 'content-length': '4096' })
    expect((await handleGuestVote(declared, '1.1.1.1', deps)).status).toBe(413)
    expect(declared.bodyUsed).toBe(false)
    const padded = req(JSON.stringify({ ...good(), pad: 'x'.repeat(600) }))
    expect((await handleGuestVote(padded, '1.1.1.2', deps)).status).toBe(413)
    expect(loadSnapshot).not.toHaveBeenCalled()
  })

  it('ohne, mit falschem oder abgelaufenem Schein → 403, kein Kopf-Blick', async () => {
    const { guestToken: _drop, ...noTok } = good()
    void _drop
    expect((await handleGuestVote(req(noTok), '1.1.1.1', deps)).status).toBe(403)
    const wrongSeq = { ...good(), guestToken: issueGuestToken('phonk', 8, snap.windowEndMs, now, KEY, 180_000)! }
    expect((await handleGuestVote(req(wrongSeq), '1.1.1.2', deps)).status).toBe(403)
    const old = good()
    now += 200_000
    expect((await handleGuestVote(req(old), '1.1.1.3', deps)).status).toBe(403)
    expect(loadSnapshot).not.toHaveBeenCalled()
  })

  it('Fenster zu oder Kandidat fremd → 409/400, nichts gezählt', async () => {
    loadSnapshot.mockResolvedValue({ ...snap, locked: true })
    expect((await handleGuestVote(req(good()), '1.1.1.1', deps)).status).toBe(409)
    loadSnapshot.mockResolvedValue(snap)
    expect((await handleGuestVote(req({ ...good(), candidateTrackId: 'zzz' }), '1.1.1.1', deps)).status).toBe(400)
    expect(store.stats().entries).toBe(0)
  })

  it('Deckel je Fenster über den Handler → 429 für neue Gäste', async () => {
    expect((await handleGuestVote(req(good()), '1', deps)).status).toBe(200)
    expect((await handleGuestVote(req(good()), '2', deps)).status).toBe(200)
    expect((await handleGuestVote(req(good()), '3', deps)).status).toBe(429)
    expect((await handleGuestVote(req({ ...good(), candidateTrackId: 'c' }), '2', deps)).status).toBe(200)
  })
})
