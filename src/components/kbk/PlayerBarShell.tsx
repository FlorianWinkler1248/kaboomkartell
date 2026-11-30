'use client';

/**
 * PlayerBarShell — der gemeinsame Rahmen der unteren Leiste.
 *
 * KBK hat zwei Wiedergabe-Welten (Radio / Player), aber nur EINEN Platz am
 * unteren Bildschirmrand. Beide Gesichter teilen sich deshalb diesen Rahmen:
 * Vulkanglas-Grund, Visualizer-Hintergrund, Akzent-Kante, Safe-Area.
 *
 * Der Rahmen kennt keine Wiedergabe-Logik — er weiß nur, welche Farbe gerade
 * gilt, ob etwas läuft und ob es hörbar ist. So kann die Player-Leiste die
 * Radio-Leiste vollständig überschreiben, ohne dass die Optik springt.
 *
 * 29.11.2026: Der Hintergrund-Equalizer (Canvas 2D, 60 Bilder je Sekunde,
 * CSS-drop-shadow über die ganze Fläche) ist durch den RadioVisualizer
 * ersetzt (WebGL, ein Shader, höchstens 30 Bilder je Sekunde, halbe
 * Auflösung). Er sitzt an derselben Stelle, es entsteht keine zusätzliche
 * Ebene.
 */

import RadioVisualizer from '@/components/visualizer/RadioVisualizer';
import { useTrackBpm } from '@/components/visualizer/useTrackBpm';

/** Deckkraft des Visualizers in der Leiste: Text und Knöpfe bleiben klar. */
const BAR_VISUALIZER_OPACITY = 0.5;

interface PlayerBarShellProps {
  /** Akzentfarbe (Channel-Farbe im Radio, Player-Akzent im Player-Modus). */
  accent: string;
  /** Zweitfarbe des Visualizers (einzelne Spuren). */
  visualizerColor: string;
  getFrequencyData: () => Uint8Array;
  /** Läuft etwas? Sonst steht der Visualizer als Standbild. */
  isPlaying: boolean;
  /** Ist es hörbar? Nur dann liest der Visualizer den Analyser. */
  isAudible: boolean;
  /** Kennung des laufenden Radio-Titels (für die BPM), null außerhalb des Radios. */
  trackId: string | null;
  /** Channel-Kennung für den BPM-Standard (null im Player-Modus). */
  channel: string | null;
  /** Vorgelagerter Inhalt über der Bedienzeile (z.B. Warteschlangen-Klappe). */
  above?: React.ReactNode;
  regionLabel: string;
  children: React.ReactNode;
}

export default function PlayerBarShell({
  accent,
  visualizerColor,
  getFrequencyData,
  isPlaying,
  isAudible,
  trackId,
  channel,
  above,
  regionLabel,
  children,
}: PlayerBarShellProps) {
  const bpm = useTrackBpm(trackId, channel);
  return (
    <div
      role="region"
      data-kbk-playerbar="true"
      aria-label={regionLabel}
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 40,
        background: `
          linear-gradient(118deg, transparent 28%, rgba(255,255,255,0.04) 28.3%, transparent 28.6%),
          linear-gradient(142deg, transparent 64%, rgba(255,255,255,0.05) 64.2%, transparent 64.5%),
          linear-gradient(95deg, transparent 41%, rgba(63,207,74,0.04) 41.2%, transparent 41.4%),
          rgba(10,11,12,0.85)
        `,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        borderTop: `1px solid ${accent}40`,
        boxShadow: `0 -4px 24px rgba(0,0,0,0.6), 0 -1px 0 ${accent}20`,
        paddingBottom: 'env(safe-area-inset-bottom, 0)',
        overflow: 'hidden',
      }}
    >
      {/* Klappen über der Bedienzeile (Liste, Mehr, Genre): deckender Grund in
          der Hausfarbe und außerhalb der Visualizer-Fläche. Vorher lag der
          Visualizer über die ganze Leiste und schien durch die Liste. */}
      {above && (
        <div style={{ position: 'relative', zIndex: 1, background: 'var(--kbk-black)' }}>
          {above}
        </div>
      )}
      {/* Der Visualizer bleibt auf die Bedienzeile beschränkt. */}
      <div style={{ position: 'relative' }}>
        {/* Visualizer deckt exakt die zentrierte Content-Box ab — sonst quillt er
            auf breiten Bildschirmen seitlich aus dem Inhalt heraus. */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: '50%',
            transform: 'translateX(-50%)',
            width: '100%',
            maxWidth: 1400,
            pointerEvents: 'none',
          }}
        >
          <RadioVisualizer
            variant="bar"
            accentColor={accent}
            secondaryColor={visualizerColor}
            opacity={BAR_VISUALIZER_OPACITY}
            isPlaying={isPlaying}
            isAudible={isAudible}
            bpm={bpm}
            getFrequencyData={getFrequencyData}
          />
        </div>
        {children}
      </div>
    </div>
  );
}
