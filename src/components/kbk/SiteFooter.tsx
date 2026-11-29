'use client';

/**
 * SiteFooter — globaler Seiten-Footer auf allen öffentlichen Seiten.
 *
 * Client Component wegen `usePathname` (Admin-Ausschluss, gleiches Muster wie
 * MiniPlayer): der Admin-Bereich hat eine eigene Scroll-Shell mit `overflow-hidden`,
 * dort würde ein globaler Footer verschwinden/stören. Die externen Links kommen aus
 * der zentralen Quelle `@/lib/site-links`.
 *
 * Kein eigenes Bottom-Padding nötig: `body.kbk-has-miniplayer` reserviert bereits
 * Platz für den fixierten MiniPlayer, sodass er den Footer nicht verdeckt.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { GITHUB_REPO_URL, CONTACT_EMAIL, SOCIAL_LINKS } from '@/lib/site-links';
import { PixelIcon } from './icons';

// Kanonische Marken-Schreibweise (aria-label und title der Symbole) und das
// Pixel-Symbol je Profil; SoundCloud hat kein eigenes Logo, dafür steht die
// Wellenform wie in der Bibliothek.
const SOCIAL_DISPLAY: Record<string, { name: string; icon: string }> = {
  soundcloud: { name: 'SoundCloud', icon: 'waveform' },
  instagram: { name: 'Instagram', icon: 'instagramLogo' },
  tiktok: { name: 'TikTok', icon: 'tiktokLogo' },
  discord: { name: 'Discord', icon: 'discordLogo' },
};

// Symbol-Link: 44px Finger-Ziel.
const ICON_LINK_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 44,
  height: 44,
};

export default function SiteFooter() {
  const pathname = usePathname();
  const t = useTranslations('footer');

  if (pathname?.startsWith('/admin')) return null;

  const year = new Date().getFullYear();

  return (
    <footer className="kbk-footer">
      <div className="kbk-footer-inner">
        <div className="kbk-footer-brand">
          <div className="kbk-footer-logo">KABOOMKARTELL</div>
          <Link href="/plan" className="kbk-footer-link">{t('linkPlan')}</Link>
          <p className="kbk-footer-copy">{t('copyright', { year })}</p>
        </div>

        <nav className="kbk-footer-group" aria-label={t('groupPlatform')}>
          <h2 className="kbk-footer-heading">{t('groupPlatform')}</h2>
          <Link href="/about" className="kbk-footer-link">{t('linkAbout')}</Link>
          <Link href="/schedule" className="kbk-footer-link">{t('linkSchedule')}</Link>
          <Link href="/library" className="kbk-footer-link">{t('linkLibrary')}</Link>
          <Link href="/artists" className="kbk-footer-link">{t('linkArtists')}</Link>
          <Link href="/learn" className="kbk-footer-link">{t('linkLearn')}</Link>
        </nav>

        <nav className="kbk-footer-group" aria-label={t('groupHelp')}>
          <h2 className="kbk-footer-heading">{t('groupHelp')}</h2>
          <Link href="/help" className="kbk-footer-link">{t('linkHelp')}</Link>
          <Link href="/imprint" className="kbk-footer-link">{t('linkImprint')}</Link>
          <Link href="/privacy" className="kbk-footer-link">{t('linkPrivacy')}</Link>
        </nav>

        <nav className="kbk-footer-group" aria-label={t('groupConnect')}>
          <h2 className="kbk-footer-heading">{t('groupConnect')}</h2>
          <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className="kbk-footer-link">
            GitHub
          </a>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginLeft: -10 }}>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="kbk-footer-link"
              aria-label={t('linkEmail')}
              title={t('linkEmail')}
              style={ICON_LINK_STYLE}
            >
              <PixelIcon name="mail" size={24} alt="" />
            </a>
            {SOCIAL_LINKS.map((s) => {
              const display = SOCIAL_DISPLAY[s.id];
              return (
                <a
                  key={s.id}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="kbk-footer-link"
                  aria-label={display?.name ?? s.label}
                  title={display?.name ?? s.label}
                  style={ICON_LINK_STYLE}
                >
                  {display ? <PixelIcon name={display.icon} size={24} alt="" /> : s.label}
                </a>
              );
            })}
          </div>
          <Link href="/mcp" className="kbk-footer-link">MCP</Link>
        </nav>
      </div>
    </footer>
  );
}
