import DanceSprite from '@/components/kbk/DanceSprite';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import prisma from '@/lib/db';
import { BOT_USERNAMES, normalizeGenre } from '@/lib/constants';
import { getPackMembers } from '@/lib/home-data';
import { freeHumanSlots, packAccent, packGenres, type PackMember } from '@/lib/pack';
import { PUBLIC_HUMAN_TRACK_WHERE } from '@/lib/human-tracks';
import { PackGrid, PackSlotGrid, packLabels } from '@/components/kbk/PackCard';
import { Raster } from '@/components/kbk/Raster';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import { ArtistsLiveStreamCard } from '@/components/twitch/ArtistsLiveStreamCard';
import { SafeImg } from '@/components/ui/SafeImg';

/**
 * /artists: die Seite des Packs.
 *
 * Sichtung 30.11.2026 (Funde 16, 49): dieselben Karten und Daten wie auf der
 * Startseite (PackCard, getPackMembers), dasselbe Seitenraster (Raster) und
 * derselbe weiße Seitenkopf wie die übrigen Seiten. Hörprobe und
 * Profil-Knopf sind entfallen: die ganze Karte ist der Link zum Profil.
 *
 * Unter dem Pack stehen die freien Plätze für menschliche Mitglieder
 * (Entscheidung E-2): je Genre des Packs einer, solange dort kein öffentlicher
 * menschlicher Track von außerhalb des Packs läuft. Sie führen zur Bewerbung
 * auf /plan.
 *
 * Darunter, falls vorhanden: weitere Künstler mit öffentlichen Tracks (CREW),
 * die Extended Family (ADR-041) und wer gerade live ist.
 */

// Dynamisch, damit Crew und Live-Status aus der DB kommen.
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

const publicTrackGenres = {
  where: { isPublic: true },
  select: { poolTracks: { select: { pool: { select: { genre: true } } } } },
} as const;

/** Weitere Künstler mit öffentlichen Tracks, die nicht zum Pack gehören. */
async function loadCrew(pack: PackMember[]): Promise<PackMember[]> {
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      artistTracks: { some: { isPublic: true } },
      username: { notIn: [...pack.map((m) => m.username), ...BOT_USERNAMES] },
    },
    select: {
      username: true,
      displayName: true,
      avatarUrl: true,
      role: true,
      artistTracks: publicTrackGenres,
    },
    orderBy: { createdAt: 'asc' },
  });
  return users.map((u, i) => {
    const genres = new Set<string>();
    for (const tr of u.artistTracks) {
      for (const pt of tr.poolTracks) if (pt.pool?.genre) genres.add(normalizeGenre(pt.pool.genre));
    }
    const m = { username: u.username, name: u.displayName?.trim() || u.username, avatarUrl: u.avatarUrl, role: u.role, isBot: false };
    return { ...m, genres: packGenres(genres), accent: packAccent(m, i + 1) };
  });
}

/**
 * Genres, in denen schon ein öffentlicher menschlicher Track von außerhalb des
 * Packs läuft: von einem anderen Konto oder unter einem externen
 * Künstlerprofil (ADR-041, von Flow hochgeladen). Menschliche Tracks der
 * Pack-Mitglieder selbst besetzen keinen Platz.
 */
async function loadHumanGenres(pack: PackMember[]): Promise<string[]> {
  const tracks = await prisma.track.findMany({
    where: {
      ...PUBLIC_HUMAN_TRACK_WHERE,
      OR: [
        { artistProfileId: { not: null } },
        { artist: { username: { notIn: [...pack.map((m) => m.username), ...BOT_USERNAMES] } } },
      ],
    },
    select: { genre: true, poolTracks: { select: { pool: { select: { genre: true } } } } },
  });
  const genres = new Set<string>();
  for (const tr of tracks) {
    if (tr.genre) genres.add(normalizeGenre(tr.genre));
    for (const pt of tr.poolTracks) if (pt.pool?.genre) genres.add(normalizeGenre(pt.pool.genre));
  }
  return [...genres];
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
  const tPlayer = await getTranslations('player');
  const tPub = await getTranslations('artistsPublic');
  let pack: PackMember[] = [];
  try {
    pack = await getPackMembers();
  } catch (err) {
    console.error('/artists: Pack-Abfrage fehlgeschlagen:', err);
  }
  const [crew, extendedFamily, humanGenres] = await Promise.all([
    loadCrew(pack).catch(() => [] as PackMember[]),
    loadExtendedFamily().catch(() => []),
    // Im Zweifel kein freier Platz: null blendet die Reihe aus.
    loadHumanGenres(pack).catch(() => null),
  ]);
  const freeSlots = humanGenres ? freeHumanSlots(pack.flatMap((m) => m.genres), humanGenres) : [];
  const labels = packLabels(tTags as never, tPlayer('tagAi'));

  return (
    <Raster as="section" style={{ paddingBlock: '40px 80px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, marginBottom: 20 }}>
        <SectionTitle level={1} title={t('title')} />
        {/* HOVER + VOLT feiern in der Leerstelle rechts vom Titel, neutral,
            ohne Rahmen und Linien (Design-Regel 12.07.). */}
        <div style={{ display: 'flex', gap: 18 }}>
          <DanceSprite name="robo-hover" size={48} bobDelayMs={-300} />
          <DanceSprite name="robo-volt" size={52} bobDelayMs={-900} />
        </div>
      </div>

      {pack.length === 0 ? <p className="kbk-leer">{tTags('packEmpty')}</p> : <PackGrid members={pack} labels={labels} />}

      <PackSlotGrid genres={freeSlots} labelOf={(genre) => t('freeSlot', { genre })} />

      {crew.length > 0 && (
        <section style={{ marginTop: 40 }}>
          <SectionLabel label={t('crewLabel')} color={GREEN} />
          <PackGrid members={crew} labels={labels} />
        </section>
      )}

      {/* Extended Family: externe Künstler mit eigenem ArtistProfile
          (ADR-041). Nur rendern, wenn veröffentlichte Profile existieren. */}
      {extendedFamily.length > 0 && (
        <section style={{ marginTop: 40 }}>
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
      <div style={{ marginTop: 40 }}>
        <ArtistsLiveStreamCard header={<SectionLabel label={t('liveStreamsLabel')} color={RED} />} />
      </div>
    </Raster>
  );
}
