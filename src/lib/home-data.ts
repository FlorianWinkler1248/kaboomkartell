/**
 * Startseiten-Daten, die für alle Besucher gleich sind, kurz zwischengespeichert
 * (Handy-Gewicht, Plan 5.4).
 *
 * Die Startseite rendert je Aufruf (das Locale steckt im Cookie), und bis
 * 29.11.2026 lief dabei jedes Mal derselbe Satz Abfragen: Pack (alle Mitglieder
 * mit Titeln und Pools), letzte Releases (80 Titel) und Drops (Events und
 * Wochenslots). Keine davon hängt vom Besucher ab. Mit unstable_cache trifft die
 * Datenbank sie höchstens einmal je Gültigkeit; danach liefert Next den Stand aus
 * dem Speicher und frischt ihn im Hintergrund auf.
 *
 * Nichts hier liest Session, Cookies oder Header. unstable_cache legt das
 * Ergebnis als JSON ab, Datumswerte reisen daher als Zahl und werden beim
 * Auslesen wieder zu Date.
 *
 * Tags: 'home' für alles, dazu je Abfrage ein eigener; revalidateTag('home')
 * leert alle drei sofort (wird derzeit nirgends gerufen, die Gültigkeit reicht).
 */

import { unstable_cache } from 'next/cache';
import prisma from '@/lib/db';
import { BOT_USERNAMES, isBotUser, normalizeGenre } from '@/lib/constants';
import { packAccent, type PackMember } from '@/lib/pack';
import { sortNewestFirst } from '@/lib/track-order';

export const HOME_CACHE_TAG = 'home';

/** Gültigkeit in Sekunden. Drops tragen Countdown-Zeiten, daher kürzer. */
const PACK_TTL = 60;
const RELEASES_TTL = 60;
const DROPS_TTL = 30;

// ── Pack ────────────────────────────────────────────────────────────────────

// Eine Quelle für die Pack-Karten auf der Startseite und auf /artists
// (Sichtung 30.11.2026, Fund 16): dieselben Mitglieder, dieselben Genres.
// Genres kommen aus den Pools der öffentlichen Titel, eigene und solche mit
// Featuring zusammen (Boomys Lieder laufen oft als „4Flow feat. Boomy").
const publicTrackGenres = {
  where: { isPublic: true },
  select: { poolTracks: { select: { pool: { select: { genre: true } } } } },
} as const;

const loadPackMembers = unstable_cache(
  async () => {
    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        OR: [{ role: { in: ['ADMIN', 'HELFER', 'KUENSTLER'] } }, { username: { in: [...BOT_USERNAMES] } }],
      },
      select: {
        username: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        artistTracks: publicTrackGenres,
        featuringTracks: publicTrackGenres,
      },
    });
    return users.map((u): PackMemberRow => {
      const genres = new Set<string>();
      for (const tr of [...u.artistTracks, ...u.featuringTracks]) {
        for (const pt of tr.poolTracks) {
          // normalizeGenre: Altwert „Hardtek" erscheint als „Tekno".
          if (pt.pool?.genre) genres.add(normalizeGenre(pt.pool.genre));
        }
      }
      return {
        username: u.username,
        name: u.displayName?.trim() || u.username,
        avatarUrl: u.avatarUrl,
        role: u.role,
        isBot: isBotUser(u.username),
        genres: GENRE_ORDER.filter((g) => genres.has(g)).concat(
          [...genres].filter((g) => !GENRE_ORDER.includes(g)).sort(),
        ),
        createdAt: u.createdAt.getTime(),
      };
    });
  },
  ['home-pack-members-v2'],
  { revalidate: PACK_TTL, tags: [HOME_CACHE_TAG, 'home-pack'] },
);

/** Feste Reihenfolge der Genre-Tags, an jedem Ort gleich. */
const GENRE_ORDER: string[] = ['Phonk', 'Brazilian Phonk', 'Tekno', 'Raggatek'];

type PackMemberRow = Omit<PackMember, 'accent'> & { createdAt: number };

function roleRank(role: string, isBot: boolean): number {
  if (role === 'ADMIN') return 3;
  if (isBot) return 2;
  if (role === 'HELFER') return 1;
  return 0;
}

/**
 * Das Pack in fester Reihenfolge (Chef, Boomy, Helfer, Künstler; sonst nach
 * Beitritt), jedes Mitglied mit seiner festen Kartenfarbe (packAccent).
 */
