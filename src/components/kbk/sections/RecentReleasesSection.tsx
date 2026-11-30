/**
 * RecentReleasesSection — „LAST RELEASED" Liste auf der Homepage.
 *
 * Inhalt des Abschnitts DROPS (HomeDropsSection). Seit der Sichtung
 * 30.11.2026 ohne eigenes Symbol als Zwischenkopf (Fund 25); das Genre trägt
 * der gemeinsame Tag-Baustein (Tag.tsx), die Farbe kommt aus genreColor.
 *
 * Server Component (async). Zeigt die letzten 5 PUBLISHED Tracks sortiert nach
 * publishedAt (desc, fallback createdAt). Jeder Eintrag zeigt Cover + Titel +
 * Artist + Genre-Tag + Release-Datum. Klick führt auf die Track-Detail-Page.
 *
 * Hintergrund (Flow's Brief 30.04.2026): Boomy released täglich — das war auf
 * der Homepage bisher nicht sichtbar, also war auch nicht klar, dass das System
 * läuft. Diese Box macht Releases für Erstbesucher sofort sichtbar und dient
 * später als Vorlage für die Releases-Liste in Artist-Profiles.
 */

import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { getRecentReleases } from '@/lib/home-data';
import { PixelIcon } from '@/components/kbk/icons';
import { Tag } from '@/components/kbk/Tag';
import { genreAccent } from '@/lib/constants';
import { formatArtistDisplay } from '@/lib/track-display';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { SafeImg } from '@/components/ui/SafeImg';

// next-intl-Translator-Typ für den Relative-Time-Helper (home.recent-Namespace).
type RecentT = Awaited<ReturnType<typeof getTranslations<'home.recent'>>>;

function formatRelease(date: Date | null, t: RecentT, locale: string): string {
  if (!date) return '';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 60) return t('agoMinutes', { count: diffMin });
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return t('agoHours', { count: diffH });
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return t('agoDays', { count: diffD });
  // Älter als eine Woche: Datum in der gewählten Sprache (15. Nov., 15 nov., Nov 15).
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export default async function RecentReleasesSection() {
  // Translator heißt hier `tr`, weil die Track-Map unten `t` als Loop-Variable nutzt.
  const tr = await getTranslations('home.recent');
  const locale = await getLocale();

  let tracks: Array<{
    id: string;
    title: string;
    slug: string;
    coverUrl: string | null;
    soundcloudArtwork: string | null;
    genre: string | null;
    publishedAt: Date | null;
    createdAt: Date;
    artistId: string;
    artist: { username: string; displayName: string | null };
    featuringArtist: { username: string; displayName: string | null } | null;
  }> = [];

  try {
    // „Latest from each artist", für alle Besucher gleich und daher kurz
    // zwischengespeichert (lib/home-data.ts).
    tracks = await getRecentReleases();
  } catch (err) {
    console.error('RecentReleasesSection query failed:', err);
    tracks = [];
  }

  return (
    <div>
      {tracks.length === 0 ? (
        <p className="kbk-leer">{tr('empty')}</p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 10,
          }}
        >
          {tracks.map((t) => {
            const cover = t.coverUrl || t.soundcloudArtwork || null;
            // Rahmen in der Genre-Farbe, neutral bei unbekanntem Genre.
            const accent = genreAccent(t.genre) ?? '#8A8D91';
            const artistName = formatArtistDisplay(t);
            const released = t.publishedAt ?? t.createdAt;
            return (
              <Link
                key={t.id}
                prefetch={false}
                href={`/tracks/${t.slug}`}
                className="kbk-obsidian framed kbk-recent-release"
                style={{
                  ...obsidianFrameVars(accent),
                  padding: 12,
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  textDecoration: 'none',
                  color: 'inherit',
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    flexShrink: 0,
                    background: 'rgba(255,255,255,0.04)',
                    border: `1px solid ${accent}33`,
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  <SafeImg
                    px={56}
                    src={cover}
                    alt={t.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    fallback={
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: accent,
                        }}
                      >
                        <PixelIcon name="musicNote" size={24} alt="" />
                      </div>
                    }
                  />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 14,
                      fontWeight: 900,
                      color: '#fff',
                      letterSpacing: '0.01em',
                      textTransform: 'uppercase',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={t.title}
                  >
                    {t.title}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'rgba(255,255,255,0.6)',
                      marginTop: 2,
                      letterSpacing: '0.08em',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={artistName}
                  >
                    {artistName}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: 6,
                      marginTop: 6,
                      alignItems: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 9,
                      letterSpacing: '0.12em',
                    }}
                  >
                    {t.genre && <Tag kind="genre" genre={t.genre} />}
                    <span style={{ color: 'rgba(255,255,255,0.45)' }}>{formatRelease(released, tr, locale)}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
