/**
 * KBK SectionTitle — Section-Header mit Sub-Nummer, Label + Titel.
 * Portiert aus neues Design KBK/app.jsx (Zeilen 320–333).
 *
 * Layout: links kleine Mono-Info "/01/ CONTROL DECK", mittige Linie als
 * Gradient, rechts die große Display-H2.
 *
 * Props:
 *  - sub:    Section-Index (z.B. "01"); ohne sub und label entfällt die kleine
 *            Info-Zeile samt Linie (Startseite, Umbau 29.11.2026)
 *  - label:  Section-Kategorie (z.B. "CONTROL DECK")
 *  - title:  Haupt-Ueberschrift (z.B. "THE COCKPIT")
 *  - accent: Farbakzent für die kleine Info-Zeile (default "green")
 *  - level:  Überschrift-Ebene, 1 für die Hauptüberschrift einer Seite (default 2)
 *  - id:     id der Überschrift (für aria-labelledby des Abschnitts)
 *
 * Abschnittsköpfe der Startseite (PACK, DROPS, SENDEPLAN) nutzen alle diesen
 * Baustein ohne Kicker, damit sie gleich aussehen (Sichtung 30.11.2026, Fund 25).
 */

type Accent = 'green' | 'red' | 'yellow';

interface Props {
  sub?: string;
  label?: string;
  title: string;
  accent?: Accent;
  level?: 1 | 2;
  id?: string;
}

// Farbwerte für die drei Akzent-Varianten.
const ACCENT_HEX: Record<Accent, string> = {
  green: '#3FCF4A',
  red: '#E63B2E',
  yellow: '#F5D02E',
};

export function SectionTitle({
  sub,
  label,
  title,
  accent = 'green',
  level = 2,
  id,
}: Props) {
  const c = ACCENT_HEX[accent];
  const Heading = level === 1 ? 'h1' : 'h2';
  const hasKicker = Boolean(sub || label);

  return (
    <div
      className="kbk-section-title"
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: 14,
        marginBottom: 4,
      }}
    >
      {hasKicker && (
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          color: c,
          letterSpacing: '0.2em',
          fontWeight: 700,
          whiteSpace: 'nowrap',
        }}
      >
        {sub ? `/${sub}/ ` : ''}{label}
      </span>
      )}
      {hasKicker && (
      <div
        className="kbk-section-title-line"
        style={{
          flex: 1,
          height: 1,
          background: `linear-gradient(90deg, ${c}40, transparent)`,
        }}
      />
      )}
      <Heading
        id={id}
        className="kbk-section-title-h2"
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 28,
          fontWeight: 900,
          letterSpacing: '-0.01em',
          color: '#fff',
          margin: 0,
          textTransform: 'uppercase',
        }}
      >
        {title}
      </Heading>
    </div>
  );
}
