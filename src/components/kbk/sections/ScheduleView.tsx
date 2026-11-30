'use client';

/**
 * ScheduleView: interaktive Sendeplan-Ansicht mit drei Zeit-Scopes.
 *
 * Drei Scopes über ein Segmented Control:
 *   - JETZT   (Default): pro Sender eine Karte: was läuft (Genre-Block und
 *             echter Track via now-playing), Restzeit, was als Nächstes kommt.
 *   - HEUTE:  die 24h-Timeline mit zwei Sender-Lanes; Blöcke sind antippbar
 *             und klappen ein Detail-Panel auf. Jetzt-Linie live.
 *   - WOCHE:  Event-Fokus: die Tages-Rotation ist an allen Tagen gleich, nur
 *             die Events wechseln. Tage ohne Event zeigen nur das Rotations-Symbol.
 *
 * Zeiten (Sichtung 30.11.2026, Funde 43 bis 46): Der Server liefert Minuten in
 * UTC. Angezeigt wird in der Ortszeit des Besuchers (lib/ortszeit.ts, dieselben
 * Helfer wie die Kacheln auf der Startseite); die Zone steht einmal oben
 * („Ortszeit · 10:17 MEZ"). Der erste Durchgang rechnet mit RUECKFALL_ZONE,
 * danach übernimmt die Zone des Browsers. Rechnungen (laufender Block,
 * Restzeit) bleiben in UTC, nur Anzeige und Timeline werden verschoben.
 *
 * Reine Präsentations-Insel: Server (`schedule/page.tsx`) berechnet die Segmente
 * und Events und übergibt sie serialisierbar. Der laufende Track wird
 * client-seitig über /api/radio/now-playing nachgeladen (mit Rückfall).
 */

import { Tag } from '@/components/kbk/Tag';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { normalizeGenre } from '@/lib/constants';
import { RUECKFALL_ZONE, uhrzeit, zonenName, zonenVersatz } from '@/lib/ortszeit';
import { PixelIcon } from '@/components/kbk/icons';

const PURPLE = '#9146FF';

export interface Seg {
  startMin: number;
  endMin: number;
  color: string;
  genre: string;
}
export interface ChannelData {
  key: 'phonk' | 'hardtek';
  label: string;
  accent: string;
  segments: Seg[];
}
export interface EventData {
  id: string;
  label: string;
  color: string;
  isStream: boolean;
  /** Wochentag in UTC (0 = Sonntag) bei wiederkehrenden Events, sonst null. */
  recurringDow: number | null;
  /** Beginn und Ende in Minuten seit Mitternacht UTC. */
  startMin: number;
  endMin: number;
  /** Beginn als Millisekunden (einmalige Events: echtes Datum). */
  startMs: number;
}
export interface ScheduleViewProps {
  serverTimeMs: number;
  sameEveryDay: boolean;
  channels: ChannelData[];
  events: EventData[];
  /** Wochentags-Kürzel Mo..So (index 0 = Montag), lokalisiert vom Server. */
  weekdayLabels: string[];
}

