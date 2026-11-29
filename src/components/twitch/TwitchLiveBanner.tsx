'use client';

/**
 * <TwitchLiveBanner /> (v2.31, ADR-005 Sektion E)
 *
 * Ruhige Live-Leiste über der TopNavBar (seit 28.10.2026): LIVE-Marke,
 * Kanal, Titel, Zuschauer und Knopf. Klick führt zu /artists#live. Die
 * früheren Effekte (Farbwechsel, Zittern, Laufschrift, Blink-LEDs) sind
 * raus, Begründung in globals.css beim Block „Livestream".
 *
 * Wenn der Channel offline ist oder kein Channel konfiguriert ist, rendert
 * der Banner nichts — bleibt komplett unsichtbar.
 *
 * Polling 30s über den geteilten Poll (live-status-poll.ts, auch von der
 * Artists-Karte genutzt; pausiert bei verdecktem Tab). Server-API hat selbst
 * 30s-Cache vor Helix, also 1 Helix-Call pro Server pro Minute pro Browser.
 */

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { twitchLiveStatusPoller } from './live-status-poll';

type LiveResponse = {
  configured: boolean;
  channel: string | null;
  live: boolean;
  title?: string;
  viewerCount?: number;
  gameName?: string | null;
};

export function TwitchLiveBanner() {
  const t = useTranslations('widgetsUi');
  const [data, setData] = useState<LiveResponse | null>(null);

  useEffect(
    () =>
      twitchLiveStatusPoller.subscribe((result) => {
        // Fehler still übergehen: der letzte Stand bleibt stehen.
        if (result.ok) setData(result.data as LiveResponse);
      }),
    []
  );

  if (!data?.configured || !data.live || !data.channel) return null;

  return (
    <Link
      // Führt dorthin, wo der Stream wirklich läuft: die Karte auf /artists.
      href="/artists#live"
      aria-label={t('watchLiveStreamAria', { channel: data.channel })}
      className="kbk-live-leiste"
    >
      <div className="kbk-live-leiste-innen">
        <span className="kbk-live-marke">
          <i className="kbk-live-punkt" aria-hidden />
          {t('liveBadge')}
        </span>
        <span className="kbk-live-kanal">
          Twitch <span>/</span> {data.channel}
        </span>
        <span className="kbk-live-leiste-titel">{data.title ?? ''}</span>
        {typeof data.viewerCount === 'number' && (
          <span className="kbk-live-zahl">{t('watching', { count: data.viewerCount })}</span>
        )}
        <span className="kbk-live-knopf">{t('watchNow')}</span>
      </div>
    </Link>
  );
}
