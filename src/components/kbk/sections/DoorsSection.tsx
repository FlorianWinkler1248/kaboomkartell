/**
 * DoorsSection — Türen der Startseite: eine Reihe Symbol-Kacheln mit je einem
 * Pixel-Symbol und einem Wort. Schmal zwei Spalten, breit eine Reihe.
 *
 * Server Component, keine Daten, keine Animation (Umbau 29.11.2026).
 * `kbk-unter-falz`: am Handy erst gerendert, wenn die Türen in die Nähe des
 * Sichtfelds kommen (globals.css, Handy-Gewicht).
 */

import { getTranslations } from 'next-intl/server';
import { PixelIcon } from '@/components/kbk/icons';
import { DISCORD_INVITE_URL } from '@/lib/constants';

type Door = {
  key: 'deck' | 'library' | 'schedule' | 'agent' | 'plan' | 'discord';
  href: string;
  icon: string;
  external?: boolean;
};

const DOORS: Door[] = [
  { key: 'deck', href: 'https://dj.kaboomkartell.com', icon: 'headphones', external: true },
  { key: 'library', href: '/library', icon: 'vinyl' },
  { key: 'schedule', href: '/schedule', icon: 'calendar' },
  { key: 'agent', href: '/mcp', icon: 'robotRetro' },
  { key: 'plan', href: '/plan', icon: 'map' },
  { key: 'discord', href: DISCORD_INVITE_URL, icon: 'discordLogo', external: true },
];

const DOORS_CSS = `
.kbk-doors {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
}
.kbk-door {
  transition: border-color 0.15s ease;
}
.kbk-door:hover,
.kbk-door:focus-visible {
  border-color: rgba(63, 207, 74, 0.7) !important;
}
@media (max-width: 768px) {
  .kbk-doors {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
`;

export default async function DoorsSection() {
  const t = await getTranslations('home.doors');

  return (
    <nav
      aria-label={t('label')}
      className="kbk-page-section kbk-unter-falz"
      style={{ padding: '20px 24px 40px' }}
    >
      <style>{DOORS_CSS}</style>
      <ul className="kbk-doors" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {DOORS.map((d) => {
          const word = t(d.key);
          return (
            <li key={d.key} style={{ minWidth: 0 }}>
              <a
                href={d.href}
                title={word}
                {...(d.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="kbk-obsidian polished kbk-door"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  padding: '18px 8px',
                  minHeight: 96,
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: '#fff',
                  textDecoration: 'none',
                  fontFamily: 'var(--font-display)',
                  fontSize: 11,
                  fontWeight: 900,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  textAlign: 'center',
                }}
              >
                <PixelIcon name={d.icon} size={32} alt="" />
                <span style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>{word}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