export async function getPackMembers(): Promise<PackMember[]> {
  const rows = await loadPackMembers();
  return rows
    .slice()
    .sort((a, b) => roleRank(b.role, b.isBot) - roleRank(a.role, a.isBot) || a.createdAt - b.createdAt)
    .map(({ createdAt: _createdAt, ...m }, i) => ({ ...m, accent: packAccent(m, i) }));
}

// ── Letzte Releases ─────────────────────────────────────────────────────────

const loadRecentReleases = unstable_cache(
  async () => {
    // „Latest from each artist": mehr Titel holen als nötig, dann je Künstler
    // nur den jüngsten behalten (Flows Vorgabe 30.04.2026).
    //
    // Neueste = publishedAt, bei leerem Feld createdAt (30.11.2026). SQLite
    // stellt leere Werte bei „desc" ans Ende, und Prisma kennt kein COALESCE im
    // orderBy; deshalb zwei Abfragen (mit und ohne publishedAt), zusammengeführt
    // und im Speicher nach releaseDate sortiert.
    const select = {
        id: true,
        title: true,
        slug: true,
        coverUrl: true,
        soundcloudArtwork: true,
        genre: true,
        publishedAt: true,
        createdAt: true,
        artistId: true,
        artist: { select: { username: true, displayName: true } },
        featuringArtist: { select: { username: true, displayName: true } },
        // ADR-041: Profil-Name externer Künstler (formatArtistDisplay-Priorität)
        artistProfile: { select: { name: true } },
    } as const;
    const [published, unpublished] = await Promise.all([
      prisma.track.findMany({
        where: { isPublic: true, publishedAt: { not: null } },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: 80,
        select,
      }),
      prisma.track.findMany({
        where: { isPublic: true, publishedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 80,
        select,
      }),
    ]);
    const candidates = sortNewestFirst([...published, ...unpublished]).slice(0, 80);

    const seen = new Set<string>();
    const latest: typeof candidates = [];
    for (const t of candidates) {
      if (seen.has(t.artistId)) continue;
      seen.add(t.artistId);
      latest.push(t);
      if (latest.length >= 5) break;
    }
    return latest.map((t) => ({
      ...t,
      publishedAt: t.publishedAt ? t.publishedAt.getTime() : null,
      createdAt: t.createdAt.getTime(),
    }));
  },
  ['home-recent-releases'],
  { revalidate: RELEASES_TTL, tags: [HOME_CACHE_TAG, 'home-releases'] },
);

/** Die jüngsten öffentlichen Titel, höchstens einer je Künstler, höchstens fünf. */
export async function getRecentReleases() {
  const tracks = await loadRecentReleases();
  return tracks.map((t) => ({
    ...t,
    publishedAt: t.publishedAt === null ? null : new Date(t.publishedAt),
    createdAt: new Date(t.createdAt),
  }));
}

// ── Drops ───────────────────────────────────────────────────────────────────

const loadDropsData = unstable_cache(
  async () => {
    // Einmalige Events ab jetzt. „Jetzt" ist der Zeitpunkt der Abfrage: ein
    // Event, das innerhalb der Gültigkeit beginnt, steht bis zu DROPS_TTL
    // Sekunden weiter da und zeigt dann „live" (formatEta).
    const events = await prisma.timetableEvent.findMany({
      take: 3,
      where: {
        isActive: true,
        startTime: { gte: new Date() },
      },
      orderBy: { startTime: 'asc' },
      select: {
        title: true,
        description: true,
        startTime: true,
        pool: { select: { name: true, genre: true } },
      },
    });
    // Wochenslots ohne Zeitbezug: die nächste Wiederholung rechnet die Seite selbst.
    const slots = await prisma.timetableSlot.findMany({
      where: { isActive: true },
      select: {
        dayOfWeek: true,
        startHour: true,
        startMin: true,
        label: true,
        pool: { select: { name: true, genre: true } },
      },
    });
    return {
      events: events.map((e) => ({ ...e, startTime: e.startTime.getTime() })),
      slots,
    };
  },
  ['home-drops'],
  { revalidate: DROPS_TTL, tags: [HOME_CACHE_TAG, 'home-drops'] },
);

/** Die nächsten drei einmaligen Events und alle aktiven Wochenslots. */
export async function getDropsData() {
  const { events, slots } = await loadDropsData();
  return {
    events: events.map((e) => ({ ...e, startTime: new Date(e.startTime) })),
    slots,
  };
}
