'use client'

/**
 * Hörer-Messung im Admin: wer gerade am Dauerstrom hängt und die letzten Tage.
 * Daten: GET /api/admin/radio/listeners. Gezählt werden Verbindungen, keine
 * Menschen (siehe `@/lib/radio-listeners`).
 */

import { useEffect, useState } from 'react'
import { AdminCard } from '@/components/admin/ui'
import type { ListenerDay } from '@/lib/radio-listeners'

interface ListenerData {
  measuring: boolean
  now: Record<string, number>
  days: ListenerDay[]
}

// Sichtbare Namen der Channel-Kennungen; `hardtek` heißt sichtbar Tekno.
const CHANNELS: { id: string; label: string }[] = [
  { id: 'phonk', label: 'Phonk' },
  { id: 'hardtek', label: 'Tekno' },
]

const cell = 'px-3 py-1.5 text-right tabular-nums'

export default function ListenerCard() {
  const [data, setData] = useState<ListenerData | null>(null)

  useEffect(() => {
    let alive = true
    const load = () => {
      fetch('/api/admin/radio/listeners')
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (alive && json?.success) setData(json.data)
        })
        .catch(() => {})
    }
    load()
    const timer = setInterval(load, 60_000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  if (!data) return null

  return (
    <AdminCard padding="sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold tracking-widest text-white">LISTENERS</h2>
        <p className="text-xs text-muted">
          Now:{' '}
          {CHANNELS.map((c) => `${c.label} ${data.now[c.id] ?? 0}`).join(' · ')}
        </p>
      </div>
      {!data.measuring ? (
        <p className="mt-3 text-xs text-muted">No data yet: migration pending.</p>
      ) : data.days.length === 0 ? (
        <p className="mt-3 text-xs text-muted">No listeners recorded yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs text-white/80">
            <thead>
              <tr className="text-muted">
                <th className="px-3 py-1.5 text-left font-normal">Day (UTC)</th>
                {CHANNELS.map((c) => (
                  <th key={c.id} className={`${cell} font-normal`}>
                    Peak {c.label}
                  </th>
                ))}
                <th className={`${cell} font-normal`}>Listener hours</th>
              </tr>
            </thead>
            <tbody>
              {data.days.map((d) => (
                <tr key={d.day} className="border-t border-white/5">
                  <td className="px-3 py-1.5 text-left tabular-nums">{d.day}</td>
                  {CHANNELS.map((c) => (
                    <td key={c.id} className={cell}>
                      {d.peakByChannel[c.id] ?? 0}
                    </td>
                  ))}
                  <td className={cell}>{d.listenerHours.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted">
        Open connections to the stream, not people. Two tabs count twice; the Discord bot counts as
        one.
      </p>
    </AdminCard>
  )
}
