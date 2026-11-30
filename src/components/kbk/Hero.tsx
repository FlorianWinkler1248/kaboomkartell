'use client';

/**
 * KBK Hero — „24/7 PARTY", Ton-Knopf mit laufendem Titel, Wolf rechts.
 *
 * Umbau 29.11.2026: Kein Erklärtext mehr. Die eine Hauptsache ist der Ton-Knopf;
 * der Wolf (LogoMark) bleibt als zweiter Weg mit demselben Einschalt-Verhalten.
 * Das Radio wird nie pausiert, nur stumm geschaltet. PlayerProvider bleibt
 * unverändert, hier wird nur seine bestehende API benutzt (audio.setVolume,
 * enterRadioMode, radioMode, activeChannels, audio.currentTrack).
 *
 * Layout per CSS (kein matchMedia mehr, damit beim Hydrieren nichts springt):
 * breit zwei Spalten (Inhalt | Wolf 340px), schmal (≤768px) eine Spalte mit
 * Überschrift, by, Ton-Knopf samt Titel, darunter der Wolf kleiner.
 */

import { useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useTrackAiTag } from '@/hooks/useTrackAiTag';
import { bildQuelle } from '@/components/ui/SafeImg';
import LogoMark from './LogoMark';
import { PixelIcon } from './icons';
import HeroVisualizer from '@/components/visualizer/HeroVisualizer';

const GREEN = '#3FCF4A';
const RED = '#E63B2E';
const YELLOW = '#F5D02E';

// Feste Maße des Ton-Bereichs: Knopf und Titel-Platz behalten ihre Größe,
// egal ob schon ein Titel geladen ist (kein Springen).
const SOUND_BUTTON_PX = 72;
const COVER_PX = 48;
const WOLF_PX = 340;

// Responsive Regeln nur für den Hero, bewusst hier statt in globals.css.
const HERO_CSS = `
.kbk-hero-grid {
  display: grid;
  grid-template-columns: 1fr ${WOLF_PX}px;
  gap: 40px;
  align-items: center;
  position: relative;
  z-index: 2;
}
.kbk-hero-title {
  font-size: clamp(64px, 10vw, 140px);
}
.kbk-hero-wolf-box {
  width: ${WOLF_PX}px;
  height: ${WOLF_PX}px;
}
.kbk-hero-wolf-inner {
  transform-origin: top left;
}
.kbk-hero-sound:hover { filter: brightness(1.15); }
@media (max-width: 768px) {
  .kbk-hero-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }
  .kbk-hero-title {
    font-size: clamp(52px, 16vw, 96px);
  }
  .kbk-hero-wolf-box {
    width: 180px;
    height: 180px;
  }
  .kbk-hero-wolf-inner {
    transform: scale(${(180 / WOLF_PX).toFixed(4)});
  }
  .kbk-hero-sound {
    width: 64px !important;
    height: 64px !important;
  }
}
`;

/** Gemeinsames Einschalten für Ton-Knopf und Wolf (Verhalten wie bisher am Wolf):
 *  Lautstärke 0 → 0.7, Radio-Modus sicherstellen. */
function useTuneIn() {
  const player = usePlayer();
  const { toast } = useToast();
  const t = useTranslations('hero');
  return () => {
    // Volume hoch wenn muted (Auto-Boot startet muted, damit Browser Autoplay erlaubt)
    if (player.audio.volume === 0) {
      player.audio.setVolume(0.7);
    }
    // Radio-Modus sicherstellen, falls vorher ein Titel manuell gestartet wurde
    if (!player.radioMode) {
      player.enterRadioMode().catch((err) => {
        console.error('Hero: enterRadioMode failed:', err);
        toast({ type: 'error', message: t('radioError') });
      });
    }
  };
}

export default function Hero() {
  const player = usePlayer();
  const t = useTranslations('hero');

  const isLive = player.activeChannels.length > 0;
  const statusColor = isLive ? GREEN : YELLOW;
  const statusLabel = isLive ? t('broadcastingLive') : t('standby');

  // Markentext, in allen Sprachen gleich: erstes Wort weiß, der Rest rot.
  const [headTop, ...headRest] = t('headline').split(' ');

  return (
    <div
      className="kbk-hero"
      style={{
        position: 'relative',
        padding: '60px 24px 40px',
        overflow: 'hidden',
      }}
    >
      <style>{HERO_CSS}</style>

      {/* Platz für einen späteren Visualizer: leer, ohne Kosten. */}
      <div
        data-visualizer-slot=""
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 0,
        }}
      >
        <HeroVisualizer />
      </div>

      {/* Background-Watermark-Logo — auf Mobile via .kbk-hero-watermark hidden */}
      <div
        aria-hidden="true"
        className="kbk-hero-watermark"
        style={{
          position: 'absolute',
          right: -120,
          top: -60,
          opacity: 0.08,
          pointerEvents: 'none',
          transform: 'rotate(-8deg)',
          zIndex: 1,
        }}
      >
        <Image
          src="/images/logo-4flow.png"
          alt=""
          width={600}
          height={600}
          style={{ width: 600, height: 600 }}
        />
      </div>

      <div className="kbk-hero-grid">
        <div style={{ minWidth: 0 }}>
          {/* Sendestatus als reiner Punkt: grün pulsierend live, gelb ruhig sonst */}
          <span
            role="img"
            aria-label={statusLabel}
            title={statusLabel}
            style={{
              display: 'block',
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: statusColor,
              boxShadow: `0 0 8px ${statusColor}`,
              animation: isLive ? 'kk-pulse 1s infinite' : undefined,
              marginBottom: 18,
            }}
          />

          <h1
            className="kbk-hero-title"
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 900,
              letterSpacing: '-0.02em',
              lineHeight: 0.9,
              color: '#fff',
              margin: 0,
              textTransform: 'uppercase',
            }}
          >
            <span style={{ display: 'block' }}>{headTop}</span>
            {/* Leerzeichen im DOM, damit Text „24/7 PARTY" liest */}
            <span> </span>
            <span
              style={{
                display: 'block',
                color: RED,
                textShadow: `0 0 30px ${RED}`,
              }}
            >
              {headRest.join(' ')}
            </span>
          </h1>

          <p
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              color: GREEN,
              letterSpacing: '0.2em',
              margin: '10px 0 0',
            }}
          >
            {t('byline')}
          </p>

          <SoundRow />
        </div>

        <HeroLogoButton />
      </div>
    </div>
  );
}

