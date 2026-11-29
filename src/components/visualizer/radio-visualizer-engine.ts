/**
 * radio-visualizer-engine — Schleife, WebGL und alle Bremsen des
 * Radio-Visualizers. Ohne React; die Komponente (RadioVisualizer.tsx) legt
 * die Maschine einmal an und meldet nur geänderte Eigenschaften.
 *
 * Bremsen (alle hier, außer der Glättung in visualizer-core.ts):
 *  - höchstens 30 Bilder je Sekunde (Zeitsperre im requestAnimationFrame);
 *  - Zeichenfläche höchstens halbe CSS-Größe, devicePixelRatio 1, Obergrenze
 *    je Variante, per CSS hochskaliert (image-rendering: pixelated);
 *  - kein requestAnimationFrame, solange der Tab verborgen ist, die Fläche
 *    nicht im Bild ist, prefers-reduced-motion gilt, nichts läuft oder WebGL
 *    fehlt; in diesen Fällen höchstens ein einziges Standbild;
 *  - Variante „hero" mit `avoidOverlap`: läuft nur, solange die Fläche ganz
 *    zwischen oberer Leiste und Player-Leiste liegt. Beide tragen
 *    backdrop-filter; eine Fläche, die sich in jedem Bild ändert und unter
 *    so einer Ebene liegt, lässt die Unschärfe in jedem Bild neu rechnen
 *    (gemessen: 16 fps, am Handy 9 bis 11 fps). Liegt sie darunter, steht
 *    das Standbild;
 *  - WebGL fehlt oder Kontext verloren: still nichts zeigen, auf
 *    webglcontextrestored neu aufbauen;
 *  - Analyser höchstens einmal je gezeichnetem Bild lesen, nur bei hörbarem
 *    Ton, das Array liefert der Analyser wiederverwendet.
 */

import {
  BARS_PER_FLOW_CYCLE,
  RESOLUTION_LIMITS,
  advancePhase,
  barsPerSecond,
  breath,
  chooseResolution,
  createLevelState,
  parseHexColor,
  shouldDrawFrame,
  updateLevels,
  type VisualizerVariant,
} from './visualizer-core';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './visualizer-shader';

export interface VisualizerSettings {
  variant: VisualizerVariant;
  /** Akzentfarbe (#RRGGBB). */
  color: string;
  /** Zweitfarbe für einzelne Spuren (#RRGGBB). */
  secondaryColor: string;
  /** Deckkraft 0..1, im Shader angewandt. */
  opacity: number;
  /** Auslauf nach unten als Anteil der Höhe (0 = keiner). */
  fadeBottom: number;
  /** Läuft ein Titel? Sonst Ruhe-Standbild ohne Schleife. */
  isPlaying: boolean;
  /** Ist der Ton hörbar? Nur dann wird der Analyser gelesen. */
  isAudible: boolean;
  /** Tempo des laufenden Titels (schon mit Channel-Standard aufgelöst). */
  bpm: number;
  getFrequencyData: () => Uint8Array;
  /** Nur laufen, solange die Fläche nicht unter einer Ebene mit
   *  backdrop-filter liegt (siehe Dateikopf). */
  avoidOverlap: boolean;
  /** Höhe der oberen und unteren Leiste in CSS-Pixeln (für avoidOverlap). */
  getOverlapInsets?: () => { top: number; bottom: number };
}

export interface VisualizerEngine {
  /** Eigenschaften haben sich geändert: Schleife starten, anhalten oder
   *  das Standbild neu zeichnen. */
  refresh(): void;
  destroy(): void;
}

const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
  alpha: true,
  premultipliedAlpha: true,
  antialias: false,
  depth: false,
  stencil: false,
  preserveDrawingBuffer: false,
  powerPreference: 'low-power',
  // Nur echte Grafikeinheit: ein Software-Renderer würde den Hauptstrang
  // belasten, dann lieber gar nichts zeigen.
  failIfMajorPerformanceCaveat: true,
};

type UniformName =
  | 'uRes'
  | 'uPhase'
  | 'uPuls'
  | 'uBass'
  | 'uEnergie'
  | 'uTakt'
  | 'uFarbe'
  | 'uFarbe2'
  | 'uDeckkraft'
  | 'uAuslauf'
  | 'uLeben';

const UNIFORM_NAMES: UniformName[] = [
  'uRes',
  'uPhase',
  'uPuls',
  'uBass',
  'uEnergie',
  'uTakt',
  'uFarbe',
  'uFarbe2',
  'uDeckkraft',
  'uAuslauf',
  'uLeben',
];

