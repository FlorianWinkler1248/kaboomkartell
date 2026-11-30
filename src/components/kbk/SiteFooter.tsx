'use client';

/**
 * SiteFooter: globaler Seiten-Footer auf allen öffentlichen Seiten.
 *
 * Client Component wegen `usePathname` (Admin-Ausschluss, gleiches Muster wie
 * MiniPlayer): der Admin-Bereich hat eine eigene Scroll-Shell mit `overflow-hidden`,
 * dort würde ein globaler Footer verschwinden/stören. Die externen Links kommen aus
 * der zentralen Quelle `@/lib/site-links`.
 *
 * Sichtung 30.11.2026 (Funde 26 bis 28):
 *  - im Seitenraster (kbk-raster) wie Kopfzeile und Inhalt;
 *  - kein einzelner Link unter der Marke mehr, Plan steht bei den übrigen Seiten;
 *  - Wörter wie Kopfzeile und Seitentitel (Pack, Über, Lernen);
 *  - Verbinden nur als Symbole mit aria-label und title, GitHub und MCP
 *    eingeschlossen, in einem festen Raster ohne einzelnes Symbol in Zeile 2;
 *  - Textlinks am Handy mit 44 px Tippfläche (globals.css).
 *
 * Kein eigenes Bottom-Padding nötig: `body.kbk-has-miniplayer` reserviert bereits
 * Platz für den fixierten MiniPlayer, sodass er den Footer nicht verdeckt.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { GITHUB_REPO_URL, CONTACT_EMAIL, MCP_PAGE_PATH, SOCIAL_LINKS } from '@/lib/site-links';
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

type IconLink = { key: string; href: string; name: string; icon: string; external: boolean };

/** showHelp: nur mit mindestens einer öffentlichen Anleitung (Layout prüft das). */
export default function SiteFooter({ showHelp = false }: { showHelp?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations('footer');

  if (pathname?.startsWith('/admin')) return null;

  const year = new Date().getFullYear();

  // Reihenfolge: Kontakt, Musik-Profile, Gemeinschaft, Technik.
  const iconLinks: IconLink[] = [
    { key: 'mail', href: `mailto:${CONTACT_EMAIL}`, name: t('linkEmail'), icon: 'mail', external: false },
    ...SOCIAL_LINKS.map((s) => ({
      key: s.id,
      href: s.href,
      name: SOCIAL_DISPLAY[s.id]?.name ?? s.label,
      icon: SOCIAL_DISPLAY[s.id]?.icon ?? 'link',
      external: true,
    })),
    // Quelltext: dasselbe Symbol wie „Quelltext einsehbar" auf /about.
    { key: 'github', href: GITHUB_REPO_URL, name: 'GitHub', icon: 'file', external: true },
    // MCP: dasselbe Symbol wie die Tür auf der Startseite.
    { key: 'mcp', href: MCP_PAGE_PATH, name: 'MCP', icon: 'robotRetro', external: false },
  ];

  return (
    <footer className="kbk-footer">
      <div className="kbk-footer-inner kbk-raster">
        <div className="kbk-footer-brand">
          <div className="kbk-footer-logo">KABOOMKARTELL</div>
          <p className="kbk-footer-copy">{t('copyright', { year })}</p>
        </div>

        <nav className="kbk-footer-group" aria-label={t('groupPlatform')}>
          <h2 className="kbk-footer-heading">{t('groupPlatform')}</h2>
          <Link href="/about" className="kbk-footer-link">{t('linkAbout')}</Link>
          <Link href="/library" className="kbk-footer-link">{t('linkLibrary')}</Link>
          <Link href="/playlists" className="kbk-footer-link">{t('linkPlaylists')}</Link>
          <Link href="/schedule" className="kbk-footer-link">{t('linkSchedule')}</Link>
          <Link href="/artists" className="kbk-footer-link">{t('linkArtists')}</Link>
          <Link href="/plan" className="kbk-footer-link">{t('linkPlan')}</Link>
          <Link href="/learn" className="kbk-footer-link">{t('linkLearn')}</Link>
        </nav>

        <nav className="kbk-footer-group" aria-label={showHelp ? t('groupHelp') : t('groupLegal')}>
          <h2 className="kbk-footer-heading">{showHelp ? t('groupHelp') : t('groupLegal')}</h2>
          {showHelp && <Link href="/help" className="kbk-footer-link">{t('linkHelp')}</Link>}
          <Link href="/imprint" className="kbk-footer-link">{t('linkImprint')}</Link>
          <Link href="/privacy" className="kbk-footer-link">{t('linkPrivacy')}</Link>
        </nav>

        <nav className="kbk-footer-group" aria-label={t('groupConnect')}>
          <h2 className="kbk-footer-heading">{t('groupConnect')}</h2>
          <ul className="kbk-footer-icons">
            {iconLinks.map((l) => {
              const Comp = l.external || l.href.startsWith('mailto:') ? 'a' : Link;
              return (
                <li key={l.key}>
                  <Comp
                    href={l.href}
                    {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="kbk-footer-icon"
                    aria-label={l.name}
                    title={l.name}
                  >
                    <PixelIcon name={l.icon} size={24} alt="" />
                  </Comp>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
