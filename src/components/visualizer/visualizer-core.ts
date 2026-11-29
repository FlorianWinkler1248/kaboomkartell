/**
 * visualizer-core — reine Rechenbausteine des Radio-Visualizers.
 *
 * Kein DOM, kein WebGL, kein React: alles hier ist mit Vitest prüfbar.
 * Die Schleife (radio-visualizer-engine.ts) ruft diese Funktionen höchstens
 * im Bild-Takt auf.
 *
 * Antrieb doppelt:
 *  1. Takt aus dem Tempo. BPM plus Zeit ergeben eine Takt-Phase. Die Phase
 *     zum echten Schlag ist unbekannt (kein Beat-Raster am Titel, der
 *     Dauerstrom hat Versatz), deshalb gibt es keinen Schlag-Blitz, nur
 *     weiches Atmen über ganze Takte und gleichmäßigen Fluss. Ein
 *     Phasenfehler fällt dabei nicht auf.
 *  2. Ist der Ton hörbar, kommen Bass und Energie aus dem vorhandenen
 *     Analyser dazu, beide geglättet und gegen die gleitende Spitze
 *     ausgesteuert (das Signal liegt hinter dem Lautstärkeregler).
 */

/** Höchstens so viele Bilder je Sekunde. */
export const MAX_FPS = 30;
export const FRAME_INTERVAL_MS = 1000 / MAX_FPS;
/** Spielraum, damit bei 60 Hz genau jedes zweite Bild gezeichnet wird und
 *  nicht wegen Zeitgeber-Zittern nur jedes dritte. */
export const FRAME_TOLERANCE_MS = 2;

/** Zeitsperre im requestAnimationFrame: Soll dieses Bild gezeichnet werden? */
export function shouldDrawFrame(nowMs: number, lastDrawMs: number): boolean {
  return nowMs - lastDrawMs >= FRAME_INTERVAL_MS - FRAME_TOLERANCE_MS;
}

// ---------------------------------------------------------------------------
// Tempo

/** Standard-Tempo je Channel, wenn der Titel keine BPM trägt. */
export const DEFAULT_BPM_BY_CHANNEL: Readonly<Record<string, number>> = {
  phonk: 140,
  hardtek: 200,
};
/** Tempo für alles andere (Live-Channel, Player-Modus, unbekannt). */
export const FALLBACK_BPM = 140;
/** Plausibler Bereich; außerhalb gilt der Wert als Datenfehler. */
export const BPM_MIN = 60;
export const BPM_MAX = 260;

/** BPM des Titels, sonst der Standard des Channels. */
export function resolveBpm(bpm: number | null | undefined, channel?: string | null): number {
  if (typeof bpm === 'number' && Number.isFinite(bpm) && bpm >= BPM_MIN && bpm <= BPM_MAX) {
    return bpm;
  }
  const key = (channel ?? '').toLowerCase();
  return DEFAULT_BPM_BY_CHANNEL[key] ?? FALLBACK_BPM;
}

export const BEATS_PER_BAR = 4;
/** Ein voller Umlauf des Flusses dauert so viele Takte. */
export const BARS_PER_FLOW_CYCLE = 4;
/** Längster Zeitschritt, der in die Phasen eingeht. Nach einer Pause
 *  (Tab verborgen, Fläche außer Sicht) springt das Bild so nicht. */
export const MAX_STEP_SEC = 0.25;

/** Takte je Sekunde bei gegebenem Tempo. */
export function barsPerSecond(bpm: number): number {
  return bpm / 60 / BEATS_PER_BAR;
}

/** Takt-Phase (0..1) zu einem Zeitpunkt, wenn das Tempo seit 0 konstant war. */
export function barPhaseAt(bpm: number, timeSec: number): number {
  return fract(timeSec * barsPerSecond(bpm));
}

/** Phase weiterschieben (0..1, umlaufend). Zeitschritt begrenzt auf
 *  {@link MAX_STEP_SEC}; so springt die Phase beim Tempowechsel nicht,
 *  sie läuft nur anders schnell weiter. */
export function advancePhase(phase: number, dtSec: number, cyclesPerSecond: number): number {
  const dt = Math.min(MAX_STEP_SEC, Math.max(0, dtSec));
  return fract(phase + dt * cyclesPerSecond);
}

/** Weiches Atmen über einen Takt: 0 am Taktanfang, 1 in der Taktmitte. */
export function breath(barPhase: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * barPhase);
}

function fract(x: number): number {
  return x - Math.floor(x);
}

// ---------------------------------------------------------------------------
// Analyser → Bass und Energie

/** Mittlere Stärke je Bin (0..255), ab der Audio als wirklich laufend gilt.
 *  Gleiche Schwelle wie beim früheren Hintergrund-Equalizer: bei offenem
 *  Audio-Kontext liefert die Analyse auch ohne Ton einzelne Werte über null. */
