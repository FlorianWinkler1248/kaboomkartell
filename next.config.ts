import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// i18n (ADR-031): Cookie-Locale ohne URL-Routing; das Plugin verdrahtet
// nur die Request-Config für Server Components.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Der Unterbau muss nicht in jeder Antwort stehen.
  poweredByHeader: false,

  // Bild-Dienst: eigene Bilder aus public/images und die Cover aus dem
  // Upload-Ordner. Die Cover tragen ein ?v=<Stand> an der Adresse; ohne
  // diesen Eintrag lehnt Next 16 lokale Bilder mit Abfrage-Teil ab.
  images: {
    localPatterns: [{ pathname: '/images/**' }, { pathname: '/api/uploads/**' }],
  },

  // Kein Standalone-Output: Der Server startet mit `next start` (systemd,
  // kein Docker mehr seit 20.05.2026); `output: 'standalone'` passte dazu
  // nicht und warnte bei jedem Start.

  experimental: {
    // Router-Zwischenspeicher (18.08.2026). Next 16 haelt dynamische Routen
    // per Vorgabe 0 Sekunden vor — dadurch loest selbst der Zurueck-Knopf eine
    // volle Server-Runde aus, obwohl die Seite gerade erst besucht wurde.
    // 30 Sekunden machen Zurueck-Navigation sofort, ohne dass Inhalte
    // sichtbar veralten: die Live-Daten (Radio, Publikum) kommen ohnehin
    // ueber eigene Abfragen im Browser, nicht ueber die Seiten-Nutzlast.
    staleTimes: { dynamic: 30 },
  },

  // MCP-Discovery: Link-Header auf jeder Antwort, damit KI-Agenten den
  // öffentlichen MCP-Server schon am HTTP-Header erkennen (Workflow
  // kbk-mcp-discovery). URL-SoT ist src/lib/mcp-info.ts — next.config kann
  // nicht aus src/ importieren, daher hier wörtlich zitiert.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Link',
            value: '<https://mcp.kaboomkartell.com/mcp>; rel="mcp-server"',
          },
        ],
      },
      {
        // Pixel-Icons liegen fest in public/ und wechseln praktisch nie; ohne
        // diese Zeile fragt der Browser bei jedem Seitenaufruf jedes Icon nach.
        source: '/icons/pixel/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' },
        ],
      },
    ];
  },

  // Permanente Redirects fuer umbenannte Routen
  async redirects() {
    return [
      {
        source: '/registrieren',
        destination: '/register',
        permanent: true,
      },
      {
        // Eine Track-Übersicht gibt es nicht, nur /tracks/<slug>; wer die
        // Adresse kürzt, landet in der Bibliothek statt auf der 404-Seite.
        source: '/tracks',
        destination: '/library',
        permanent: false,
      },
      {
        source: '/ueber-uns',
        destination: '/about',
        permanent: true,
      },
      {
        // Das Missions-Brett lebt jetzt auf /plan. Nur die Übersicht zieht um,
        // die Detailseiten /mission/<slug> bleiben, wo sie sind.
        source: '/mission',
        destination: '/plan',
        permanent: true,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
