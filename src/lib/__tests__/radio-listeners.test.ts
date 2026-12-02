import { describe, expect, it } from 'vitest'
import { hourStart, mergeSample, summarizeDays } from '../radio-listeners'

describe('hourStart', () => {
  it('schneidet auf den Beginn der Stunde in UTC', () => {
    expect(hourStart(new Date('2026-12-02T14:37:21.500Z')).toISOString()).toBe(
      '2026-12-02T14:00:00.000Z',
    )
  })

  it('lässt eine volle Stunde stehen', () => {
    expect(hourStart(new Date('2026-12-02T14:00:00.000Z')).toISOString()).toBe(
      '2026-12-02T14:00:00.000Z',
    )
  })
})

describe('mergeSample', () => {
  it('schreibt ohne Hörer und ohne Eimer nichts', () => {
    expect(mergeSample(null, 0)).toBeNull()
  })

  it('legt mit dem ersten Hörer den Eimer an', () => {
    expect(mergeSample(null, 2)).toEqual({ peak: 2, listenerSeconds: 120 })
  })

  it('hält die Spitze und zählt die gehörte Zeit weiter', () => {
    const one = mergeSample({ peak: 3, listenerSeconds: 600 }, 1)
    expect(one).toEqual({ peak: 3, listenerSeconds: 660 })
    expect(mergeSample(one, 5)).toEqual({ peak: 5, listenerSeconds: 960 })
  })

  it('lässt einen vorhandenen Eimer ohne Hörer unverändert', () => {
    expect(mergeSample({ peak: 3, listenerSeconds: 600 }, 0)).toEqual({
      peak: 3,
      listenerSeconds: 600,
    })
  })

  it('wertet Unsinn als null Hörer', () => {
    expect(mergeSample(null, Number.NaN)).toBeNull()
    expect(mergeSample(null, -4)).toBeNull()
  })

  it('rechnet mit einem anderen Mess-Abstand', () => {
    expect(mergeSample(null, 2, 30)).toEqual({ peak: 2, listenerSeconds: 60 })
  })
})

describe('summarizeDays', () => {
  const row = (channel: string, hour: string, peak: number, listenerSeconds: number) => ({
    channel,
    hour: new Date(hour),
    peak,
    listenerSeconds,
  })

  it('ist ohne Zeilen leer', () => {
    expect(summarizeDays([])).toEqual([])
  })

  it('verdichtet je Tag, neuester zuerst', () => {
    const days = summarizeDays([
      row('phonk', '2026-12-01T20:00:00Z', 2, 3600),
      row('phonk', '2026-12-01T21:00:00Z', 4, 7200),
      row('hardtek', '2026-12-01T21:00:00Z', 1, 1800),
      row('phonk', '2026-12-02T08:00:00Z', 1, 360),
    ])
    expect(days).toEqual([
      { day: '2026-12-02', peakByChannel: { phonk: 1 }, peak: 1, listenerHours: 0.1 },
      {
        day: '2026-12-01',
        peakByChannel: { phonk: 4, hardtek: 1 },
        peak: 4,
        listenerHours: 3.5,
      },
    ])
  })
})
