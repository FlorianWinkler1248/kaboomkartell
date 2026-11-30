import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import prisma from '@/lib/db';
import { auth } from '@/lib/auth';
import { DISCORD_INVITE_URL, genreAccent, isBotUser, normalizeGenre } from '@/lib/constants';
import { MCP_PAGE_PATH } from '@/lib/site-links';
import { PixelIcon } from '@/components/kbk/icons';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { SafeImg } from '@/components/ui/SafeImg';
import { formatArtistDisplay, trackTag } from '@/lib/track-display';
import { packAccent, packTags } from '@/lib/pack-tags';
import { cache } from 'react';

/**
 * Öffentliche Profilseite /profile/[username].
 *
 * Umbau 30.11.2026 (Funde 50, 51, 53, 55): EIN Aufbau für alle Profile, auch
 * für Boomy (vorher eigene Komponente mit runden Ecken, anderen Abschnitten
 * und anderem Datum). Kopf mit Rollen-Tags aus derselben Quelle wie die
 * Pack-Karten (lib/pack-tags), Genres aus den Pools der öffentlichen Tracks
 * (wie /artists), eine Symbolreihe mit aria-label und title, darunter Tracks
 * (Hauptkünstler oder feat., gezählt wie der Künstler-Filter der Bibliothek)
 * und Beiträge. Bio und Beiträge kommen unverändert aus der Datenbank.
 */

interface PageProps {
  params: Promise<{ username: string }>;
}

const TRACK_LIMIT = 10;

/**
 * Nutzer per Benutzernamen laden: EIN Loader für Metadaten und Seite
 * (`cache()` gilt je Anfrage).
 */
const ladeNutzer = cache(async (username: string) =>
  prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      displayName: true,
      bio: true,
      avatarUrl: true,
      role: true,
      socialSoundcloud: true,
      socialInstagram: true,
      socialTelegram: true,
      socialWebsite: true,
      twitchChannel: true,
      createdAt: true,
      wallPosts: {
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, content: true, createdAt: true },
      },
      // Verifiziertes Discord-Linking (ADR-005 F): nur der Anzeigename.
      linkedAccounts: {
        where: { provider: 'discord' },
        select: { providerName: true },
      },
    },
  })
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  const t = await getTranslations('meta.profile');

  const user = await ladeNutzer(username);

  if (!user) return { title: t('notFoundTitle') };

  const name = user.displayName || user.username;
  // Boomy: feste Beschreibung statt DB-Bio.
  const description = isBotUser(user.username)
    ? t('boomyDescription')
    : user.bio || t('description', { name });
  return {
    title: t('title', { name }),
    description,
    openGraph: { title: t('ogTitle', { name }), description },
  };
}

