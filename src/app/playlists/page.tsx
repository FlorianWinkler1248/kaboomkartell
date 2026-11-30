import type { Metadata } from 'next';
import { Tag } from '@/components/kbk/Tag';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import prisma from '@/lib/db';
import { PLAYLIST_TYPE_KEYS, SOUNDCLOUD_ORANGE } from '@/lib/constants';
import { PixelIcon } from '@/components/kbk/icons';
import PlaylistCover from '@/components/kbk/PlaylistCover';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { HUMAN_ONLY_PLAYLIST, publicPlaylistWhere } from '@/lib/human-tracks';
import { countPublicHumanTracks, syncHumanOnlyPlaylist } from '@/lib/human-tracks-db';
import { TRACK_TAGS } from '@/lib/track-display';
import DanceSprite from '@/components/kbk/DanceSprite';
import MusicTabs from '@/components/kbk/MusicTabs';

/**
 * Playlist-Uebersichtsseite (Cockpit-Style).
 *
 * Showcase-Zone oben (ADR-041: kuratierte externe Künstler, orange Signalfarbe),
 * darunter Featured-Playlists, Rest sortiert nach createdAt.
 */

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.playlists');
  return {
    title: t('title'),
    description: t('description'),
    openGraph: {
      title: t('ogTitle'),
      description: t('ogDescription'),
      type: 'website',
    },
  };
}

async function getPlaylists() {
  try {
    // Mensch-Playlist gedrosselt abgleichen; sichtbar nur ab einem
    // öffentlichen menschlichen Track (publicPlaylistWhere).
    await syncHumanOnlyPlaylist();
    const playlists = await prisma.playlist.findMany({
      where: publicPlaylistWhere(await countPublicHumanTracks()),
      include: {
        _count: { select: { tracks: true } },
        tracks: {
          include: {
            track: {
              select: { coverUrl: true, soundcloudArtwork: true },
            },
          },
          orderBy: { position: 'asc' },
          take: 4,
        },
      },
      orderBy: [
        { isFeatured: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    return playlists.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      coverUrl: p.coverUrl,
      type: p.type,
      genre: p.genre,
      isFeatured: p.isFeatured,
      trackCount: p._count.tracks,
      previewCovers: p.tracks
        .map((pt) => pt.track.coverUrl || pt.track.soundcloudArtwork)
        .filter(Boolean) as string[],
    }));
  } catch {
    return [];
  }
}

type PlaylistCardData = Awaited<ReturnType<typeof getPlaylists>>[number];
type PlaylistsT = Awaited<ReturnType<typeof getTranslations>>;

// Genre/Type → Akzentfarbe.
function typeColor(type: string): string {
  const t = type.toLowerCase();
  if (t === 'showcase') return SOUNDCLOUD_ORANGE;
  if (t === HUMAN_ONLY_PLAYLIST.type) return TRACK_TAGS.human.color;
  if (t.includes('weekly')) return '#3FCF4A';
  if (t.includes('monthly')) return '#F5D02E';
  if (t === 'manual') return '#3FCF4A';
  return '#E63B2E';
}

// Einzelne Playlist-Karte — von Showcase-Zone UND regulärem Grid genutzt (DRY).
/** So viele Karten stehen im ersten Bild; ihre Cover laden sofort. */
const FIRST_VIEW_CARDS = 4;

function PlaylistCard({ playlist, t, eager = false }: { playlist: PlaylistCardData; t: PlaylistsT; eager?: boolean }) {
  const c = typeColor(playlist.type);
  // Typ-Etikett: Mensch-Tag, ein Wort je Rotation, sonst keins.
  const typeKey = PLAYLIST_TYPE_KEYS[playlist.type];
  const typeLabel =
    playlist.type === HUMAN_ONLY_PLAYLIST.type
      ? TRACK_TAGS.human.label
      : typeKey
        ? t(`types.${typeKey}`)
        : null;
  return (
    <Link
      href={`/playlists/${playlist.slug}`}
      className="kbk-obsidian framed"
      style={{
        ...obsidianFrameVars(c),
        textDecoration: 'none',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Cover: eigenes Bild, sonst Mosaik aus den ersten vier Tracks.
          Inhalt absolut im quadratischen Rahmen, damit die Höhe auch am
          Handy feststeht (Fund 42: Mosaik fehlte dort). */}
      <div
        style={{
          aspectRatio: '1 / 1',
          position: 'relative',
          background: 'rgba(0,0,0,0.4)',
          overflow: 'hidden',
        }}
      >
        <div style={{ position: 'absolute', inset: 0 }}>
          <PlaylistCover
            name={playlist.name}
            coverUrl={playlist.coverUrl}
            previewCovers={playlist.previewCovers}
            px={256}
            eager={eager}
          />
        </div>

        {/* Featured: nur das Stern-Symbol, das Wort steht in aria-label und title */}
        {playlist.isFeatured && (
          <div
            role="img"
            aria-label={t('featured')}
            title={t('featured')}
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#F5D02E',
              padding: 4,
            }}
          >
            <PixelIcon name="starFilled" size={16} alt="" />
          </div>
        )}

        {/* Typ-Tag (Rotationen mit Symbol, weil sie sich selbst erneuern): der
            eine Tag-Baustein, auf dunklem Grund, damit er auf dem Cover lesbar bleibt. */}
        {typeLabel && (
          <div
            style={{
              position: 'absolute',
              bottom: 10,
              right: 10,
              display: 'inline-flex',
              background: 'rgba(10,11,12,0.88)',
            }}
          >
            {playlist.type === HUMAN_ONLY_PLAYLIST.type ? (
              <Tag kind="origin" origin="human" />
            ) : (
              <Tag kind="role" label={typeLabel} icon={typeKey ? 'refresh' : undefined} />
            )}
          </div>
        )}
      </div>

      {/* Info */}
      <div style={{ padding: 14 }}>
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 16,
            fontWeight: 900,
            color: '#fff',
            letterSpacing: '0.02em',
            margin: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {playlist.name}
        </h3>
        {playlist.description && (
          <p
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'rgba(255,255,255,0.6)',
              lineHeight: 1.5,
              marginTop: 6,
              marginBottom: 0,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {playlist.description}
          </p>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            marginTop: 12,
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'rgba(255,255,255,0.5)',
            letterSpacing: '0.1em',
            flexWrap: 'wrap',
          }}
        >
          <span>{t('trackCount', { count: playlist.trackCount })}</span>
          {playlist.genre && <Tag kind="genre" genre={playlist.genre} />}
        </div>
      </div>
    </Link>
  );
}

