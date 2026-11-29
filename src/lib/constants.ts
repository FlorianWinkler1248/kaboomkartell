/**
 * App-weite Konstanten
 * Zentrale Stelle für Rollen, Status-Werte und Konfiguration.
 */

// === Benutzer-Rollen ===
export const ROLES = {
  MITGLIED: 'MITGLIED',
  KUENSTLER: 'KUENSTLER',
  HELFER: 'HELFER',
  ADMIN: 'ADMIN',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

// Rollen für die Registrierung (ADMIN kann man sich nicht selbst geben)
export const REGISTERABLE_ROLES = [
  { value: ROLES.MITGLIED, label: 'Member' },
  { value: ROLES.KUENSTLER, label: 'Artist' },
  { value: ROLES.HELFER, label: 'Helper' },
] as const;

// === Track-Typen ===
export const TRACK_TYPES = {
  LOCAL: 'LOCAL',
  SOUNDCLOUD: 'SOUNDCLOUD',
} as const;

export type TrackType = (typeof TRACK_TYPES)[keyof typeof TRACK_TYPES];

// === Track-Status ===
export const TRACK_STATUS = {
  DRAFT: 'DRAFT',
  POOL: 'POOL',
  PUBLISHED: 'PUBLISHED',
  ARCHIVED: 'ARCHIVED',
} as const;

// === AI-Disclosure Werte ===
export const AI_DISCLOSURE = {
  HUMAN: 'human',
  AI_ASSISTED: 'ai_assisted',
  AI_GENERATED: 'ai_generated',
} as const;

export type AiDisclosure = (typeof AI_DISCLOSURE)[keyof typeof AI_DISCLOSURE];

export const AI_DISCLOSURE_LABELS: Record<string, string> = {
  human: 'Human Made',
  ai_assisted: 'AI Assisted',
  ai_generated: 'AI Generated',
};

// Kurz-Labels für aiDisclosure (Buttons, Pills) — Lang-Form: AI_DISCLOSURE_LABELS.
export const AI_DISCLOSURE_SHORT: Record<string, string> = {
  human: 'Human',
  ai_assisted: 'Hybrid',
  ai_generated: 'AI',
};

// Boomy-Lila — Cover-Akzent. Boomy-only-Tracks bekommen reines Boomy-Lila,
// Hybride die Genre-Farbe plus diese Farbe als Zweit-Akzent (Dual-Accent-Sprite),
// rein menschliche Tracks nur die Genre-Farbe. Die 3-Wege-Logik sitzt in
// accentForTrack (api/admin/cover-regenerate).
export const BOOMY_PURPLE = '#8B5CF6';

// === Release-Slot Status ===
export const SLOT_STATUS = {
  OPEN: 'OPEN',
  RESERVED: 'RESERVED',
  UPLOADED: 'UPLOADED',
  APPROVED: 'APPROVED',
  PUBLISHED: 'PUBLISHED',
  EXPIRED: 'EXPIRED',
} as const;

export type SlotStatus = (typeof SLOT_STATUS)[keyof typeof SLOT_STATUS];

export const SLOT_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Open',
  RESERVED: 'Reserved',
  UPLOADED: 'Uploaded',
  APPROVED: 'Approved',
  PUBLISHED: 'Published',
  EXPIRED: 'Expired',
};

// === Release-Kalender Konfiguration ===
//
// Secret kommt jetzt VERPFLICHTEND aus dem Environment. Kein Klartext-Default
// mehr (war ein Repo-leakable Secret) — production-Builds crashen beim ersten
// Endpoint-Aufruf, wenn die Env-Var fehlt. Dev-Mode bekommt einen Fallback,
// der explizit "DO NOT USE IN PROD" enthält, damit sich niemand drauf verlässt.
function getRequiredSecret(name: string): string {
  const val = process.env[name];
  if (val) return val;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`[security] Required secret "${name}" is not set in environment.`);
  }
  return `dev-fallback-${name}-DO-NOT-USE-IN-PROD`;
}

export const RELEASE_CONFIG = {
  maxSlotsPerDay: 3,
  get autoPublishSecret() {
    return getRequiredSecret('RELEASE_AUTO_PUBLISH_SECRET');
  },
};

