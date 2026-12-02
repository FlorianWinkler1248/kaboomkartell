/**
 * Boomy-Helper — gemeinsame Logik für Release-Pipeline, Pool-Status und Wall-Posts.
 *
 * **Wichtig:** Boomy ist auf KBK ein One-Way-Sprachrohr — er postet/dropt, reagiert
 * nicht auf User. Diese Helper produzieren nur Output-Texte und Status-Daten,
 * keine Reaktions-Logik. Discord-Bot-Replies kommen später als eigene Schicht.
 *
 * Wall-Post-Texte sind hier als organische Variation aus Bausteinen komponiert —
 * Platzhalter, bis der externe Boomy-Agent via kbk-mcp echte LLM-generierte Posts liefert.
 */

import prisma from '@/lib/db';
import { AI_DISCLOSURE, BOOMY_CONFIG, genrePoolSlug, toGenre } from '@/lib/constants';
import { releaseYear, yearPoolName, yearPoolSlug } from '@/lib/year-pools';

// === Release-Queue ===
//
// Pool-Restrukturierung 16.05.2026: Es gibt keine Source-Pools mehr. Boomys
// Release-Queue = alle Tracks mit KI-Anteil, die noch nicht öffentlich sind
// (isPublic=false). Alle 2 Tage macht der Cron einen public.
//
// Seit 04.10.2026 (Flow) zählen auch Hybride dazu: aiDisclosure='ai_assisted'
// („4Flow feat. Boomy") läuft über dieselbe Queue wie 'ai_generated'.
export const RELEASE_QUEUE_DISCLOSURES: string[] = [
  AI_DISCLOSURE.AI_GENERATED,
  AI_DISCLOSURE.AI_ASSISTED,
];

/**
 * Cover-Regel beim Release: Ein Hybrid, der schon ein Cover trägt, behält es
 * (sein Dual-Accent-Sprite entsteht bei der Anlage, siehe track-cover.ts).
 * Sonst gewinnt das Cover, das der Release-Lauf mitgibt; ein Boomy-only-Track
 * trägt bis dahin sein Anlage-Cover.
 */
export function resolveReleaseCover(
  track: { aiDisclosure: string | null; coverUrl: string | null },
  incomingCoverUrl?: string
): string | undefined {
  if (track.aiDisclosure === AI_DISCLOSURE.AI_ASSISTED && track.coverUrl) {
    return undefined;
  }
  return incomingCoverUrl;
}

export interface ReleaseQueueStats {
  waitingTracks: number;   // KI-Anteil (ai_generated, ai_assisted) + isPublic=false
  publicTracks: number;    // KI-Anteil (ai_generated, ai_assisted) + isPublic=true
  byGenre: Array<{ genre: string; waiting: number; live: number }>;
  belowThreshold: boolean; // waitingTracks < BOOMY_CONFIG.poolLowThreshold
}

/**
 * Liefert den Status von Boomys Release-Queue. Genutzt vom Admin-Status-Widget
 * und vom Tagesreport.
 */
export async function getReleaseQueueStats(): Promise<ReleaseQueueStats> {
  const tracks = await prisma.track.findMany({
    where: {
      aiDisclosure: { in: RELEASE_QUEUE_DISCLOSURES },
      status: { not: 'ARCHIVED' },
    },
    select: { genre: true, isPublic: true },
  });

  const genreMap = new Map<string, { waiting: number; live: number }>();
  for (const t of tracks) {
    const g = t.genre || 'Unbekannt';
    const entry = genreMap.get(g) ?? { waiting: 0, live: 0 };
    if (t.isPublic) entry.live += 1;
    else entry.waiting += 1;
    genreMap.set(g, entry);
  }

  const waitingTracks = tracks.filter((t) => !t.isPublic).length;

  return {
    waitingTracks,
    publicTracks: tracks.length - waitingTracks,
    byGenre: [...genreMap.entries()]
      .map(([genre, c]) => ({ genre, ...c }))
      .sort((a, b) => a.genre.localeCompare(b.genre)),
    belowThreshold: waitingTracks < BOOMY_CONFIG.poolLowThreshold,
  };
}

// === Release-Pipeline ===

export interface ReleaseCandidate {
  trackId: string;
  title: string;
  genre: string;
  // false, wenn der Track sein Cover behält (Hybrid mit eigenem Sprite) —
  // der Release-Lauf spart sich dann Erzeugen und Hochladen.
  needsCover: boolean;
}

