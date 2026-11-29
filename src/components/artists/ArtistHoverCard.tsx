'use client';

/**
 * ArtistHoverCard — Mitglieds-Karte für /artists.
 *
 * Umbau 29.11.2026: Name, Rollen als Tags, Genres als Tags, Zahl
 * veröffentlichter Tracks, Hörprobe und Profil-Link. Keine Fließtexte.
 *
 * Hörprobe: der Knopf spielt 4 Sekunden des neuesten öffentlichen Tracks
 * (Stream-URL kommt vom Server). Vorher startete sie beim Überfahren; jetzt
 * nur auf Klick, damit nichts ungefragt tönt und Touch ohne Doppeltipp geht.
 * Das Audio-Element entsteht erst beim ersten Klick (kein Vorladen).
 */

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { PixelIcon } from '@/components/kbk/icons';

export interface CardTag {
  label: string;
  color: string;
  /** true: Tag trägt das KI-Symbol. */
  ai?: boolean;
}

interface ArtistHoverCardProps {
  username: string;
  name: string;
  accent: string;
  avatarUrl: string | null;
  tags: CardTag[];
  genres: Array<{ name: string; color: string }>;
  /** Stream-URL des neuesten Tracks für die 4-Sekunden-Hörprobe, oder null. */
  snippetUrl: string | null;
  /** Zahl veröffentlichter Tracks. */
  trackCount: number;
  /** Index in der Liste — für Staggered-Fade-In Animation. */
  index?: number;
}

const SNIPPET_MS = 4200;

export default function ArtistHoverCard({
  username,
  name,
  accent,
  avatarUrl,
  tags,
  genres,
  snippetUrl,
  trackCount,
  index = 0,
}: ArtistHoverCardProps) {
  const t = useTranslations('artists');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stop = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaying(false);
  };

  const toggle = () => {
    if (!snippetUrl) return;
    if (playing) {
      stop();
      return;
    }
    if (!audioRef.current) {
      const a = new Audio(snippetUrl);
      a.volume = 0.5;
      audioRef.current = a;
    }
    audioRef.current.currentTime = 0;
    audioRef.current.play().then(
      () => setPlaying(true),
      () => setPlaying(false)
    );
    timerRef.current = window.setTimeout(stop, SNIPPET_MS);
  };

  const playLabel = playing ? t('stop') : t('play');
  const tagStyle = (color: string): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: 'var(--font-mono)',
    fontSize: 9,
    fontWeight: 700,
    color,
    border: `1px solid ${color}80`,
    padding: '2px 6px',
    letterSpacing: '0.15em',
    whiteSpace: 'nowrap',
    textTransform: 'uppercase',
  });
  const buttonStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 44,
    minHeight: 44,
    padding: '0 12px',
    background: 'transparent',
    border: `1px solid ${accent}80`,
    color: '#fff',
    fontFamily: 'var(--font-display)',
    fontWeight: 900,
    fontSize: 11,
    letterSpacing: '0.1em',
    textDecoration: 'none',
    cursor: 'pointer',
  };

  return (
    <article
      className="kbk-obsidian framed kbk-artist-card"
      style={{
        ...obsidianFrameVars(accent),
        padding: 20,
        position: 'relative',
        animationDelay: `${index * 60}ms`,
      }}
      data-hovering={playing ? 'true' : 'false'}
    >
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div
          style={{
            width: 56,
            height: 56,
            background: `${accent}20`,
            border: `1px solid ${accent}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: accent,
            fontFamily: 'var(--font-display)',
            fontSize: 22,
            fontWeight: 900,
            flexShrink: 0,
            overflow: 'hidden',
          }}
        >
          {avatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={avatarUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            name.charAt(0).toUpperCase()
          )}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 16,
              fontWeight: 900,
              color: '#fff',
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              margin: 0,
            }}
          >
            {name}
          </h2>
          {tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {tags.map((tag) => (
                <span key={tag.label} style={tagStyle(tag.color)}>
                  {tag.ai && <PixelIcon name="bot" size={11} alt="" />}
                  {tag.label}
                </span>
              ))}
            </div>
          )}
          {genres.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
              {genres.map((g) => (
                <span key={g.name} style={{ ...tagStyle(g.color), fontSize: 8, fontWeight: 400 }}>
                  {g.name}
                </span>
              ))}
            </div>
          )}
          {trackCount > 0 && (
            <div
              title={t('tracksLive', { count: trackCount })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: 'rgba(255,255,255,0.7)',
                marginTop: 8,
              }}
            >
              <PixelIcon name="vinyl" size={14} alt="" />
              <span aria-hidden="true">{trackCount}</span>
              <span className="sr-only">{t('tracksLive', { count: trackCount })}</span>
            </div>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
        {snippetUrl && (
          <button
            type="button"
            onClick={toggle}
            aria-label={playLabel}
            title={playLabel}
            aria-pressed={playing}
            style={buttonStyle}
          >
            <PixelIcon name={playing ? 'pause' : 'play'} size={18} alt="" />
          </button>
        )}
        <Link
          href={`/profile/${username}`}
          aria-label={`${t('profile')}: ${name}`}
          title={t('profile')}
          style={buttonStyle}
        >
          <PixelIcon name="user" size={18} alt="" /> {t('profile')}
        </Link>
      </div>
    </article>
  );
}
