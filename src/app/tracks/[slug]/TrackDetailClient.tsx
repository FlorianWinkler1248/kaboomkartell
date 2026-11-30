'use client';

/**
 * TrackDetailClient — Client-Component für die Track-Detail-Seite (Cockpit-Style v2.27).
 *
 * Zeigt Track-Artwork, Info, Play-Symbol (mit PlayerProvider-Integration),
 * SoundCloud-Embed für SC-Tracks, Beschreibung und verwandte Tracks.
 *
 * Visual-Drift-Migration: kompletter Switch von Tailwind-Utility-Klassen auf
 * Inline-Styles + `kbk-obsidian framed`-Cards + Hex-Farben (rasta-green #3FCF4A,
 * rasta-red #E63B2E, rasta-yellow #F5D02E). Funktionalität (Player-Hooks,
 * useToast, share, Voting-Stats, JSON-LD via Server-Component) bleibt 100%
 * unverändert.
 */

import { useCallback } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { showVanity } from '@/lib/vanity';
import {
  Music2,
  Clock,
  Disc3,
  Activity,
} from 'lucide-react';
import { PixelIcon } from '@/components/kbk/icons';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { useToast } from '@/components/providers/ToastProvider';
import SoundCloudEmbed from '@/components/player/SoundCloudEmbed';
import AiBadge from '@/components/tracks/AiBadge';
import VotingStats from '@/components/tracks/VotingStats';
import { formatTime } from '@/lib/utils';
import { SafeImg } from '@/components/ui/SafeImg';
import { genreAccent } from '@/lib/constants';
import { trackTag } from '@/lib/track-display';
import AuraLikeButton from '@/components/kbk/AuraLikeButton';

interface TrackData {
  id: string;
  title: string;
  slug: string;
  trackType: string;
  duration: number;
  genre: string | null;
  bpm: number | null;
  description: string | null;
  playCount: number;
  coverUrl: string | null;
  soundcloudUrl: string | null;
  soundcloudEmbedUrl: string | null;
  soundcloudArtwork: string | null;
  artistName: string;
  artistUsername: string | null;
  streamUrl: string | null;
  // AI-Disclosure
  aiDisclosure: string | null;
  aiSource: string | null;
  // Voting-Stats
  auraCount: number;
  susCount: number;
  totalVotes: number;
  susPercentage: number;
}

interface RelatedTrack {
  id: string;
  title: string;
  slug: string;
  trackType: string;
  genre: string | null;
  duration: number;
  coverUrl: string | null;
  artistName: string;
  aiDisclosure: string | null;
}

interface TrackDetailClientProps {
  track: TrackData;
  relatedTracks: RelatedTrack[];
}