interface GlState {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  vertexShader: WebGLShader;
  fragmentShader: WebGLShader;
  buffer: WebGLBuffer;
  uniforms: Record<UniformName, WebGLUniformLocation | null>;
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** Programm und Dreieck aufbauen. Scheitert still (null). */
function buildGl(gl: WebGLRenderingContext): GlState | null {
  if (gl.isContextLost()) return null;
  const vertexShader = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertexShader || !fragmentShader) {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
    return null;
  }
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!program || !buffer) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (program) gl.deleteProgram(program);
    if (buffer) gl.deleteBuffer(buffer);
    return null;
  }
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.bindAttribLocation(program, 0, 'aPos');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    gl.deleteBuffer(buffer);
    return null;
  }
  // Ein Dreieck, das die ganze Fläche überdeckt (statt zwei für ein Quad).
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(program);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);

  const uniforms = {} as Record<UniformName, WebGLUniformLocation | null>;
  for (const name of UNIFORM_NAMES) uniforms[name] = gl.getUniformLocation(program, name);
  return { gl, program, vertexShader, fragmentShader, buffer, uniforms };
}

function freeGl(state: GlState): void {
  const { gl } = state;
  if (gl.isContextLost()) return;
  gl.deleteBuffer(state.buffer);
  gl.detachShader(state.program, state.vertexShader);
  gl.detachShader(state.program, state.fragmentShader);
  gl.deleteShader(state.vertexShader);
  gl.deleteShader(state.fragmentShader);
  gl.deleteProgram(state.program);
}

