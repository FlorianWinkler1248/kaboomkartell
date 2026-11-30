/**
 * 404: Seite nicht gefunden.
 *
 * Sichtung 30.11.2026 (Fund 70): Knöpfe eckig in der Display-Schrift wie auf
 * den übrigen Seiten (statt runder Grotesk-Knöpfe), Symbole aus dem
 * Pixel-Satz, eigener Seitentitel statt „KABOOMKARTELL: 24/7 PARTY".
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { PixelIcon } from '@/components/kbk/icons';
import { Raster } from '@/components/kbk/Raster';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('error');
  return { title: `404 ${t('notFound.heading')}`, robots: { index: false } };
}

const KNOPF: React.CSSProperties = {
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
  textTransform: 'uppercase',
  textDecoration: 'none',
};

export default async function NotFound() {
  const t = await getTranslations('error');

  return (
    <Raster
      as="section"
      style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingBlock: 40 }}
    >
      <div style={{ textAlign: 'center', maxWidth: 480 }}>
        <h1 className="font-heading font-bold text-8xl sm:text-9xl mb-2">
          <span className="text-rasta-gradient">404</span>
        </h1>
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 22,
            fontWeight: 900,
            textTransform: 'uppercase',
            color: '#fff',
            margin: '0 0 8px',
          }}
        >
          {t('notFound.heading')}
        </h2>
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'rgba(255,255,255,0.6)', margin: '0 0 28px' }}>
          {t('notFound.body')}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
          <Link href="/" style={{ ...KNOPF, borderColor: 'var(--rasta-green)' }}>
            <PixelIcon name="home" size={18} alt="" />
            {t('goHome')}
          </Link>
          <Link href="/library" style={KNOPF}>
            <PixelIcon name="vinyl" size={18} alt="" />
            {t('notFound.browseLibrary')}
          </Link>
        </div>
      </div>
    </Raster>
  );
}
