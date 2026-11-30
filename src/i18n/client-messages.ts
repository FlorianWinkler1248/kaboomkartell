/**
 * Welche Übersetzungen der Browser bekommt (Handy-Gewicht, Plan 5.1).
 *
 * Bis 29.11.2026 ging der ganze Katalog (alle Namensräume, rund 43 KB je
 * Sprache) mit jeder Seite an den Client, obwohl Server-Komponenten ihre Texte
 * über getTranslations auf dem Server holen und der Browser davon nichts
 * braucht. Jetzt gilt:
 *
 *  - GLOBAL: was die Client-Komponenten des Grundgerüsts (Kopfzeile, Fußzeile,
 *    MiniPlayer, Toasts, Fehlerseite, Ladeanzeige) und mehrfach genutzte
 *    Bausteine brauchen. Das Root-Layout reicht genau diese Teile weiter.
 *  - SEGMENT: was nur die Client-Komponenten eines Bereichs brauchen. Das
 *    Layout des Bereichs hängt <SegmentMessages segment="..."> ein; dort werden
 *    die Teile zu den globalen dazugelegt.
 *
 * Ein Eintrag ist ein Namensraum oder ein Pfad darin ("auth.login"). Der Test
 * src/i18n/__tests__/client-messages.test.ts folgt den Importen jeder Seite
 * und prüft, dass jeder Namensraum aus einem useTranslations-Aufruf von dieser
 * Liste gedeckt ist.
 * Wer eine Client-Komponente mit neuem Namensraum einhängt, trägt ihn hier ein.
 *
 * Client-tauglich: keine Server-Importe.
 */

export type ClientMessages = { [key: string]: ClientMessages | string };

/** Teile, die jede Seite im Browser hat. */
export const GLOBAL_CLIENT_NAMESPACES = [
  'commonUi', // ToastProvider, LoadingSpinner (Root-loading, Admin, Studio)
  'error', // app/error.tsx
  'footer', // SiteFooter
  'hero', // Hero auf der Startseite (erstes Bild, bewusst ohne eigenes Segment)
  'home.crowd', // MiniPlayer, CrowdControlSection
  'locale', // LocaleSwitcher in der Kopfzeile
  'myPlaylist', // LikesProvider, MyPlaylistClient
  'nav', // TopNavBar, MusicTabs
  'player', // MiniPlayer, PlayerModeBar, PlayerQueueDrawer, LikesProvider, AuraLikeButton, ChannelAutoSwitchNotice
  'widgetsUi', // TwitchLiveBanner, AiBadge, VotingStats, SynthLayout, ArtistsLiveStreamCard
] as const;

/**
 * Teile je Bereich. Schlüssel ist der Ordner unter src/app, dessen layout.tsx
 * <SegmentMessages segment="<Schlüssel>"> einhängt. Kein Schlüssel darf in
 * einem anderen liegen (der innere Provider ersetzt sonst den äußeren).
 */
export const SEGMENT_CLIENT_NAMESPACES = {
  agent: ['agentAuthorize'],
  artists: ['artists', 'playerUi', 'showcase'],
  'forgot-password': ['auth.forgot'],
  help: ['help'],
  'learn/synthesizer': ['synth'],
  library: ['library'],
  login: ['auth.login'],
  mcp: ['kbkUi'],
  mission: ['mission.accept'],
  plan: ['plan.apply'],
  playlists: ['pagesUi', 'playerUi', 'playlists', 'showcase'],
  register: ['auth.register', 'passwordField'],
  'reset-password': ['auth.reset', 'passwordField'],
  schedule: ['schedule'],
  settings: ['agentAccess', 'connections', 'security', 'settings'],
  tracks: ['playerUi', 'track'],
  'verify-email': ['auth.verify'],
} as const satisfies Record<string, readonly string[]>;

export type ClientMessageSegment = keyof typeof SEGMENT_CLIENT_NAMESPACES;

function isMessages(value: unknown): value is ClientMessages {
  return typeof value === 'object' && value !== null;
}

/**
 * Nimmt aus dem Katalog nur die genannten Pfade. Die Teilbäume werden nicht
 * kopiert, sondern übernommen: zwei Auswahlen aus demselben Katalog teilen
 * sich dieselben Objekte.
 */
export function pickMessages(messages: ClientMessages, paths: readonly string[]): ClientMessages {
  const result: ClientMessages = {};
  for (const path of paths) {
    const parts = path.split('.');
    let source: ClientMessages | string | undefined = messages;
    for (const part of parts) {
      source = isMessages(source) ? source[part] : undefined;
    }
    if (source === undefined) continue;

    let target = result;
    for (const part of parts.slice(0, -1)) {
      const next = target[part];
      if (!isMessages(next)) target[part] = {};
      target = target[part] as ClientMessages;
    }
    target[parts[parts.length - 1]] = source;
  }
  return result;
}

/** Legt `extra` über `base`, verschachtelte Namensräume werden zusammengeführt. */
export function mergeMessages(base: ClientMessages, extra: ClientMessages): ClientMessages {
  const result: ClientMessages = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    const existing = result[key];
    result[key] = isMessages(existing) && isMessages(value) ? mergeMessages(existing, value) : value;
  }
  return result;
}
