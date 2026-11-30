import DanceSprite from '@/components/kbk/DanceSprite';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import prisma from '@/lib/db';
import { isBotUser, BOOMY_CONFIG, normalizeGenre, genreAccent } from '@/lib/constants';
import ArtistHoverCard, { type CardTag } from '@/components/artists/ArtistHoverCard';
import { ArtistsLiveStreamCard } from '@/components/twitch/ArtistsLiveStreamCard';
import { SafeImg } from '@/components/ui/SafeImg';
import { NEWEST_TRACK_ORDER } from '@/lib/track-order';

/**
 * /artists — die Seite des Packs (Umbau 29.11.2026).
 *
 * Je Mitglied eine Karte: Name, Rollen als Tags, Genres als Tags, Zahl
 * veröffentlichter Tracks, Hörprobe, Profil-Link. Biografie, KBK-Erklärung
 * und Vision sind entfallen (Biografie gekürzt auf /about, Vision auf /plan).
 *
 * Rollen-Tags nutzen dieselben Schlüssel wie die Startseite
 * (home.wolfpack.roleChief/tagAi/tagMember/tagSteward), damit es je Sache
 * ein Wort gibt.
 */

// Page muss dynamisch gerendert werden, damit Hörprobe und Track-Zahlen live
// aus der DB kommen.
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.artists');
  return {
    title: t('title'),
    description: t('description'),
    openGraph: {
      title: t('ogTitle'),
      description: t('description'),
    },
  };
}

interface ArtistData {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: string;
  trackCount: number;
  genres: string[];
  /** Stream-URL des neuesten öffentlichen LOCAL-Tracks für die Hörprobe. */
  snippetUrl: string | null;
}

const publicTrackGenres = {
  where: { isPublic: true },
  select: { poolTracks: { select: { pool: { select: { genre: true } } } } },
} as const;

async function loadArtists() {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { artistTracks: { some: { isPublic: true } } },
        { username: BOOMY_CONFIG.username },
        { role: 'ADMIN' },
      ],
      isActive: true,
    },
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarUrl: true,
      role: true,
      // Featuring mitzählen: Boomys Lieder laufen oft als feat. unter 4Flow.
      _count: {
        select: {
          artistTracks: { where: { isPublic: true } },
          featuringTracks: { where: { isPublic: true } },
        },
      },
      // Genres aus den Pools, in denen die öffentlichen Tracks liegen
      // (gleiche Quelle wie die Wolfpack-Karten auf der Startseite).
      artistTracks: publicTrackGenres,
      featuringTracks: publicTrackGenres,
    },
    orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
  });

  // Hörprobe: neuester öffentlicher LOCAL-Track je Artist.
  const snippets = await prisma.track.findMany({
    where: { artistId: { in: users.map((u) => u.id) }, isPublic: true, trackType: 'LOCAL' },
    // Neueste zuerst, Gleichstand und leeres publishedAt über createdAt (lib/track-order.ts).
    orderBy: NEWEST_TRACK_ORDER,
    distinct: ['artistId'],
    select: { id: true, artistId: true },
  });
  const snippetByArtist = new Map(snippets.map((s) => [s.artistId, s.id]));

  return users.map((u): ArtistData => {
    const genreSet = new Set<string>();
    for (const tr of [...u.artistTracks, ...u.featuringTracks]) {
      for (const pt of tr.poolTracks) {
        // normalizeGenre: Altwert „Hardtek" erscheint als „Tekno".
        if (pt.pool?.genre) genreSet.add(normalizeGenre(pt.pool.genre));
      }
    }
    const snippetId = snippetByArtist.get(u.id);
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      role: u.role,
      trackCount: u._count.artistTracks + u._count.featuringTracks,
      genres: Array.from(genreSet).sort(),
      snippetUrl: snippetId ? `/api/tracks/${snippetId}/stream` : null,
    };
  });
}

// Extended Family (ADR-041): externe Künstler mit veröffentlichtem
// ArtistProfile — kuratiert von Flow, verlinkt auf /artists/[slug].
async function loadExtendedFamily() {
  return prisma.artistProfile.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      slug: true,
      name: true,
      bio: true,
      avatarUrl: true,
    },
  });
}

const GREEN = '#3FCF4A';
const RED = '#E63B2E';
const YELLOW = '#F5D02E';
// Lila wie das KI-Tag im Mini-Player und auf der Startseite.
const AI_PURPLE = '#8B5CF6';

function SectionLabel({ label, color }: { label: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginBottom: 16 }}>
      <h2
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          color,
          letterSpacing: '0.2em',
          fontWeight: 700,
          whiteSpace: 'nowrap',
          margin: 0,
        }}
      >
        {label}
      </h2>
      <div style={{ flex: 1, height: 1, background: `linear-gradient(90deg, ${color}40, transparent)` }} />
    </div>
  );
}

