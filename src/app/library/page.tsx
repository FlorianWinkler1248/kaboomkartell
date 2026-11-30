import DanceSprite from '@/components/kbk/DanceSprite';
import MusicTabs from '@/components/kbk/MusicTabs';
import prisma from '@/lib/db'
import { genreAccent, genreDbValues, normalizeGenre, toGenre } from '@/lib/constants'
import { formatTime } from '@/lib/utils'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import type { Prisma } from '@/generated/prisma/client'
import { IcoTrack, PixelIcon } from '@/components/kbk/icons'
import LibraryFilters from './LibraryFilters'
import { SafeImg } from '@/components/ui/SafeImg'
import { LibraryQueue, LibraryRowPlay, LibraryPlayAll } from './LibraryPlay'
import { formatArtistDisplay, trackTag } from '@/lib/track-display'
import { PUBLIC_HUMAN_TRACK_WHERE, humanFilterActive, showHumanContent } from '@/lib/human-tracks'
import { countPublicHumanTracks } from '@/lib/human-tracks-db'
import type { PlayerTrack } from '@/types'

// next-intl-Translator-Typ für die Pagination-Sub-Component (library-Namespace).
type LibraryT = Awaited<ReturnType<typeof getTranslations<'library'>>>;

/**
 * Oeffentliche Song-Bibliothek — /library.
 *
 * v2.24 (03.05.2026): Pagination + Filter + Sort. Alles SSR via
 * searchParams — bookmarkbar, share-bar, kein client-state. Filter-UI ist
 * eine kleine Client-Component (instant URL-update via router.push).
 *
 * URL-Schema:
 *   /library?page=2&sort=alphabetical&genre=phonk&pool=hardphonk-sessions&artist=4flow&human=1
 *
 * `human=1` (Mensch-Filter) wirkt und erscheint nur, wenn es mindestens einen
 * öffentlichen menschlichen Track gibt (human-tracks.ts); sonst ignoriert.
 *
 * Pagination: 25 Tracks pro Page.
 */

// force-dynamic: Library liest Tracks live aus der DB.
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.library');
  return {
    title: t('title'),
    description: t('description'),
  };
}

const PAGE_SIZE = 25;

// Spalten: Track | Genre | BPM | Dauer | Abspielen. Am Handy bleiben Track
// und Abspielen (globals.css, .kbk-library-row).
const LIBRARY_COLUMNS = 'minmax(0, 1fr) 7rem 4rem 4.5rem 5rem';

// Genre → Akzentfarbe aus der einen Quelle (constants.genreAccent), dieselbe
// wie auf Track-Seite und Pack-Karten. Unbekannt = Venom-Green.
function genreColor(genre: string | null): string {
  return genreAccent(genre) ?? '#3FCF4A'
}

type SortKey = 'newest' | 'oldest' | 'alphabetical' | 'plays';

function parseSort(s: string | undefined): SortKey {
  if (s === 'oldest' || s === 'alphabetical' || s === 'plays') return s;
  return 'newest';
}

