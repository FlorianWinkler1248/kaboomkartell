import Hero from '@/components/kbk/Hero';
import WolfpackSection from '@/components/kbk/sections/WolfpackSection';
import CrowdControlSection from '@/components/kbk/sections/CrowdControlSection';
import HomeDropsSection from '@/components/kbk/sections/HomeDropsSection';
import DropsSection from '@/components/kbk/sections/DropsSection';
import DoorsSection from '@/components/kbk/sections/DoorsSection';
import { isCrowdControlEnabled } from '@/lib/radio-state';

/**
 * Homepage: KABOOMKARTELL.
 *
 * Plätze (Umbau 29.11.2026, Sichtung 30.11.2026):
 *  1. Hero (24/7 PARTY, Ton-Knopf, laufender Titel, Wolf)
 *  2. VOTE (Crowd Control)
 *  3. PACK mit der Tanz-Crowd direkt darunter, im selben Abschnitt
 *  4. DROPS: zuletzt erschienen
 *  5. SENDEPLAN: die nächsten drei Sendungen, Kacheln führen zum Sendeplan
 *  6. Türen zu den Zielen, die nicht in der Kopfzeile stehen
 *
 * Alle Abschnitte liegen im Seitenraster (components/kbk/Raster.tsx) und
 * tragen denselben Kopf (SectionTitle). Player läuft global im MiniPlayer.
 */

// Homepage ist dynamisch (Locale aus dem Cookie, Timetable-Zeit). Die DB-Daten
// der Sections (Pack, Releases, Drops) sind für alle gleich und liegen
// 30 bis 60 s im Zwischenspeicher (lib/home-data.ts), sodass ein Aufruf in der
// Regel ohne Datenbank auskommt.
export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <>
      <Hero />

      {/* Crowd Control: voting-gesteuertes Radio (ADR-026). Reserviert beim Laden
          seinen Platz und blendet sich aus, wenn der Channel off-air ist. Ist der
          Kill-Switch aus, steht es gar nicht erst auf der Seite: sonst stünde das
          Gerüst im ersten Bild und fiele danach zusammen (Layout-Sprung). */}
      {isCrowdControlEnabled() && <CrowdControlSection />}

      <WolfpackSection />

      <HomeDropsSection />

      <DropsSection />

      <DoorsSection />
    </>
  );
}
