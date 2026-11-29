'use client';

/**
 * <ArtistsLiveStreamCard /> (v2.30, ADR-005 Sektion E)
 *
 * /artists-Page-Modul für den Twitch-Live-Slot. Gerendert wird nur, solange
 * jemand live ist: LIVE-Marke, Kanal, Zuschauer, Laufzeit, Titel und Embed.
 * Ohne konfigurierten Kanal, offline, beim Laden oder bei einem Fehler
 * erscheint nichts, auch nicht die Abschnitts-Überschrift (`header`), die die
 * Seite hereingibt (Umbau 29.11.2026; vorher „coming soon" und Abfrage-Hinweis).
 *
 * Polling läuft alle 30s gegen /api/twitch/live-status, geteilt mit dem
 * Live-Banner (live-status-poll.ts, pausiert bei verdecktem Tab). Server-side hängt
 * dort ein 30s-Cache vor Helix, also kostet das Polling pro Browser
 * effektiv 1 Helix-Request/Minute pro Server.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { PixelIcon } from '@/components/kbk/icons';
import { TwitchEmbed } from './TwitchEmbed';
import { twitchLiveStatusPoller, type LiveStatusResult } from './live-status-poll';

const RED = '#E63B2E';

type Status =
  | { state: 'hidden' }
  | {
      state: 'live';
      channel: string;
      title: string;
      viewerCount: number;
      startedAt: string;
    };

type ApiResponse = {
  configured: boolean;
  channel: string | null;
  live: boolean;
  title?: string;
  viewerCount?: number;
  startedAt?: string;
};

export function ArtistsLiveStreamCard({ header }: { header?: ReactNode }) {
  const t = useTranslations('widgetsUi');
  const [status, setStatus] = useState<Status>({ state: 'hidden' });

  useEffect(() => {
    const apply = (result: LiveStatusResult) => {
      if (!result.ok) {
        if (result.error !== undefined) {
          console.warn('[ArtistsLiveStreamCard] poll failed:', result.error);
        }
        setStatus({ state: 'hidden' });
        return;
      }
      const data = (result.data ?? {}) as ApiResponse;
      if (
        data.configured &&
        data.channel &&
        data.live &&
        data.title &&
        typeof data.viewerCount === 'number' &&
        data.startedAt
      ) {
        setStatus({
          state: 'live',
          channel: data.channel,
          title: data.title,
          viewerCount: data.viewerCount,
          startedAt: data.startedAt,
        });
      } else {
        setStatus({ state: 'hidden' });
      }
    };
    return twitchLiveStatusPoller.subscribe(apply);
  }, []);

  if (status.state !== 'live') return null;

  // Der Anker #live ist das Ziel des Live-Banners; es zeigt nur bei laufendem
  // Stream, also reicht der Anker genau dann.
  return (
    <section id="live" style={{ scrollMarginTop: 96 }}>
      {header}
      <div
        // Rahmen steht still, solange der Stream läuft (kbk-frame-still).
        className="kbk-obsidian framed kbk-frame-red kbk-frame-still"
        style={{ ...obsidianFrameVars(RED), padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="kbk-live-marke">
            <i className="kbk-live-punkt" aria-hidden />
            {t('liveBadge')}
          </span>
          <span className="kbk-live-kanal">
            Twitch <span>/</span> {status.channel}
          </span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 16 }}>
            <span
              className="kbk-live-zahl"
              title={t('watching', { count: status.viewerCount })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <PixelIcon name="eye" size={16} alt="" />
              {status.viewerCount}
            </span>
            <LiveSince startedAt={status.startedAt} />
          </div>
        </div>
        <h3
          className="font-heading"
          style={{
            fontSize: 'clamp(18px, 2.6vw, 24px)',
            fontWeight: 900,
            margin: 0,
            color: '#fff',
            letterSpacing: '0.02em',
            lineHeight: 1.25,
          }}
        >
          {status.title}
        </h3>
        <div className="kbk-live-bild">
          <TwitchEmbed channel={status.channel} muted autoplay />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span className="kbk-live-zahl" title={t('liveSoundHint')} style={{ display: 'inline-flex' }}>
            <PixelIcon name="mute" size={16} alt={t('liveSoundHint')} />
          </span>
          <a
            className="kbk-live-knopf"
            href={`https://www.twitch.tv/${status.channel}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('watchLiveStreamAria', { channel: status.channel })}
            title={t('watchLiveStreamAria', { channel: status.channel })}
          >
            {t('openOnTwitch')}
          </a>
        </div>
      </div>
    </section>
  );
}

/** Laufzeit seit Streamstart, einmal je Minute neu gerechnet. */
function LiveSince({ startedAt }: { startedAt: string }) {
  const t = useTranslations('widgetsUi');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const start = Date.parse(startedAt);
  if (Number.isNaN(start)) return null;
  const minutes = Math.max(0, Math.floor((now - start) / 60_000));
  const duration = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  return <span className="kbk-live-zahl">{t('liveSince', { duration })}</span>;
}
