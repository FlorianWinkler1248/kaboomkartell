// Verdrahtung von POST /api/radio/vote für Gäste: wer gilt als Gast, wann wird
// resolveActor (möglicher DB-Schritt) gar nicht erst gerufen, und was tut der Schalter.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/db', () => ({ default: {} }))
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/agent-auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/agent-auth')>()),
  resolveActor: vi.fn(),
}))
vi.mock('@/lib/permissions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/permissions')>()),
  requireTier: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/lib/radio-state', () => ({
  isCrowdControlEnabled: vi.fn().mockReturnValue(true),
  castVote: vi.fn(),
  getGuestWindowSnapshot: vi.fn(),
}))

import { NextRequest } from 'next/server'
import { POST } from '@/app/api/radio/vote/route'
import { resolveActor } from '@/lib/agent-auth'
import { castVote, getGuestWindowSnapshot, isCrowdControlEnabled } from '@/lib/radio-state'
import { guestTokenKey, guestVoteStore, issueGuestToken } from '@/lib/guest-votes'

const now = Date.now()
const snap = {
  decisionSeq: 5, locked: false, candidateIds: ['trk_1', 'trk_2'], votable: true,
  windowStartMs: now - 30_000, windowEndMs: now + 120_000,
}

function post(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://kaboomkartell.com/api/radio/vote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: 'https://kaboomkartell.com', ...headers },
    body: JSON.stringify(body),
  })
}

describe('POST /api/radio/vote — Gast-Verdrahtung', () => {
  const saved = { ...process.env }
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.AUTH_SECRET = 'test-secret-guest-votes'
    process.env.AUTH_URL = 'https://kaboomkartell.com'
    delete process.env.RADIO_GUEST_VOTES
    vi.mocked(isCrowdControlEnabled).mockReturnValue(true)
    vi.mocked(getGuestWindowSnapshot).mockResolvedValue(snap)
  })
  afterEach(() => {
    process.env = { ...saved }
  })

  const token = () => issueGuestToken('phonk', 5, snap.windowEndMs, Date.now(), guestTokenKey())!

  it('Gast (kein Cookie, kein Authorization) → resolveActor wird nie gerufen, Stimme zählt', async () => {
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1', guestToken: token() },
      { 'x-forwarded-for': '198.51.100.1' }))
    expect(res.status).toBe(200)
    expect(resolveActor).not.toHaveBeenCalled()
    expect(castVote).not.toHaveBeenCalled()
    expect(guestVoteStore.voteOf('phonk', 5, '198.51.100.1')).toBe('trk_1')
  })

  it('Gast ohne Schein → 403, ohne resolveActor', async () => {
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1' },
      { 'x-forwarded-for': '198.51.100.2' }))
    expect(res.status).toBe(403)
    expect(resolveActor).not.toHaveBeenCalled()
  })

  it('Schalter RADIO_GUEST_VOTES=off → alter Weg, 401 wie bisher', async () => {
    process.env.RADIO_GUEST_VOTES = 'off'
    vi.mocked(resolveActor).mockResolvedValue(null)
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1', guestToken: token() }))
    expect(res.status).toBe(401)
    expect(resolveActor).toHaveBeenCalled()
  })

  it('ohne Geheimnis (fail closed) → alter Weg, 401', async () => {
    delete process.env.AUTH_SECRET
    delete process.env.NEXTAUTH_SECRET
    vi.mocked(resolveActor).mockResolvedValue(null)
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1' }))
    expect(res.status).toBe(401)
  })

  it('Agent mit Authorization-Header → Mitglieder-Weg unverändert (castVote)', async () => {
    vi.mocked(resolveActor).mockResolvedValue({ userId: 'u1', scopes: ['vote'], via: 'bearer' })
    vi.mocked(castVote).mockResolvedValue({ status: 200 })
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1' },
      { authorization: 'Bearer kbk_pat_abc' }))
    expect(res.status).toBe(200)
    expect(castVote).toHaveBeenCalledWith('phonk', 5, 'trk_1', 'u1')
  })

  it('ungültiger Bearer-Token → 401 wie bisher (kein Rückfall auf den Gast-Weg)', async () => {
    vi.mocked(resolveActor).mockResolvedValue(null)
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1', guestToken: token() },
      { authorization: 'Bearer kbk_pat_kaputt' }))
    expect(res.status).toBe(401)
  })

  it('Session-Cookie → Mitglieder-Weg; abgelaufenes Cookie fällt auf den Gast-Weg', async () => {
    vi.mocked(resolveActor).mockResolvedValue({ userId: 'u2', scopes: ['*'], via: 'session' })
    vi.mocked(castVote).mockResolvedValue({ status: 200 })
    const member = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_2' },
      { cookie: '__Secure-authjs.session-token=abc' }))
    expect(member.status).toBe(200)
    expect(castVote).toHaveBeenCalledWith('phonk', 5, 'trk_2', 'u2')

    vi.mocked(resolveActor).mockResolvedValue(null)
    const stale = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_2', guestToken: token() },
      { cookie: '__Secure-authjs.session-token=abgelaufen', 'x-forwarded-for': '198.51.100.3' }))
    expect(stale.status).toBe(200)
    expect(guestVoteStore.voteOf('phonk', 5, '198.51.100.3')).toBe('trk_2')
  })

  it('Kill-Switch RADIO_CROWD_CONTROL=off → 409 auch für Gäste', async () => {
    vi.mocked(isCrowdControlEnabled).mockReturnValue(false)
    const res = await POST(post({ channel: 'phonk', decisionSeq: 5, candidateTrackId: 'trk_1', guestToken: token() }))
    expect(res.status).toBe(409)
  })
})
