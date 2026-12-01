import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import { PixelIcon } from '@/components/kbk/icons';
import { Tag } from '@/components/kbk/Tag';
import ArtistApplication from '@/components/kbk/ArtistApplication';
import MissionBoard from '@/components/kbk/MissionBoard';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { toStandGroups, type StandGroupKey } from '@/lib/plan-stand';

/**
 * /plan: der eine Ort für den Zukunftsplan der Seite (Leitlinie L7).
 *
 * Drei Blöcke untereinander:
 *   1. Stand: was läuft, was im Bau ist, was kommt. Die Zeilen stehen als
 *      nummerierte Schlüssel unter `plan.stand.<gruppe>.items` in messages,
 *      aufbereitet von toStandGroups (src/lib/plan-stand.ts).
 *   2. Gesucht: eine Zeile, drei Tags für das, was ein Mitglied bekommt
 *      (Pack, Radio, HUMAN; Entscheidung E-2), und die Bewerbung
 *      (ArtistApplication). Anker #gesucht: Ziel der freien Plätze auf /artists.
 *   3. Missionen: das Brett aus der Datenbank (MissionBoard).
 *
 * /mission leitet dauerhaft hierher (next.config.ts); die Detailseiten
 * /mission/[slug] bleiben.
 */

// Missionen kommen je Anfrage aus der Datenbank, kein Vorrendern beim Bau.
export const dynamic = 'force-dynamic';

const GREEN = '#3FCF4A';
const RED = '#E63B2E';
const YELLOW = '#F5D02E';
const PURPLE = '#9F6BFF';

// Zustands-Symbol und Farbe je Gruppe.
const GROUP_LOOK: Record<StandGroupKey, { icon: string; color: string }> = {
  live: { icon: 'play', color: GREEN },
  building: { icon: 'settings', color: YELLOW },
  next: { icon: 'arrowRight', color: PURPLE },
};

const block: React.CSSProperties = { marginTop: 48 };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.plan');
  return {
    title: t('title'),
    description: t('description'),
  };
}

export default async function PlanPage() {
  const t = await getTranslations('plan');
  const tNav = await getTranslations('nav');
  const groups = toStandGroups(t.raw('stand'));

  return (
    // Seitenraster wie Bibliothek und Playlists (Fund 57).
    <div className="kbk-raster kbk-seite">
      <SectionTitle level={1} title={t('title')} />

      {/* Stand */}
      <section style={{ marginTop: 28 }}>
        <SectionTitle title={t('stand.title')} accent="green" />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
            gap: 12,
            marginTop: 16,
          }}
        >
          {groups.map((g) => {
            const look = GROUP_LOOK[g.key];
            return (
              <div
                key={g.key}
                className="kbk-obsidian framed"
                style={{ ...obsidianFrameVars(look.color), padding: 18 }}
              >
                <h3
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontFamily: 'var(--font-display)',
                    fontSize: 13,
                    fontWeight: 900,
                    letterSpacing: '0.15em',
                    color: look.color,
                    margin: 0,
                  }}
                >
                  <PixelIcon name={look.icon} size={16} alt="" />
                  {g.label}
                </h3>
                <ul
                  style={{
                    listStyle: 'none',
                    margin: '14px 0 0',
                    padding: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {g.items.map((item) => (
                    <li
                      key={item}
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        color: 'rgba(255,255,255,0.8)',
                        lineHeight: 1.5,
                        paddingLeft: 12,
                        borderLeft: `2px solid ${look.color}66`,
                      }}
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Gesucht */}
      <section id="gesucht" style={{ ...block, scrollMarginTop: 80 }}>
        <SectionTitle title={t('wanted.title')} accent="red" />
        <div
          className="kbk-obsidian framed"
          style={{ ...obsidianFrameVars(RED), padding: 24, marginTop: 16 }}
        >
          <p
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              color: '#fff',
              lineHeight: 1.6,
              margin: '0 0 18px',
            }}
          >
            {t('wanted.line')}
          </p>
          {/* Was ein Mitglied bekommt, als Tags statt Text: Platz im Pack,
              Radio, Tag HUMAN. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, margin: '0 0 18px' }}>
            <PixelIcon name="arrowRight" size={14} alt="" />
            <Tag kind="role" label={tNav('pack')} icon="userGroup" />
            <Tag kind="role" label={tNav('radio')} icon="broadcastTower" />
            <Tag kind="origin" origin="human" />
          </div>
          <ArtistApplication />
        </div>
      </section>

      {/* Missionen */}
      <section style={block}>
        <SectionTitle title={t('missions.title')} accent="yellow" />
        <div style={{ marginTop: 16 }}>
          <MissionBoard />
        </div>
      </section>
    </div>
  );
}
