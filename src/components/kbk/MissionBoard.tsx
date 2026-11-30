import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import prisma from '@/lib/db';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { isSafeExternalUrl, resolveMissionText } from '@/lib/mission-config';
import { showVanity } from '@/lib/vanity';
import { PixelIcon } from '@/components/kbk/icons';

/**
 * MissionBoard: die Missionskarten auf /plan (ADR-039), früher /mission.
 *
 * Server-Komponente: Daten direkt über prisma, mit leerem Brett statt Fehler,
 * wenn die Datenbank nicht antwortet (Muster WolfpackSection). Missionen
 * entstehen nur bei Flow (Admin) und Boomy (Secret-Route); hier wird gelesen.
 *
 * Sichtbar ist alles außer ARCHIVED, sortiert nach sortOrder. PAUSED und
 * COMPLETED tragen ein Symbol. Fortschritt ist von Hand gepflegt; der Balken
 * kappt bei 100 %, ohne Ziel gibt es keinen Prozentwert. Eine Karte ohne
 * gültigen Link zeigt schlicht keinen Link-Knopf.
 */

const GREEN = '#3FCF4A';
const RED = '#E63B2E';
const YELLOW = '#F5D02E';
const PURPLE = '#9F6BFF';

// Karten-Akzent und Abzeichen-Farbe je Missions-Typ.
const TYPE_COLOR: Record<string, string> = {
  DONATION: YELLOW,
  RECRUITING: GREEN,
  PARTNERSHIP: RED,
  GOAL: PURPLE,
};

// i18n-Schlüssel je Missions-Typ (mission.type.*).
const TYPE_KEY: Record<string, 'donation' | 'recruiting' | 'partnership' | 'goal'> = {
  DONATION: 'donation',
  RECRUITING: 'recruiting',
  PARTNERSHIP: 'partnership',
  GOAL: 'goal',
};

// Zahlen in der gewählten Sprache (1,234 / 1.234 / 1 234).
const fmt = (n: number, locale: string) => n.toLocaleString(locale);

const badgeMono: React.CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: 9,
  letterSpacing: '0.15em',
};

interface MissionCard {
  slug: string;
  title: string;
  type: string;
  summary: string;
  status: string;
  progressCurrent: number | null;
  progressTarget: number | null;
  progressUnit: string | null;
  actionUrl: string | null;
  actionLabel: string | null;
  createdBy: string;
  acceptedCount: number;
}

/** Fortschritts-Balken, nur mit Ziel > 0. Der Balken kappt bei 100 %, die
 *  Zahlen bleiben echt. */
function MissionProgress({
  current,
  target,
  unit,
  color,
  locale,
}: {
  current: number | null;
  target: number;
  unit: string | null;
  color: string;
  locale: string;
}) {
  const cur = current ?? 0;
  const pct = Math.min(100, Math.max(0, Math.round((cur / target) * 100)));
  return (
    <div style={{ marginTop: 10 }}>
      <div
        style={{
          textAlign: 'right',
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          letterSpacing: '0.1em',
          color: '#fff',
          marginBottom: 4,
        }}
      >
        {fmt(cur, locale)} / {fmt(target, locale)}
        {unit ? ` ${unit}` : ''}
      </div>
      <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: color,
            boxShadow: `0 0 8px ${color}80`,
          }}
        />
      </div>
    </div>
  );
}