// === Voting-System ===
export const VOTING_CONFIG = {
  minListenSeconds: 60,    // Mindestens 60s hören bevor Voting freigeschaltet
  susThreshold: 80,        // Ab 80% sus-Votes: "Likely AI" Badge
} as const;

export type TrackStatus = (typeof TRACK_STATUS)[keyof typeof TRACK_STATUS];

// === Genre-System (Pool-Restrukturierung 16.05.2026) ===
// KBK hat genau 4 Content-Genres — jedes Genre entspricht genau einem Pool.
// Dies ist die EINE kanonische Genre-Liste; frühere Mehrfach-Definitionen
// (BOOMY_GENRES, TRACK_GENRES, alte APP_CONFIG.genres mit Frenchcore/Tribe)
// sind hier zusammengeführt.
//
// Umbenennung 29.11.2026: Das Genre „Hardtek" heißt jetzt „Tekno". Die interne
// Channel-Kennung `hardtek` (URL-Parameter, localStorage, API, CSS) und der
// Pool-Slug `hardtek` bleiben unverändert; nur Genre-Wert und Beschriftung
// wechseln. Bestandsdaten mit dem Altwert „Hardtek" werden über normalizeGenre
// weiter richtig gelesen (siehe auch genreCompatExtension in lib/db.ts).
export const GENRES = ['Phonk', 'Tekno', 'Raggatek', 'Brazilian Phonk'] as const;
export type Genre = (typeof GENRES)[number];

/** Altwerte eines Genres, die noch in der Datenbank stehen können
 *  (Kleinbuchstaben). Nach der Migration genre_tekno leer, bleibt aber
 *  als Schutz für Fremd-Eingaben (DJ-Pult, MCP, alte Links) bestehen. */
export const LEGACY_GENRE_ALIASES: Readonly<Record<string, Genre>> = {
  hardtek: 'Tekno',
};

/**
 * Zentrale Genre-Normalisierung. Bildet den Altwert „Hardtek" (ohne Rücksicht
 * auf Groß-/Kleinschreibung und Leerraum) auf „Tekno" ab und bringt die
 * kanonischen Genres in ihre kanonische Schreibweise („tekno" → „Tekno",
 * „brazilian phonk" → „Brazilian Phonk"). Alles andere bleibt unverändert,
 * null/undefined bleibt null.
 */
export function normalizeGenre(value: string): string;
export function normalizeGenre(value: string | null | undefined): string | null;
export function normalizeGenre(value: string | null | undefined): string | null {
  if (value == null) return null;
  const key = value.trim().toLowerCase();
  const legacy = LEGACY_GENRE_ALIASES[key];
  if (legacy) return legacy;
  const canonical = GENRES.find((g) => g.toLowerCase() === key);
  return canonical ?? value;
}

/** Normalisiert und liefert das kanonische Genre oder null, wenn der Wert
 *  (auch nach Normalisierung) keines der 4 KBK-Genres ist. */
export function toGenre(value: unknown): Genre | null {
  if (typeof value !== 'string') return null;
  const n = normalizeGenre(value);
  return isGenre(n) ? n : null;
}

/** Alle gespeicherten Schreibweisen eines Genres für DB-Filter
 *  (`where: { genre: { in: genreDbValues(g) } }`). SQLite vergleicht
 *  case-sensitiv, deshalb stehen die üblichen Schreibweisen des Altwerts mit
 *  drin. Für unbekannte Werte nur der Wert selbst. */
export function genreDbValues(value: string): string[] {
  const n = normalizeGenre(value);
  const legacy = Object.keys(LEGACY_GENRE_ALIASES).filter((k) => LEGACY_GENRE_ALIASES[k] === n);
  if (legacy.length === 0) return Array.from(new Set([n, value]));
  const variants = new Set<string>([n, value]);
  for (const k of legacy) {
    variants.add(k);
    variants.add(k.toUpperCase());
    variants.add(k.charAt(0).toUpperCase() + k.slice(1));
  }
  return Array.from(variants);
}

/**
 * Ersetzt das Altwort „Hardtek" in freiem Text (Pool-Name, Slot-Label,
 * Event-Titel) durch „Tekno"; GROSS geschrieben wird GROSS ersetzt.
 * „Hardphonk" und „Raggatek" bleiben unberührt (Ganzwort-Treffer).
 */