export const AUDIO_THRESHOLD = 2;
/** Bins für den Bass (fftSize 128 → 64 Bins zu je rund 350 Hz). */
export const BASS_BINS = 2;
/** Bins für die Energie (rund 0 bis 8 kHz). */
export const ENERGY_BINS = 24;
/** Abfall der gleitenden Spitze je Bild (bei 30 Bildern rund 15 % je Sekunde). */
export const PEAK_DECAY = 0.995;
/** Untergrenze der Spitze (0..1), damit Rauschen nicht auf voll gezogen wird. */
export const PEAK_MIN = 0.1;
/** Anteil der Spitze, ab dem der Wert über null geht: spreizt die Abbildung,
 *  sonst stünden laute Titel dauernd fast auf voll. */
export const BASS_FLOOR = 0.55;
export const ENERGY_FLOOR = 0.35;
/** Glättung je Bild: schnell hoch, langsam runter. */
export const LEVEL_ATTACK = 0.45;
export const LEVEL_RELEASE = 0.12;

export interface LevelState {
  /** Geglätteter Bass, 0..1. */
  bass: number;
  /** Geglättete Energie, 0..1. */
  energy: number;
  bassPeak: number;
  energyPeak: number;
}

export function createLevelState(): LevelState {
  return { bass: 0, energy: 0, bassPeak: PEAK_MIN, energyPeak: PEAK_MIN };
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function approach(value: number, target: number): number {
  const k = target > value ? LEVEL_ATTACK : LEVEL_RELEASE;
  return value + (target - value) * k;
}

/**
 * Ein Bild weiter: liest das (wiederverwendete) Frequenz-Array und schreibt
 * Bass und Energie in den Zustand. Ohne hörbaren Ton laufen beide sanft
 * gegen null. Verändert nur `state`, legt nichts neu an.
 */
export function updateLevels(state: LevelState, freq: ArrayLike<number> | null, audible: boolean): void {
  let bassTarget = 0;
  let energyTarget = 0;
  const n = freq ? freq.length : 0;
  if (audible && freq && n > 0) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += freq[i];
    if (sum / n >= AUDIO_THRESHOLD) {
      const bassCount = Math.min(BASS_BINS, n);
      const energyCount = Math.min(ENERGY_BINS, n);
      let bassSum = 0;
      for (let i = 0; i < bassCount; i++) bassSum += freq[i];
      let energySum = 0;
      for (let i = 0; i < energyCount; i++) energySum += freq[i];
      const bassRaw = bassSum / bassCount / 255;
      const energyRaw = energySum / energyCount / 255;

      state.bassPeak = Math.max(PEAK_MIN, bassRaw, state.bassPeak * PEAK_DECAY);
      state.energyPeak = Math.max(PEAK_MIN, energyRaw, state.energyPeak * PEAK_DECAY);

      bassTarget = clamp01((bassRaw / state.bassPeak - BASS_FLOOR) / (1 - BASS_FLOOR));
      energyTarget = clamp01((energyRaw / state.energyPeak - ENERGY_FLOOR) / (1 - ENERGY_FLOOR));
    }
  }
  state.bass = clamp01(approach(state.bass, bassTarget));
  state.energy = clamp01(approach(state.energy, energyTarget));
}

// ---------------------------------------------------------------------------
// Auflösung

export type VisualizerVariant = 'bar' | 'hero';

export interface Resolution {
  width: number;
  height: number;
}

/** Interne Zeichenfläche: höchstens die halbe CSS-Größe, devicePixelRatio
 *  bleibt außen vor (also 1), dazu eine feste Obergrenze je Variante. */
export const RESOLUTION_SCALE = 0.5;
export const RESOLUTION_LIMITS: Readonly<Record<VisualizerVariant, Resolution>> = {
  bar: { width: 480, height: 160 },
  hero: { width: 640, height: 360 },
};

/** Pixelmaß der Zeichenfläche aus CSS-Größe und Grenzen. Seitenverhältnis
 *  bleibt erhalten; 0×0, solange das Layout noch nicht steht. */
export function chooseResolution(
  cssWidth: number,
  cssHeight: number,
  maxWidth: number,
  maxHeight: number,
  scale: number = RESOLUTION_SCALE,
): Resolution {
  if (!(cssWidth > 0) || !(cssHeight > 0)) return { width: 0, height: 0 };
  const s = Math.min(scale, RESOLUTION_SCALE);
  const w = cssWidth * s;
  const h = cssHeight * s;
  const fit = Math.min(1, maxWidth / w, maxHeight / h);
  return {
    width: Math.max(1, Math.floor(w * fit)),
    height: Math.max(1, Math.floor(h * fit)),
  };
}

// ---------------------------------------------------------------------------
// Farbe

const FALLBACK_RGB: readonly [number, number, number] = [63 / 255, 207 / 255, 74 / 255];

/** #RRGGBB → [r, g, b] in 0..1. Ungültig → Marken-Grün. */
export function parseHexColor(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  if (!m) return [FALLBACK_RGB[0], FALLBACK_RGB[1], FALLBACK_RGB[2]];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 0xff) / 255, ((n >> 8) & 0xff) / 255, (n & 0xff) / 255];
}
