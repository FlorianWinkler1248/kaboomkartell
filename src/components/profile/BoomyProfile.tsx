import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { SafeImg } from '@/components/ui/SafeImg';
import { PixelIcon } from '@/components/kbk/icons';
import { DISCORD_INVITE_URL } from '@/lib/constants';
import { MCP_PAGE_PATH } from '@/lib/site-links';

/**
 * BoomyProfile — Sonderprofil für Boomy.
 *
 * Umbau 29.11.2026 (L6): Boomy ist KI-Persönlichkeit, Mitglied und Verwalter
 * des KBK und produziert Lieder mit 4Flow. Die Seite zeigt nur noch:
 * Kopf (Name, Tags, seit, Track-Zahl), einen Kurzblock in drei Sätzen,
 * eine Symbolreihe (Radio, Bibliothek, Discord, Agent), seine Tracks und
 * seine letzten Ansagen (Wall-Posts aus der DB, unverändert ausgegeben).
 *
 * Wird aus profile/[username]/page.tsx aufgerufen, wenn
 * isBotUser(user.username) === true.
 */

interface BoomyProfileProps {
  user: {
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
    createdAt: Date;
    socialSoundcloud: string | null;
    artistTracks: Array<{
      title: string;
      slug: string;
      genre: string | null;
      trackType: string;
      coverUrl: string | null;
      soundcloudArtwork: string | null;
      // Wenn gesetzt, ist Boomy hier nur als Featuring-Artist —
      // Hauptartist (z.B. 4Flow auf Hardphonk-Sets) erscheint als „feat. X".
      featuringMain?: { username: string; displayName: string | null } | null;
    }>;
    wallPosts: Array<{
      id: string;
      content: string;
      createdAt: Date;
    }>;
  };
  totalTrackCount: number;
}

const BOOMY_PURPLE = '#8B5CF6';
const GREEN = '#3FCF4A';
const YELLOW = '#F5D02E';

const headingStyle: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 800,
  margin: '0 0 12px 0',
  color: '#fff',
  letterSpacing: '0.08em',
};

const iconLinkStyle: React.CSSProperties = {
  ...obsidianFrameVars(BOOMY_PURPLE),
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  minWidth: 44,
  minHeight: 44,
  padding: '0 12px',
  borderRadius: 10,
  color: '#fff',
  textDecoration: 'none',
  fontFamily: 'var(--font-display)',
  fontWeight: 900,
  fontSize: 11,
  letterSpacing: '0.1em',
};