export function normalizeGenreText(text: string): string;
export function normalizeGenreText(text: string | null | undefined): string | null;
export function normalizeGenreText(text: string | null | undefined): string | null {
  if (text == null) return null;
  return text.replace(/\bhardtek\b/gi, (m) => (m === m.toUpperCase() ? 'TEKNO' : 'Tekno'));
}

export function isGenre(value: unknown): value is Genre {
  return typeof value === 'string' && (GENRES as readonly string[]).includes(value);
}

// Akzentfarbe pro Genre — steuert Cover-Generierung und UI-Akzente.
// Raggatek und Brazilian Phonk teilen sich Grün (Special-Theme-Farbe).
export const GENRE_ACCENT: Record<Genre, string> = {
  Phonk: '#E63B2E',             // rot
  Tekno: '#F5D02E',             // gelb
  Raggatek: '#3FCF4A',          // grün
  'Brazilian Phonk': '#3FCF4A', // grün
};

/** Akzentfarbe eines (ggf. alten) Genre-Werts, null bei unbekanntem Genre. */
export function genreAccent(genre: string | null | undefined): string | null {
  const g = toGenre(genre);
  return g ? GENRE_ACCENT[g] : null;
}

// Radio-Channel pro Genre. KBK sendet auf 2 Channel-Tabs mit den internen
// Kennungen `phonk` und `hardtek` (letzterer heißt sichtbar TEKNO). Raggatek
// läuft im Tekno-Tab, Brazilian Phonk im Phonk-Tab — jeweils als Special-Theme
// mit grünem Akzent (siehe useChannelAccent / TimetableSlot.subgenre).
export const GENRE_CHANNEL: Record<Genre, 'phonk' | 'hardtek'> = {
  Phonk: 'phonk',
  'Brazilian Phonk': 'phonk',
  Tekno: 'hardtek',
  Raggatek: 'hardtek',
};

/** Radio-Channel eines (ggf. alten) Genre-Werts; null bei unbekanntem Genre.
 *  „Hardtek" landet wie „Tekno" auf dem Channel `hardtek`. */
export function genreToChannel(genre: string | null | undefined): 'phonk' | 'hardtek' | null {
  const g = toGenre(genre);
  return g ? GENRE_CHANNEL[g] : null;
}

/** Sichtbare Beschriftung einer Radio-Channel-Kennung. Die Kennung `hardtek`
 *  bleibt intern (URL, localStorage, API), gezeigt wird TEKNO. Unbekannte
 *  Kennungen erscheinen in Großbuchstaben. */
export function channelDisplayLabel(channel: string): string {
  const key = channel.trim().toLowerCase();
  if (key === 'hardtek') return 'TEKNO';
  return key.toUpperCase();
}

// Subgenre-Theme-Override pro Genre — nur die "Neben"-Genres eines Channels
// brauchen einen Override (Raggatek im Tekno-Channel, Brazilian Phonk im
// Phonk-Channel). Phonk/Tekno sind die Channel-Hauptgenres → kein Override.
export const GENRE_SUBGENRE: Record<Genre, 'raggatek' | 'brazilian-phonk' | null> = {
  Phonk: null,
  Tekno: null,
  Raggatek: 'raggatek',
  'Brazilian Phonk': 'brazilian-phonk',
};

// Interne Pool-Slugs, die vom Genre-Namen abweichen. Der Tekno-Pool behält
// seinen Slug `hardtek` (interne Kennung wie der Channel; Links ?pool=hardtek
// und scripts/setup-timetable-24-7.ts hängen daran).
const GENRE_POOL_SLUG_OVERRIDE: Partial<Record<Genre, string>> = {
  Tekno: 'hardtek',
};

// Slug des KBK-Content-Pools für ein Genre (genau 4 Pools, ownerArtistId=null).
// "Brazilian Phonk" → "brazilian-phonk", "Tekno" (und Altwert "Hardtek") → "hardtek".
export function genrePoolSlug(genre: string): string {
  const g = toGenre(genre);
  if (g && GENRE_POOL_SLUG_OVERRIDE[g]) return GENRE_POOL_SLUG_OVERRIDE[g] as string;
  return genre.trim().toLowerCase().replace(/\s+/g, '-');
}

