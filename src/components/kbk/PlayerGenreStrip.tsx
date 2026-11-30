'use client';

/**
 * PlayerGenreStrip: Genre-Wechsel der Player-Leiste (30.11.2026).
 *
 * Wunsch des Inhabers: „im MP3-Player auch den Switch zwischen den verfügbaren
 * Genres". Die Reiter kommen aus den Daten (/api/player/genres: jedes Genre mit
 * mindestens einem öffentlichen, abspielbaren Track) plus „Alle". Ein Druck lädt
 * ALLE Tracks dieses Genres als Warteschlange und spielt ab dem ersten.
 *
 * Optik: dieselben Obsidian-Rahmen und Genre-Farben wie die Sender-Reiter der
 * Radio-Leiste (Phonk rot, Tekno gelb, Raggatek und Brazilian Phonk grün,
 * andere neutral), aber kleiner, ohne Puls und mit „Alle" im Player-Lila: es
 * sind Auswahlen für die eigene Warteschlange, keine Sender.
 *
 * Passen die Reiter nicht in die Breite (Handy), lässt sich die Reihe
 * waagerecht wischen; die Seite selbst scrollt nie quer.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { genreAccent } from '@/lib/constants';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import {
  fetchPlayerGenres,
  fetchPlayerQueue,
  genreQueueQuery,
  genreSource,
  peekPlayerQueue,
  type PlayerGenreOption,
} from '@/lib/player-queue-client';
import type { PlayerTrack } from '@/types';

/** Farbe für Genres ohne Haus-Farbe. */
const NEUTRAL = '#B8BCC4';

interface PlayerGenreStripProps {
  /** Player-Akzent (Lila) für „Alle". */
  accent: string;
  /** Rechts in der Reihe, z.B. der Knopf „Liste". */
  trailing?: React.ReactNode;
}

export default function PlayerGenreStrip({ accent, trailing }: PlayerGenreStripProps) {
  const t = useTranslations('player');
  const { playTracks, queueSource } = usePlayer();
  const { toast } = useToast();
  const [genres, setGenres] = useState<PlayerGenreOption[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetchPlayerGenres()
      .then((data) => {
        if (!alive) return;
        setGenres(data.genres);
        setTotal(data.total);
      })
      .catch(() => {
        // Ohne Genre-Liste bleibt „Alle"; der Player läuft weiter.
      });
    return () => {
      alive = false;
    };
  }, []);

  // Der gewählte Reiter soll sichtbar sein, auch wenn die Reihe gewischt ist.
  // scrollLeft statt scrollIntoView: das könnte die Seite mitbewegen.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const active = scroller?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!scroller || !active) return;
    const left = active.offsetLeft - scroller.offsetLeft;
    const right = left + active.offsetWidth;
    if (left < scroller.scrollLeft) scroller.scrollLeft = left - 8;
    else if (right > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = right - scroller.clientWidth + 8;
    }
  }, [queueSource, genres]);

  const select = useCallback(
    async (genre: string | null) => {
      const query = genreQueueQuery(genre);
      const source = genreSource(genre);
      const start = (tracks: PlayerTrack[]) => {
        if (tracks.length > 0) playTracks(tracks, 0, { source });
      };
      // Schon geladen: sofort, noch in der Klick-Geste (Autoplay-Regeln).
      const cachedQueue = peekPlayerQueue(query);
      if (cachedQueue) {
        start(cachedQueue.tracks);
        return;
      }
      setPending(source);
      try {
        start((await fetchPlayerQueue(query)).tracks);
      } catch {
        toast({ type: 'error', message: t('genres.error') });
      } finally {
        setPending(null);
      }
    },
    [playTracks, t, toast]
  );

  const options: { key: string | null; label: string; color: string; count: number | null }[] = [
    { key: null, label: t('genres.all'), color: accent, count: total },
    ...genres.map((g) => ({
      key: g.genre,
      label: g.genre,
      color: genreAccent(g.genre) ?? NEUTRAL,
      count: g.count,
    })),
  ];

  return (
    <div
      className="kbk-playerbar-genre-row"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        height: 52,
        padding: '4px 14px 0',
        maxWidth: 1400,
        margin: '0 auto',
        position: 'relative',
        zIndex: 10,
      }}
    >
      <div
        ref={scrollerRef}
        role="group"
        aria-label={t('genres.label')}
        className="kbk-genre-scroller"
        style={{
          flex: '1 1 auto',
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          overflowX: 'auto',
          overflowY: 'hidden',
          // Luft für den Rahmen-Schein, sonst schneidet der Rand ihn ab.
          padding: '2px 2px',
          height: '100%',
        }}
      >
        {options.map((o) => {
          const source = genreSource(o.key);
          const active = queueSource === source;
          const busy = pending === source;
          const name = o.label.toUpperCase();
          const aria = o.count != null ? t('genres.play', { genre: o.label, count: o.count }) : o.label;
          return (
            <button
              key={source}
              type="button"
              onClick={() => void select(o.key)}
              aria-pressed={active}
              aria-busy={busy || undefined}
              aria-label={aria}
              title={aria}
              className="kbk-obsidian framed kbk-genre-chip"
              style={{
                ...obsidianFrameVars(o.color),
                flexShrink: 0,
                // 44 px: Tippziel der ganzen App, auch hier.
                minHeight: 44,
                padding: '0 10px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: active ? o.color : undefined,
                // Wie der aktive Sender-Reiter: weiße Schrift mit dunklem Anker.
                color: active ? '#fff' : o.color,
                textShadow: active ? '0 1px 2px rgba(0,0,0,0.6)' : undefined,
                fontFamily: 'var(--font-display)',
                fontSize: 10,
                fontWeight: 900,
                letterSpacing: '0.12em',
                whiteSpace: 'nowrap',
                cursor: busy ? 'progress' : 'pointer',
                opacity: busy ? 0.6 : 1,
                transition: 'background 0.15s, color 0.15s, opacity 0.15s',
              }}
            >
              {name}
            </button>
          );
        })}
      </div>
      {trailing}
    </div>
  );
}
