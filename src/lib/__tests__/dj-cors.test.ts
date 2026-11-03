// Vitest-Spec für CORS und Range-Parsing der DJ-Software (dj-cors.ts, 03.11.2026).
// Läuft mit `pnpm test`.

import { describe, it, expect, afterEach } from 'vitest'
import { djCorsHeaders, parseRange, DJ_ORIGIN } from '@/lib/dj-cors'

describe('djCorsHeaders', () => {
  afterEach(() => { delete process.env.DJ_ORIGINS })

  it('erlaubt dj.kaboomkartell.com mit Range und Expose-Headern', () => {
    const h = djCorsHeaders(DJ_ORIGIN)
    expect(h['Access-Control-Allow-Origin']).toBe(DJ_ORIGIN)
    expect(h['Access-Control-Allow-Headers']).toBe('Range')
    expect(h['Access-Control-Expose-Headers']).toContain('Content-Range')
    expect(h.Vary).toBe('Origin')
  })

  it('gibt fremden oder fehlenden Herkünften nichts', () => {
    expect(djCorsHeaders('https://boese.example')).toEqual({})
    expect(djCorsHeaders(null)).toEqual({})
  })

  it('nimmt zusätzliche Herkünfte aus DJ_ORIGINS', () => {
    process.env.DJ_ORIGINS = 'http://localhost:5178, http://127.0.0.1:5178'
    expect(djCorsHeaders('http://localhost:5178')['Access-Control-Allow-Origin']).toBe('http://localhost:5178')
  })
})

describe('parseRange', () => {
  it('liest offene und geschlossene Bereiche', () => {
    expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
  })

  it('versteht Suffix-Ranges (vorher 416)', () => {
    expect(parseRange('bytes=-200', 1000)).toEqual({ start: 800, end: 999 })
    expect(parseRange('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 })
  })

  it('kürzt ein Ende hinter der Datei (vorher 416)', () => {
    expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 })
  })

  it('lehnt Unerfüllbares und Kaputtes ab', () => {
    expect(parseRange('bytes=1000-', 1000)).toBeNull()
    expect(parseRange('bytes=50-10', 1000)).toBeNull()
    expect(parseRange('bytes=-', 1000)).toBeNull()
    expect(parseRange('bytes=-0', 1000)).toBeNull()
    expect(parseRange('items=0-1', 1000)).toBeNull()
  })
})
