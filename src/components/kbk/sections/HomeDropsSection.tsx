/**
 * HomeDropsSection — letzte und nächste Drops unter EINER Überschrift.
 *
 * Server Component. Fasst RecentReleasesSection (zuletzt erschienen) und
 * DropsSection (als Nächstes im Sendeplan) zusammen; beide tragen nur noch
 * ein Symbol als Unterscheidung (Umbau 29.11.2026).
 */

import { getTranslations } from 'next-intl/server';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import RecentReleasesSection from './RecentReleasesSection';
import DropsSection from './DropsSection';

export default async function HomeDropsSection() {
  const t = await getTranslations('home.drops');

  return (
    <section className="kbk-page-section" style={{ padding: '20px 24px' }}>
      <SectionTitle title={t('sectionTitle')} accent="yellow" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginTop: 20 }}>
        <RecentReleasesSection />
        <DropsSection />
      </div>
    </section>
  );
}