/**
 * Wählt einen Release-Kandidaten aus Boomys Release-Queue (Tracks mit
 * KI-Anteil, auch Hybride, und isPublic=false). Mit `opts.trackId` exakt diesen —
 * sonst den, der am längsten wartet (sortOrder, dann createdAt). Die Reihenfolge
 * ist damit vorhersagbar.
 *
 * Der explizite-ID-Modus erlaubt das Peek-then-Finalize-Pattern: erst peek
 * (nur lesen), dann Cover generieren, dann auto-publish mit gleicher ID.
 *
 * Liefert null, wenn die Queue leer ist oder die ID nicht (mehr) wartet.
 */
export async function pickReleaseCandidate(opts?: { trackId?: string }): Promise<ReleaseCandidate | null> {
  const waiting = await prisma.track.findMany({
    where: {
      aiDisclosure: { in: RELEASE_QUEUE_DISCLOSURES },
      isPublic: false,
      status: { not: 'ARCHIVED' },
    },
    select: { id: true, title: true, genre: true, aiDisclosure: true, coverUrl: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });

  if (waiting.length === 0) return null;

  const candidates: ReleaseCandidate[] = waiting.map((t) => ({
    trackId: t.id,
    title: t.title,
    genre: t.genre || 'unknown',
    needsCover: !(t.aiDisclosure === AI_DISCLOSURE.AI_ASSISTED && Boolean(t.coverUrl)),
  }));

  if (opts?.trackId) {
    return candidates.find((c) => c.trackId === opts.trackId) ?? null;
  }

  return candidates[0];
}

/**
 * Hybrid-Regel: Ein Track mit aiDisclosure='ai_assisted' ist ein Hybrid mit
 * Boomy als Feature („4Flow feat. Boomy"). Liefert die Felder, die dafür zu
 * setzen sind, oder ein leeres Objekt, wenn der Track kein Hybrid ist. Ein
 * schon gesetztes Featuring bleibt unangetastet.
 *
 * Boomy ist beim Hybrid nie Hauptkünstler: Steht er als artistId (etwa weil
 * der Boomy-Pool-Upload ihn setzt), wandert der Track auf `mainArtistId`.
 * Sonst stünde dort „Boomy feat. Boomy“ (Nobody Home, 30.10.2026).
 */
export async function hybridFeaturingDefaults(
  aiDisclosure: string | null | undefined,
  current?: { featuringArtistId: string | null; aiSource: string | null; artistId?: string },
  mainArtistId?: string
): Promise<{ featuringArtistId?: string; aiSource?: string; artistId?: string }> {
  if (aiDisclosure !== AI_DISCLOSURE.AI_ASSISTED) return {};
  const out: { featuringArtistId?: string; aiSource?: string; artistId?: string } = {};
  const needsBoomy = !current?.featuringArtistId || (current.artistId && mainArtistId);
  const boomy = needsBoomy
    ? await prisma.user.findUnique({
        where: { username: BOOMY_CONFIG.username },
        select: { id: true },
      })
    : null;
  if (!current?.featuringArtistId && boomy) out.featuringArtistId = boomy.id;
  if (boomy && mainArtistId && current?.artistId === boomy.id && mainArtistId !== boomy.id) {
    out.artistId = mainArtistId;
  }
  if (!current?.aiSource) out.aiSource = 'boomy';
  return out;
}

/**
 * Boomy-only-Regel: Ein Track mit aiDisclosure='ai_generated' gehört Boomy
 * allein. Liefert Boomy als Hauptkünstler und löscht ein Featuring; für jede
 * andere Kennzeichnung ein leeres Objekt. Ohne diese Regel blieb beim Umstellen
 * im Bearbeiten-Fenster der Hochladende als Künstler stehen (Black Sky,
 * 15.11.2026: „4Flow“ statt Boomy).
 */
export async function boomyOnlyDefaults(
  aiDisclosure: string | null | undefined
): Promise<{ artistId?: string; featuringArtistId?: null }> {
  if (aiDisclosure !== AI_DISCLOSURE.AI_GENERATED) return {};
  const boomy = await prisma.user.findUnique({
    where: { username: BOOMY_CONFIG.username },
    select: { id: true },
  });
  return boomy ? { artistId: boomy.id, featuringArtistId: null } : {};
}

/**
 * Autor der Release-Ankündigung: Der Text spricht in Boomys Stimme, also
 * postet bei einem Hybrid Boomy und nicht der Hauptkünstler. Fehlt Boomys
 * Konto, bleibt es beim Künstler des Tracks.
 */
export async function releaseAnnouncementAuthorId(track: {
  aiDisclosure: string | null;
  artistId: string;
}): Promise<string> {
  if (track.aiDisclosure !== AI_DISCLOSURE.AI_ASSISTED) return track.artistId;
  const boomy = await prisma.user.findUnique({
    where: { username: BOOMY_CONFIG.username },
    select: { id: true },
  });
  return boomy?.id ?? track.artistId;
}

// === Release-Eintrag auf der Wall ===
//
// Ein Release hinterlässt genau einen nüchternen Eintrag: der Inhalt ist nur
// der Track-Titel. Symbol, Datum und Link setzt die Profil-Anzeige in der
// Sprache des Besuchers dazu; keine Werbetexte, keine Vorlagen.

/** Wall-Inhalt eines Release-Eintrags (Typ SHOUTOUT): nur der Track-Titel. */
export function releaseWallContent(title: string): string {
  return title.trim();
}

// === Pool-Zuordnung beim Upload ===

/**
 * Hängt einen Track in den Pool mit dem gegebenen Slug ein (PoolTrack-Eintrag).
 * Idempotent: doppelte Aufrufe legen nicht doppelt an.
 */
export async function attachTrackToPool(trackId: string, poolSlug: string): Promise<void> {
  const pool = await prisma.pool.findUnique({ where: { slug: poolSlug } });
  if (!pool) {
    console.warn(`[boomy] attachTrackToPool: pool "${poolSlug}" not found — skip`);
    return;
  }

  await prisma.poolTrack.upsert({
    where: { poolId_trackId: { poolId: pool.id, trackId } },
    create: { poolId: pool.id, trackId },
    update: {},
  });
}

/**
 * Zieht einen Track nach einem Genre-Wechsel in den passenden Genre-Pool um:
 * raus aus dem Pool des alten Genres, rein in den des neuen. Ohne das blieb
 * ein im Nachhinein korrigierter Track im falschen Pool hängen.
 */
export async function moveTrackToGenrePool(
  trackId: string,
  oldGenre: string | null,
  newGenre: string | null
): Promise<void> {
  // Altwerte („Hardtek") normalisieren: Hardtek → Tekno ist kein Wechsel.
  const oldG = toGenre(oldGenre);
  const newG = toGenre(newGenre);
  if (oldGenre === newGenre || (oldG !== null && oldG === newG)) return;

  if (oldG) {
    const oldPool = await prisma.pool.findUnique({
      where: { slug: genrePoolSlug(oldG) },
      select: { id: true },
    });
    if (oldPool) {
      await prisma.poolTrack.deleteMany({
        where: { poolId: oldPool.id, trackId },
      });
    }
  }

  if (newG) {
    await attachTrackToPool(trackId, genrePoolSlug(newG));
  }
}

/**
 * Hält den Jahres-Pool eines Tracks passend (E-4). Regel: Ein Track liegt
 * genau dann im Jahres-Pool seines Genres, wenn er im Genre-Pool liegt; das
 * Jahr ist sein Erscheinungsjahr (lib/year-pools.ts). Der Jahres-Pool
 * entsteht beim ersten Track; aus anderen Jahres-Pools fliegt der Track
 * raus. Idempotent, nach jedem Einhängen, Umziehen oder Datumswechsel rufen.
 */
export async function syncTrackYearPool(trackId: string): Promise<string | null> {
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: { genre: true, releasedAt: true, publishedAt: true, createdAt: true },
  });
  if (!track) return null;

  const genre = toGenre(track.genre);
  let wantedId: string | null = null;
  let wantedSlug: string | null = null;

  if (genre) {
    const genrePool = await prisma.pool.findUnique({
      where: { slug: genrePoolSlug(genre) },
      select: { id: true },
    });
    const inGenrePool = genrePool
      ? await prisma.poolTrack.findUnique({
          where: { poolId_trackId: { poolId: genrePool.id, trackId } },
          select: { id: true },
        })
      : null;
    if (inGenrePool) {
      const year = releaseYear(track);
      const slug = yearPoolSlug(genre, year);
      const pool = await prisma.pool.upsert({
        where: { slug },
        create: {
          name: yearPoolName(genre, year) ?? `${genre} ${year}`,
          slug,
          genre,
          year,
        },
        update: {},
        select: { id: true },
      });
      wantedId = pool.id;
      wantedSlug = slug;
    }
  }

  await prisma.poolTrack.deleteMany({
    where: {
      trackId,
      pool: { year: { not: null } },
      ...(wantedId ? { poolId: { not: wantedId } } : {}),
    },
  });
  if (wantedId) {
    await prisma.poolTrack.upsert({
      where: { poolId_trackId: { poolId: wantedId, trackId } },
      create: { poolId: wantedId, trackId },
      update: {},
    });
  }
  return wantedSlug;
}