export default async function PackPage() {
  const t = await getTranslations('artists');
  const tTags = await getTranslations('home.wolfpack');
  const tPub = await getTranslations('artistsPublic');
  const [artists, extendedFamily] = await Promise.all([loadArtists(), loadExtendedFamily()]);
  const founder = artists.find((a) => a.role === 'ADMIN');
  const aiResident = artists.find((a) => isBotUser(a.username));
  const externals = artists.filter((a) => a.id !== founder?.id && a.id !== aiResident?.id);

  const tagsFor = (a: ArtistData): CardTag[] => {
    if (isBotUser(a.username)) {
      return [
        { label: tTags('tagAi'), color: AI_PURPLE, ai: true },
        { label: tTags('tagMember'), color: GREEN },
        { label: tTags('tagSteward'), color: YELLOW },
      ];
    }
    if (a.role === 'ADMIN') return [{ label: tTags('roleChief'), color: YELLOW }];
    if (a.role === 'HELFER') return [{ label: tTags('roleMod'), color: YELLOW }];
    return [{ label: tTags('roleArtist'), color: GREEN }];
  };
  const genresFor = (a: ArtistData) =>
    a.genres.map((g) => ({ name: g, color: genreAccent(g) ?? '#fff' }));

  const cardProps = (a: ArtistData, accent: string, index: number) => ({
    username: a.username,
    name: a.displayName || a.username,
    accent,
    avatarUrl: a.avatarUrl,
    tags: tagsFor(a),
    genres: genresFor(a),
    snippetUrl: a.snippetUrl,
    trackCount: a.trackCount,
    index,
  });

  return (
    <main style={{ padding: '40px 24px', maxWidth: 880, marginInline: 'auto' }}>
      {/* HOVER + VOLT feiern in der Leerstelle rechts vom Titel — neutral,
          ohne Rahmen/Linien (Design-Regel 12.07.). */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 18, marginTop: -6, marginBottom: 4 }}>
        <DanceSprite name="robo-hover" size={48} bobDelayMs={-300} />
        <DanceSprite name="robo-volt" size={52} bobDelayMs={-900} />
      </div>

      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(34px, 6vw, 56px)',
          fontWeight: 900,
          letterSpacing: '-0.02em',
          lineHeight: 0.95,
          color: GREEN,
          textShadow: `0 0 30px ${GREEN}`,
          margin: '0 0 32px',
          textTransform: 'uppercase',
        }}
      >
        {t('title')}
      </h1>

      {/* Mitglieder: 4Flow und Boomy */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 12,
          marginBottom: 40,
        }}
      >
        {founder && <ArtistHoverCard {...cardProps(founder, YELLOW, 0)} />}
        {aiResident && <ArtistHoverCard {...cardProps(aiResident, AI_PURPLE, 1)} />}
      </div>

      {/* Crew: weitere Artists mit öffentlichen Tracks */}
      {externals.length > 0 && (
        <section style={{ marginBottom: 40 }}>
          <SectionLabel label={t('crewLabel')} color={GREEN} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 12,
            }}
          >
            {externals.map((a, i) => (
              <ArtistHoverCard key={a.id} {...cardProps(a, GREEN, i + 2)} />
            ))}
          </div>
        </section>
      )}

      {/* Extended Family — externe Künstler mit eigenem ArtistProfile
          (ADR-041). Nur rendern, wenn veröffentlichte Profile existieren. */}
      {extendedFamily.length > 0 && (
        <section style={{ marginBottom: 40 }}>
          <SectionLabel label={tPub('extendedFamilyTitle')} color={GREEN} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 12,
            }}
          >
            {extendedFamily.map((profile) => (
              <Link
                key={profile.id}
                href={`/artists/${profile.slug}`}
                className="kbk-obsidian polished"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  minHeight: 72,
                  textDecoration: 'none',
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    flexShrink: 0,
                    borderRadius: '50%',
                    overflow: 'hidden',
                    border: `1px solid ${GREEN}55`,
                    background: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <SafeImg
                    src={profile.avatarUrl}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    fallback={
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontFamily: 'var(--font-display)',
                          fontSize: 20,
                          fontWeight: 900,
                          color: GREEN,
                        }}
                      >
                        {profile.name.charAt(0).toUpperCase()}
                      </div>
                    }
                  />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 14,
                      fontWeight: 900,
                      color: '#fff',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {profile.name}
                  </div>
                  {/* Erste Bio-Zeile als Teaser */}
                  {profile.bio && (
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        color: 'rgba(255,255,255,0.55)',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                        marginTop: 3,
                      }}
                    >
                      {profile.bio.split('\n')[0]}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Live (Twitch-Live-Status). Die Karte rendert Abschnitt, Anker #live
          (Ziel des Live-Banners) und Überschrift nur, solange jemand live ist. */}
      <ArtistsLiveStreamCard header={<SectionLabel label={t('liveStreamsLabel')} color={RED} />} />
    </main>
  );
}
