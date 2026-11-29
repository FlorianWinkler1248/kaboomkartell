'use client';

/**
 * RadioVisualizer — kleiner Warp-Visualizer im Look des DJ-Pults, rohes
 * WebGL, ein Fragment-Shader, keine Bibliothek.
 *
 * Varianten:
 *  - „bar": Hintergrund der Player-Leiste (ersetzt den früheren
 *    Hintergrund-Equalizer an derselben Stelle, keine zusätzliche Ebene);
 *  - „hero": dezente Fläche im Hero der Startseite, läuft nur, solange sie
 *    nicht unter einer Leiste mit backdrop-filter liegt.
 *
 * Kein React-Zustand im Bild-Takt: Die Maschine (radio-visualizer-engine.ts)
 * wird einmal beim Einhängen angelegt und liest die Eigenschaften aus einem
 * Ref. `memo` sorgt dafür, dass die Komponente nur bei geänderten
 * Eigenschaften neu rendert; dann wird die Maschine bloß benachrichtigt.
 *
 * Die Zeichenfläche ist aria-hidden und fängt keine Klicks.
 */

import { memo, useEffect, useRef } from 'react';
import { createVisualizerEngine, type VisualizerEngine, type VisualizerSettings } from './radio-visualizer-engine';
import type { VisualizerVariant } from './visualizer-core';

export interface RadioVisualizerProps {
  variant: VisualizerVariant;
  /** Akzentfarbe des aktiven Channels (#RRGGBB). */
  accentColor: string;
  /** Zweitfarbe für einzelne Spuren; Standard ist die Akzentfarbe. */
  secondaryColor?: string;
  /** Deckkraft 0..1. */
  opacity: number;
  /** Auslauf nach unten als Anteil der Höhe (0 = keiner). */
  fadeBottom?: number;
  /** Läuft ein Titel? Sonst steht ein Ruhe-Standbild. */
  isPlaying: boolean;
  /** Ist der Ton hörbar? Nur dann wird der Analyser gelesen. */
  isAudible: boolean;
  /** Tempo, schon mit Channel-Standard aufgelöst (siehe resolveBpm). */
  bpm: number;
  /** Frequenzdaten des vorhandenen Analysers (stabile Referenz). */
  getFrequencyData: () => Uint8Array;
  /** Nur laufen, solange die Fläche nicht unter einer Leiste mit
   *  backdrop-filter liegt. */
  avoidOverlap?: boolean;
  /** Höhe der oberen und unteren Leiste in CSS-Pixeln (für avoidOverlap). */
  getOverlapInsets?: () => { top: number; bottom: number };
  className?: string;
}

function RadioVisualizer({
  variant,
  accentColor,
  secondaryColor,
  opacity,
  fadeBottom = 0,
  isPlaying,
  isAudible,
  bpm,
  getFrequencyData,
  avoidOverlap = false,
  getOverlapInsets,
  className,
}: RadioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<VisualizerEngine | null>(null);
  const settingsRef = useRef<VisualizerSettings | null>(null);

  // Eigenschaften in den Ref, dann die Maschine benachrichtigen. Läuft vor
  // dem Einhänge-Effekt unten, damit die Maschine beim Start Werte findet.
  useEffect(() => {
    settingsRef.current = {
      variant,
      color: accentColor,
      secondaryColor: secondaryColor ?? accentColor,
      opacity,
      fadeBottom,
      isPlaying,
      isAudible,
      bpm,
      getFrequencyData,
      avoidOverlap,
      getOverlapInsets,
    };
    engineRef.current?.refresh();
  }, [
    variant,
    accentColor,
    secondaryColor,
    opacity,
    fadeBottom,
    isPlaying,
    isAudible,
    bpm,
    getFrequencyData,
    avoidOverlap,
    getOverlapInsets,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !settingsRef.current) return;
    const engine = createVisualizerEngine(canvas, () => settingsRef.current as VisualizerSettings);
    engineRef.current = engine;
    return () => {
      engineRef.current = null;
      engine.destroy();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        display: 'block',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        imageRendering: 'pixelated',
      }}
    />
  );
}

export default memo(RadioVisualizer);
