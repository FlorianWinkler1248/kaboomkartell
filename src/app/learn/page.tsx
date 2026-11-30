import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import { Raster } from '@/components/kbk/Raster';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { LAB_MODULE, type LabAkzent } from '@/data/lab-module';

/**
 * /learn — Übersicht der Lab-Module, eine Karte je Modul (src/data/lab-module.ts).
 *
 * Jede Karte zeigt ein großes Bild, den Namen und höchstens eine kurze Zeile;
 * der längere Text erscheint nur beim Hover (und beim Tastatur-Fokus). Externe
 * Module wie das DJ-Pult öffnen im selben Tab.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.learn');
  return {
    title: t('title'),
    description: t('description'),
  };
}

const AKZENT_HEX: Record<LabAkzent, string> = {
  green: '#3FCF4A',
  yellow: '#F5D02E',
  red: '#E63B2E',
};

export default async function LearnPage() {
  const t = await getTranslations('learn');

  return (
    // Seitenraster wie alle Seiten; Kopf nur mit dem Wort aus Fuß und Seitentitel
    // („Lernen"), ohne Kürzel „/L/ Lab" (Sichtung 30.11.2026, Fund 63).
    <Raster as="section" style={{ paddingBlock: 40 }}>
      <SectionTitle level={1} title={t('title')} />

      <div className="kbk-lab-raster">
        {LAB_MODULE.map((m, i) => {
          const farbe = AKZENT_HEX[m.akzent];
          const inhalt = (
            <>
              <span className="kbk-lab-bild">
                {/* Die ersten Karten sind das größte Element beim Laden (LCP): nicht verzögert, früh holen */}
                {/* eslint-disable-next-line @next/next/no-img-element -- statische 16:9-Vorschau aus public/ */}
                <img src={m.bild} alt="" loading={i < 2 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : 'auto'} width={960} height={540} />
                <span className="kbk-lab-mehr">{t(`modules.${m.slug}.more`)}</span>
              </span>
              <span className="kbk-lab-name" style={{ color: farbe }}>
                {t(`modules.${m.slug}.name`)}
              </span>
              <span className="kbk-lab-zeile">{t(`modules.${m.slug}.line`)}</span>
            </>
          );
          const klasse = 'kbk-obsidian framed kbk-lab-karte';
          const stil = obsidianFrameVars(farbe);
          return m.extern ? (
            <a key={m.slug} href={m.href} className={klasse} style={stil}>
              {inhalt}
            </a>
          ) : (
            <Link key={m.slug} href={m.href} className={klasse} style={stil}>
              {inhalt}
            </Link>
          );
        })}
      </div>
    </Raster>
  );
}
