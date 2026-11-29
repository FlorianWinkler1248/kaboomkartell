'use client';

import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import Intro from './Intro';

const SEEN_KEY = 'kbk-intro-seen';

/**
 * IntroGate — Client-Wrapper um das Intro-Overlay.
 *
 * Das Layout ist Server-Component und kann Intro nicht direkt mit State verwenden.
 * Dieser Wrapper entscheidet, ob das Intro erscheint, und entfernt es danach.
 *
 * Gegen Hydration-Mismatch (React #418): Server und erster Client-Render liefern
 * immer `null`. Erst im Effekt nach dem Mount wird entschieden, mit Werten, die
 * nur der Browser kennt (localStorage kbk-intro-seen, prefers-reduced-motion).
 * Weil die Prüfung vor dem ersten Render des Intros passiert, sehen
 * wiederkehrende Besucher nicht einmal einen Frame davon.
 *
 * Das Merkmal wird schon beim Start gesetzt: Ein Neuladen mitten im Intro
 * spielt es nicht erneut ab.
 */
export default function IntroGate() {
  const [show, setShow] = useState(false);
  const pfad = usePathname();
  const handleDone = useCallback(() => setShow(false), []);

  useEffect(() => {
    // Die Projekte-Seite ist der Link aus dem Lebenslauf: dort ohne Intro.
    if (pfad?.startsWith('/projekte')) return;
    try {
      if (window.localStorage.getItem(SEEN_KEY)) return;
      window.localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // localStorage blockiert (Privatmodus): lieber kein Intro als eines bei jedem Besuch.
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setShow(true);
  }, [pfad]);

  if (!show) return null;
  return <Intro onDone={handleDone} />;
}