type Scope = 'now' | 'today' | 'week';
type T = ReturnType<typeof useTranslations>;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
/** Minuten seit Mitternacht → „HH:MM" (24:00 bleibt 24:00). */
function hhmm(min: number): string {
  if (min >= 1440) return '24:00';
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
/** UTC-Minuten → Ortszeit-Minuten (0..1439). */
function lokal(min: number, versatz: number): number {
  return (((min + versatz) % 1440) + 1440) % 1440;
}
/** Countdown-Sekunden → "1h 04m" (>1h) bzw. "04:37" (<1h). */
function fmtCountdown(totalSec: number): string {
  if (totalSec < 0) totalSec = 0;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${pad(m)}m`;
  return `${pad(m)}:${pad(s)}`;
}
/** Gleiches Genre? (Kanal-Wort, Genre-Wort, Groß/klein egal) */
function gleich(a: string, b: string): boolean {
  return normalizeGenre(a).toLowerCase() === normalizeGenre(b).toLowerCase();
}

/** Segmente in Ortszeit verschieben; was über Mitternacht läuft, wird geteilt. */
function lokaleSegmente(segs: Seg[], versatz: number): Seg[] {
  const out: Seg[] = [];
  for (const s of segs) {
    const start = lokal(s.startMin, versatz);
    const len = s.endMin - s.startMin;
    const end = start + len;
    if (end <= 1440) out.push({ ...s, startMin: start, endMin: end });
    else {
      out.push({ ...s, startMin: start, endMin: 1440 });
      out.push({ ...s, startMin: 0, endMin: end - 1440 });
    }
  }
  return out.sort((a, b) => a.startMin - b.startMin);
}

interface NowTrack {
  title: string;
  artist: string | null;
}

interface Zeit {
  /** Versatz der Ortszeit gegenüber UTC in Minuten. */
  versatz: number;
  /** Zonen-Kürzel, z. B. „MEZ". */
  zone: string;
  /** Zone für Intl (undefined = Browser). */
  tz?: string;
}

export default function ScheduleView({
  serverTimeMs,
  sameEveryDay,
  channels,
  events,
  weekdayLabels,
}: ScheduleViewProps) {
  const t = useTranslations('schedule');
  const locale = useLocale();
  const [scope, setScope] = useState<Scope>('now');

  // Live-Uhr: Server-Zeitbasis + verstrichene Client-Zeit → sekundengenauer NOW.
  const mountRef = useRef<number>(Date.now());
  const [tick, setTick] = useState(0);
  // Zone: erst die Rückfall-Zone (gleich auf Server und beim Hydrieren), dann die des Browsers.
  const [tz, setTz] = useState<string | undefined>(RUECKFALL_ZONE);
  useEffect(() => {
    setTz(undefined);
    const id = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  // tick fließt in effectiveNow ein (bewusst gelesen, kein Dead-State)
  void tick;

  const effectiveNowMs = serverTimeMs + (Date.now() - mountRef.current);
  const nowDate = new Date(effectiveNowMs);
  const nowSecOfDay =
    nowDate.getUTCHours() * 3600 + nowDate.getUTCMinutes() * 60 + nowDate.getUTCSeconds();
  const nowMin = nowSecOfDay / 60;
  const zeit: Zeit = {
    versatz: zonenVersatz(nowDate, tz),
    zone: zonenName(nowDate, locale, tz),
    tz,
  };

  // Laufende Tracks je Channel (Bonus über now-playing; Fallback = Genre-Block).
  const [nowTracks, setNowTracks] = useState<Record<string, NowTrack | null>>({});
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result: Record<string, NowTrack | null> = {};
      await Promise.all(
        channels.map(async (ch) => {
          try {
            const res = await fetch(`/api/radio/now-playing?channel=${ch.key}`);
            const json = await res.json();
            const tr = json?.data?.track;
            if (tr && tr.title) {
              const artist =
                typeof tr.artist === 'string'
                  ? tr.artist
                  : tr.artist?.displayName || tr.artist?.username || null;
              result[ch.key] = { title: tr.title, artist };
            } else {
              result[ch.key] = null;
            }
          } catch {
            result[ch.key] = null;
          }
        })
      );
      if (!cancelled) setNowTracks(result);
    }
    load();
    // Alle 20s auffrischen; verdeckter Tab pollt nicht, beim Zurückkommen sofort.
    const id = window.setInterval(() => {
      if (document.hidden) return;
      load();
    }, 20000);
    const onVis = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [channels]);

  const scopes: { key: Scope; label: string }[] = [
    { key: 'now', label: t('scopeNow') },
    { key: 'today', label: t('scopeToday') },
    { key: 'week', label: t('scopeWeek') },
  ];

  return (
    <div>
      <style>{scheduleCss}</style>

      {/* Segmented Control, rechts die Uhr in Ortszeit mit Zone */}
      <div className="kbk-sched-tabs" role="tablist" aria-label={t('pageTitle')}>
        {scopes.map((s) => (
          <button
            key={s.key}
            role="tab"
            aria-selected={scope === s.key}
            className={`kbk-sched-tab${scope === s.key ? ' is-active' : ''}`}
            onClick={() => setScope(s.key)}
          >
            {s.label}
          </button>
        ))}
        <span className="kbk-sched-utc" suppressHydrationWarning>
          {t('localTime')} · {uhrzeit(nowDate, locale, tz)} {zeit.zone}
        </span>
      </div>

      {scope === 'now' && (
        <NowScope
          channels={channels}
          nowMin={nowMin}
          nowSecOfDay={nowSecOfDay}
          nowTracks={nowTracks}
          zeit={zeit}
          t={t}
        />
      )}
      {scope === 'today' && <TodayScope channels={channels} nowMin={nowMin} zeit={zeit} t={t} />}
      {scope === 'week' && (
        <WeekScope
          events={events}
          weekdayLabels={weekdayLabels}
          nowMs={effectiveNowMs}
          sameEveryDay={sameEveryDay}
          zeit={zeit}
          t={t}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- NOW ---- */

function findCurrentSeg(segs: Seg[], nowMin: number): Seg | null {
  return segs.find((s) => nowMin >= s.startMin && nowMin < s.endMin) ?? null;
}
function findNextSeg(segs: Seg[], nowMin: number): Seg | null {
  const upcoming = segs
    .filter((s) => s.startMin > nowMin)
    .sort((a, b) => a.startMin - b.startMin);
  // Wrap: nach Mitternacht der erste Block des Tages
  if (upcoming.length) return upcoming[0];
  return segs.slice().sort((a, b) => a.startMin - b.startMin)[0] ?? null;
}

function NowScope({
  channels,
  nowMin,
  nowSecOfDay,
  nowTracks,
  zeit,
  t,
}: {
  channels: ChannelData[];
  nowMin: number;
  nowSecOfDay: number;
  nowTracks: Record<string, NowTrack | null>;
  zeit: Zeit;
  t: T;
}) {
  const v = zeit.versatz;
  return (
    <div className="kbk-sched-now">
      {channels.map((ch) => {
        const cur = findCurrentSeg(ch.segments, nowMin);
        const next = findNextSeg(ch.segments, nowMin);
        const track = nowTracks[ch.key];

        if (!cur) {
          // Sender sendet gerade nicht (z. B. Tekno 2h an, 2h aus): gleich hohe,
          // gedämpfte Karte mit Sendername und Startzeit, ohne Alarm-Wort.
          return (
            <div
              key={ch.key}
              className="kbk-obsidian kbk-sched-now-card is-off"
              style={obsidianFrameVars('#33363A')}
            >
              <span className="kbk-sched-now-genre" style={{ color: 'rgba(255,255,255,0.45)' }}>
                {ch.label}
              </span>
              {next && (
                <span className="kbk-sched-now-meta">
                  {t('backAt', { time: hhmm(lokal(next.startMin, v)) })}
                </span>
              )}
            </div>
          );
        }

        const secLeft = Math.round(cur.endMin * 60 - nowSecOfDay);
        // Kanal nur nennen, wenn er nicht schon das Genre ist (Fund 43).
        const kanalExtra = !gleich(ch.label, cur.genre);
        const nextGleich = next ? gleich(next.genre, cur.genre) : false;
        return (
          <div
            key={ch.key}
            className="kbk-obsidian framed kbk-sched-now-card"
            style={obsidianFrameVars(cur.color)}
          >
            <div className="kbk-sched-now-head">
              <span className="kbk-sched-now-genre" style={{ color: cur.color, textShadow: `0 0 16px ${cur.color}66` }}>
                {cur.genre}
              </span>
              <span className="kbk-sched-live">
                <span className="kbk-sched-live-dot" />
                {t('onAir')}
              </span>
            </div>
            {kanalExtra && (
              <div className="kbk-sched-ch" style={{ color: ch.accent, marginBottom: 12 }}>
                {ch.label}
              </div>
            )}

            {track && (
              <div className="kbk-sched-now-track">
                <PixelIcon name="musicNote" size={16} alt={t('nowPlaying')} />
                <span className="kbk-sched-now-track-title">
                  {track.title}
                  {track.artist ? <span className="kbk-sched-now-track-artist"> · {track.artist}</span> : null}
                </span>
              </div>
            )}

            <div className="kbk-sched-now-meta">
              {t('timeRange', { start: hhmm(lokal(cur.startMin, v)), end: hhmm(lokal(cur.endMin, v)) })} ·{' '}
              <span className="kbk-sched-count" style={{ color: cur.color }}>
                {t('timeLeft', { time: fmtCountdown(secLeft) })}
              </span>
            </div>

            {/* Fortschritt im aktuellen Block */}
            <div className="kbk-sched-prog">
              <div
                className="kbk-sched-prog-fill"
                style={{
                  width: `${Math.min(100, Math.max(0, ((nowMin - cur.startMin) / (cur.endMin - cur.startMin)) * 100))}%`,
                  background: cur.color,
                }}
              />
            </div>

            {next && (
              <div className="kbk-sched-next">
                <span className="kbk-sched-next-label">{t('upNext')}</span>
                {!nextGleich && (
                  <Tag kind="genre" genre={next.genre} />
                )}
                <span className="kbk-sched-next-time">{hhmm(lokal(next.startMin, v))}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------- TODAY ---- */

function TodayScope({
  channels,
  nowMin,
  zeit,
  t,
}: {
  channels: ChannelData[];
  nowMin: number;
  zeit: Zeit;
  t: T;
}) {
  // Ausgewählter Block (Ausklapp-Detail): key "chIdx-segIdx"
  const [selected, setSelected] = useState<string | null>(null);
  // Dezimalzahl der Dauer in der gewählten Sprache (1.5 h / 1,5 h).
  const locale = useLocale();
  const v = zeit.versatz;
  const nowLokal = lokal(nowMin, v);
  const nowPct = (nowLokal / 1440) * 100;

  // Lanes in Ortszeit: verschoben, über Mitternacht geteilt.
  const lanes = useMemo(
    () => channels.map((ch) => ({ ...ch, segments: lokaleSegmente(ch.segments, v) })),
    [channels, v],
  );

  // Legende nur mit Genres, die im Plan vorkommen (Fund 44).
  const legende = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of channels) for (const s of ch.segments) {
      const g = normalizeGenre(s.genre);
      if (!map.has(g)) map.set(g, s.color);
    }
    return [...map.entries()];
  }, [channels]);

  const sel = useMemo(() => {
    if (!selected) return null;
    const [ci, si] = selected.split('-').map(Number);
    const ch = lanes[ci];
    const seg = ch?.segments[si];
    if (!ch || !seg) return null;
    const live = nowLokal >= seg.startMin && nowLokal < seg.endMin;
    return { ch, seg, live };
  }, [selected, lanes, nowLokal]);

  return (
    <div
      className="kbk-obsidian framed kbk-sched-today"
      style={obsidianFrameVars('#3FCF4A')}
    >
      <div className="kbk-sched-grid">
        {/* Achse: Beschriftung genau über den Rasterlinien der Lanes */}
        <div />
        <div className="kbk-sched-axis">
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
            <span
              key={h}
              className={`kbk-sched-tick${h % 6 === 0 ? '' : ' minor'}`}
              style={{
                left: `${(h / 24) * 100}%`,
                transform: h === 24 ? 'translateX(-100%)' : h === 0 ? 'none' : 'translateX(-50%)',
              }}
            >
              {pad(h)}:00
            </span>
          ))}
        </div>

        {lanes.map((ch, ci) => (
          <TodayLane
            key={ch.key}
            ch={ch}
            ci={ci}
            nowLokal={nowLokal}
            nowPct={nowPct}
            selected={selected}
            onSelect={setSelected}
            t={t}
          />
        ))}
      </div>

      {/* Ausklapp-Detail (Touch + Desktop) */}
      {sel && (
        <div className="kbk-sched-detail" style={{ borderColor: `${sel.seg.color}66` }}>
          <button
            className="kbk-sched-detail-close"
            aria-label={t('closeDetails')}
            title={t('closeDetails')}
            onClick={() => setSelected(null)}
          >
            <PixelIcon name="x" size={16} alt="" />
          </button>
          <div className="kbk-sched-detail-genre" style={{ color: sel.seg.color }}>
            {sel.seg.genre}
            {sel.live && (
              <span className="kbk-sched-live" style={{ marginLeft: 10 }}>
                <span className="kbk-sched-live-dot" />
                {t('onAir')}
              </span>
            )}
          </div>
          <div className="kbk-sched-detail-grid">
            {!gleich(sel.ch.label, sel.seg.genre) && (
              <Detail label={t('detailChannel')} value={sel.ch.label} color={sel.ch.accent} />
            )}
            <Detail
              label={t('detailWindow')}
              value={`${t('timeRange', { start: hhmm(sel.seg.startMin), end: hhmm(sel.seg.endMin) })} ${zeit.zone}`}
            />
            <Detail
              label={t('detailLength')}
              value={`${(Math.round((sel.seg.endMin - sel.seg.startMin) / 60 * 10) / 10).toLocaleString(locale)} h`}
            />
          </div>
        </div>
      )}

      {/* Legende: Jetzt-Linie und nur die Genres, die vorkommen */}
      <div className="kbk-sched-legend">
        <span className="kbk-sched-legend-now">
          <span className="kbk-sched-legend-nowbar" />
          {t('now')} · {hhmm(nowLokal)} {zeit.zone}
        </span>
        {legende.map(([genre, color]) => (
          <LegendItem key={genre} color={color} label={genre} />
        ))}
      </div>
    </div>
  );
}

function TodayLane({
  ch,
  ci,
  nowLokal,
  nowPct,
  selected,
  onSelect,
  t,
}: {
  ch: ChannelData;
  ci: number;
  nowLokal: number;
  nowPct: number;
  selected: string | null;
  onSelect: (k: string | null) => void;
  t: T;
}) {
  return (
    <>
      <div className="kbk-sched-lane-label" style={{ color: ch.accent, textShadow: `0 0 10px ${ch.accent}66` }}>
        {ch.label}
      </div>
      <div className="kbk-sched-lane">
        {ch.segments.map((s, si) => {
          const live = nowLokal >= s.startMin && nowLokal < s.endMin;
          const key = `${ci}-${si}`;
          const isSel = selected === key;
          const spanne = t('timeRange', { start: hhmm(s.startMin), end: hhmm(s.endMin) });
          const leftPct = (s.startMin / 1440) * 100;
          const widthPct = ((s.endMin - s.startMin) / 1440) * 100;
          return (
            <button
              key={key}
              className={`kbk-sched-seg${isSel ? ' is-sel' : ''}`}
              onClick={() => onSelect(isSel ? null : key)}
              aria-pressed={isSel}
              aria-label={`${s.genre}, ${spanne}`}
              style={{
                left: `${leftPct}%`,
                width: `calc(${widthPct}% - 2px)`,
                background: live ? `${s.color}77` : `${s.color}22`,
                borderLeft: `2px solid ${s.color}`,
                boxShadow: isSel
                  ? `inset 0 0 0 1px ${s.color}, 0 0 14px ${s.color}66`
                  : live
                    ? `inset 0 0 12px ${s.color}88`
                    : 'none',
              }}
              title={`${spanne} · ${s.genre}`}
            />
          );
        })}
        <div
          aria-hidden="true"
          className="kbk-sched-nowline"
          style={{ left: `${nowPct}%` }}
        />
      </div>
    </>
  );
}

function Detail({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="kbk-sched-detail-cell">
      <div className="kbk-sched-detail-label">{label}</div>
      <div className="kbk-sched-detail-value" style={color ? { color } : undefined}>
        {value}
      </div>
    </div>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="kbk-sched-legend-item">
      <span className="kbk-sched-legend-sq" style={{ background: color }} />
      {label}
    </span>
  );
}

/* --------------------------------------------------------------- WEEK ---- */

function WeekScope({
  events,
  weekdayLabels,
  nowMs,
  sameEveryDay,
  zeit,
  t,
}: {
  events: EventData[];
  weekdayLabels: string[];
  nowMs: number;
  sameEveryDay: boolean;
  zeit: Zeit;
  t: T;
}) {
  const locale = useLocale();
  const v = zeit.versatz;
  // Heute in Ortszeit, Montag-basiert (0 = Montag).
  const heuteLokal = new Date(nowMs + v * 60_000);
  const todayIdx = (heuteLokal.getUTCDay() + 6) % 7;

  // Wiederkehrende Events nach Wochentag in Ortszeit gruppieren.
  const byDay = useMemo(() => {
    const map = new Map<number, EventData[]>();
    for (const e of events) {
      if (e.recurringDow == null) continue;
      const total = (((e.recurringDow * 1440 + e.startMin + v) % 10080) + 10080) % 10080;
      const dowLokal = Math.floor(total / 1440); // 0 = Sonntag
      const idx = (dowLokal + 6) % 7;
      const arr = map.get(idx) ?? [];
      arr.push(e);
      map.set(idx, arr);
    }
    return map;
  }, [events, v]);

  // Einmalige Events: datierte Liste unter dem Raster, Datum in Ortszeit.
  const oneTime = useMemo(() => events.filter((e) => e.recurringDow == null), [events]);
  const fmtWann = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: zeit.tz,
  });

  return (
    <div className="kbk-sched-week-wrap">
      <div className="kbk-sched-week">
        {weekdayLabels.map((label, idx) => {
          const dayEvents = byDay.get(idx) ?? [];
          const isToday = idx === todayIdx;
          return (
            <div
              key={idx}
              className={`kbk-obsidian kbk-sched-week-day${isToday ? ' is-today' : ''}${dayEvents.length ? ' has-event' : ''}`}
              style={obsidianFrameVars(dayEvents.some((e) => e.isStream) ? PURPLE : '#242628')}
            >
              <div className="kbk-sched-week-dow">
                {label}
                {isToday && <span className="kbk-sched-week-today">{t('today')}</span>}
              </div>
              {dayEvents.length === 0 ? (
                // Nur Rotation: ein Symbol statt „nur Rotation" an jedem Tag (Fund 45).
                sameEveryDay && (
                  <span className="kbk-sched-week-rot" title={t('rotation')}>
                    <PixelIcon name="refresh" size={14} alt={t('rotation')} />
                  </span>
                )
              ) : (
                dayEvents.map((e) => (
                  <div key={e.id} className="kbk-sched-week-event">
                    {e.isStream && <span className="kbk-sched-week-ev-dot" />}
                    <span className="kbk-sched-week-ev-time" style={{ color: e.color }}>
                      {t('timeRange', { start: hhmm(lokal(e.startMin, v)), end: hhmm(lokal(e.endMin, v)) })}
                    </span>
                    <span className="kbk-sched-week-ev-name">{e.label}</span>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      {oneTime.length > 0 && (
        <div className="kbk-sched-special">
          <div className="kbk-sched-special-label">{t('specialEvents')}</div>
          <div className="kbk-sched-special-list">
            {oneTime.map((e) => (
              <div
                key={e.id}
                className="kbk-obsidian framed kbk-sched-special-chip"
                style={obsidianFrameVars(e.color)}
              >
                {e.isStream && <span className="kbk-sched-week-ev-dot" />}
                <span className="kbk-sched-special-when" style={{ color: e.color }}>
                  {fmtWann.format(new Date(e.startMs))}
                </span>
                <span className="kbk-sched-special-name">{e.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- CSS ---- */

const scheduleCss = `
.kbk-sched-tabs {
  display: flex; align-items: center; gap: 6px; margin: 20px 0 22px;
  flex-wrap: wrap;
}
.kbk-sched-tab {
  font-family: var(--font-display); font-size: 13px; letter-spacing: 0.08em;
  color: rgba(255,255,255,0.55); background: rgba(255,255,255,0.04);
  border: 1px solid rgba(255,255,255,0.08); border-radius: 10px;
  padding: 9px 18px; cursor: pointer; transition: all 0.18s ease;
}
.kbk-sched-tab:hover { color: #fff; border-color: rgba(63,207,74,0.4); }
@media (max-width: 480px) {
  /* Drei Reiter in einer Zeile, auch in langen Sprachen (Runde 2). */
  .kbk-sched-tab { font-size: 11px; letter-spacing: 0.04em; padding: 9px 10px; min-height: 44px; }
}
.kbk-sched-tab.is-active {
  color: #0A0B0C; background: var(--rasta-green); border-color: var(--rasta-green);
  box-shadow: 0 0 18px rgba(63,207,74,0.4);
}
.kbk-sched-utc {
  margin-left: auto; font-family: var(--font-mono); font-size: 10px;
  letter-spacing: 0.14em; color: rgba(255,255,255,0.4);
}

/* NOW */
.kbk-sched-now { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.kbk-sched-now-card { border-radius: 14px; padding: 22px 24px; min-height: 160px; }
.kbk-sched-now-card.is-off { opacity: 0.72; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
.kbk-sched-now-card.is-off .kbk-sched-now-genre { margin-bottom: 0; }
.kbk-sched-now-card.is-off .kbk-sched-now-meta { margin: 0; }
.kbk-sched-now-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.kbk-sched-now-head .kbk-sched-now-genre { margin-bottom: 0; }
.kbk-sched-ch { font-family: var(--font-display); font-size: 15px; font-weight: 900; letter-spacing: 0.14em; }
.kbk-sched-live { display: inline-flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: 10px; font-weight: 700; letter-spacing: 0.14em; color: #fff; }
.kbk-sched-live-dot { width: 8px; height: 8px; border-radius: 50%; background: #FF3B6B; box-shadow: 0 0 8px #FF3B6B; animation: kk-pulse 1s infinite; }
.kbk-sched-off-dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.25); }
.kbk-sched-now-genre { font-family: var(--font-display); font-size: 30px; line-height: 1.05; letter-spacing: 0.01em; margin-bottom: 12px; }
.kbk-sched-now-track { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; min-width: 0; }
.kbk-sched-now-track-title { font-family: var(--font-body); font-size: 14px; font-weight: 600; color: #fff; }
.kbk-sched-now-track-artist { color: rgba(255,255,255,0.55); font-weight: 400; }
.kbk-sched-now-meta { font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.06em; color: rgba(255,255,255,0.55); margin-bottom: 12px; }
.kbk-sched-count { font-weight: 700; }
.kbk-sched-prog { height: 4px; border-radius: 2px; background: rgba(255,255,255,0.08); overflow: hidden; margin-bottom: 14px; }
.kbk-sched-prog-fill { height: 100%; border-radius: 2px; transition: width 0.9s linear; }
.kbk-sched-next { display: flex; align-items: center; gap: 8px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08); }
.kbk-sched-next-label { font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.16em; color: rgba(255,255,255,0.4); text-transform: uppercase; }
.kbk-sched-next-dot { width: 8px; height: 8px; border-radius: 2px; }
.kbk-sched-next-genre { font-family: var(--font-body); font-size: 13px; font-weight: 600; color: #fff; }
.kbk-sched-next-time { margin-left: auto; font-family: var(--font-mono); font-size: 11px; color: rgba(255,255,255,0.5); }

/* TODAY */
.kbk-sched-today { border-radius: 14px; padding: 22px; }
.kbk-sched-grid { display: grid; grid-template-columns: 96px 1fr; gap: 10px; align-items: center; }
.kbk-sched-axis { position: relative; height: 14px; }
.kbk-sched-tick { position: absolute; font-family: var(--font-mono); font-size: 10px; color: rgba(255,255,255,0.4); letter-spacing: 0.05em; white-space: nowrap; }
/* Rasterlinien unter den Lanes, genau unter den Achsen-Beschriftungen (alle 3 Stunden). */
.kbk-sched-lane-label { font-family: var(--font-display); font-size: 12px; font-weight: 900; letter-spacing: 0.12em; }
.kbk-sched-lane { position: relative; height: 42px; border-radius: 4px;
  background-color: rgba(255,255,255,0.03);
  background-image: repeating-linear-gradient(to right, rgba(255,255,255,0.12) 0, rgba(255,255,255,0.12) 1px, transparent 1px, transparent 12.5%);
}
.kbk-sched-seg { position: absolute; top: 0; bottom: 0; padding: 0; border: none; border-radius: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; overflow: hidden; transition: box-shadow 0.15s ease, transform 0.15s ease; }
.kbk-sched-seg:hover { transform: translateY(-1px); z-index: 3; }
.kbk-sched-seg.is-sel { z-index: 4; }
.kbk-sched-nowline { position: absolute; top: -4px; bottom: -4px; width: 2px; background: #fff; box-shadow: 0 0 8px rgba(255,255,255,0.8); z-index: 2; pointer-events: none; }
.kbk-sched-detail { position: relative; margin-top: 16px; padding: 16px 18px; border: 1px solid; border-radius: 10px; background: rgba(0,0,0,0.25); animation: kk-fadein 0.25s ease; }
.kbk-sched-detail-close { position: absolute; top: 2px; right: 2px; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; background: none; border: none; cursor: pointer; opacity: 0.6; }
.kbk-sched-detail-close:hover { opacity: 1; }
.kbk-sched-detail-genre { font-family: var(--font-display); font-size: 20px; letter-spacing: 0.02em; margin-bottom: 12px; display: flex; align-items: center; }
.kbk-sched-detail-grid { display: flex; flex-wrap: wrap; gap: 22px; }
.kbk-sched-detail-cell { display: flex; flex-direction: column; gap: 3px; }
.kbk-sched-detail-label { font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.16em; color: rgba(255,255,255,0.4); text-transform: uppercase; }
.kbk-sched-detail-value { font-family: var(--font-body); font-size: 14px; font-weight: 600; color: #fff; }
.kbk-sched-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.08); font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.1em; color: rgba(255,255,255,0.55); }
.kbk-sched-legend-now { color: #fff; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
.kbk-sched-legend-nowbar { width: 8px; height: 8px; background: #fff; }
.kbk-sched-legend-item { display: inline-flex; align-items: center; gap: 6px; }
.kbk-sched-legend-sq { width: 9px; height: 9px; border-radius: 2px; }

/* WEEK */
.kbk-sched-week-wrap { display: flex; flex-direction: column; gap: 14px; }
.kbk-sched-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 10px; }
.kbk-sched-week-day { border-radius: 10px; padding: 14px 12px; min-height: 96px; display: flex; flex-direction: column; gap: 8px; }
.kbk-sched-week-day.is-today { box-shadow: inset 0 0 0 1px rgba(63,207,74,0.5); }
.kbk-sched-week-dow { font-family: var(--font-display); font-size: 13px; font-weight: 900; letter-spacing: 0.1em; color: #fff; display: flex; flex-direction: column; gap: 4px; }
.kbk-sched-week-today { font-family: var(--font-mono); font-size: 8px; letter-spacing: 0.12em; color: var(--rasta-green); }
.kbk-sched-week-rot { margin-top: auto; opacity: 0.35; line-height: 0; }
.kbk-sched-week-event { display: flex; flex-direction: column; gap: 2px; }
.kbk-sched-week-ev-dot { width: 7px; height: 7px; border-radius: 50%; background: #FF3B6B; box-shadow: 0 0 6px #FF3B6B; animation: kk-pulse 1.2s infinite; }
.kbk-sched-week-ev-time { font-family: var(--font-mono); font-size: 10px; font-weight: 700; }
.kbk-sched-week-ev-name { font-family: var(--font-body); font-size: 11px; font-weight: 600; color: #fff; line-height: 1.2; }
.kbk-sched-special { display: flex; flex-direction: column; gap: 10px; margin-top: 4px; }
.kbk-sched-special-label { font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.16em; color: rgba(255,255,255,0.45); text-transform: uppercase; }
.kbk-sched-special-list { display: flex; flex-wrap: wrap; gap: 10px; }
.kbk-sched-special-chip { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 8px; }
.kbk-sched-special-when { font-family: var(--font-mono); font-size: 11px; font-weight: 700; letter-spacing: 0.08em; }
.kbk-sched-special-name { font-family: var(--font-display); font-size: 12px; font-weight: 900; letter-spacing: 0.04em; color: #fff; text-transform: uppercase; }

/* Tablet */
@media (max-width: 1023px) {
  .kbk-sched-now-genre { font-size: 26px; }
  .kbk-sched-week { grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .kbk-sched-week-day { padding: 10px 8px; min-height: 88px; }
  .kbk-sched-week-dow { font-size: 11px; }
}

/* Mobile */
@media (max-width: 767px) {
  .kbk-sched-now { grid-template-columns: 1fr; }
  .kbk-sched-now-genre { font-size: 28px; }
  .kbk-sched-utc { width: 100%; margin-left: 0; order: 3; }
  .kbk-sched-grid { grid-template-columns: 46px 1fr; gap: 7px; }
  .kbk-sched-lane { height: 34px; }
  .kbk-sched-lane-label { font-size: 10px; }
  .kbk-sched-tick.minor { display: none; }
  .kbk-sched-week { grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .kbk-sched-week-day { min-height: auto; }
}
`;
