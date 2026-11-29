// Vitest-Spec für die reinen Bausteine des Radio-Visualizers. Läuft mit `pnpm test`.

import { describe, it, expect } from 'vitest'
import {
  FRAME_INTERVAL_MS,
  MAX_STEP_SEC,
  RESOLUTION_LIMITS,
  advancePhase,
  barPhaseAt,
  barsPerSecond,
  breath,
  chooseResolution,
  createLevelState,
  parseHexColor,
  resolveBpm,
  shouldDrawFrame,
  updateLevels,
} from '../visualizer-core'

describe('Takt aus BPM und Zeit', () => {
  it('140 BPM ergeben 35 Takte je Minute', () => {
    expect(barsPerSecond(140) * 60).toBeCloseTo(35, 10)
  })

  it('Takt-Phase läuft je Takt einmal von 0 bis 1', () => {
    // 120 BPM: ein Takt (vier Schläge) dauert genau 2 s.
    expect(barPhaseAt(120, 0)).toBe(0)
    expect(barPhaseAt(120, 0.5)).toBeCloseTo(0.25, 10)
    expect(barPhaseAt(120, 1)).toBeCloseTo(0.5, 10)
    expect(barPhaseAt(120, 2)).toBeCloseTo(0, 10)
    expect(barPhaseAt(120, 3.5)).toBeCloseTo(0.75, 10)
  })

  it('advancePhase läuft um und begrenzt große Zeitsprünge', () => {
    expect(advancePhase(0.9, 0.1, 2)).toBeCloseTo(0.1, 10)
    // Nach einer Pause von 10 s geht nur MAX_STEP_SEC ein.
    expect(advancePhase(0, 10, 1)).toBeCloseTo(MAX_STEP_SEC, 10)
    // Negative Zeit (Uhr springt zurück) bewegt nichts.
    expect(advancePhase(0.3, -1, 1)).toBeCloseTo(0.3, 10)
  })

  it('aufintegriert entspricht die Phase der geschlossenen Formel', () => {
    let phase = 0
    for (let i = 0; i < 300; i++) phase = advancePhase(phase, 1 / 30, barsPerSecond(140))
    expect(phase).toBeCloseTo(barPhaseAt(140, 10), 6)
  })

  it('Atmen ist weich: 0 am Taktanfang, 1 in der Mitte, stetig über die Taktgrenze', () => {
    expect(breath(0)).toBeCloseTo(0, 10)
    expect(breath(0.5)).toBeCloseTo(1, 10)
    expect(breath(0.999)).toBeLessThan(0.001)
    expect(breath(0.25)).toBeCloseTo(0.5, 10)
  })
})

describe('BPM-Standard je Channel', () => {
  it('nimmt die BPM des Titels, wenn sie plausibel ist', () => {
    expect(resolveBpm(150, 'phonk')).toBe(150)
    expect(resolveBpm(190, 'hardtek')).toBe(190)
  })

  it('fällt ohne BPM auf den Channel-Standard zurück', () => {
    expect(resolveBpm(null, 'phonk')).toBe(140)
    expect(resolveBpm(undefined, 'hardtek')).toBe(200)
    expect(resolveBpm(null, 'HARDTEK')).toBe(200)
  })

  it('verwirft unplausible Werte', () => {
    expect(resolveBpm(0, 'hardtek')).toBe(200)
    expect(resolveBpm(999, 'phonk')).toBe(140)
    expect(resolveBpm(Number.NaN, 'phonk')).toBe(140)
  })

  it('unbekannter Channel oder keiner: 140', () => {
    expect(resolveBpm(null, 'live')).toBe(140)
    expect(resolveBpm(null, null)).toBe(140)
  })
})

describe('Zeitsperre auf 30 Bilder je Sekunde', () => {
  it('bei 60 Hz wird genau jedes zweite Bild gezeichnet', () => {
    let last = -Infinity
    let drawn = 0
    for (let i = 0; i < 60; i++) {
      const now = i * (1000 / 60)
      if (shouldDrawFrame(now, last)) {
        last = now
        drawn++
      }
    }
    expect(drawn).toBe(30)
  })

  it('bei 120 Hz nicht mehr als 30', () => {
    let last = -Infinity
    let drawn = 0
    for (let i = 0; i < 120; i++) {
      const now = i * (1000 / 120)
      if (shouldDrawFrame(now, last)) {
        last = now
        drawn++
      }
    }
    expect(drawn).toBeLessThanOrEqual(30)
    expect(drawn).toBeGreaterThanOrEqual(29)
  })

  it('Abstand knapp unter dem Raster wird nicht gezeichnet', () => {
    expect(shouldDrawFrame(10, 0)).toBe(false)
    expect(shouldDrawFrame(FRAME_INTERVAL_MS, 0)).toBe(true)
  })
})

