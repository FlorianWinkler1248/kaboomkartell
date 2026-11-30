'use client';

/**
 * LibraryPlay — direkte Wiedergabe aus der Bibliothek (ADR-041-Nachschlag).
 *
 * Vorher war der „Play"-Pfeil in der Library nur ein Link auf die Track-
 * Detail-Seite (Abnahme-Feedback Flow 25.07.: „Wiedergabe von einzelnen
 * Liedern ist nicht zu finden"). Jetzt: echter Sofort-Play.
 *
 * Pattern: EIN Queue-Context pro Seite (die 25 sichtbaren LOCAL-Tracks,
 * einmal serialisiert), SSR-Zeilen bleiben Server-Markup — nur der Button
 * pro Zeile ist Client. Wiedergabe über playTracks() (kein Stale-Read).
 *
 * 30.11.2026: Die Warteschlange ist die ganze gefilterte Auswahl, nicht mehr
 * nur die sichtbare Seite. Der Klick spielt sofort aus der Seite (noch in der
 * Klick-Geste, Autoplay-Regeln am Handy); die ganze Auswahl kommt über
 * /api/player/queue nach und ersetzt die Warteschlange, ohne den laufenden
 * Titel anzufassen (replaceQueue). Klickt der Hörer inzwischen woanders hin,
 * bleibt es bei dessen Wahl.
 */

import { createContext, useCallback, useContext, useMemo } from 'react';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { PixelIcon } from '@/components/kbk/icons';
import { fetchPlayerQueue } from '@/lib/player-queue-client';
import type { PlayerTrack } from '@/types';

interface LibraryQueueValue {
  /** Abspielbare Tracks der sichtbaren Seite. */
  tracks: PlayerTrack[];
  /** Suchparameter der ganzen Auswahl für /api/player/queue. */
  query: string;
  /** Anzahl der Tracks, die „Alle abspielen" spielt. */
  total: number;
  /** Erster Track der ganzen Auswahl (auf Seite 2 und weiter nicht sichtbar). */
  first: PlayerTrack | null;
}

const QueueCtx = createContext<LibraryQueueValue>({ tracks: [], query: '', total: 0, first: null });

export function LibraryQueue({
  tracks,
  query,
  total,
  first,
  children,
}: LibraryQueueValue & { children: React.ReactNode }) {
  const value = useMemo(() => ({ tracks, query, total, first }), [tracks, query, total, first]);
  return <QueueCtx.Provider value={value}>{children}</QueueCtx.Provider>;
}

/**
 * Spielt sofort aus `immediate` und lädt danach die ganze Auswahl als
 * Warteschlange nach. Fehlt das Netz, bleibt die Seite die Warteschlange.
 */
function usePlayFromSelection() {
  const { query } = useContext(QueueCtx);
  const { playTracks, replaceQueue } = usePlayer();
  return useCallback(
    (immediate: PlayerTrack[], index: number) => {
      const track = immediate[index];
      if (!track) return;
      playTracks(immediate, index);
      void (async () => {
        try {
          const { tracks } = await fetchPlayerQueue(query);
          // Einen Takt warten, bis der Player den Klick übernommen hat.
          await new Promise((resolve) => setTimeout(resolve, 0));
          replaceQueue(tracks, { expectedCurrentId: track.id });
        } catch {
          // Die Seite bleibt die Warteschlange.
        }
      })();
    },
    [query, playTracks, replaceQueue]
  );
}

/** Play-/Pause-Button einer Library-Zeile (Queue = sichtbare Seite). */
export function LibraryRowPlay({
  index,
  playLabel,
  pauseLabel,
}: {
  index: number;
  playLabel: string;
  pauseLabel: string;
}) {
  const { tracks: queue } = useContext(QueueCtx);
  const { audio } = usePlayer();
  const playFromSelection = usePlayFromSelection();
  const track = queue[index];
  const isCurrent = !!track && audio.currentTrack?.id === track.id;
  const isPlaying = isCurrent && audio.isPlaying;

  const handleClick = () => {
    if (!track) return;
    if (isPlaying) {
      audio.pause();
    } else if (isCurrent) {
      audio.resume();
    } else {
      playFromSelection(queue, index);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isPlaying ? pauseLabel : playLabel}
      title={isPlaying ? pauseLabel : playLabel}
      aria-pressed={isPlaying}
      style={{
        width: 44,
        height: 44,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: isCurrent ? 'rgba(63,207,74,0.15)' : 'transparent',
        border: `1px solid ${isCurrent ? '#3FCF4A' : 'rgba(63,207,74,0.3)'}`,
        color: '#3FCF4A',
        cursor: 'pointer',
        padding: 0,
      }}
    >
      {isPlaying ? (
        <span aria-hidden="true" style={{ display: 'inline-flex', gap: 3 }}>
          <span style={{ width: 4, height: 14, background: '#3FCF4A' }} />
          <span style={{ width: 4, height: 14, background: '#3FCF4A' }} />
        </span>
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: 0,
            height: 0,
            borderLeft: '9px solid #3FCF4A',
            borderTop: '6px solid transparent',
            borderBottom: '6px solid transparent',
            marginLeft: 2,
            filter: 'drop-shadow(0 0 4px rgba(63,207,74,0.5))',
          }}
        />
      )}
    </button>
  );
}

/** „Alle abspielen" über der Liste: Symbol plus Anzahl der ganzen Auswahl,
 *  das Wort steht in aria-label und title. */
export function LibraryPlayAll({ label }: { label: string }) {
  const { tracks: queue, total, first } = useContext(QueueCtx);
  const playFromSelection = usePlayFromSelection();
  if (!first || total === 0) return null;
  // Seite 1: die Seite beginnt mit dem ersten Track der Auswahl.
  const immediate = queue[0]?.id === first.id ? queue : [first];
  return (
    <button
      type="button"
      onClick={() => playFromSelection(immediate, 0)}
      aria-label={`${label} (${total})`}
      title={label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        background: '#3FCF4A',
        color: '#0A0B0C',
        border: 'none',
        padding: '10px 18px',
        minHeight: 44,
        fontFamily: 'var(--font-display)',
        fontWeight: 900,
        fontSize: 12,
        letterSpacing: '0.15em',
        cursor: 'pointer',
        clipPath: 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)',
      }}
    >
      <PixelIcon name="play" size={16} alt="" />
      {total}
    </button>
  );
}