export default function TrackDetailClient({ track, relatedTracks }: TrackDetailClientProps) {
  const t = useTranslations('track');
  const tPlayer = useTranslations('player');
  // Genre-Farbe aus derselben Quelle wie Bibliothek und Pack-Karten (Fund 38).
  const genreColor = genreAccent(track.genre) ?? '#3FCF4A';
  const { audio, playlist, playTrackAtIndex, playTracks } = usePlayer();
  const { toast } = useToast();

  const artwork = track.coverUrl || track.soundcloudArtwork;
  const isSoundcloud = track.trackType === 'SOUNDCLOUD';

  // Track in den Player laden und abspielen
  const handlePlay = useCallback(() => {
    // PlayerTrack-Format erstellen — aiDisclosure mit durchreichen damit
    // die AI-Pill im MiniPlayer rendert (v2.14b-Fix).
    const playerTrack = {
      id: track.id,
      title: track.title,
      artist: track.artistName,
      duration: track.duration || 0,
      url: isSoundcloud ? (track.soundcloudUrl || '') : (track.streamUrl || ''),
      coverUrl: artwork || undefined,
      isLocal: false,
      isSoundcloud,
      soundcloudEmbedUrl: track.soundcloudEmbedUrl || undefined,
      aiDisclosure: track.aiDisclosure as 'human' | 'ai_assisted' | 'ai_generated' | null,
    };

    // Prüfen ob Track bereits in der Playlist ist
    const existingIndex = playlist.tracks.findIndex((t) => t.id === track.id);

    if (existingIndex >= 0) {
      // Track ist schon in der Playlist — einfach abspielen oder pausieren
      if (existingIndex === playlist.currentIndex && audio.isPlaying) {
        audio.pause();
        return;
      }
      playTrackAtIndex(existingIndex);
    } else {
      // Track an den Anfang der Playlist setzen und abspielen. playTracks
      // statt setTracks + verzögertem playTrackAtIndex(0): der alte Zwei-Schritt
      // rief nach 50 ms noch die ALTE Funktion mit der ALTEN Liste und startete
      // deren ersten Titel von vorn, also das zuvor gewählte Lied (Fund 06.10.2026).
      playTracks([playerTrack, ...playlist.tracks], 0);
    }
  }, [track, isSoundcloud, artwork, playlist, audio, playTrackAtIndex, playTracks]);

  // Aktuellen Play-State tracken
  const isCurrentTrack = playlist.tracks[playlist.currentIndex]?.id === track.id;
  const showPause = isCurrentTrack && audio.isPlaying;

  // Share-Handler
  const handleShare = useCallback(() => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      toast({ type: 'success', message: t('linkCopied') });
    }).catch(() => {});
  }, [toast, t]);

  return (
    <section className="kbk-seitenraster" style={{ minHeight: '70vh' }}>
      <div style={{ width: '100%' }}>
        {/* Zurück zur Bibliothek: Pfeil-Symbol, das Wort steht in aria-label und title */}
        <Link
          href="/library"
          aria-label={t('backToLibrary')}
          title={t('backToLibrary')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 44,
            height: 44,
            marginBottom: 10,
          }}
        >
          <PixelIcon name="arrowLeft" size={16} alt="" />
        </Link>

        {/* Kopf: H1 + Artist */}
        <div style={{ marginBottom: 28 }}>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(28px, 4vw, 40px)',
              fontWeight: 900,
              color: '#fff',
              letterSpacing: '-0.01em',
              lineHeight: 0.95,
              margin: '0 0 8px',
              textTransform: 'uppercase',
            }}
          >
            {track.title}
          </h1>
          {track.artistUsername ? (
            <Link
              href={`/profile/${track.artistUsername}`}
              style={{
                display: 'inline-block',
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: '#3FCF4A',
                letterSpacing: '0.05em',
                textDecoration: 'none',
              }}
            >
              {t('byArtist', { artist: track.artistName })}
            </Link>
          ) : (
            <p
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'rgba(255,255,255,0.6)',
                letterSpacing: '0.05em',
                margin: 0,
              }}
            >
              {t('byArtist', { artist: track.artistName })}
            </p>
          )}
        </div>

        {/* Links Kasten, Beschreibung und SoundCloud; rechts ÄHNLICH. Der Kasten
            ist so breit wie sein Inhalt, damit keine leere Hälfte bleibt (Fund 38). */}
        <div className="kbk-track-raster">
        <div style={{ minWidth: 0 }}>
        {/* Hero: Artwork + Info als Vulkanglas-Card */}
        <div
          className="kbk-obsidian framed"
          style={{
            padding: 28,
            marginBottom: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
          }}
        >
          {/* Bild und Angaben nebeneinander (globals.css .kbk-track-hero) */}
          <div className="kbk-track-hero">
            {/* Artwork */}
            <div style={{ width: '100%', maxWidth: 320 }}>
              <div
                style={{
                  aspectRatio: '1 / 1',
                  position: 'relative',
                  background: 'rgba(0,0,0,0.5)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  overflow: 'hidden',
                }}
              >
                {isSoundcloud && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 12,
                      right: 12,
                      padding: '4px 10px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: '0.15em',
                      background: 'rgba(245,124,0,0.9)',
                      color: '#fff',
                      zIndex: 10,
                    }}
                  >
                    SOUNDCLOUD
                  </span>
                )}
                <SafeImg
                  px={320}
                  eager
                  src={artwork}
                  alt={track.title}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                  fallback={
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Music2 size={80} color="rgba(255,255,255,0.2)" />
                    </div>
                  }
                />
              </div>
            </div>

            {/* Track-Info */}
            <div
              style={{
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 16,
              }}
            >
              {/* AI-Badge */}
              {track.aiDisclosure && (
                <div>
                  <AiBadge
                    aiDisclosure={track.aiDisclosure}
                    aiSource={track.aiSource}
                    susPercentage={track.susPercentage}
                    size="md"
                  />
                </div>
              )}

              {/* Voting-Stats — immer anzeigen als Einladung zum Voten.
                  Daneben die Aura+-Like-Geste (ADR-041): speist My Playlist. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <VotingStats
                  auraCount={track.auraCount}
                  susCount={track.susCount}
                  totalVotes={track.totalVotes}
                  susPercentage={track.susPercentage}
                  size="md"
                />
                <AuraLikeButton
                  size="md"
                  track={{
                    id: track.id,
                    title: track.title,
                    slug: track.slug,
                    trackType: track.trackType,
                    duration: track.duration,
                    coverUrl: artwork,
                    genre: track.genre,
                    artistLabel: track.artistName,
                    soundcloudUrl: track.soundcloudUrl,
                    soundcloudEmbedUrl: track.soundcloudEmbedUrl,
                  }}
                />
              </div>

              {/* Metadata-Pillen */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {track.genre && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      background: `${genreColor}1A`,
                      border: `1px solid ${genreColor}4D`,
                      color: genreColor,
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                    }}
                  >
                    <Disc3 size={12} />
                    {track.genre}
                  </span>
                )}
                {track.bpm && track.bpm > 0 && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      background: 'rgba(230,59,46,0.1)',
                      border: '1px solid rgba(230,59,46,0.3)',
                      color: '#E63B2E',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      letterSpacing: '0.1em',
                    }}
                  >
                    <Activity size={12} />
                    {track.bpm} BPM
                  </span>
                )}
                {track.duration > 0 && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.15)',
                      color: 'rgba(255,255,255,0.85)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      letterSpacing: '0.1em',
                    }}
                  >
                    <Clock size={12} />
                    {formatTime(track.duration)}
                  </span>
                )}
                {/* Vanity-Gate: Play-Count erst ab echtem Wert (sonst „0 plays"). */}
                {showVanity(track.playCount, 'playCount') && (
                  <span
                    title={t('playCount', { count: track.playCount })}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 12px',
                      background: 'rgba(63,207,74,0.1)',
                      border: '1px solid rgba(63,207,74,0.3)',
                      color: '#3FCF4A',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                    }}
                  >
                    <PixelIcon name="headphones" size={16} alt="" />
                    {track.playCount}
                  </span>
                )}
              </div>

              {/* Action Buttons — Cockpit-Style mit clipPath-Akzent */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button
                  onClick={handlePlay}
                  aria-label={showPause ? t('pause') : t('playTrack')}
                  title={showPause ? t('pause') : t('playTrack')}
                  style={{
                    background: isSoundcloud ? '#F57C00' : '#3FCF4A',
                    color: '#0A0B0C',
                    border: 'none',
                    padding: '12px 28px',
                    minHeight: 48,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    boxShadow: isSoundcloud
                      ? '0 0 20px rgba(245,124,0,0.5), inset 0 0 0 2px #0A0B0C'
                      : '0 0 20px rgba(63,207,74,0.5), inset 0 0 0 2px #0A0B0C',
                    clipPath: 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)',
                  }}
                >
                  <PixelIcon name={showPause ? 'pause' : 'play'} size={24} alt="" />
                </button>

                <button
                  onClick={handleShare}
                  aria-label={t('shareTitle')}
                  title={t('shareTitle')}
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(63,207,74,0.4)',
                    width: 48,
                    height: 48,
                    padding: 0,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <PixelIcon name="link" size={20} alt="" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SoundCloud Embed (nur für SC-Tracks) */}
        {isSoundcloud && track.soundcloudEmbedUrl && (
          <div
            className="kbk-obsidian framed"
            style={{ padding: 16, marginBottom: 24 }}
          >
            <SoundCloudEmbed
              embedUrl={track.soundcloudEmbedUrl}
              trackTitle={track.title}
              soundcloudUrl={track.soundcloudUrl || undefined}
            />
          </div>
        )}

        {/* Beschreibung */}
        {track.description && (
          <div style={{ marginBottom: 24 }}>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 22,
                fontWeight: 900,
                color: '#fff',
                letterSpacing: '-0.01em',
                textTransform: 'uppercase',
                margin: '0 0 14px',
              }}
            >
              {t('aboutHeading')}
            </h2>
            <div
              className="kbk-obsidian framed"
              style={{ padding: 24 }}
            >
              <p
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  lineHeight: 1.65,
                  color: 'rgba(255,255,255,0.85)',
                  whiteSpace: 'pre-line',
                }}
              >
                {track.description}
              </p>
            </div>
          </div>
        )}

        </div>

        {/* Verwandte Tracks: Zeilen wie in der Bibliothek (Künstler über
            formatArtistDisplay, Herkunfts-Tag, Genre-Farbe; Fund 39) */}
        {relatedTracks.length > 0 && (
          <aside style={{ minWidth: 0 }}>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 22,
                fontWeight: 900,
                color: '#fff',
                letterSpacing: '-0.01em',
                textTransform: 'uppercase',
                margin: '0 0 16px',
              }}
            >
              {t('relatedHeading')}
            </h2>
            <div className="kbk-obsidian framed" style={{ padding: 6 }}>
              {relatedTracks.map((related) => {
                const tag = trackTag(related.aiDisclosure);
                const c = genreAccent(related.genre) ?? '#3FCF4A';
                return (
                  <Link
                    key={related.id}
                    href={`/tracks/${related.slug}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '10px 10px',
                      minHeight: 44,
                      textDecoration: 'none',
                      color: '#fff',
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                    }}
                  >
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        flexShrink: 0,
                        background: 'rgba(0,0,0,0.5)',
                        border: `1px solid ${c}40`,
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <SafeImg
                        px={48}
                        src={related.coverUrl}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        fallback={<Music2 size={20} color="rgba(255,255,255,0.2)" />}
                      />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 14,
                          fontWeight: 900,
                          letterSpacing: '0.02em',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {related.title}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          minWidth: 0,
                          marginTop: 2,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10,
                          letterSpacing: '0.08em',
                        }}
                      >
                        <span style={{ color: '#3FCF4A', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {related.artistName}
                        </span>
                        {tag && (
                          <span
                            style={{
                              flexShrink: 0,
                              background: tag.color,
                              color: '#0A0B0C',
                              padding: '1px 5px',
                              fontWeight: 900,
                              fontSize: 9,
                              letterSpacing: '0.15em',
                            }}
                          >
                            {tag.kind === 'ai' ? tPlayer('tagAi') : tag.label}
                          </span>
                        )}
                      </div>
                    </div>
                    {related.genre && (
                      <span
                        style={{
                          flexShrink: 0,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10,
                          letterSpacing: '0.15em',
                          textTransform: 'uppercase',
                          color: c,
                        }}
                      >
                        {related.genre}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </aside>
        )}
        </div>

      </div>
    </section>
  );
}
