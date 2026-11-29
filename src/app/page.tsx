import Hero from '@/components/kbk/Hero';
import WolfpackSection from '@/components/kbk/sections/WolfpackSection';
import CrowdControlSection from '@/components/kbk/sections/CrowdControlSection';
import HomeDropsSection from '@/components/kbk/sections/HomeDropsSection';
import DoorsSection from '@/components/kbk/sections/DoorsSection';
import DanceCrowd from '@/components/kbk/DanceCrowd';
import { isCrowdControlEnabled } from '@/lib/radio-state';

/**
 * Homepage — KABOOMKARTELL.
 *
 * Fünf Plätze (Umbau 29.11.2026):
 *  1. Hero (24/7 PARTY, Ton-Knopf, laufender Titel, Wolf)
 *  2. Abstimmung (Crowd Control)
 *  3. Pack mit der Tanz-Crowd direkt darunter
 *  4. Drops: zuletzt erschienen und als Nächstes, unter einer Überschrift
 *  5. Türen zu den anderen Seiten
 *
 * Marquee, Boomy-Teaser, Human Artists, Showcase und Socials stehen nicht mehr
 * auf der Startseite; ihre Komponenten bleiben liegen.
 * Player läuft global im MiniPlayer am unteren Bildschirmrand.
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

      {/* Das Publikum des Packs — die EINZIGE Crowd der Seite (Flow: "richtig
          nice, so lassen"). Reihen hintereinander, hinten klein+dunkel, Front-Row
          = die vier Originale, keine Figur doppelt. Design-Regel 12.07.: Sprites
          nur als neutrale Gruppen in echten Leerstellen — keine Rahmen/Linien,
          kein Sitzen/Klettern/Laufen auf UI-Elementen. */}
      <div style={{ maxWidth: 760, margin: '18px auto 6px', padding: '0 16px' }}>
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

      <HomeDropsSection />

      <DoorsSection />
    </>
  );
}
