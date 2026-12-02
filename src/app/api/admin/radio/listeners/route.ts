/**
 * Admin Hörer-Messung
 *
 * GET /api/admin/radio/listeners[?days=14] - Hörer des Dauerstroms je Tag und
 * der Stand von jetzt (nur Admin).
 *
 * Quelle: `RadioListenerHour` (geschrieben von `@/lib/radio-listener-log`) und
 * die offenen Verbindungen am Sender. Gezählt werden Verbindungen, keine
 * Menschen; siehe `@/lib/radio-listeners`.
 */

import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { requireAdmin, adminErrorResponse } from '@/lib/admin-api'
import { listenerCounts } from '@/lib/radio-broadcaster'
import { summarizeDays, type ListenerHour } from '@/lib/radio-listeners'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DEFAULT_DAYS = 14
const MAX_DAYS = 90

export async function GET(request: NextRequest) {
  try {
    const { error } = await requireAdmin()
    if (error) return error

    const raw = Number(request.nextUrl.searchParams.get('days'))
    const days = Number.isInteger(raw) && raw > 0 ? Math.min(raw, MAX_DAYS) : DEFAULT_DAYS
    const since = new Date(Date.now() - days * 86_400_000)

    // Fehlt die Tabelle noch (Migration nicht eingespielt), bleibt die Liste leer.
    let rows: ListenerHour[] = []
    let measuring = true
    try {
      rows = await prisma.radioListenerHour.findMany({
        where: { hour: { gte: since } },
        select: { channel: true, hour: true, peak: true, listenerSeconds: true },
      })
    } catch {
      measuring = false
    }

    return NextResponse.json({
      success: true,
      data: {
        measuring,
        now: Object.fromEntries(listenerCounts()),
        days: summarizeDays(rows),
      },
    })
  } catch (error) {
    return adminErrorResponse(error, 'Admin radio listeners GET')
  }
}