function buildOrderBy(sort: SortKey): Prisma.TrackOrderByWithRelationInput {
  switch (sort) {
    case 'oldest':
      // Tracks ohne publishedAt ans Ende, sonst alt nach jung asc
      return { publishedAt: { sort: 'asc', nulls: 'last' } };
    case 'alphabetical':
      return { title: 'asc' };
    case 'plays':
      return { playCount: 'desc' };
    case 'newest':
    default:
      return { publishedAt: { sort: 'desc', nulls: 'last' } };
  }
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const t = await getTranslations('library');
  const tPlayer = await getTranslations('player');
  const params = await searchParams;
  const pickStr = (key: string): string => {
    const v = params[key];
    if (Array.isArray(v)) return v[0] ?? '';
    return v ?? '';
  };

  const page = Math.max(1, parseInt(pickStr('page') || '1', 10) || 1);
  const sort = parseSort(pickStr('sort'));
  // Normalisiert: alte Links mit ?genre=Hardtek landen auf Tekno.
  const genre = normalizeGenre(pickStr('genre'));
  const poolSlug = pickStr('pool');
  const artistUsername = pickStr('artist');

  // Alte Adressen mit ?pool=<slug>: Die KBK-Pools sind reine Genre-Eimer
  // (phonk, hardtek, …). Bildet der Pool-Name ein Genre ab, führt die Seite
  // auf ?genre=<Genre> um; die Filterleiste kennt dann nur noch den einen
  // Genre-Filter (Fund 30).
  if (poolSlug) {
    const poolRow = await prisma.pool.findUnique({ where: { slug: poolSlug }, select: { name: true } });
    const poolGenre = poolRow ? toGenre(poolRow.name) : null;
    if (poolGenre) {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        const val = Array.isArray(v) ? v[0] : v;
        if (val && k !== 'pool' && k !== 'page' && k !== 'genre') sp.set(k, val);
      }
      sp.set('genre', poolGenre);
      redirect(`/library?${sp.toString()}`);
    }
  }
  const publicHumanCount = await countPublicHumanTracks();
  const humanOnly = humanFilterActive(pickStr('human'), publicHumanCount);

  // Where-Clause aus Filter-Params bauen
  const where: Prisma.TrackWhereInput = {
    isPublic: true,
    // Neuer Wert und Altwert („Tekno" findet auch noch „Hardtek"-Zeilen).
    ...(genre && { genre: { in: genreDbValues(genre) } }),
    ...(artistUsername && {
      OR: [
        { artist: { username: artistUsername } },
        { featuringArtist: { username: artistUsername } },
      ],
    }),
    ...(poolSlug && {
      poolTracks: { some: { pool: { slug: poolSlug } } },
    }),
    ...(humanOnly && PUBLIC_HUMAN_TRACK_WHERE),
  };

  // Filter-Optionen + Tracks parallel laden
  const [tracks, totalCount, genreGroups, allPools, allArtists] = await Promise.all([
    prisma.track.findMany({
      where,
      include: {
        artist: { select: { username: true, displayName: true } },
        featuringArtist: { select: { username: true, displayName: true } },
        // ADR-041: Profil-Name externer Künstler (Anzeige-Priorität)
        artistProfile: { select: { name: true } },
      },
      orderBy: buildOrderBy(sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.track.count({ where }),
    // Genres mit Track-Anzahl (nur öffentliche)
    prisma.track.groupBy({
      by: ['genre'],
      where: { isPublic: true, genre: { not: null } },
      _count: { _all: true },
    }),
    // Alle aktiven Pools mit Track-Anzahl
    prisma.pool.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: { select: { tracks: { where: { track: { isPublic: true } } } } },
      },
      orderBy: { name: 'asc' },
    }),
    // Alle User mit mindestens 1 öffentlichem Track (entweder als Artist oder Featuring)
    prisma.user.findMany({
      where: {
        OR: [
          { artistTracks: { some: { isPublic: true } } },
          { featuringTracks: { some: { isPublic: true } } },
        ],
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        // Gezählt wie gefiltert: Hauptkünstler ODER feat. (Fund 34).
        _count: {
          select: {
            artistTracks: { where: { isPublic: true } },
            featuringTracks: { where: { isPublic: true } },
          },
        },
      },
      orderBy: { username: 'asc' },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasActiveFilters = !!(genre || poolSlug || artistUsername || humanOnly || sort !== 'newest');

  // Direkte Wiedergabe (ADR-041-Nachschlag): Queue = die sichtbaren LOCAL-
  // Tracks dieser Seite, EINMAL serialisiert (LibraryQueue-Context). SC-Tracks
  // spielen weiter über die Detail-Seite (Embed braucht eigene Fläche).
  const playableTracks = tracks.filter((t2) => t2.trackType === 'LOCAL' && t2.duration > 0);
  const queue: PlayerTrack[] = playableTracks.map((t2) => ({
    id: t2.id,
    title: t2.title,
    artist: formatArtistDisplay(t2),
    duration: t2.duration,
    url: `/api/tracks/${t2.id}/stream`,
    coverUrl: t2.coverUrl || undefined,
    isLocal: false,
    aiDisclosure: (t2.aiDisclosure as PlayerTrack['aiDisclosure']) ?? null,
  }));
  const queueIndexById = new Map(queue.map((q, i) => [q.id, i]));

  // Filter-Optionen für LibraryFilters formatieren
  // groupBy läuft an der Genre-Extension vorbei: Altwert „Hardtek" und
  // „Tekno" hier normalisieren und zusammenzählen.
  const genreCounts = new Map<string, number>();
  for (const g of genreGroups) {
    if (!g.genre) continue;
    const name = normalizeGenre(g.genre);
    genreCounts.set(name, (genreCounts.get(name) ?? 0) + g._count._all);
  }
  const genreOptions = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ value: name, label: name, count }));

  const poolOptions = allPools
    .filter((p) => p._count.tracks > 0)
    .map((p) => ({ value: p.slug, label: p.name, count: p._count.tracks }));
  // Pools, die nur Genres abbilden, sind derselbe Filter noch einmal: dann
  // zeigt die Leiste nur den Genre-Filter.
  const genreNames = new Set(genreOptions.map((g) => g.value));
  const poolsAreGenres = poolOptions.every((p) => {
    const g = toGenre(p.label);
    return g !== null && genreNames.has(g);
  });

  // Dieselbe Zählung wie der Filter: ein Track zählt für Hauptkünstler und feat.
  const artistOptions = allArtists
    .map((a) => ({
      value: a.username,
      label: a.displayName || a.username,
      count: a._count.artistTracks + a._count.featuringTracks,
    }))
    .filter((a) => a.count > 0);

  // Helper für Pagination-Links: searchParams ohne page-Override beibehalten
  const buildPageHref = (targetPage: number): string => {
    const sp = new URLSearchParams();
    if (sort !== 'newest') sp.set('sort', sort);
    if (genre) sp.set('genre', genre);
    if (poolSlug) sp.set('pool', poolSlug);
    if (artistUsername) sp.set('artist', artistUsername);
    if (humanOnly) sp.set('human', '1');
    if (targetPage > 1) sp.set('page', String(targetPage));
    const qs = sp.toString();
    return qs ? `/library?${qs}` : '/library';
  };

  return (
    // kbk-falz-reserve: Wenige Treffer machen die Seite am Handy kürzer als
    // das Ladegerüst; ohne Reserve springt die Fußzeile dann ins erste Bild.
    <section className="kbk-falz-reserve kbk-seitenraster">
      <MusicTabs />
      <LibraryQueue tracks={queue}>
      {/* Der Reiter oben nennt die Seite schon; die Überschrift bleibt für
          Vorleser und Suchmaschinen, sichtbar nur einmal (Fund 29). */}
      <h1 className="sr-only">{t('sectionTitle')}</h1>

      {/* Zähler + Alle abspielen */}
      <div
        style={{
          marginTop: 18,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <span
          title={t('trackCount', { count: totalCount })}
          aria-label={t('trackCount', { count: totalCount })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontFamily: 'var(--font-display)',
            fontSize: 13,
            color: '#3FCF4A',
            letterSpacing: '0.15em',
            border: '1px solid rgba(63,207,74,0.4)',
            padding: '4px 10px',
            background: 'rgba(63,207,74,0.08)',
          }}
        >
          <PixelIcon name="vinyl" size={16} alt="" />
          {totalCount}
        </span>
        {/* Direkte Wiedergabe der sichtbaren (gefilterten) Seite */}
        <LibraryPlayAll label={t('playAllLabel')} />
        {/* PUP + GLITCH stoebern in der Leerstelle neben dem Zaehler —
            neutral, ohne Rahmen/Linien (Design-Regel 12.07.). */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 16, alignItems: 'flex-end' }}>
          <DanceSprite name="pup" size={44} bobDelayMs={-400} />
          <DanceSprite name="ai-girl-glitch" size={48} bobDelayMs={-1000} />
        </div>
      </div>

      {/* Filter-Bar (Client-Component für instant URL-update) */}
      <LibraryFilters
        sort={sort}
        genre={genre}
        pool={poolSlug}
        artist={artistUsername}
        genres={genreOptions}
        pools={poolsAreGenres ? [] : poolOptions}
        artists={artistOptions}
        showHuman={showHumanContent(publicHumanCount)}
        human={humanOnly}
        hasActiveFilters={hasActiveFilters}
      />

      {/* Track-Liste oder Empty-State */}
      {tracks.length === 0 ? (
        <div
          className="kbk-obsidian framed"
          style={{
            marginTop: 32,
            padding: '60px 20px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 22,
              fontWeight: 900,
              color: '#3FCF4A',
              letterSpacing: '0.1em',
              textShadow: '0 0 18px rgba(63,207,74,0.5)',
            }}
          >
            {hasActiveFilters ? t('emptyNoMatches') : t('emptyArchive')}
          </div>
        </div>
      ) : (
        <>
          <div
            className="kbk-obsidian framed"
            style={{
              marginTop: 24,
            }}
          >
            {/* Tabellen-Header */}
            <div
              className="kbk-library-row"
              style={{
                display: 'grid',
                gridTemplateColumns: LIBRARY_COLUMNS,
                gap: 14,
                padding: '12px 14px',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: 'rgba(255,255,255,0.5)',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
              }}
            >
              <span>{t('colTrack')}</span>
              <span className="kbk-hide-on-mobile">{t('colGenre')}</span>
              <span className="kbk-hide-on-mobile" style={{ textAlign: 'right' }}>BPM</span>
              <span className="kbk-hide-on-mobile" style={{ textAlign: 'right' }}>{t('colTime')}</span>
              <span aria-hidden="true" />
            </div>

            {tracks.map((track, rowIndex) => {
              // ADR-041: formatArtistDisplay priorisiert den Profil-Namen externer Künstler.
              const artistName = formatArtistDisplay(track)
              const hasSoundcloud = track.trackType === 'SOUNDCLOUD' && track.soundcloudUrl
              const c = genreColor(track.genre)
              const tag = trackTag(track.aiDisclosure)
              const qIndex = queueIndexById.get(track.id)

              return (
                <div
                  key={track.id}
                  className="kbk-library-row"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: LIBRARY_COLUMNS,
                    gap: 14,
                    padding: '12px 14px',
                    alignItems: 'center',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  {/* Track-Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        flexShrink: 0,
                        background: 'rgba(0,0,0,0.4)',
                        border: `1px solid ${c}40`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                      }}
                    >
                      {/* Die ersten Zeilen liegen im ersten Bild: sofort laden statt
                          verzögert, sonst blieb das Cover der ersten Zeile am Handy
                          leer (Fund 36). */}
                      <SafeImg
                        px={40}
                        eager={rowIndex < 4}
                        src={track.coverUrl || (track.trackType === 'SOUNDCLOUD' ? track.soundcloudArtwork : null)}
                        alt={track.title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        fallback={<IcoTrack size={20} style={{ opacity: 0.6 }} />}
                      />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Link
                        prefetch={false}
                        href={`/tracks/${track.slug}`}
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 14,
                          fontWeight: 900,
                          color: '#fff',
                          letterSpacing: '0.02em',
                          textDecoration: 'none',
                          // Tippfläche: Zeile auf 32px gestreckt, Text bleibt mittig.
                          display: 'flex',
                          alignItems: 'center',
                          minHeight: 32,
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {track.title}
                        </span>
                      </Link>
                      {/* Künstler kürzt sich, das Tag bleibt immer sichtbar (Fund 5).
                          BPM steht in einer eigenen Spalte (ab Tablet). */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          minWidth: 0,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10,
                          letterSpacing: '0.08em',
                        }}
                      >
                        <span
                          style={{
                            color: '#3FCF4A',
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {artistName}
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
                            {/* KI-Tag je Sprache (AI/KI/IA), HUMAN bleibt überall gleich. */}
                            {tag.kind === 'ai' ? tPlayer('tagAi') : tag.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Genre */}
                  <span
                    className="kbk-hide-on-mobile"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: c,
                      letterSpacing: '0.15em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {track.genre || ''}
                  </span>

                  {/* BPM */}
                  <span
                    className="kbk-hide-on-mobile"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'rgba(255,255,255,0.5)',
                      letterSpacing: '0.1em',
                      textAlign: 'right',
                    }}
                  >
                    {track.bpm ?? ''}
                  </span>

                  {/* Dauer */}
                  <span
                    className="kbk-hide-on-mobile"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      color: 'rgba(255,255,255,0.5)',
                      letterSpacing: '0.1em',
                      textAlign: 'right',
                    }}
                  >
                    {track.duration > 0 ? formatTime(track.duration) : ''}
                  </span>

                  {/* Links */}
                  <div
                    style={{
                      display: 'flex',
                      gap: 6,
                      justifyContent: 'flex-end',
                    }}
                  >
                    {qIndex !== undefined ? (
                      /* Direkter Sofort-Play (LOCAL) — Queue = sichtbare Seite */
                      <LibraryRowPlay
                        index={qIndex}
                        playLabel={t('playDirect')}
                        pauseLabel={t('pauseDirect')}
                      />
                    ) : (
                      /* SC-/nicht-abspielbare Tracks: weiter über die Detail-Seite */
                      <Link
                        prefetch={false}
                        href={`/tracks/${track.slug}`}
                        title={t('playOnKbk')}
                        aria-label={t('playOnKbk')}
                        style={{
                          width: 44,
                          height: 44,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1px solid rgba(63,207,74,0.3)',
                          color: '#3FCF4A',
                          textDecoration: 'none',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            width: 0,
                            height: 0,
                            borderLeft: '9px solid #3FCF4A',
                            borderTop: '6px solid transparent',
                            borderBottom: '6px solid transparent',
                            marginLeft: 2,
                            filter: 'drop-shadow(0 0 4px rgba(63,207,74,0.5))',
                          }}
                        />
                      </Link>
                    )}

                    {hasSoundcloud && (
                      <a
                        href={track.soundcloudUrl!}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={t('openOnSoundcloud')}
                        aria-label={t('openOnSoundcloud')}
                        style={{
                          width: 44,
                          height: 44,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1px solid rgba(245,208,46,0.3)',
                          color: '#F5D02E',
                          textDecoration: 'none',
                        }}
                      >
                        <PixelIcon name="waveform" size={16} alt="" />
                      </a>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <Pagination
              page={page}
              totalPages={totalPages}
              buildHref={buildPageHref}
              t={t}
            />
          )}
        </>
      )}

      {/* Weitersuchen auf SoundCloud: äußere Links, je Genre der Bibliothek einer. */}
      <DigDeeper genres={genre ? [genre] : genreOptions.map((g) => g.value)} t={t} />
      </LibraryQueue>
    </section>
  )
}

/**
 * Weitersuchen auf SoundCloud: je Genre der Bibliothek ein äußerer Link in die
 * öffentliche SoundCloud-Suche (keine API, kein Schlüssel). Gekennzeichnet als
 * äußerer Link: SoundCloud-Symbol mit Namen vorn, Export-Symbol an jedem Link,
 * neues Fenster. Nur Genres, die es hier gibt (früher stand „Raggatek" fest
 * drin, obwohl die Bibliothek keins führt; Fund 32).
 */
function DigDeeper({ genres, t }: { genres: string[]; t: LibraryT }) {
  if (genres.length === 0) return null;

  return (
    <nav
      aria-label="SoundCloud"
      style={{
        marginTop: 28,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <span
        className="kbk-dig-label"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          letterSpacing: '0.12em',
          color: 'rgba(255,255,255,0.6)',
        }}
      >
        <PixelIcon name="waveform" size={16} alt="" />
        SoundCloud
      </span>
      {genres.map((term) => (
        <a
          key={term}
          href={`https://soundcloud.com/search/sounds?q=${encodeURIComponent(term)}`}
          target="_blank"
          rel="noopener noreferrer"
          title={t('digDeeperAria', { genre: term })}
          aria-label={t('digDeeperAria', { genre: term })}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            // 44px = Finger-Ziel, wie bei den übrigen Aktions-Links der Seite.
            minHeight: 44,
            padding: '8px 14px',
            border: '1px solid rgba(255,85,0,0.45)',
            color: '#FF5500',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            letterSpacing: '0.12em',
            textDecoration: 'none',
            textTransform: 'uppercase',
          }}
        >
          {term}
          <PixelIcon name="export" size={12} alt="" />
        </a>
      ))}
    </nav>
  )
}

