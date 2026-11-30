'use client';

/**
 * useKeyboardShortcuts Hook
 *
 * Globale Tastaturkürzel für den Audio-Player.
 * Aktiv auf allen Seiten, solange kein Input/Textarea fokussiert ist und keine
 * Klappe mit `data-kbk-shortcuts-off` offen ist (Player-Liste, Runde 2): dort
 * gehören Buchstaben ins Suchfeld und Pfeile, Leertaste und Enter der Liste.
 *
 * Shortcuts:
 * - Space:       Play/Pause
 * - ArrowLeft:   5 Sekunden zurück
 * - ArrowRight:  5 Sekunden vor
 * - ArrowUp:     Lautstärke +5%
 * - ArrowDown:   Lautstärke -5%
 * - N:           Nächster Track
 * - P:           Vorheriger Track
 * - S:           Shuffle umschalten
 * - R:           Repeat-Modus durchschalten
 * - M:           Mute/Unmute
 */

import { useEffect, useRef } from 'react';

interface KeyboardShortcutActions {
  togglePlay: () => void;
  seekForward: () => void;
  seekBackward: () => void;
  volumeUp: () => void;
  volumeDown: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleMute: () => void;
}

interface KeyboardShortcutOptions {
  /**
   * Sind die Sprung-Tasten erlaubt (Pfeil links/rechts, N, P, S, R)?
   *
   * Im Radio-Modus bewusst `false`: die Hausparty lässt sich nicht spulen oder
   * überspringen. Lautstärke und Mute bleiben immer erreichbar, weil das die
   * einzige legitime Hörer-Kontrolle im Radio ist.
   *
   * Die Leertaste ist NICHT hier drin: sie ruft in beiden Modi `togglePlay`,
   * und was das bedeutet, entscheidet der Aufrufer — im Player pausieren,
   * im Radio nur wieder anwerfen. Sie komplett zu sperren nahm dem Radio die
   * letzte Rettung am Gerät, wenn die Wiedergabe stillstand.
   */
  transportEnabled: boolean;
}

export function useKeyboardShortcuts(
  actions: KeyboardShortcutActions,
  options: KeyboardShortcutOptions = { transportEnabled: true },
) {
  // Refs verwenden damit wir immer die aktuellsten Callbacks haben
  // (vermeidet Stale-Closure-Probleme)
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const transportRef = useRef(options.transportEnabled);
  transportRef.current = options.transportEnabled;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Nicht reagieren wenn ein Input oder Textarea fokussiert ist
      const target = e.target as HTMLElement;
      const tagName = target.tagName.toLowerCase();
      if (
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target.isContentEditable
      ) {
        return;
      }

      // Offene Klappe (z.B. Player-Liste) bedient die Tastatur selbst.
      if (document.querySelector('[data-kbk-shortcuts-off]')) {
        return;
      }

      // Nicht reagieren bei Modifier-Keys (Ctrl, Alt, Meta)
      if (e.ctrlKey || e.altKey || e.metaKey) {
        return;
      }

      const a = actionsRef.current;
      const transport = transportRef.current;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          a.togglePlay();
          break;

        case 'ArrowLeft':
          if (!transport) return;
          e.preventDefault();
          a.seekBackward();
          break;

        case 'ArrowRight':
          if (!transport) return;
          e.preventDefault();
          a.seekForward();
          break;

        case 'ArrowUp':
          e.preventDefault();
          a.volumeUp();
          break;

        case 'ArrowDown':
          e.preventDefault();
          a.volumeDown();
          break;

        case 'n':
        case 'N':
          if (!transport) return;
          a.nextTrack();
          break;

        case 'p':
        case 'P':
          if (!transport) return;
          a.prevTrack();
          break;

        case 's':
        case 'S':
          if (!transport) return;
          a.toggleShuffle();
          break;

        case 'r':
        case 'R':
          if (!transport) return;
          a.cycleRepeat();
          break;

        case 'm':
        case 'M':
          a.toggleMute();
          break;

        default:
          // Andere Tasten ignorieren
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
