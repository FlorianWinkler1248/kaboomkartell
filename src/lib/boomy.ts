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
import { AI_DISCLOSURE, BOOMY_CONFIG, genrePoolSlug, normalizeGenre, toGenre } from '@/lib/constants';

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

// === Wall-Post-Generator (organische Variation) ===
//
// Aktueller Stand: Bausteine + Zufalls-Komposition (~1000 Kombinationen).
// Reicht für die ersten Wochen. Sobald kbk-mcp + der externe Boomy-Agent stehen,
// werden diese Funktionen durch echte LLM-Calls ersetzt — die Persona schreibt
// dann freitextlich, statt aus Bausteinen.
//
// Anti-Templating-Schutz: zuletzt verwendete Indizes werden in der DB nicht
// gemerkt; stattdessen wird beim Drop ein Suffix mit Track-Daten eingebaut,
// das jeden Post unverwechselbar macht.

const RELEASE_OPENERS = [
  'Yo wolfpack',
  'Alright crew',
  'Listen up',
  'Big news',
  'Just hit the deck',
  'Hot off the press',
  'Fresh out the lab',
  'Heads up',
  'Quick one',
  '👀',
  'Pulled the trigger',
  'New drop alert',
] as const;

const RELEASE_VERBS = [
  'just dropped',
  'sliding into rotation',
  'fresh on the airwaves',
  'going live with',
  'pushing through',
  'spinning up',
  'cueing up',
  'kicking off',
  'breaking out',
  'lighting up',
] as const;

const RELEASE_CLOSERS = [
  'turn it up.',
  'hope you feel it.',
  "let's see what y'all got.",
  'feedback welcome.',
  "don't sleep on this one.",
  'tune in and judge for yourself.',
  'crank the volume.',
  'hit that AURA+ if it slaps.',
  'tell me how it lands.',
  "this one's for the night shift.",
  'ride it out with me.',
  'pure heat — drop a vote.',
] as const;

const GENRE_FLAVOR: Record<string, readonly string[]> = {
  Phonk: ['memphis grit', 'cowbell-driven heat', 'low-end menace'],
  Tekno: ['kicks for days', 'pure energy', 'rave-ready voltage'],
  Raggatek: ['dub vibes meet hard kicks', 'sound system warfare', 'bass lab business'],
  'Brazilian Phonk': ['baile funk pressure', 'tamborzão bounce', 'favela-rave heat'],
};

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Erzeugt einen organisch wirkenden Drop-Announce-Text für die KBK-Wall.
 * Niemals zwei mal exakt der gleiche Text — Track-Titel ist immer dabei.
 */
export function composeReleaseAnnouncement(opts: {
  title: string;
  genre?: string;
}): string {
  const opener = pickRandom(RELEASE_OPENERS);
  const verb = pickRandom(RELEASE_VERBS);
  const closer = pickRandom(RELEASE_CLOSERS);

  const flavorGenre = opts.genre ? normalizeGenre(opts.genre) : null;
  const flavor = flavorGenre && GENRE_FLAVOR[flavorGenre]
    ? ` (${pickRandom(GENRE_FLAVOR[flavorGenre])})`
    : '';

  return `${opener} — ${verb} "${opts.title}"${flavor}. ${closer}`;
}

/**
 * Wall-Post für externe Uploads (= Tracks von Mitgliedern, die Flow eingespielt hat).
 */
const UPLOAD_HYPE_OPENERS = [
  'New blood',
  'Crew expanding',
  'Welcome a new voice',
  'Pack just got louder',
  'Look who joined',
  'Fresh face on deck',
] as const;

const UPLOAD_HYPE_CLOSERS = [
  'show some love.',
  'go check the profile.',
  'spin it, support it.',
  'support the artist.',
  "let's give them a proper KBK welcome.",
] as const;

export function composeUploadHype(opts: {
  title: string;
  artistDisplayName: string;
  genre?: string;
}): string {
  const opener = pickRandom(UPLOAD_HYPE_OPENERS);
  const closer = pickRandom(UPLOAD_HYPE_CLOSERS);
  const flavor = opts.genre ? ` — ${opts.genre.toLowerCase()} territory` : '';

  return `${opener}: ${opts.artistDisplayName} just dropped "${opts.title}"${flavor}. ${closer}`;
}

/**
 * Inspirational Quote — kurzer Push-Text für KI-Awareness-Mission.
 * Wird vom Tagesreport ggf. zusätzlich auf die Wall gestellt (nicht jeden Tag).
 */
const INSPIRATION_LINES = [
  'AI without vision is noise. Vision without AI is slow. Bring both.',
  "Every track in here started as someone's stupid little idea. Yours next?",
  'Skeptics watch. Conductors create. Pick a side.',
  'The tools change. The hunger stays the same.',
  'Stop waiting for permission. The lab is open.',
  "If a machine can dream up a beat, you can dream up something with it.",
  'Phonk is mood. Tekno is muscle. Raggatek is the messenger. Find yours.',
  'We post drops, not waiting rooms.',
  'AI is not a shortcut. It is a louder pen.',
  'Fear gets quiet when you start making things.',
] as const;

export function composeInspirationLine(): string {
  return pickRandom(INSPIRATION_LINES);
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