/**
 * Pagination — Server-Component, alle Links sind direkte URLs.
 * Kein Client-State. Page-Numbers mit Window-Logik (max ~7 sichtbar).
 */
function Pagination({
  page,
  totalPages,
  buildHref,
  t,
}: {
  page: number;
  totalPages: number;
  buildHref: (p: number) => string;
  t: LibraryT;
}) {
  // Window-Logik: zeige immer page-1, page, page+1 + 1, totalPages.
  // Sliding-Range damit nicht 100 Page-Buttons rendern.
  const range: (number | 'gap')[] = [];
  const add = (n: number) => {
    if (range[range.length - 1] !== n) range.push(n);
  };
  add(1);
  if (page - 2 > 2) range.push('gap');
  for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) {
    add(i);
  }
  if (page + 2 < totalPages - 1) range.push('gap');
  if (totalPages > 1) add(totalPages);

  return (
    <nav
      aria-label={t('paginationAria')}
      style={{
        marginTop: 24,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
      }}
    >
      <PageBtn
        href={page > 1 ? buildHref(page - 1) : null}
        label={t('paginationPrev')}
        icon="arrowLeft"
      />
      {range.map((item, idx) =>
        item === 'gap' ? (
          <span
            key={`gap-${idx}`}
            style={{
              color: 'rgba(255,255,255,0.35)',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              padding: '0 4px',
            }}
          >
            …
          </span>
        ) : (
          <PageBtn
            key={item}
            href={item === page ? null : buildHref(item)}
            label={String(item)}
            current={item === page}
          />
        )
      )}
      <PageBtn
        href={page < totalPages ? buildHref(page + 1) : null}
        label={t('paginationNext')}
        icon="arrowRight"
      />
    </nav>
  );
}

