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
import { sortNewestFirst } from '@/lib/track-order';

export const HOME_CACHE_TAG = 'home';

/** Gültigkeit in Sekunden. Drops tragen Countdown-Zeiten, daher kürzer. */
const PACK_TTL = 60;
const RELEASES_TTL = 60;
const DROPS_TTL = 30;

// ── Pack ────────────────────────────────────────────────────────────────────

const loadPackMembers = unstable_cache(
  async () => {
    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: ['ADMIN', 'HELFER', 'KUENSTLER'] },
      },
      select: {
        username: true,
        displayName: true,
        role: true,
        createdAt: true,
        artistTracks: {
          where: { isPublic: true },
          select: {
            poolTracks: {
              select: { pool: { select: { genre: true } } },
            },
          },
        },
      },
    });
    return users.map((u) => ({ ...u, createdAt: u.createdAt.getTime() }));
  },
  ['home-pack-members'],
  { revalidate: PACK_TTL, tags: [HOME_CACHE_TAG, 'home-pack'] },
);

/** Aktive Mitglieder (ADMIN, HELFER, KUENSTLER) samt Pool-Genres ihrer öffentlichen Titel. */
export async function getPackMembers() {
  const users = await loadPackMembers();
  return users.map((u) => ({ ...u, createdAt: new Date(u.createdAt) }));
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