export default async function BoomyProfile({ user, totalTrackCount }: BoomyProfileProps) {
  const t = await getTranslations('boomy.profile');
  const tTags = await getTranslations('home.wolfpack');
  const locale = await getLocale();
  const displayName = user.displayName || user.username;
  const memberSince = new Date(user.createdAt).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  // Rollen-Tags wie auf der Startseite und auf /artists (ein Wort je Sache).
  const tags = [
    { label: tTags('tagAi'), color: BOOMY_PURPLE, ai: true },
    { label: tTags('tagMember'), color: GREEN, ai: false },
    { label: tTags('tagSteward'), color: YELLOW, ai: false },
  ];

  // Symbolreihe: Ziele ersetzen die alten Blöcke „Wo du mich findest" und
  // „Verbinden". Nur der Agent-Knopf trägt ein Wort.
  const links: Array<{ href: string; icon: string; label: string; external?: boolean }> = [
    { href: '/', icon: 'broadcastTower', label: t('linkRadio') },
    { href: '/library?artist=boomy', icon: 'vinyl', label: t('linkLibrary') },
    { href: DISCORD_INVITE_URL, icon: 'discordLogo', label: 'Discord', external: true },
  ];
  if (user.socialSoundcloud) {
    links.push({ href: user.socialSoundcloud, icon: 'waveform', label: 'SoundCloud', external: true });
  }

  return (
    <div
      style={{
        maxWidth: 880,
        margin: '0 auto',
        padding: '32px 16px 56px',
      }}
    >
      {/* Kopf */}
      <section
        className="kbk-obsidian framed"
        style={{
          ...obsidianFrameVars(BOOMY_PURPLE),
          padding: 28,
          borderRadius: 18,
          marginBottom: 20,
        }}
      >
        <div className="boomy-hero-grid">
          <div
            className="kbk-obsidian polished"
            style={{
              ...obsidianFrameVars(BOOMY_PURPLE),
              width: 'clamp(96px, 16vw, 140px)',
              height: 'clamp(96px, 16vw, 140px)',
              borderRadius: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              justifySelf: 'center',
            }}
          >
            {user.avatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.avatarUrl}
                alt=""
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <PixelIcon name="bot" size={64} alt="" />
            )}
          </div>

          <div style={{ minWidth: 0 }}>
            <h1
              className="font-heading"
              style={{
                fontSize: 'clamp(28px, 5vw, 52px)',
                fontWeight: 900,
                margin: 0,
                background: 'linear-gradient(135deg,#E5DAFF 0%,#B69DFF 45%,#7B5CFF 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                color: 'transparent',
                letterSpacing: '0.02em',
                lineHeight: 1.05,
              }}
            >
              {displayName}
            </h1>

            <div className="boomy-tag-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {tags.map((tag) => (
                <span
                  key={tag.label}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    fontWeight: 700,
                    color: tag.color,
                    border: `1px solid ${tag.color}80`,
                    padding: '3px 8px',
                    letterSpacing: '0.15em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tag.ai && <PixelIcon name="bot" size={12} alt="" />}
                  {tag.label}
                </span>
              ))}
            </div>

            <div
              className="boomy-tag-row"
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
              {totalTrackCount > 0 && (
                <span
                  title={t('tracksReleased', { count: totalTrackCount })}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <PixelIcon name="vinyl" size={14} alt="" />
                  <span aria-hidden="true">{totalTrackCount}</span>
                  <span className="sr-only">{t('tracksReleased', { count: totalTrackCount })}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <p
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 14,
            color: 'rgba(255,255,255,0.85)',
            lineHeight: 1.7,
            margin: '20px 0 0 0',
          }}
        >
          {t('about')}
        </p>

        {/* Symbolreihe */}
        <nav
          aria-label={displayName}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 18 }}
        >
          {links.map((l) =>
            l.external ? (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={l.label}
                title={l.label}
                className="kbk-obsidian polished"
                style={iconLinkStyle}
              >
                <PixelIcon name={l.icon} size={20} alt="" />
              </a>
            ) : (
              <Link
                key={l.href}
                href={l.href}
                aria-label={l.label}
                title={l.label}
                className="kbk-obsidian polished"
                style={iconLinkStyle}
              >
                <PixelIcon name={l.icon} size={20} alt="" />
              </Link>
            )
          )}
          {/* Mit Boomy sprechen Agenten: Einstieg zur MCP-Seite. */}
          <Link
            href={MCP_PAGE_PATH}
            aria-label={t('linkAgentAria')}
            title={t('linkAgentAria')}
            className="kbk-obsidian polished"
            style={iconLinkStyle}
          >
            <PixelIcon name="robotRetro" size={20} alt="" /> {t('linkAgent')}
          </Link>
        </nav>
      </section>

      {/* Tracks */}
      {user.artistTracks.length > 0 && (
        <section
          className="kbk-obsidian framed"
          style={{
            ...obsidianFrameVars(BOOMY_PURPLE),
            padding: 22,
            borderRadius: 16,
            marginBottom: 20,
          }}
        >
          <h2 className="font-heading" style={headingStyle}>
            {t('tracksHeading')}
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {user.artistTracks.map((track) => (
              <Link
                key={track.slug}
                href={`/tracks/${track.slug}`}
                className="boomy-track-row"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  textDecoration: 'none',
                  color: '#fff',
                  background: 'rgba(139,92,246,0.04)',
                  transition: 'background 0.15s',
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 8,
                    overflow: 'hidden',
                    flexShrink: 0,
                    background: 'rgba(0,0,0,0.4)',
                    border: '1px solid rgba(139,92,246,0.18)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SafeImg
                    src={track.coverUrl || track.soundcloudArtwork}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    fallback={<PixelIcon name="musicNote" size={18} alt="" style={{ opacity: 0.5 }} />}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: '#fff',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {track.title}
                  </div>
                  {(track.genre || track.featuringMain) && (
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10.5,
                        color: 'rgba(255,255,255,0.5)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                      }}
                    >
                      {track.genre}
                      {track.featuringMain && (
                        <>
                          {track.genre ? ' · ' : ''}
                          <span style={{ color: '#B69DFF' }}>
                            {t('featWith', {
                              name:
                                track.featuringMain.displayName ||
                                track.featuringMain.username,
                            })}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
                {track.trackType === 'SOUNDCLOUD' && (
                  <span
                    style={{
                      fontSize: 9.5,
                      fontWeight: 800,
                      color: '#FB923C',
                      background: 'rgba(251,146,60,0.12)',
                      padding: '2px 6px',
                      borderRadius: 999,
                      letterSpacing: '0.06em',
                    }}
                  >
                    SC
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Zuletzt: Wall-Posts, Inhalt unverändert aus der DB */}
      {user.wallPosts.length > 0 && (
        <section
          className="kbk-obsidian framed"
          style={{
            ...obsidianFrameVars(BOOMY_PURPLE),
            padding: 22,
            borderRadius: 16,
          }}
        >
          <h2 className="font-heading" style={headingStyle}>
            {t('wallHeading')}
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {user.wallPosts.map((post) => (
              <div
                key={post.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'rgba(139,92,246,0.06)',
                  border: '1px solid rgba(139,92,246,0.15)',
                }}
              >
                <p
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 13,
                    color: 'rgba(255,255,255,0.78)',
                    lineHeight: 1.55,
                    margin: 0,
                    whiteSpace: 'pre-line',
                  }}
                >
                  {post.content}
                </p>
                <p
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10.5,
                    color: 'rgba(255,255,255,0.4)',
                    margin: '8px 0 0 0',
                    letterSpacing: '0.05em',
                  }}
                >
                  {new Date(post.createdAt).toLocaleDateString(locale, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Layout: Kopf einspaltig (Mobil), ab Tablet zweispaltig */}
      <style>{`
        .boomy-hero-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 20px;
          align-items: center;
          text-align: center;
        }
        .boomy-hero-grid .boomy-tag-row {
          justify-content: center;
        }
        .boomy-track-row:hover {
          background: rgba(139,92,246,0.12) !important;
        }
        @media (min-width: 768px) {
          .boomy-hero-grid {
            grid-template-columns: auto 1fr;
            text-align: left;
            gap: 28px;
          }
          .boomy-hero-grid > div:first-child {
            justify-self: start !important;
          }
          .boomy-hero-grid .boomy-tag-row {
            justify-content: flex-start;
          }
        }
      `}</style>
    </div>
  );
}