/** Ton-Knopf + laufender Titel. Stumm → Klick schaltet ein (wie der Wolf);
 *  Ton an → Klick schaltet stumm (Lautstärke 0, Radio läuft weiter). */
function SoundRow() {
  const player = usePlayer();
  const t = useTranslations('hero');
  const tPlayer = useTranslations('player');
  const tuneIn = useTuneIn();
  const aiTag = useTrackAiTag();
  const track = player.audio.currentTrack;

  const soundOn = player.audio.volume > 0 && player.radioMode;
  const label = t('soundAria');

  const handleClick = () => {
    if (soundOn) {
      player.audio.setVolume(0);
    } else {
      tuneIn();
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        marginTop: 28,
        minWidth: 0,
      }}
    >
      <button
        type="button"
        onClick={handleClick}
        aria-label={label}
        title={label}
        aria-pressed={soundOn}
        className="kbk-obsidian polished kbk-hero-sound"
        style={{
          width: SOUND_BUTTON_PX,
          height: SOUND_BUTTON_PX,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          cursor: 'pointer',
          color: '#fff',
          border: `1px solid ${soundOn ? GREEN : 'rgba(255,255,255,0.35)'}`,
          boxShadow: soundOn ? `0 0 18px ${GREEN}66` : 'none',
          transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
        }}
      >
        <PixelIcon
          name={soundOn ? 'volume' : 'mute'}
          size={36}
          alt=""
          style={{ opacity: soundOn ? 1 : 0.85 }}
        />
      </button>

      {/* Laufender Titel — fester Platz in gleicher Größe, auch ohne Titel */}
      <div
        style={{
          flex: '1 1 auto',
          minWidth: 0,
          maxWidth: 380,
          height: SOUND_BUTTON_PX - 8,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: COVER_PX,
            height: COVER_PX,
            flexShrink: 0,
            overflow: 'hidden',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.10)',
          }}
        >
          {track?.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              {...bildQuelle(track.coverUrl, COVER_PX)}
              alt=""
              decoding="async"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : null}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minWidth: 0,
              height: 20,
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 14,
                fontWeight: 900,
                color: '#fff',
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                minWidth: 0,
              }}
              title={track?.title}
            >
              {track?.title ?? ''}
            </span>
            {/* KI-Tag oder Mensch-Tag (track-display.ts: trackTag) */}
            {track && aiTag.tag && (
              <span
                aria-label={aiTag.label ? tPlayer('mini.aiTag', { label: tPlayer('tagAi') }) : undefined}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: `rgba(${aiTag.tag.rgb},0.92)`,
                  color: aiTag.tag.ink,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 9,
                  fontWeight: 700,
                  letterSpacing: '0.18em',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {/* KI-Tag je Sprache (AI/KI/IA), HUMAN bleibt überall gleich. */}
                {aiTag.tag.kind === 'ai' ? tPlayer('tagAi') : aiTag.tag.label}
              </span>
            )}
          </div>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'rgba(255,255,255,0.6)',
              letterSpacing: '0.08em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              height: 16,
              marginTop: 2,
            }}
            title={track?.artist}
          >
            {track?.artist ?? ''}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Wolf als zweiter Einschalt-Weg. Klick: Einschalten wie bisher plus kurzer
 *  Burst-Puls (einmalig, keine Dauer-Animation). */
function HeroLogoButton() {
  const player = usePlayer();
  const t = useTranslations('hero');
  const tuneIn = useTuneIn();
  const [burst, setBurst] = useState(false);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClick = () => {
    tuneIn();
    // Burst-Pulse triggern (700ms)
    setBurst(true);
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => setBurst(false), 700);
  };

  const label =
    player.audio.volume > 0 && player.radioMode ? t('pulseAria') : t('tuneInAria');

  return (
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <button
        type="button"
        onClick={handleClick}
        aria-label={label}
        title={label}
        className={burst ? 'kbk-logo-burst' : undefined}
        style={{
          background: 'transparent',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          display: 'inline-block',
          transform: burst ? 'scale(1.08)' : 'scale(1)',
          transition: 'transform 0.18s ease-out',
        }}
      >
        <div className="kbk-hero-wolf-box">
          <div className="kbk-hero-wolf-inner" style={{ width: WOLF_PX, height: WOLF_PX }}>
            <LogoMark size={WOLF_PX} intensity={burst ? 1.7 : 1} />
          </div>
        </div>
      </button>
    </div>
  );
}
