/**
 * MCP-Discovery — Single Source of Truth für alle Discovery-Oberflächen.
 *
 * Client-safe: KEINE Server-Imports (prisma/fs/nodemailer) — wird von
 * Client-Komponenten (AiAgentsSection, /mcp-Seite) und dem Root-Layout
 * gleichermaßen importiert (Boundary-Regel, prozesse/pflicht/client-server-boundary.md).
 *
 * Statische Spiegel dieser Werte (bei Änderung mitziehen — Wirkungs-Kette im
 * Workflow kbk-mcp-discovery): public/.well-known/mcp.json, public/llms.txt,
 * public/robots.txt, next.config.ts (Link-Header).
 *
 * Versprochen wird nur, was der Server real kann: read-only + play_channel +
 * token-gated vote_track (Agenten-Auth-Bridge, ADR-035) + get_multiverse
 * (Kanon-Möglichkeitsraum, ADR-036/037).
 */

export const MCP_SERVER_URL = 'https://mcp.kaboomkartell.com/mcp';
export const MCP_HEALTH_URL = 'https://mcp.kaboomkartell.com/health';
export const MCP_SERVER_NAME = 'KaboomKartell Radio';
export const MCP_TRANSPORT = 'streamable-http';
export const MCP_RATE_LIMIT_PER_MIN = 60;
/** Technische Schreibweise für Maschinen-Dateien; die Seite /mcp übersetzt. */
export const MCP_RATE_LIMIT = `${MCP_RATE_LIMIT_PER_MIN} requests/min per IP`;
export const MCP_DOCS_PATH = '/mcp';

/**
 * Tool-Inventar des Live-Servers (15 Tools: 13 lesend, dazu play_channel und
 * das token-gesicherte vote_track), gruppiert für die UI. Gruppen-Titel und
 * Beschreibungen stehen übersetzt im Namensraum `mcpPage` (groups.<key>,
 * tools.<name>); hier nur Schlüssel und Tool-Namen.
 */
export const MCP_TOOL_GROUPS: ReadonlyArray<{
  key: 'radio' | 'library' | 'multiverse' | 'community' | 'player';
  tools: ReadonlyArray<string>;
}> = [
  {
    key: 'radio',
    tools: [
      'get_now_playing',
      'list_channels',
      'get_schedule',
      'get_next_drop',
      'get_crowd_control',
      'vote_track',
    ],
  },
  {
    key: 'library',
    tools: ['search_tracks', 'get_track', 'list_playlists', 'get_playlist'],
  },
  {
    key: 'multiverse',
    tools: ['get_multiverse'],
  },
  {
    key: 'community',
    tools: ['get_stats', 'get_twitch_status', 'get_live_alert'],
  },
  {
    key: 'player',
    tools: ['play_channel'],
  },
];

export const MCP_TOOL_COUNT = MCP_TOOL_GROUPS.reduce(
  (n, g) => n + g.tools.length,
  0,
);
