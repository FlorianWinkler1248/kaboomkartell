import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import LogoMark from '@/components/kbk/LogoMark';
import prisma from '@/lib/db';
import { PixelIcon } from '@/components/kbk/icons';
import DanceSprite from '@/components/kbk/DanceSprite';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { showVanity } from '@/lib/vanity';
import { GITHUB_REPO_URL } from '@/lib/site-links';
import { Raster } from '@/components/kbk/Raster';

/**
 * About-Seite: nüchtern, drei Blöcke (Umbau 29.11.2026).
 *
 * 1. Was KaboomKartell ist, zwei Sätze.
 * 2. 4Flow, gekürzte Biografie (lebt nur noch hier, nicht mehr auf /artists).
 * 3. Fakten als Symbol-Liste.
 *
 * Zähler: nur die Zahl öffentlicher Tracks, und nur über der Vanity-Schwelle
 * (src/lib/vanity.ts). Artists und Plays entfallen. Vision und Beitritt
 * stehen ausschließlich auf /plan; hier führt nur ein Symbol-Link dorthin.
 */

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.about');
  return {
    title: t('title'),
    description: t('description'),
    openGraph: {
      title: t('ogTitle'),
      description: t('description'),
      type: 'website',
    },
  };
}

async function getTrackCount(): Promise<number> {
  try {
    return await prisma.track.count({ where: { isPublic: true } });
  } catch {
    return 0;
  }
}

const GREEN = '#3FCF4A';
const RED = '#E63B2E';

const blockStyle: React.CSSProperties = {
  padding: 28,
  marginBottom: 18,
  maxWidth: 760,
  marginLeft: 'auto',
  marginRight: 'auto',
  fontFamily: 'var(--font-mono)',
  fontSize: 14,
  color: 'rgba(255,255,255,0.78)',
  lineHeight: 1.7,
};

const blockHeading: React.CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: 18,
  fontWeight: 900,
  color: '#fff',
  letterSpacing: '0.08em',
  margin: '0 0 12px',
};

export default async function AboutPage() {
  const trackCount = await getTrackCount();
  const t = await getTranslations('about');

  const facts: Array<{ icon: string; label: string; href?: string }> = [
    { icon: 'shield', label: t('factAdFree') },
    { icon: 'check', label: t('factFree') },
    { icon: 'file', label: t('factSource'), href: GITHUB_REPO_URL },
    { icon: 'chat', label: t('factLanguages') },
  ];

  return (
    <Raster as="section" style={{ paddingBlock: 40 }}>
      {/* Kopf */}
      <div style={{ textAlign: 'center', marginBottom: 40 }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
          <LogoMark size={140} intensity={1} />
        </div>
        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(32px, 6vw, 64px)',
            fontWeight: 900,
            letterSpacing: '-0.02em',
            lineHeight: 0.95,
            color: GREEN,
            textShadow: `0 0 30px ${GREEN}`,
            margin: 0,
            textTransform: 'uppercase',
          }}
        >
          {t('title')}
        </h1>
        {showVanity(trackCount, 'tracks') && (
          <p
            title={t('statTracks')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              margin: '18px 0 0',
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              color: 'rgba(255,255,255,0.7)',
              letterSpacing: '0.15em',
            }}
          >
            <PixelIcon name="vinyl" size={20} alt="" />
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 900, color: '#fff' }}>
              {trackCount}
            </span>
            {t('statTracks')}
          </p>
        )}
      </div>

      {/* 1: Was es ist */}
      <div className="kbk-obsidian framed" style={blockStyle}>
        <p style={{ margin: 0 }}>{t('intro')}</p>
      </div>

      {/* 2: 4Flow */}
      <div className="kbk-obsidian framed kbk-frame-red" style={blockStyle}>
        <h2 style={{ ...blockHeading, color: RED }}>4FLOW</h2>
        <p style={{ margin: 0 }}>{t('founderBio')}</p>
      </div>

      {/* 3: Fakten */}
      <ul
        className="kbk-obsidian framed"
        style={{
          ...blockStyle,
          ...obsidianFrameVars(GREEN),
          listStyle: 'none',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
        }}
      >
        {facts.map((f) => {
          const content = (
            <>
              <PixelIcon name={f.icon} size={24} alt="" />
              {/* nowrap: „EN · DE · FR · ES" bricht nicht mit „ES" allein um (Fund 62). */}
              <span style={{ whiteSpace: 'nowrap' }}>{f.label}</span>
            </>
          );
          const itemStyle: React.CSSProperties = {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            color: '#fff',
            textDecoration: 'none',
          };
          return (
            <li key={f.icon}>
              {f.href ? (
                <a href={f.href} target="_blank" rel="noopener noreferrer" style={itemStyle}>
                  {content}
                </a>
              ) : (
                <span style={itemStyle}>{content}</span>
              )}
            </li>
          );
        })}
      </ul>

      {/* Einziger Verweis auf Zukunftspläne */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
        <Link
          href="/plan"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 20px',
            minHeight: 44,
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#fff',
            fontFamily: 'var(--font-display)',
            fontWeight: 900,
            fontSize: 12,
            letterSpacing: '0.1em',
            textDecoration: 'none',
          }}
        >
          <PixelIcon name="map" size={18} alt="" /> {t('plan')}
        </Link>
      </div>

      {/* moth + knight tanzen in der Leerstelle am Seitenende, rein dekorativ,
          ohne Rahmen/Linien (Design-Regel Dance-Sprites). */}
      <div
        style={{ display: 'flex', justifyContent: 'flex-end', gap: 18, marginTop: 12 }}
        aria-hidden="true"
      >
        <DanceSprite name="moth" size={48} bobDelayMs={-300} />
        <DanceSprite name="knight" size={52} bobDelayMs={-900} />
      </div>
    </Raster>
  );
}
