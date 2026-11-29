/**
 * Crowd-Control Vote API
 *
 * POST /api/radio/vote
 *   Body: { channel: "phonk"|"hardtek", decisionSeq: number, candidateTrackId: string }
 *
 * Stimmt im aktuellen Entscheidungs-Fenster für einen der 5 Kandidaten. T1+ (Voten ist
 * ein Trust-Tier-1-Recht), rate-limited, server-validiert (Kandidat ∈ eingefrorene Liste,
 * Fenster offen + aktuell). Upsert = Umentscheiden erlaubt. Doku: prozesse/kbk-crowd-control.md
 *
 * Gäste (seit 29.11.2026): ohne Session-Cookie und ohne Authorization-Header ist der
 * Aufruf ein Gast; dann wird resolveActor gar nicht erst gerufen (kein DB-Schritt für
 * Fluten). Der Gast-Weg (guest-vote-flow.ts) prüft in fester Reihenfolge: globale
 * Drossel → Adress-Drossel → Herkunft/Größe → Body → Schein → Fenster/Kandidat → zählen
 * (Arbeitsspeicher, nie DB). Schalter RADIO_GUEST_VOTES (Standard an); sind Gäste aus
 * oder fehlt das Geheimnis, verhält sich die Route exakt wie vorher (401).
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveActor, requireScope } from '@/lib/agent-auth'
import { requireTier, PermissionError } from '@/lib/permissions'
import { applyRateLimit, getClientIp, radioVoteLimit } from '@/lib/rate-limit'
import { castVote, getGuestWindowSnapshot, isCrowdControlEnabled } from '@/lib/radio-state'
import {
  configuredOrigins,
  guestGlobalThrottle,
  guestIpThrottle,
  guestTokenKey,
  guestVoteConfig,
  guestVoteStore,
  hasSessionCookie,
  isGuestVotingEnabled,
} from '@/lib/guest-votes'
import { handleGuestVote, type GuestFlowDeps } from '@/lib/guest-vote-flow'

const voteSchema = z.object({
  channel: z.enum(['phonk', 'hardtek']),
  decisionSeq: z.number().int().nonnegative(),
  candidateTrackId: z.string().min(1).max(64),
})

/** Abhängigkeiten des Gast-Wegs; erst im Gast-Weg gebaut, alles Teure als Getter. */
function guestDeps(): GuestFlowDeps {
  return {
    now: Date.now,
    globalThrottle: guestGlobalThrottle,
    ipThrottle: guestIpThrottle,
    store: guestVoteStore,
    loadSnapshot: (channel, nowMs) => getGuestWindowSnapshot(channel, nowMs),
    tokenKey: guestTokenKey,
    tokenMaxTtlMs: () => guestVoteConfig().tokenMaxTtlMs,
    allowedOrigins: configuredOrigins,
    allowLocalhost: process.env.NODE_ENV !== 'production',
  }
}

async function guestVote(request: NextRequest): Promise<NextResponse> {
  const r = await handleGuestVote(request, getClientIp(request), guestDeps())
  return NextResponse.json(r.body, { status: r.status, headers: r.headers })
}

export async function POST(request: NextRequest) {
  try {
    if (!isCrowdControlEnabled()) {
      return NextResponse.json({ success: false, error: 'Crowd Control is off right now.' }, { status: 409 })
    }

    // Gast-Erkennung ohne jeden teuren Schritt: nur Kopfzeilen ansehen.
    const guestsOn = isGuestVotingEnabled()
    const hasAuthHeader = request.headers.has('authorization')
    if (guestsOn && !hasAuthHeader && !hasSessionCookie(request.headers.get('cookie'))) {
      return guestVote(request)
    }

    // Outer Anti-Flood (vor Auth, schützt auch den Bearer-DB-Lookup): großzügig IP-basiert.
    const ipLimited = applyRateLimit(request, radioVoteLimit, 'radiovote-ip', 120)
    if (ipLimited) return ipLimited

    // Session (Mensch im Browser) ODER Bearer-PAT (Agent) — die eine Brücke (ADR-035 P2).
    const actor = await resolveActor(request)
    if (!actor) {
      // Abgelaufenes oder kaputtes Session-Cookie (kein Token-Header): als Gast behandeln,
      // sofern Gäste erlaubt sind — mit allen Gast-Stufen (Drosseln, Schein …).
      if (guestsOn && !hasAuthHeader) return guestVote(request)
      return NextResponse.json(
        { success: false, error: 'You must be logged in (or use a valid agent token) to vote.' },
        { status: 401 },
      )
    }
    const userId = actor.userId

    // Bearer-Token braucht den 'vote'-Scope; Session-Actor ('*') passiert immer.
    try {
      requireScope(actor, 'vote')
    } catch (e) {
      if (e instanceof PermissionError) {
        return NextResponse.json(
          { success: false, error: 'This token cannot vote (missing "vote" scope).' },
          { status: 403 },
        )
      }
      throw e
    }

    // Voten bleibt ein T1-Recht (Email verifiziert) — auch für Agenten (unverändert Pflicht).
    try {
      await requireTier(userId, 'T1')
    } catch (e) {
      if (e instanceof PermissionError) {
        return NextResponse.json(
          { success: false, error: 'Verify your email to vote (Trust Tier 1).' },
          { status: 403 },
        )
      }
      throw e
    }

    // Pro-USER-Limit: eine geteilte Agenten-Egress-IP darf nicht Unschuldige mittreffen.
    if (!radioVoteLimit.check(`radiovote-user:${userId}`, 30).success) {
      return NextResponse.json({ success: false, error: 'Too many votes. Slow down.' }, { status: 429 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON body.' }, { status: 400 })
    }

    const parsed = voteSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Validation error', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      )
    }

    const { channel, decisionSeq, candidateTrackId } = parsed.data
    const result = await castVote(channel, decisionSeq, candidateTrackId, userId)
    if (result.status !== 200) {
      return NextResponse.json(
        { success: false, error: result.error ?? 'Vote rejected.' },
        { status: result.status },
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Radio Vote POST Fehler:', error)
    return NextResponse.json({ success: false, error: 'Failed to register vote.' }, { status: 500 })
  }
}