export default async function PlaylistsPage() {
  const t = await getTranslations('playlists');
  const playlists = await getPlaylists();

  // Showcase-Zone (ADR-041): kuratierte externe Künstler prominent oben.
  const showcasePlaylists = playlists.filter((p) => p.type === 'showcase');
  const regularPlaylists = playlists.filter((p) => p.type !== 'showcase');

  return (
    <section className="kbk-raster kbk-seite">
      <MusicTabs />
      {/* Der Reiter nennt die Seite; die Überschrift bleibt für Vorleser. */}
      <h1 className="sr-only">{t('sectionTitle')}</h1>

      {/* Permanenter Einstieg zur persönlichen Playlist (ADR-041): Herz-Symbol */}
      <Link
        href="/playlists/mine"
        aria-label={t('minePlaylistLink')}
        title={t('minePlaylistLink')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 10,
          width: 44,
          height: 44,
          border: '1px solid rgba(154,160,168,0.5)',
          textDecoration: 'none',
        }}
      >
        <PixelIcon name="heart" size={20} alt="" />
      </Link>

      {/* cactus + wormy wippen in der Leerstelle zwischen Tagline und Grid —
          dezent rechtsbündig, rein dekorativ, ohne Rahmen/Linien und nicht auf
          den Karten (Design-Regel Dance-Sprites). */}
      <div
        style={{ display: 'flex', justifyContent: 'flex-end', gap: 18, marginTop: -6, marginBottom: 4 }}
        aria-hidden="true"
      >
        <DanceSprite name="cactus" size={46} bobDelayMs={-500} />
        <DanceSprite name="wormy" size={44} bobDelayMs={-1100} />
      </div>

      {/* Showcase-Zone — nur sichtbar wenn Showcase-Playlists existieren */}
      {showcasePlaylists.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 14,
              marginBottom: 14,
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: SOUNDCLOUD_ORANGE,
                letterSpacing: '0.2em',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                textTransform: 'uppercase',
              }}
            >
              {t('showcaseZone')}
            </span>
            <div
              style={{
                flex: 1,
                height: 1,
                background: `linear-gradient(90deg, ${SOUNDCLOUD_ORANGE}40, transparent)`,
              }}
            />
          </div>
          {/* Kartenraster linksbündig wie die übrigen Seiten (Fund 40). */}
          <div className="kbk-karten-raster">
            {/* Die ersten vier Karten stehen im ersten Bild: Cover sofort laden. */}
            {showcasePlaylists.map((playlist, i) => (
              <PlaylistCard key={playlist.id} playlist={playlist} t={t} eager={i < FIRST_VIEW_CARDS} />
            ))}
          </div>
        </div>
      )}

      {/* Empty-State oder reguläres Grid */}
      {playlists.length === 0 ? (
        <div
          className="kbk-obsidian framed kbk-frame-yellow"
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
              color: '#F5D02E',
              letterSpacing: '0.1em',
              textShadow: '0 0 18px rgba(245,208,46,0.5)',
            }}
          >
            {t('emptyTitle')}
          </div>
        </div>
      ) : (
        regularPlaylists.length > 0 && (
          <div className="kbk-karten-raster" style={{ marginTop: 28 }}>
            {regularPlaylists.map((playlist, i) => (
              <PlaylistCard
                key={playlist.id}
                playlist={playlist}
                t={t}
                eager={showcasePlaylists.length + i < FIRST_VIEW_CARDS}
              />
            ))}
          </div>
        )
      )}
    </section>
  );
}
