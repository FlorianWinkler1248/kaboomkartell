'use client';

/**
 * HeroVisualizer — der Radio-Visualizer im Hero der Startseite.
 *
 * Sehr dezent (Deckkraft {@link HERO_VISUALIZER_OPACITY}), nur innerhalb des
 * Hero, mit weichem Auslauf nach unten (im Shader, also ohne CSS-Maske).
 *
 * Schalter: ab 769px Breite an. Auf schmalen Geräten (≤768px) aus, bis eine
 * Messung es freigibt; zum Messen ohne Codeänderung
 * `NEXT_PUBLIC_RADIO_VISUALIZER_HERO_NARROW=1` setzen (siehe .env.example).
 * Ist der Schalter aus, entsteht gar keine Zeichenfläche und kein
 * WebGL-Kontext.
 *
 * Läuft nur, solange die Fläche ganz zwischen oberer Leiste und
 * Player-Leiste liegt (beide mit backdrop-filter, siehe
 * radio-visualizer-engine.ts). Sonst steht ein Standbild.
 */

import { useSyncExternalStore } from 'react';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { useChannelAccent } from '@/hooks/useChannelAccent';
import RadioVisualizer from './RadioVisualizer';
import { useTrackBpm } from './useTrackBpm';

/** Schmale Geräte (≤768px) freigeben: nur mit `NEXT_PUBLIC_RADIO_VISUALIZER_HERO_NARROW=1`. */
export const HERO_VISUALIZER_NARROW_ENABLED = process.env.NEXT_PUBLIC_RADIO_VISUALIZER_HERO_NARROW === '1';
/** Ab dieser Breite ist der Hero-Visualizer standardmäßig an. */
export const HERO_VISUALIZER_WIDE_QUERY = '(min-width: 769px)';
export const HERO_VISUALIZER_OPACITY = 0.32;
/** Die untere knappe Hälfte läuft weich aus. */
export const HERO_VISUALIZER_FADE = 0.45;

function subscribeWide(onChange: () => void): () => void {
  const mq = window.matchMedia(HERO_VISUALIZER_WIDE_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function readWide(): boolean {
  return window.matchMedia(HERO_VISUALIZER_WIDE_QUERY).matches;
}

/** Auf dem Server nie: die Zeichenfläche entsteht erst im Browser. */
function readWideOnServer(): boolean {
  return false;
}

function subscribeNever(): () => void {
  return () => {};
}

function readTrue(): boolean {
  return true;
}

/** Höhe der oberen Leiste und der Player-Leiste, beide mit backdrop-filter. */
function measureOverlapInsets(): { top: number; bottom: number } {
  const nav = document.querySelector('[data-kbk-navbar]');
  const bar = document.querySelector('[data-kbk-playerbar]');
  return {
    top: nav ? nav.getBoundingClientRect().height : 0,
    bottom: bar ? bar.getBoundingClientRect().height : 0,
  };
}

export default function HeroVisualizer() {
  const wide = useSyncExternalStore(
    HERO_VISUALIZER_NARROW_ENABLED ? subscribeNever : subscribeWide,
    HERO_VISUALIZER_NARROW_ENABLED ? readTrue : readWide,
    readWideOnServer,
  );
  if (!wide) return null;
  return <HeroVisualizerCanvas />;
}

function HeroVisualizerCanvas() {
  const { audio, analyser, radioMode, selectedChannel } = usePlayer();
  const channelAccent = useChannelAccent();
  const trackId = radioMode ? (audio.currentTrack?.id ?? null) : null;
  const bpm = useTrackBpm(trackId, selectedChannel);

  return (
    <RadioVisualizer
      variant="hero"
      accentColor={channelAccent.color}
      secondaryColor={channelAccent.equalizerColor}
      opacity={HERO_VISUALIZER_OPACITY}
      fadeBottom={HERO_VISUALIZER_FADE}
      isPlaying={audio.isPlaying}
      isAudible={audio.isPlaying && audio.volume > 0}
      bpm={bpm}
      getFrequencyData={analyser.getFrequencyData}
      avoidOverlap
      getOverlapInsets={measureOverlapInsets}
    />
  );
}