export default async function ProfilePage({ params }: PageProps) {
  const { username } = await params;
  const session = await auth();
  const t = await getTranslations('profile');
  const tTags = await getTranslations('home.wolfpack');
  const tPlayer = await getTranslations('player');
  // Datumsangaben in der gewählten Sprache (Cookie), nicht in der des Servers.
  const locale = await getLocale();
  const isOwnProfile = session?.user?.username === username;

  const user = await ladeNutzer(username);
  if (!user) notFound();

  const isBoomy = isBotUser(user.username);

  // Tracks als Hauptkünstler ODER feat.: dieselbe Menge wie der
  // Künstler-Filter der Bibliothek, damit die Zahlen übereinstimmen (Fund 34).
  const trackWhere = {
    isPublic: true,
    OR: [{ artistId: user.id }, { featuringArtistId: user.id }],
  };
  const [tracks, trackCount, poolGenres] = await Promise.all([
    prisma.track.findMany({
      where: trackWhere,
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: TRACK_LIMIT,
      select: {
        title: true,
        slug: true,
        genre: true,
        trackType: true,
        coverUrl: true,
        soundcloudArtwork: true,
        aiDisclosure: true,
        publishedAt: true,
        createdAt: true,
        artist: { select: { username: true, displayName: true } },
        featuringArtist: { select: { username: true, displayName: true } },
        artistProfile: { select: { name: true } },
      },
    }),
    prisma.track.count({ where: trackWhere }),
    // Genres wie auf den Pack-Karten: aus den Pools der öffentlichen Tracks.
    prisma.pool.findMany({
      where: { tracks: { some: { track: trackWhere } } },
      select: { genre: true },
    }),
  ]);

  const genres = Array.from(
    new Set(poolGenres.map((p) => p.genre).filter((g): g is string => Boolean(g)).map((g) => normalizeGenre(g))),
  ).sort();

  const accent = packAccent(user);
  const tags = packTags(user);
  const displayName = user.displayName || user.username;
  const discordHandle = user.linkedAccounts[0]?.providerName ?? null;
  const memberSince = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(user.createdAt);
  const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

  // Symbolreihe: Bibliothek des Künstlers, Radio, Kanäle. Nur Symbole, das
  // Wort steht in aria-label und title; der Agent-Knopf trägt sein Wort.
  const links: Array<{ href: string; icon: string; label: string; external?: boolean }> = [];
  if (trackCount > 0) {
    links.push({ href: `/library?artist=${encodeURIComponent(user.username)}`, icon: 'vinyl', label: t('linkLibrary') });
  }
  if (isBoomy) {
    links.push({ href: '/', icon: 'broadcastTower', label: t('linkRadio') });
    links.push({ href: DISCORD_INVITE_URL, icon: 'discordLogo', label: 'Discord', external: true });
  }
  if (user.socialSoundcloud) {
    links.push({ href: user.socialSoundcloud, icon: 'waveform', label: 'SoundCloud', external: true });
  }
  if (user.socialInstagram) {
    links.push({ href: user.socialInstagram, icon: 'instagramLogo', label: 'Instagram', external: true });
  }
  if (user.socialTelegram) {
    const tg = user.socialTelegram.startsWith('http')
      ? user.socialTelegram
      : `https://t.me/${user.socialTelegram.replace('@', '')}`;
    links.push({ href: tg, icon: 'send', label: 'Telegram', external: true });
  }
  if (user.socialWebsite) {
    links.push({ href: user.socialWebsite, icon: 'link', label: t('linkWebsite'), external: true });
  }
  if (user.twitchChannel) {
    links.push({ href: `https://www.twitch.tv/${user.twitchChannel}`, icon: 'camera', label: 'Twitch', external: true });
  }

  // Avatar: eigenes Bild, sonst Boomy das Bot-Symbol, der Chef das Logo.
  const avatarSrc = user.avatarUrl || (!isBoomy && user.role === 'ADMIN' ? '/images/logo-4flow.png' : null);
  const avatarFallback = <PixelIcon name={isBoomy ? 'bot' : 'user'} size={48} alt="" />;

  const tagStyle = (color: string): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: 'var(--font-mono)',
    fontSize: 10,
    fontWeight: 700,
    color,
    border: `1px solid ${color}80`,
    padding: '3px 8px',
    letterSpacing: '0.15em',
    whiteSpace: 'nowrap',
  });

  const iconLinkStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 44,
    minHeight: 44,
    padding: '0 12px',
    border: `1px solid ${accent}55`,
    background: 'rgba(0,0,0,0.35)',
    color: '#fff',
    textDecoration: 'none',
    fontFamily: 'var(--font-display)',
    fontWeight: 900,
    fontSize: 11,
    letterSpacing: '0.1em',
  };

  const headingStyle: React.CSSProperties = {
    fontFamily: 'var(--font-display)',
    fontSize: 18,
    fontWeight: 900,
    color: '#fff',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    margin: '0 0 14px',
  };

  return (
    <section className="kbk-seitenraster">
      {/* Kopf */}
      <div
        className="kbk-obsidian framed"
        style={{ ...obsidianFrameVars(accent), padding: 28, marginBottom: 24 }}
      >
        <div style={{ display: 'flex', gap: 22, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div
            style={{
              width: 96,
              height: 96,
              flexShrink: 0,
              background: 'rgba(0,0,0,0.4)',
              border: `2px solid ${accent}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <SafeImg
              px={96}
              eager
              src={avatarSrc}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              fallback={avatarFallback}
            />
          </div>

          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(24px, 4vw, 40px)',
                fontWeight: 900,
                color: '#fff',
                letterSpacing: '0.01em',
                margin: 0,
                textTransform: 'uppercase',
                lineHeight: 1.05,
              }}
            >
              {displayName}
            </h1>

            {/* Rollen-Tags (wie Pack-Karten), dann Genres aus den Daten */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {tags.map((tag) => (
                <span key={tag.key} style={tagStyle(tag.color)}>
                  {tag.ai && <PixelIcon name="bot" size={12} alt="" />}
                  {tTags(tag.key)}
                </span>
              ))}
              {genres.map((g) => (
                <span key={g} style={tagStyle(genreAccent(g) ?? '#fff')}>
                  {g.toUpperCase()}
                </span>
              ))}
              {discordHandle && (
                <span style={tagStyle('#5865F2')} title={t('discordVerifiedTitle')}>
                  <PixelIcon name="discordLogo" size={12} alt="" />
                  {discordHandle}
                </span>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 14,
                marginTop: 12,
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: 'rgba(255,255,255,0.6)',
                letterSpacing: '0.05em',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <PixelIcon name="calendar" size={14} alt="" /> {t('memberSince', { date: memberSince })}
              </span>
              {trackCount > 0 && (
                <span
                  title={t('tracksReleased', { count: trackCount })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <PixelIcon name="vinyl" size={14} alt="" />
                  <span aria-hidden="true">{trackCount}</span>
                  <span className="sr-only">{t('tracksReleased', { count: trackCount })}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Boomy: kurzer Text aus dem Katalog; sonst die Bio aus der Datenbank */}
        {(isBoomy || user.bio) && (
          <p
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              color: 'rgba(255,255,255,0.8)',
              lineHeight: 1.65,
              margin: '20px 0 0',
              maxWidth: 760,
            }}
          >
            {isBoomy ? t('boomyAbout') : user.bio}
          </p>
        )}

        {(links.length > 0 || isBoomy || isOwnProfile) && (
          <nav aria-label={displayName} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>
            {links.map((l) =>
              l.external ? (
                <a
                  key={l.href}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={l.label}
                  title={l.label}
                  style={iconLinkStyle}
                >
                  <PixelIcon name={l.icon} size={20} alt="" />
                </a>
              ) : (
                <Link key={l.href} href={l.href} aria-label={l.label} title={l.label} style={iconLinkStyle}>
                  <PixelIcon name={l.icon} size={20} alt="" />
                </Link>
              )
            )}
            {/* Mit Boomy sprechen Agenten: Einstieg zur MCP-Seite. */}
            {isBoomy && (
              <Link href={MCP_PAGE_PATH} aria-label={t('linkAgentAria')} title={t('linkAgentAria')} style={iconLinkStyle}>
                <PixelIcon name="robotRetro" size={20} alt="" /> {t('linkAgent')}
              </Link>
            )}
            {isOwnProfile && (
              <Link href="/settings" aria-label={t('editProfile')} title={t('editProfile')} style={iconLinkStyle}>
                <PixelIcon name="settings" size={20} alt="" />
              </Link>
            )}
          </nav>
        )}
      </div>

      <div className="kbk-profil-raster">
        {/* Tracks */}
        {tracks.length > 0 && (
          <div style={{ minWidth: 0 }}>
            <h2 style={headingStyle}>{t('tracksHeading')}</h2>
            <div className="kbk-obsidian framed">
              {tracks.map((track) => {
                const tag = trackTag(track.aiDisclosure);
                const c = genreAccent(track.genre) ?? '#3FCF4A';
                const date = track.publishedAt ?? track.createdAt;
                return (
                  <Link
                    key={track.slug}
                    href={`/tracks/${track.slug}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      minHeight: 44,
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      textDecoration: 'none',
                      color: '#fff',
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        flexShrink: 0,
                        background: 'rgba(0,0,0,0.4)',
                        border: `1px solid ${c}40`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      <SafeImg
                        px={44}
                        src={track.coverUrl || track.soundcloudArtwork}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        fallback={<PixelIcon name="musicNote" size={18} alt="" style={{ opacity: 0.5 }} />}
                      />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 14,
                          fontWeight: 900,
                          letterSpacing: '0.02em',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {track.title}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          minWidth: 0,
                          marginTop: 2,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10,
                          letterSpacing: '0.08em',
                        }}
                      >
                        <span style={{ color: '#3FCF4A', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {formatArtistDisplay(track)}
                        </span>
                        {tag && (
                          <span
                            style={{
                              flexShrink: 0,
                              background: tag.color,
                              color: '#0A0B0C',
                              padding: '1px 5px',
                              fontWeight: 900,
                              fontSize: 9,
                              letterSpacing: '0.15em',
                            }}
                          >
                            {tag.kind === 'ai' ? tPlayer('tagAi') : tag.label}
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      style={{
                        flexShrink: 0,
                        textAlign: 'right',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        letterSpacing: '0.1em',
                      }}
                    >
                      {track.genre && (
                        <div style={{ color: c, textTransform: 'uppercase' }}>{track.genre}</div>
                      )}
                      <time dateTime={date.toISOString()} style={{ color: 'rgba(255,255,255,0.4)' }}>
                        {dateFormat.format(date)}
                      </time>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Beiträge: Inhalt unverändert aus der Datenbank */}
        {user.wallPosts.length > 0 && (
          <div style={{ minWidth: 0 }}>
            <h2 style={headingStyle}>{t('postsHeading')}</h2>
            <div className="kbk-obsidian framed" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {user.wallPosts.map((post) => (
                <article
                  key={post.id}
                  style={{
                    background: 'rgba(0,0,0,0.4)',
                    padding: '12px 14px',
                    border: '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  <p
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 13,
                      color: 'rgba(255,255,255,0.85)',
                      lineHeight: 1.6,
                      margin: 0,
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {post.content}
                  </p>
                  <time
                    dateTime={post.createdAt.toISOString()}
                    style={{
                      display: 'block',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'rgba(255,255,255,0.4)',
                      letterSpacing: '0.1em',
                      marginTop: 8,
                    }}
                  >
                    {dateFormat.format(post.createdAt)}
                  </time>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