function frame(bass: number, rest: number): Uint8Array {
  const f = new Uint8Array(64)
  f[0] = bass
  f[1] = bass
  for (let i = 2; i < 64; i++) f[i] = rest
  return f
}

describe('Analyser-Werte: Glättung und Abbildung', () => {
  it('stumm bleibt alles bei null', () => {
    const s = createLevelState()
    for (let i = 0; i < 30; i++) updateLevels(s, frame(200, 120), false)
    expect(s.bass).toBe(0)
    expect(s.energy).toBe(0)
  })

  it('Stille unter der Schwelle zählt nicht als Ton', () => {
    const s = createLevelState()
    for (let i = 0; i < 30; i++) updateLevels(s, frame(1, 1), true)
    expect(s.bass).toBe(0)
    expect(s.energy).toBe(0)
  })

  it('kräftiger Bass hebt den Bass, Werte bleiben in 0..1', () => {
    const s = createLevelState()
    for (let i = 0; i < 30; i++) updateLevels(s, frame(220, 90), true)
    expect(s.bass).toBeGreaterThan(0.8)
    expect(s.bass).toBeLessThanOrEqual(1)
    expect(s.energy).toBeGreaterThan(0)
    expect(s.energy).toBeLessThanOrEqual(1)
  })

  it('steigt schneller, als er fällt', () => {
    const up = createLevelState()
    updateLevels(up, frame(220, 90), true)
    const rise = up.bass

    const down = createLevelState()
    for (let i = 0; i < 60; i++) updateLevels(down, frame(220, 90), true)
    const before = down.bass
    updateLevels(down, null, false)
    const fall = before - down.bass
    expect(rise).toBeGreaterThan(fall)
  })

  it('klingt nach dem Verstummen gegen null ab', () => {
    const s = createLevelState()
    for (let i = 0; i < 60; i++) updateLevels(s, frame(220, 90), true)
    for (let i = 0; i < 90; i++) updateLevels(s, null, false)
    expect(s.bass).toBeLessThan(0.01)
    expect(s.energy).toBeLessThan(0.01)
  })

  it('ausgesteuert: halbe Lautstärke ergibt nach dem Einschwingen dasselbe Bild', () => {
    const loud = createLevelState()
    const quiet = createLevelState()
    for (let i = 0; i < 120; i++) {
      updateLevels(loud, frame(200, 100), true)
      updateLevels(quiet, frame(100, 50), true)
    }
    expect(quiet.bass).toBeCloseTo(loud.bass, 2)
    expect(quiet.energy).toBeCloseTo(loud.energy, 2)
  })
})

describe('Auflösung aus CSS-Größe und Grenzen', () => {
  it('halbe CSS-Größe, solange unter der Grenze', () => {
    expect(chooseResolution(600, 72, 480, 160)).toEqual({ width: 300, height: 36 })
  })

  it('Leiste 1400×72: auf 480 Breite gedeckelt, Seitenverhältnis bleibt', () => {
    const { width, height } = chooseResolution(1400, 72, RESOLUTION_LIMITS.bar.width, RESOLUTION_LIMITS.bar.height)
    expect(width).toBe(480)
    expect(height).toBe(24)
  })

  it('Hero 1600×600: höchstens 640×360', () => {
    const r = chooseResolution(1600, 600, RESOLUTION_LIMITS.hero.width, RESOLUTION_LIMITS.hero.height)
    expect(r.width).toBeLessThanOrEqual(640)
    expect(r.height).toBeLessThanOrEqual(360)
    expect(r.width / r.height).toBeCloseTo(1600 / 600, 1)
  })

  it('nie mehr als die halbe CSS-Größe, auch mit größerem Faktor', () => {
    expect(chooseResolution(400, 200, 9999, 9999, 2)).toEqual({ width: 200, height: 100 })
  })

  it('kein Layout: 0×0', () => {
    expect(chooseResolution(0, 72, 480, 160)).toEqual({ width: 0, height: 0 })
    expect(chooseResolution(300, 0, 480, 160)).toEqual({ width: 0, height: 0 })
  })

  it('winzige Flächen bekommen mindestens 1×1', () => {
    expect(chooseResolution(1, 1, 480, 160)).toEqual({ width: 1, height: 1 })
  })
})

describe('Farbe', () => {
  it('liest #RRGGBB', () => {
    const [r, g, b] = parseHexColor('#E63B2E')
    expect(r).toBeCloseTo(0xe6 / 255, 10)
    expect(g).toBeCloseTo(0x3b / 255, 10)
    expect(b).toBeCloseTo(0x2e / 255, 10)
  })

  it('Unsinn wird Marken-Grün', () => {
    const [r, g, b] = parseHexColor('rot')
    expect([r, g, b].map((x) => Math.round(x * 255))).toEqual([63, 207, 74])
  })
})
