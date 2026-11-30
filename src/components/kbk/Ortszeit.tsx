'use client';

/**
 * Ortszeit: zeigt, wann etwas beginnt, in der Zeitzone des Besuchers
 * („in 47 Min.", „heute 14:00", „morgen 02:00"). Der erste Durchgang (Server
 * und Hydrieren) rechnet mit RUECKFALL_ZONE und der Serverzeit, danach rechnet
 * der Browser in seiner Zone und frischt alle 30 Sekunden auf. Das volle Datum
 * mit Zone steht im Tooltip.
 */

import { useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { bis, langeZeit, RUECKFALL_ZONE } from '@/lib/ortszeit';

interface Props {
  /** Beginn als Millisekunden seit 1970. */
  startMs: number;
  /** Serverzeit beim Rendern, für den ersten Durchgang. */
  serverNowMs: number;
  /** Wort für „läuft schon" (home.drops.etaLiveNow). */
  liveWort: string;
}

export default function Ortszeit({ startMs, serverNowMs, liveWort }: Props) {
  const locale = useLocale();
  const [stand, setStand] = useState<{ now: number; zone?: string }>({ now: serverNowMs, zone: RUECKFALL_ZONE });

  useEffect(() => {
    const auffrischen = () => setStand({ now: Date.now(), zone: undefined });
    auffrischen();
    const id = window.setInterval(auffrischen, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const start = new Date(startMs);
  return (
    <time dateTime={start.toISOString()} title={langeZeit(start, locale, stand.zone)}>
      {bis(start, new Date(stand.now), locale, liveWort, stand.zone)}
    </time>
  );
}
