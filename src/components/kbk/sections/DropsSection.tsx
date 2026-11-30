/**
 * DropsSection: die nächsten drei Sendungen als Kacheln, Abschnitt SENDEPLAN.
 *
 * Server Component. Zuerst einmalige TimetableEvents, aufgefüllt mit den
 * nächsten Wiederholungen der Wochenslots. Jede Kachel ist ein Link zum
 * Sendeplan (Sichtung 30.11.2026, Funde 22 bis 25):
 *  - Titel, darunter nur dann ein Genre-Tag, wenn das Genre nicht schon der
 *    Titel ist (kein „PHONK / Phonk / PHONK" mehr);
 *  - Beginn in der Ortszeit des Besuchers (Ortszeit.tsx, lib/ortszeit.ts),
 *    dieselbe Zeitbasis wie /schedule;
 *  - Kopf wie die übrigen Abschnitte (SectionTitle, Wort aus nav.schedule).
 *
 * Wochenslots stehen in UTC in der Datenbank (wie auf /schedule), die nächste
 * Wiederholung wird deshalb in UTC gerechnet.
 */

import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getDropsData } from '@/lib/home-data';
import { genreAccent, normalizeGenre } from '@/lib/constants';
import { PixelIcon } from '@/components/kbk/icons';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import { Raster } from '@/components/kbk/Raster';
import { Tag, genreColor } from '@/components/kbk/Tag';
import Ortszeit from '@/components/kbk/Ortszeit';

type Kachel = {
  title: string;
  genre: string | null;
  startMs: number;
};

/** Nächste Wiederholung eines Wochenslots (UTC) ab `now`. */
function naechsterSlot(slot: { dayOfWeek: number; startHour: number; startMin: number }, now: Date): Date {
  const r = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), slot.startHour, slot.startMin));
  let tage = (slot.dayOfWeek - now.getUTCDay() + 7) % 7;
  if (tage === 0 && r.getTime() <= now.getTime()) tage = 7;
  r.setUTCDate(r.getUTCDate() + tage);
  return r;
}

/** Genre-Tag nur, wenn der Titel das Genre nicht schon nennt. */
function zeigtGenre(title: string, genre: string | null): genre is string {
  if (!genre) return false;
  return title.trim().toLowerCase() !== normalizeGenre(genre).toLowerCase();
}

export default async function DropsSection() {
  const t = await getTranslations('home.drops');
  const tNav = await getTranslations('nav');
  const ts = await getTranslations('schedule');
  const now = new Date();

  let kacheln: Kachel[] = [];
  try {
    // Events und Wochenslots sind für alle Besucher gleich und daher kurz
    // zwischengespeichert (lib/home-data.ts).
    const { events, slots } = await getDropsData();
    kacheln = events.map((e) => ({
      title: e.title,
      genre: e.pool?.genre ?? null,
      startMs: e.startTime.getTime(),
    }));
    if (kacheln.length < 3) {
      const ausSlots = slots
        .map((s) => ({
          title: s.label ?? s.pool?.name ?? ts('rotation'),
          genre: s.pool?.genre ?? null,
          startMs: naechsterSlot(s, now).getTime(),
        }))
        .sort((a, b) => a.startMs - b.startMs);
      kacheln = kacheln.concat(ausSlots.slice(0, 3 - kacheln.length));
    }
  } catch (err) {
    console.error('DropsSection query failed:', err);
    kacheln = [];
  }

  return (
    <Raster as="section" className="kbk-home-section kbk-unter-falz" aria-labelledby="kbk-sendeplan-titel">
      <SectionTitle title={tNav('schedule')} id="kbk-sendeplan-titel" />
      {kacheln.length === 0 ? (
        <p className="kbk-leer">{t('empty')}</p>
      ) : (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 10,
          }}
        >
          {kacheln.map((k, i) => {
            const farbe = genreColor(k.genre);
            return (
              <li key={`${k.title}-${i}`} style={{ minWidth: 0 }}>
                <Link
                  href="/schedule"
                  className="kbk-obsidian framed kbk-sendung"
                  style={{
                    ...obsidianFrameVars(genreAccent(k.genre) ?? '#8A8D91'),
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    padding: 16,
                    height: '100%',
                    boxSizing: 'border-box',
                    textDecoration: 'none',
                    color: '#fff',
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 16,
                      fontWeight: 900,
                      textTransform: 'uppercase',
                      letterSpacing: '0.01em',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {k.title}
                  </span>
                  {zeigtGenre(k.title, k.genre) && (
                    <span style={{ display: 'flex' }}>
                      <Tag kind="genre" genre={k.genre} />
                    </span>
                  )}
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 'auto',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      color: farbe,
                    }}
                  >
                    <PixelIcon name="calendar" size={12} alt="" />
                    <Ortszeit startMs={k.startMs} serverNowMs={now.getTime()} liveWort={t('etaLiveNow')} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Raster>
  );
}
