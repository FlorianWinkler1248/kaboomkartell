'use client';

/**
 * KBK Intro — kurzer Logo-Auftakt beim allerersten Besuch.
 *
 * Eine schwarze Ebene über der Seite, darin nur das Logo. Die Seite darunter
 * rendert und lädt ganz normal; die Ebene blendet per reiner CSS-Animation aus
 * (nur opacity/transform, keine Layout-Arbeit):
 *  - 0–400 ms: Logo blendet ein (kk-intro-logo)
 *  - 850–1150 ms: Ebene blendet aus (kk-intro-out)
 *  - 1200 ms: ein einziger Zeitgeber ruft onDone(), die Ebene verlässt das DOM.
 *
 * Jeder Klick, jede Berührung, jede Taste und jedes Scrollen beendet sie sofort.
 * Für Hilfstechnik unsichtbar (aria-hidden), nichts darin ist fokussierbar.
 * Ob sie überhaupt erscheint, entscheidet IntroGate.
 */

import { useEffect } from 'react';
import Image from 'next/image';

interface Props {
  onDone: () => void;
}

/** Gesamtdauer einschließlich Ausblenden, passend zu den Keyframes in globals.css. */
const INTRO_MS = 1200;

const SKIP_EVENTS = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll'] as const;

export default function Intro({ onDone }: Props) {
  useEffect(() => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone();
    };
    const timer = window.setTimeout(finish, INTRO_MS);
    for (const name of SKIP_EVENTS) {
      window.addEventListener(name, finish, { passive: true, capture: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const name of SKIP_EVENTS) {
        window.removeEventListener(name, finish, { capture: true });
      }
    };
  }, [onDone]);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: '#000',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        animation: 'kk-intro-out 300ms ease-in 850ms forwards',
      }}
    >
      <Image
        src="/images/logo-4flow.png"
        alt=""
        width={160}
        height={160}
        sizes="(max-width: 400px) 40vw, 160px"
        draggable={false}
        className="select-none"
        style={{
          width: 'min(160px, 40vw)',
          height: 'auto',
          animation: 'kk-intro-logo 400ms cubic-bezier(0.2, 0.9, 0.3, 1) both',
        }}
      />
    </div>
  );
}
