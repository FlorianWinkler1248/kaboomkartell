/**
 * DoorsSection: Türen der Startseite, je ein Pixel-Symbol und ein Wort.
 *
 * Sichtung 30.11.2026, Fund 24: Die Reihe wiederholte die Kopfzeile mit
 * anderen Wörtern (BIBLIOTHEK neben MUSIK, AGENT neben MCP, SENDEPLAN neben
 * PLAN). Sie bleibt, aber nur mit den Zielen, die nicht in der Kopfzeile
 * stehen: DJ-Pult, MCP, Discord. Jedes Wort ist das Wort der Zielseite
 * (DJ-Pult wie auf /learn, MCP wie auf /mcp und im Fuß, Discord als Marke).
 *
 * Server Component, keine Daten. `kbk-unter-falz`: am Handy erst gerendert,
 * wenn die Türen in die Nähe des Sichtfelds kommen (globals.css).
 */

import { getTranslations } from 'next-intl/server';
import { PixelIcon } from '@/components/kbk/icons';
import { Raster } from '@/components/kbk/Raster';
import { DISCORD_INVITE_URL } from '@/lib/constants';
import { LAB_MODULE } from '@/data/lab-module';

const DJ_HREF = LAB_MODULE.find((m) => m.slug === 'dj')?.href ?? 'https://dj.kaboomkartell.com';

const DOORS_CSS = `
.kbk-doors {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.kbk-door {
  transition: border-color 0.15s ease;
}
.kbk-door:hover,
.kbk-door:focus-visible {
  border-color: rgba(63, 207, 74, 0.7) !important;
}
`;

export default async function DoorsSection() {
  const t = await getTranslations('home.doors');
  const tLearn = await getTranslations('learn');

  const doors = [
    { key: 'dj', href: DJ_HREF, icon: 'headphones', word: tLearn('modules.dj.name'), external: true },
    { key: 'mcp', href: '/mcp', icon: 'robotRetro', word: 'MCP', external: false },
    { key: 'discord', href: DISCORD_INVITE_URL, icon: 'discordLogo', word: 'Discord', external: true },
  ];

  return (
    <Raster as="nav" aria-label={t('label')} className="kbk-home-section kbk-unter-falz" style={{ paddingBottom: 40 }}>
      <style>{DOORS_CSS}</style>
      <ul className="kbk-doors" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {doors.map((d) => (
          <li key={d.key} style={{ minWidth: 0 }}>
            <a
              href={d.href}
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
              <span style={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>{d.word}</span>
            </a>
          </li>
        ))}
      </ul>
    </Raster>
  );
}