export function createVisualizerEngine(
  canvas: HTMLCanvasElement,
  getSettings: () => VisualizerSettings,
): VisualizerEngine {
  let destroyed = false;
  let glState: GlState | null = null;
  let contextLost = false;

  let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
  let inView = true;
  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  let rafId = 0;
  let lastDrawMs = -Infinity;
  let lastStepMs = 0;
  let flowPhase = 0;
  let barPhase = 0;
  const levels = createLevelState();

  let colorKey = '';
  let color: [number, number, number] = [0, 0, 0];
  let secondaryKey = '';
  let secondary: [number, number, number] = [0, 0, 0];

  // --- WebGL -----------------------------------------------------------------
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl', CONTEXT_ATTRIBUTES) as WebGLRenderingContext | null;
  } catch {
    gl = null;
  }
  if (gl) glState = buildGl(gl);

  const isRunning = (): boolean => {
    const s = getSettings();
    return (
      !destroyed &&
      glState !== null &&
      !contextLost &&
      pageVisible &&
      inView &&
      !(reducedMotionQuery?.matches ?? false) &&
      s.isPlaying
    );
  };

  const draw = (puls: number, leben: number): void => {
    if (!glState || contextLost) return;
    const { gl: g, uniforms: u } = glState;
    const w = canvas.width;
    const h = canvas.height;
    if (w < 2 || h < 2) return;
    const s = getSettings();
    if (s.color !== colorKey) {
      colorKey = s.color;
      color = parseHexColor(s.color);
    }
    if (s.secondaryColor !== secondaryKey) {
      secondaryKey = s.secondaryColor;
      secondary = parseHexColor(s.secondaryColor);
    }
    g.viewport(0, 0, w, h);
    g.uniform2f(u.uRes, w, h);
    g.uniform1f(u.uPhase, flowPhase);
    g.uniform1f(u.uPuls, puls);
    g.uniform1f(u.uBass, levels.bass);
    g.uniform1f(u.uEnergie, levels.energy);
    g.uniform1f(u.uTakt, barPhase);
    g.uniform3f(u.uFarbe, color[0], color[1], color[2]);
    g.uniform3f(u.uFarbe2, secondary[0], secondary[1], secondary[2]);
    g.uniform1f(u.uDeckkraft, Math.min(1, Math.max(0, s.opacity)));
    g.uniform1f(u.uAuslauf, Math.min(1, Math.max(0, s.fadeBottom)));
    g.uniform1f(u.uLeben, leben);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };

  /** Ein einziges Standbild (Ruhe, reduzierte Bewegung, außer Sicht). Der
   *  Bass und die Energie klingen dabei nicht nach: sie gehen auf null. */
  const drawStill = (): void => {
    if (!pageVisible) return;
    levels.bass = 0;
    levels.energy = 0;
    const playing = getSettings().isPlaying;
    draw(playing ? breath(barPhase) : 0, playing ? 1 : 0);
  };

  const tick = (now: number): void => {
    rafId = 0;
    if (!isRunning()) return;
    rafId = requestAnimationFrame(tick);
    if (!shouldDrawFrame(now, lastDrawMs)) return;
    const dt = (now - lastStepMs) / 1000;
    lastStepMs = now;
    lastDrawMs = now;

    const s = getSettings();
    const bars = barsPerSecond(s.bpm);
    barPhase = advancePhase(barPhase, dt, bars);
    // Der Fluss wird mit der Energie etwas schneller; weil die Phase
    // aufintegriert wird, springt dabei nichts.
    flowPhase = advancePhase(flowPhase, dt, (bars / BARS_PER_FLOW_CYCLE) * (1 + 0.6 * levels.energy));
    updateLevels(levels, s.isAudible ? s.getFrequencyData() : null, s.isAudible);
    draw(breath(barPhase), 1);
  };

  const refresh = (): void => {
    if (destroyed) return;
    if (isRunning()) {
      if (!rafId) {
        lastStepMs = performance.now();
        lastDrawMs = -Infinity;
        rafId = requestAnimationFrame(tick);
      }
      return;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    drawStill();
  };

  // --- Größe -----------------------------------------------------------------
  const applySize = (cssWidth: number, cssHeight: number): void => {
    const limits = RESOLUTION_LIMITS[getSettings().variant];
    const { width, height } = chooseResolution(cssWidth, cssHeight, limits.width, limits.height);
    if (width === 0 || height === 0) return;
    if (canvas.width === width && canvas.height === height) return;
    // Neue Größe leert die Fläche; läuft die Schleife nicht, das Standbild
    // neu zeichnen.
    canvas.width = width;
    canvas.height = height;
    if (!rafId) drawStill();
  };

  let resizeObserver: ResizeObserver | null = null;
  const onWindowResize = () => {
    const rect = canvas.getBoundingClientRect();
    applySize(rect.width, rect.height);
  };
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) applySize(entry.contentRect.width, entry.contentRect.height);
    });
    resizeObserver.observe(canvas);
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', onWindowResize);
  }
  onWindowResize();

  // --- Sichtbarkeit im Bild --------------------------------------------------
  let intersection: IntersectionObserver | null = null;
  let insetsKey = '';
  const observeView = (): void => {
    if (typeof IntersectionObserver === 'undefined') return;
    const s = getSettings();
    const insets = s.avoidOverlap && s.getOverlapInsets ? s.getOverlapInsets() : { top: 0, bottom: 0 };
    const top = Math.max(0, Math.round(insets.top));
    const bottom = Math.max(0, Math.round(insets.bottom));
    const key = `${s.avoidOverlap}:${top}:${bottom}`;
    if (key === insetsKey && intersection) return;
    insetsKey = key;
    intersection?.disconnect();
    const strict = s.avoidOverlap;
    intersection = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        // Streng: ganz in der freien Zone, sonst genügt ein Anschnitt.
        const next = strict ? entry.intersectionRatio >= 0.99 : entry.isIntersecting;
        if (next !== inView) {
          inView = next;
          refresh();
        }
      },
      {
        rootMargin: strict ? `-${top}px 0px -${bottom}px 0px` : '0px',
        threshold: strict ? [0, 0.99, 1] : [0],
      },
    );
    intersection.observe(canvas);
  };
  observeView();
  const onWindowResizeInsets = () => observeView();
  if (typeof window !== 'undefined') window.addEventListener('resize', onWindowResizeInsets);

  // --- Tab, Bewegung, Kontext ------------------------------------------------
  const onVisibility = () => {
    pageVisible = !document.hidden;
    refresh();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

  const onMotionChange = () => refresh();
  reducedMotionQuery?.addEventListener('change', onMotionChange);

  const onContextLost = (event: Event) => {
    // Ohne preventDefault gibt der Browser den Kontext nie zurück.
    event.preventDefault();
    contextLost = true;
    glState = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  const onContextRestored = () => {
    contextLost = false;
    glState = gl ? buildGl(gl) : null;
    refresh();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  refresh();

  return {
    refresh() {
      observeView();
      refresh();
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      resizeObserver?.disconnect();
      intersection?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onWindowResize);
        window.removeEventListener('resize', onWindowResizeInsets);
      }
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      reducedMotionQuery?.removeEventListener('change', onMotionChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      // Programm und Puffer freigeben; den Kontext selbst nicht erzwungen
      // verlieren (loseContext), das erledigt der Browser mit der Fläche.
      if (glState) freeGl(glState);
      glState = null;
    },
  };
}
