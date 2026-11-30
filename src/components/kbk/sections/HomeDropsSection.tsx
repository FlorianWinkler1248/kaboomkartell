/**
 * HomeDropsSection: Abschnitt DROPS, die zuletzt erschienenen Titel.
 *
 * Server Component. Seit der Sichtung 30.11.2026 (Fund 25) stehen die
 * kommenden Sendungen als eigener Abschnitt SENDEPLAN darunter
 * (DropsSection), beide mit demselben Kopf (SectionTitle) statt eines
 * einzelnen Symbols als Zwischenkopf.
 *
 * `kbk-unter-falz`: am Handy erst gerendert, wenn der Abschnitt in die Nähe
 * des Sichtfelds kommt (globals.css, Handy-Gewicht).
 */

import { getTranslations } from 'next-intl/server';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import { Raster } from '@/components/kbk/Raster';
import RecentReleasesSection from './RecentReleasesSection';

export default async function HomeDropsSection() {
  const t = await getTranslations('home.drops');

  return (
    <Raster as="section" className="kbk-home-section kbk-unter-falz" aria-labelledby="kbk-drops-titel">
      <SectionTitle title={t('sectionTitle')} id="kbk-drops-titel" />
      <RecentReleasesSection />
    </Raster>
  );
}
