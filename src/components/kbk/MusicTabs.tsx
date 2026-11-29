'use client';

/**
 * MusicTabs — Unter-Navigation des Menüpunkts MUSIK (29.11.2026).
 *
 * Drei Reiter mit Pixel-Symbol und Wort: Bibliothek, Playlists, Sendeplan.
 * Steht oben auf den drei Seiten; die Seiten selbst bleiben
 * Server-Komponenten, nur diese Leiste braucht usePathname.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PixelIcon } from './icons';

const TABS: { key: 'library' | 'playlists' | 'schedule'; href: string; icon: string }[] = [
  { key: 'library', href: '/library', icon: 'vinyl' },
  { key: 'playlists', href: '/playlists', icon: 'musicNote' },
  { key: 'schedule', href: '/schedule', icon: 'calendar' },
];

export default function MusicTabs() {
  const pathname = usePathname() ?? '';
  const t = useTranslations('nav');

  return (
    <nav
      aria-label={t('music')}
      style={{
        // Drei gleich breite Spalten: passt auch bei 320px ohne Querscrollen.
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        marginBottom: 24,
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              minHeight: 44,
              minWidth: 0,
              padding: '0 4px',
              fontFamily: 'var(--font-display)',
              fontWeight: 900,
              fontSize: 'clamp(9px, 2.6vw, 11px)',
              letterSpacing: '0.08em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textDecoration: 'none',
              color: active ? '#3FCF4A' : 'rgba(255,255,255,0.7)',
              // Markierung als Unterstrich, der auf der Trennlinie aufsitzt.
              borderBottom: `2px solid ${active ? '#3FCF4A' : 'transparent'}`,
              marginBottom: -1,
            }}
          >
            <PixelIcon name={tab.icon} size={16} alt="" />
            {t(tab.key)}
          </Link>
        );
      })}
    </nav>
  );
}