function PageBtn({
  href,
  label,
  current = false,
  icon,
}: {
  href: string | null;
  label: string;
  current?: boolean;
  /** Pixel-Symbol statt Text; das Wort steht dann in aria-label und title. */
  icon?: string;
}) {
  const content = icon ? <PixelIcon name={icon} size={16} alt="" /> : label;
  const a11y = icon ? { 'aria-label': label, title: label } : {};
  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 38,
    height: 38,
    padding: '0 10px',
    fontFamily: 'var(--font-mono)',
    fontSize: 12,
    letterSpacing: '0.06em',
    border: '1px solid rgba(255,255,255,0.18)',
    borderRadius: 6,
    background: 'rgba(10,11,12,0.85)',
    textDecoration: 'none',
  };

  if (current) {
    return (
      <span
        aria-current="page"
        style={{
          ...baseStyle,
          background: '#3FCF4A',
          borderColor: '#3FCF4A',
          color: '#0A0B0C',
          fontWeight: 900,
        }}
      >
        {label}
      </span>
    );
  }
  if (!href) {
    return (
      <span
        aria-disabled="true"
        style={{
          ...baseStyle,
          color: 'rgba(255,255,255,0.25)',
          cursor: 'not-allowed',
          opacity: icon ? 0.35 : 1,
        }}
        {...a11y}
      >
        {content}
      </span>
    );
  }
  return (
    <Link
      href={href}
      style={{
        ...baseStyle,
        color: '#fff',
      }}
      {...a11y}
    >
      {content}
    </Link>
  );
}
