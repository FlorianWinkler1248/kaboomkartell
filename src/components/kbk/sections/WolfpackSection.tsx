/**
 * WolfpackSection: das Pack auf der Startseite, samt Tanz-Crowd.
 *
 * Server Component. Karten und Daten teilt sie mit /artists
 * (components/kbk/PackCard.tsx, lib/home-data.ts: getPackMembers), damit
 * Farben, Rollen und Genres an beiden Orten gleich sind (Sichtung 30.11.2026).
 * Die Tanz-Crowd steht im selben Abschnitt direkt unter den Karten: das
 * Publikum des Packs, die einzige Crowd der Seite.
 */

import { getTranslations } from 'next-intl/server';
import { getPackMembers } from '@/lib/home-data';
import type { PackMember } from '@/lib/pack';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import { PackGrid, packLabels } from '@/components/kbk/PackCard';
import { Raster } from '@/components/kbk/Raster';
import DanceCrowd from '@/components/kbk/DanceCrowd';

export default async function WolfpackSection() {
  const t = await getTranslations('home.wolfpack');
  const tPlayer = await getTranslations('player');

  let members: PackMember[] = [];
  try {
    // Für alle Besucher gleich, daher kurz zwischengespeichert (lib/home-data.ts).
    members = await getPackMembers();
  } catch (err) {
    console.error('WolfpackSection query failed:', err);
  }

  return (
    <Raster as="section" className="kbk-home-section" aria-labelledby="kbk-pack-titel">
      <SectionTitle title={t('sectionTitle')} id="kbk-pack-titel" />
      {members.length === 0 ? (
        <p className="kbk-leer">{t('packEmpty')}</p>
      ) : (
        <PackGrid members={members} labels={packLabels(t as never, tPlayer('tagAi'))} />
      )}
      {/* Reihen hintereinander, hinten klein und dunkel, vorn die vier
          Originale, keine Figur doppelt. Sprites nur als neutrale Gruppe in
          einer echten Leerstelle (Design-Regel 12.07.). */}
      <div style={{ maxWidth: 760, margin: '16px auto 0' }}>
        <DanceCrowd
          rows={[
            ['wisp', 'monk', 'shard', 'spider', 'yeti', 'octo'],
            ['tvhead', 'boombox', 'crab', 'jelly', 'slime'],
            ['shroom', 'imp', 'robo-bass', 'antling', 'cat'],
            ['robo-chrome', 'ai-girl-nova', 'robo-servo', 'ai-girl-pixel'],
          ]}
          frontSize={72}
        />
      </div>
    </Raster>
  );
}
