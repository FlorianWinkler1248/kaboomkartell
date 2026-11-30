'use client';

/**
 * KBK TopNavBar — Sticky-Kopfzeile mit Logo, vier Menüpunkten und Symbolen.
 *
 * Aufbau (29.11.2026, Umbau Kopfzeile):
 *  - Links das Logo mit „BY 4FLOW // EST. 2026".
 *  - Vier Menüpunkte: RADIO / MUSIK / PACK / PLAN. MUSIK fasst Bibliothek,
 *    Playlists, Sendeplan und Track-Seiten zusammen (Unter-Navigation dort:
 *    MusicTabs), PACK umfasst die Profile, PLAN die Missionen.
 *  - Rechts nur Symbole: Sprache, Konto (abgemeldet → /login, angemeldet →
 *    Menü mit Profil, Einstellungen, Abmelden), Admin nur für Admins.
 *  - Schmal (≤768px): eine Zeile mit Logo, Sprache, Konto und Menüknopf;
 *    das aufgeklappte Menü trägt die vier Punkte.
 *  - Benennung (Sichtung 30.11.2026): Kopf nennt den Bereich (MUSIK), die
 *    Reiter darunter (MusicTabs) nennen die Seiten (BIBLIOTHEK, PLAYLISTS,
 *    SENDEPLAN); Seitentitel und Fuß nehmen das Wort des Reiters.
 *
 * Live-Uhr und Ticker sind mit dem Umbau entfallen, samt ihren Abfragen.
 * Welche Breite als schmal gilt, regeln die Klassen `kbk-nav-wide` /
 * `kbk-nav-narrow` in globals.css.
 *
 * Inline-Styles sind bewusst beibehalten — das Design ist "so gewollt".
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { PixelIcon } from './icons';
import LocaleSwitcher from './LocaleSwitcher';

type NavKey = 'radio' | 'music' | 'pack' | 'plan';

// Pfad liegt auf `base` oder darunter (Segmentgrenze, damit /packs nicht /pack trifft).
function under(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

// Vier Menüpunkte. `match` entscheidet den Aktiv-Zustand, nicht das Linkziel:
// MUSIK zeigt auf /library, gilt aber auch für Playlists, Sendeplan und Tracks.
const NAV_ITEMS: { key: NavKey; href: string; match: (p: string) => boolean }[] = [
  { key: 'radio', href: '/', match: (p) => p === '/' },
  {
    key: 'music',
    href: '/library',
    match: (p) =>
      under(p, '/library') || under(p, '/playlists') || under(p, '/schedule') || p.startsWith('/tracks/'),
  },
  { key: 'pack', href: '/artists', match: (p) => under(p, '/artists') || p.startsWith('/profile/') },
  { key: 'plan', href: '/plan', match: (p) => under(p, '/plan') || p.startsWith('/mission/') },
];

// Gemeinsame Optik der Symbol-Knöpfe rechts — 44x44 Touch-Ziel (WCAG 2.5.5).
const ICON_BUTTON: React.CSSProperties = {
  background: 'transparent',
  border: '1px solid rgba(255,255,255,0.2)',
  color: '#fff',
  width: 44,
  minWidth: 44,
  height: 44,
  flexShrink: 0,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  textDecoration: 'none',
};

// Zeile im Konto-Menü und im aufgeklappten Menü.
const MENU_ROW: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  padding: '10px 12px',
  minHeight: 44,
  fontFamily: 'var(--font-display)',
  fontSize: 12,
  fontWeight: 900,
  letterSpacing: '0.15em',
  color: '#fff',
  background: 'transparent',
  border: 'none',
  textAlign: 'left',
  textDecoration: 'none',
  cursor: 'pointer',
};

export default function TopNavBar() {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const { data: session } = useSession();
  const t = useTranslations('nav');

  // Aufgeklapptes Menü (schmal) und Konto-Menü.
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  // v2.9: zentrale Sign-Out-Aktion. signOut() invalidiert die NextAuth-Session,
  // egal ob der User-Record in der DB noch existiert (war v2.8 das Problem mit
  // MiniFlow — gelöscht in DB aber Browser-JWT noch valid).
  const handleSignOut = async () => {
    await signOut({ redirect: false });
    setAccountOpen(false);
    setMenuOpen(false);
    router.push('/');
  };

  // v2.9 (Mobile-Audit P3): ESC-Key + Tap-outside schließen das Mobile-Menu.
  // Plus Body-Scroll-Lock während offen, damit der Background nicht scrollt.
  useEffect(() => {
    if (!menuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Click in der NavBar selbst (Header) wird ignoriert — der Menüknopf
      // wird ja gerade geklickt. Wir schließen nur wenn _ausserhalb_.
      if (target.closest('[data-kbk-navbar]')) return;
      setMenuOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClick);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClick);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  // Konto-Menü: ESC und Klick außerhalb schließen (gleiches Muster wie LocaleSwitcher).
  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (accountRef.current?.contains(e.target as Node)) return;
      setAccountOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [accountOpen]);

  // Admin-Role-Check (via session.user.role — getyped in src/types/next-auth.d.ts).
  const isLoggedIn = Boolean(session?.user);
  const isAdmin = session?.user?.role === 'ADMIN';
  const username = session?.user?.username;

  return (
    <div
      data-kbk-navbar="true"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        // Subtiler Vulkanglas-Touch (drei diagonale Schliff-Linien) über dem
        // schwarzen Grund — gleicher Approach wie MiniPlayer-Bottom-Bar, kein
        // Pseudo-Layer, damit blur + sticky intakt bleiben.
        background: `
          linear-gradient(118deg, transparent 28%, rgba(255,255,255,0.04) 28.3%, transparent 28.6%),
          linear-gradient(142deg, transparent 64%, rgba(255,255,255,0.05) 64.2%, transparent 64.5%),
          linear-gradient(95deg, transparent 41%, rgba(63,207,74,0.04) 41.2%, transparent 41.4%),
          rgba(10,11,12,0.9)
        `,
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        borderBottom: '1px solid rgba(63,207,74,0.25)',
      }}
    >
      {/* Seitenraster (kbk-raster): Logo auf derselben linken Kante wie der Inhalt. */}
      <div
        className="kbk-navbar-row kbk-raster"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          paddingBlock: 10,
        }}
      >
        {/* Logo-Block. aria-label trägt den vollen Namen, unabhängig davon, ob
            visuell die Lang- oder die Kurzform steht — Screenreader sollen nie
            „KBK" buchstabieren. */}
        <Link
          href="/"
          aria-label="KaboomKartell"
          className="kbk-navbar-logo"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            minWidth: 0,
            flexShrink: 1,
          }}
        >
          <div style={{ width: 32, height: 32, position: 'relative', flexShrink: 0 }}>
            <Image
              src="/images/logo-4flow.png"
              alt=""
              width={32}
              height={32}
              style={{
                width: '100%',
                height: '100%',
                filter: 'drop-shadow(0 0 6px #3FCF4A)',
              }}
            />
          </div>
          <div
            className="kbk-navbar-brand"
            style={{ display: 'flex', flexDirection: 'column', lineHeight: 1, minWidth: 0 }}
          >
            <span
              className="kbk-navbar-brand-name"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 14,
                fontWeight: 900,
                color: '#fff',
                letterSpacing: '0.02em',
                whiteSpace: 'nowrap',
              }}
            >
              {/* Auf sehr schmalen Geräten die echte Abkürzung statt eines
                  abgeschnittenen „KABOOMK…" — kürzer UND lesbar. */}
              <span className="kbk-brand-full">
                KABOOM<span style={{ color: '#E63B2E' }}>KARTELL</span>
              </span>
              <span className="kbk-brand-short">
                K<span style={{ color: '#E63B2E' }}>B</span>K
              </span>
            </span>
            <span
              className="kbk-navbar-brand-tag"
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                color: 'rgba(255,255,255,0.65)',
                letterSpacing: '0.2em',
                marginTop: 3,
                whiteSpace: 'nowrap',
              }}
            >
              BY 4FLOW // EST. 2026
            </span>
          </div>
        </Link>

        {/* Menüpunkte (breit) */}
        <nav
          className="kbk-nav-wide"
          style={{ gap: 2, marginLeft: 20 }}
          aria-label={t('mainNavigation')}
        >
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 11,
                  letterSpacing: '0.15em',
                  padding: '12px 14px',
                  minHeight: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                  transition: 'all 0.15s',
                  textDecoration: 'none',
                  background: active ? 'rgba(63,207,74,0.2)' : 'transparent',
                  border: `1px solid ${active ? '#3FCF4A' : 'transparent'}`,
                  color: active ? '#3FCF4A' : 'rgba(255,255,255,0.7)',
                  cursor: 'pointer',
                }}
              >
                {t(item.key)}
              </Link>
            );
          })}
        </nav>

        {/* Symbole rechts — Sprache / Admin / Konto / Menüknopf */}
        <div
          className="kbk-navbar-right"
          style={{
            marginLeft: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexShrink: 0,
          }}
        >
          {/* Sprach-Umschalter (Cookie-Locale, ADR-031): in jeder Breite in der
              Kopfzeile, am Handy nicht erst im aufgeklappten Menü (Sichtung
              30.11.2026, Fund 72). */}
          <LocaleSwitcher />

          {isAdmin && (
            <Link
              href="/admin"
              className="kbk-nav-wide"
              aria-label={t('admin')}
              title={t('admin')}
              style={{ ...ICON_BUTTON, display: undefined, border: '1px solid rgba(245,208,46,0.6)' }}
            >
              <PixelIcon name="shield" size={20} alt="" />
            </Link>
          )}

          {/* Konto: abgemeldet ein Link zum Login, angemeldet ein Menü. */}
          {isLoggedIn ? (
            <div ref={accountRef} style={{ position: 'relative', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setAccountOpen((o) => !o)}
                aria-label={t('account')}
                title={t('account')}
                aria-expanded={accountOpen}
                aria-controls="kbk-account-menu"
                style={{
                  ...ICON_BUTTON,
                  borderColor: accountOpen ? '#3FCF4A' : 'rgba(255,255,255,0.2)',
                }}
              >
                <PixelIcon name="user" size={20} alt="" />
              </button>
              {accountOpen && (
                <div
                  id="kbk-account-menu"
                  className="kbk-obsidian"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 6px)',
                    zIndex: 120,
                    minWidth: 200,
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.12)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  {username && (
                    <Link
                      href={`/profile/${username}`}
                      onClick={() => setAccountOpen(false)}
                      style={MENU_ROW}
                    >
                      <PixelIcon name="user" size={16} alt="" />
                      {t('profile')}
                    </Link>
                  )}
                  <Link href="/settings" onClick={() => setAccountOpen(false)} style={MENU_ROW}>
                    <PixelIcon name="settings" size={16} alt="" />
                    {t('settings')}
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    style={{ ...MENU_ROW, color: '#E63B2E', borderTop: '1px solid rgba(255,255,255,0.08)' }}
                  >
                    <PixelIcon name="logout" size={16} alt="" />
                    {t('signOut')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" aria-label={t('signIn')} title={t('signIn')} style={ICON_BUTTON}>
              <PixelIcon name="user" size={20} alt="" />
            </Link>
          )}

          {/* Menüknopf (schmal) — 44x44 Touch-Ziel. */}
          <button
            type="button"
            className="kbk-nav-narrow"
            aria-label={t('toggleMenu')}
            title={t('toggleMenu')}
            aria-expanded={menuOpen}
            aria-controls="kbk-nav-menu"
            onClick={() => setMenuOpen((o) => !o)}
            style={{ ...ICON_BUTTON, display: undefined, alignItems: 'center', justifyContent: 'center' }}
          >
            <PixelIcon name={menuOpen ? 'x' : 'menu'} size={20} alt="" />
          </button>
        </div>
      </div>

      {/* Aufgeklapptes Menü (schmal) */}
      {menuOpen && (
        <nav
          id="kbk-nav-menu"
          className="kbk-nav-narrow"
          aria-label={t('mainNavigation')}
          style={{
            padding: '8px 12px 12px',
            borderTop: '1px solid rgba(255,255,255,0.06)',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                style={{
                  ...MENU_ROW,
                  fontSize: 13,
                  color: active ? '#3FCF4A' : '#fff',
                  background: active ? 'rgba(63,207,74,0.1)' : 'transparent',
                }}
              >
                {t(item.key)}
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMenuOpen(false)}
              style={{ ...MENU_ROW, fontSize: 13, color: '#F5D02E', textTransform: 'uppercase' }}
            >
              <PixelIcon name="shield" size={16} alt="" />
              {t('admin')}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