// Subgenre-Theme eines Genres (case-tolerant, Altwerte werden normalisiert).
// Raggatek → 'raggatek', Brazilian Phonk → 'brazilian-phonk', Phonk/Tekno → null.
export function genreSubgenre(genre: string | null | undefined): 'raggatek' | 'brazilian-phonk' | null {
  const g = toGenre(genre);
  return g ? GENRE_SUBGENRE[g] : null;
}

// === App-Konfiguration ===
export const APP_CONFIG = {
  name: 'KaboomKartell',
  shortName: 'KBK',
  tagline: 'Digital Music Label by 4Flow',
  founder: '4Flow',
  genres: GENRES,

  // Upload-Limits
  maxFileSize: 50 * 1024 * 1024, // 50 MB
  allowedAudioTypes: ['audio/mpeg', 'audio/mp3'],
  allowedImageTypes: ['image/jpeg', 'image/png', 'image/webp'],

  // Pagination
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;

// === Discord-Community ===
// Öffentlicher Invite-Link des KBK-Discord-Servers (kein Secret). Von Flow im
// Server erstellt: "Einladung erstellen" → "Bearbeiten" → "Läuft nie ab".
// Verlinkt im Hero-CTA und in der Socials-Sektion.
// Dauerhafter Link (läuft nie ab, kein Nutzungslimit), angelegt am 06.10.2026
// für den Kanal welcome. Der Vorgänger war nach der Standardfrist verfallen.
export const DISCORD_INVITE_URL = 'https://discord.gg/wp8BsFqm7W';

// === Playlist-Typen ===
// 'showcase' (ADR-041): manuell kuratierte Schaufenster-Playlist für externe
// Künstler — darf SOUNDCLOUD-Tracks enthalten, wird von der Auto-Rotation
// ignoriert (rotate-playlists verarbeitet nur *-rotation-Typen) und erscheint
// prominent auf Homepage + /playlists. Radio-Airplay bleibt davon unberührt
// (mapPoolTracks filtert auf LOCAL).
// 'human-only': die eine automatische Playlist mit genau den öffentlichen
// menschlichen Tracks. Sie wird nicht vom Admin angelegt, sondern von
// syncHumanOnlyPlaylist (human-tracks-db.ts) und ist öffentlich nur sichtbar,
// solange es öffentliche menschliche Tracks gibt. rotationDays bleibt null,
// die *-rotation-Schleife fasst sie also nicht an.
export const PLAYLIST_TYPES = {
  MANUAL: 'manual',
  SHOWCASE: 'showcase',
  WEEKLY_ROTATION: 'weekly-rotation',
  MONTHLY_ROTATION: 'monthly-rotation',
  GENRE_ROTATION: 'genre-rotation',
  HUMAN_ONLY: 'human-only',
} as const;

export type PlaylistType = (typeof PLAYLIST_TYPES)[keyof typeof PLAYLIST_TYPES];

export const PLAYLIST_TYPE_LABELS: Record<string, string> = {
  manual: 'Manual',
  showcase: 'Showcase',
  'weekly-rotation': 'Weekly Rotation',
  'monthly-rotation': 'Monthly Rotation',
  'genre-rotation': 'Genre Rotation',
  'human-only': 'Human Only',
};

/**
 * Öffentliche Typ-Etiketten der Rotations-Playlists: Schlüssel im Namensraum
 * `playlists.types`. Manuelle und Showcase-Playlists tragen kein Typ-Etikett,
 * die Mensch-Playlist trägt das Mensch-Tag (Umbau 29.11.2026).
 */
export const PLAYLIST_TYPE_KEYS: Record<string, 'weekly' | 'monthly' | 'genre'> = {
  'weekly-rotation': 'weekly',
  'monthly-rotation': 'monthly',
  'genre-rotation': 'genre',
};

// SoundCloud-Signalfarbe — nur für Showcase-/Embed-Flächen (externe Inhalte),
// nicht Teil der KBK-Genre-Palette.
export const SOUNDCLOUD_ORANGE = '#FF5500';

// === Repeat-Modi (für den Player) ===
export const REPEAT_MODES = ['off', 'all', 'one'] as const;
export type RepeatMode = (typeof REPEAT_MODES)[number];

// === Bot/KI-User Erkennung ===
// Konventionsbasiert: Kein DB-Feld nötig, einfach erweiterbar.
// Später bei Bedarf durch ein isBot-Feld im User-Model ersetzbar.
export const BOT_USERNAMES = new Set(['boomy']);

// Boomy-Konfiguration (KI-Resident Artist)
// autoPublishSecret kommt verpflichtend aus dem Environment (kein Code-Default).
export const BOOMY_CONFIG = {
  username: 'boomy',
  defaultAiDisclosure: AI_DISCLOSURE.AI_GENERATED,
  defaultAiSource: 'suno',
  get autoPublishSecret() {
    return getRequiredSecret('BOOMY_AUTO_PUBLISH_SECRET');
  },
  // Release-Pipeline: alle 2 Tage macht Boomy einen seiner noch nicht
  // öffentlichen AI-Tracks (aiDisclosure='ai_generated', isPublic=false) public.
  releaseIntervalDays: 2,
  // Schwelle für Pool-Status-Alarm: weniger als 4 wartende AI-Tracks = Warnung.
  poolLowThreshold: 4,
};

// === Radio-System ===
export const RADIO_CONFIG = {
  // Schedule-Poll alle 15s. MUSS < VOTE_CLOSE_LEAD_MS (fest 20s, radio-state.ts)
  // bleiben — so erhält der Client den gelockten Crowd-Control-Gewinner garantiert
  // vor dem Track-Ende (sonst greift die schedule-getriebene Übergabe ohne nextTrack,
  // ADR-026). Radio Sync v2: der eigentliche Sync läuft kontinuierlich lokal
  // (controlTickMs), nicht am Poll — der Poll liefert nur die autoritative Zeitlinie.
  pollIntervalMs: 15_000,
  controlTickMs: 1_000,         // PLL-Regelkreis-Takt (Beatmatch), rein client-lokal
  crowdControlPollMs: 9_000,    // Live-Vote-Tally-Poll des Crowd-Control-Widgets
  // Radio Sync v3 (ADR-040): Voll-Blob-Preload des gelockten nächsten Tracks.
  // Kill-Switch Stufe 1: auf false setzen → Ghost-Preloader-Pfad (im Code erhalten).
  blobPreloadEnabled: true,
  // Preload-Start verzögern (Join-Bandbreiten-Kollision vermeiden: Stream des
  // laufenden Tracks nicht mit dem N+1-Voll-Download überlappen lassen).
  preloadDelayMs: 10_000,
  minPoolDurationMinutes: 30,   // Warnung wenn Pool kürzer als 30 Minuten
  // Dauerstream (07.08.2026): EINE endlose Quelle pro Channel statt einzelner
  // Dateien. Der Browser braucht dann kein JavaScript mehr, um Titel
  // aneinanderzuhängen — genau daran starb die Wiedergabe auf gesperrten Handys.
  // Damit entfällt im Radio auch die Tempo-Regelung: alle bekommen dieselben
  // Bytes und sind synchron per Konstruktion, nicht per Nachregeln.
  // Schalter Stufe 1: hier auf false → alter Datei-Weg (im Code erhalten).
  // Stufe 2 pro Gerät: localStorage `kbk_radio_stream` = 'on' | 'off'.
  streamEnabled: true,
} as const;

export const EVENT_TYPES = {
  POOL: 'POOL',
  YOUTUBE: 'YOUTUBE',
  TWITCH: 'TWITCH',
} as const;

export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export const EVENT_TYPE_LABELS: Record<string, string> = {
  POOL: 'Pool Rotation',
  YOUTUBE: 'YouTube Live',
  TWITCH: 'Twitch Live',
};

// Wochentage für Timetable (Sonntag = 0, wie JS Date.getDay())
export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function isBotUser(username: string): boolean {
  return BOT_USERNAMES.has(username.toLowerCase());
}

/**
 * Prüft den Boomy Secret-Key aus dem Authorization-Header.
 * Wird von Auto-Publish und Playlist-Rotation genutzt.
 *
 * Nutzt timing-safe Vergleich, damit Side-Channel-Attacks (Timing-Oracle
 * über String-Equality) nicht das Secret byte-für-byte rekonstruieren können.
 */
import { timingSafeEqual } from 'crypto';

export function validateBoomySecret(authHeader: string | null): boolean {
  if (!authHeader) return false;
  try {
    const a = Buffer.from(authHeader);
    const b = Buffer.from(BOOMY_CONFIG.autoPublishSecret);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