export default async function MissionBoard() {
  const t = await getTranslations('mission');
  // Aktive Sprache aus dem kbk-locale-Cookie (ADR-031); die Missions-INHALTE
  // löst resolveMissionText feldweise dagegen auf (Rückfall auf EN).
  const locale = await getLocale();

  let missions: MissionCard[] = [];
  try {
    const rows = await prisma.mission.findMany({
      where: { status: { not: 'ARCHIVED' } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        slug: true,
        title: true,
        type: true,
        summary: true,
        status: true,
        progressCurrent: true,
        progressTarget: true,
        progressUnit: true,
        actionUrl: true,
        actionLabel: true,
        translations: true,
        createdBy: true,
        // Echte Mitwirkung zählen: ACCEPTED und COMPLETED (wie /api/missions);
        // WITHDRAWN bleibt als Prüfspur außen vor.
        _count: { select: { acceptances: { where: { status: { in: ['ACCEPTED', 'COMPLETED'] } } } } },
      },
    });
    missions = rows.map((m) => {
      // body wird auf dem Brett nicht gezeigt; der Resolver verlangt ihn,
      // ein leerer String ist hier ein neutraler Platzhalter.
      const text = resolveMissionText({ ...m, body: '' }, locale);
      return {
        slug: m.slug,
        title: text.title,
        type: m.type,
        summary: text.summary,
        status: m.status,
        progressCurrent: m.progressCurrent,
        progressTarget: m.progressTarget,
        progressUnit: m.progressUnit,
        actionUrl: m.actionUrl,
        actionLabel: text.actionLabel,
        createdBy: m.createdBy,
        acceptedCount: m._count.acceptances,
      };
    });
  } catch (err) {
    console.error('MissionBoard missions-query failed:', err);
    missions = [];
  }

  if (missions.length === 0) {
    return (
      <div className="kbk-obsidian framed" style={{ padding: 28, textAlign: 'center' }}>
        <p
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 13,
            color: 'rgba(255,255,255,0.6)',
            margin: 0,
          }}
        >
          {t('empty')}
        </p>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))',
        gap: 12,
      }}
    >
      {missions.map((m) => {
        const color = TYPE_COLOR[m.type] ?? GREEN;
        const hasProgress = m.progressTarget != null && m.progressTarget > 0;
        // Fortschritt ohne Ziel: nur die absolute Zahl, kein Balken.
        const hasAbsoluteProgress = !hasProgress && (m.progressCurrent ?? 0) > 0;
        const viewLabel = `${t('viewMission')}: ${m.title}`;
        return (
          <div
            key={m.slug}
            className="kbk-obsidian framed"
            style={{
              ...obsidianFrameVars(color),
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            {/* Abzeichen-Zeile: Typ, Status, Boomy */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span
                style={{
                  ...badgeMono,
                  fontWeight: 700,
                  color,
                  border: `1px solid ${color}80`,
                  padding: '2px 8px',
                }}
              >
                {t(`type.${TYPE_KEY[m.type] ?? 'goal'}`)}
              </span>
              {m.status === 'PAUSED' && (
                <PixelIcon name="pause" size={16} alt={t('statusPaused')} />
              )}
              {m.status === 'COMPLETED' && (
                <PixelIcon name="success" size={16} alt={t('statusCompleted')} />
              )}
              {m.createdBy === 'boomy' && (
                <span style={{ ...badgeMono, color: PURPLE, letterSpacing: '0.1em' }}>
                  {t('calledByBoomy')}
                </span>
              )}
            </div>

            <h3
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 16,
                fontWeight: 900,
                color: '#fff',
                letterSpacing: '0.04em',
                margin: 0,
                textTransform: 'uppercase',
              }}
            >
              {m.title}
            </h3>

            <p
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'rgba(255,255,255,0.65)',
                lineHeight: 1.55,
                margin: 0,
                flex: 1,
              }}
            >
              {m.summary}
            </p>

            {hasProgress && (
              <MissionProgress
                current={m.progressCurrent}
                target={m.progressTarget as number}
                unit={m.progressUnit}
                color={color}
                locale={locale}
              />
            )}

            {hasAbsoluteProgress && (
              <div
                style={{
                  marginTop: 10,
                  textAlign: 'right',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  letterSpacing: '0.1em',
                  color: '#fff',
                }}
              >
                {t('progressAbsolute', {
                  value: `${fmt(m.progressCurrent as number, locale)}${m.progressUnit ? ` ${m.progressUnit}` : ''}`,
                })}
              </div>
            )}

            {/* Fuß-Zeile: Detail, Zähler, Link (nur mit gültiger Adresse) */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                alignItems: 'center',
                marginTop: 6,
              }}
            >
              <Link
                href={`/mission/${m.slug}`}
                aria-label={viewLabel}
                title={t('viewMission')}
                style={{
                  width: 44,
                  height: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: `1px solid ${color}66`,
                }}
              >
                <PixelIcon name="arrowRight" size={16} alt="" />
              </Link>
              {/* Zähler erst ab Schwelle (VANITY_MIN.missionAcceptances). */}
              {showVanity(m.acceptedCount, 'missionAcceptances') && (
                <span
                  title={t('acceptedCount', { count: m.acceptedCount })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    color: 'rgba(255,255,255,0.6)',
                  }}
                >
                  <PixelIcon name="userGroup" size={16} alt="" />
                  <span aria-hidden="true">{m.acceptedCount}</span>
                  <span className="sr-only">{t('acceptedCount', { count: m.acceptedCount })}</span>
                </span>
              )}
              <div style={{ flex: 1 }} />
              {/* Nur http(s) wird zum href (zod sichert nur den Schreibweg). */}
              {isSafeExternalUrl(m.actionUrl) && (
                <a
                  href={m.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={m.actionLabel ? undefined : t('actionDefault')}
                  title={m.actionLabel ? undefined : t('actionDefault')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 44,
                    fontFamily: 'var(--font-display)',
                    fontSize: 10,
                    fontWeight: 900,
                    letterSpacing: '0.1em',
                    color: '#0A0B0C',
                    background: color,
                    padding: '8px 14px',
                    textDecoration: 'none',
                    clipPath: 'polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <PixelIcon name="link" size={16} alt="" />
                  {m.actionLabel}
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
