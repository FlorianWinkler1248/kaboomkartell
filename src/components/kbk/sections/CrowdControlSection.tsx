'use client';

/**
 * CrowdControlSection — Startseiten-Widget für das voting-gesteuerte Radio (ADR-026, ADR-033).
 *
 * ADR-033 (18.06.2026): Gevotet wird das ÜBERNÄCHSTE Lied (N+2). Das nächste Lied (N+1)
 * steht beim Track-Start schon fest und erscheint als kompakte Zeile über dem Raster
 * (kein Vote-Button). Darunter die (bis zu) 5 Kandidaten fürs übernächste als Cover-
 * Kacheln mit Stimmen-Balken; oben rechts ein Ring für die Restzeit des Fensters.
 * Ohne Stimmen wählt der Server zufällig (seeded) aus den 5.
 *
 * Wer abstimmt (Umbau 29.11.2026):
 *   - Mitglied (angemeldet, ab Trust-Tier T1): wie bisher, inkl. Agency-Loop.
 *   - Gast (nicht angemeldet) bei `guestVoting`: stimmt direkt ab, mit dem Kurzzeit-
 *     Schein `guestToken` aus dem letzten Abruf. Bei 403 (Schein abgelaufen) einmal still
 *     neu laden und einmal wiederholen.
 *   - Gast ohne `guestVoting` (oder alter Server ohne das Feld): Weg zur Anmeldung.
 *
 * Datenquelle: GET /api/radio/crowd-control?channel=… (eigener Poll, entkoppelt von der
 * 30s/15s-now-playing-Sync). Vote: POST /api/radio/vote.
 * Workflow + Mechanik: prozesse/kbk-crowd-control.md.
 *
 * PlayerProvider wird NUR gelesen (selectedChannel/radioMode) — nicht umgebaut.
 *
 * Zeit ohne Frame-Takt: Der Ring ist eine reine CSS-Animation (nur transform), einmal je
 * Abruf gesetzt. Die Sekundenzahl ist eine eigene kleine Komponente mit 1s-Takt, der nur
 * läuft, solange der Abschnitt im Bild und der Tab im Vordergrund ist. Der Abschnitt
 * selbst rendert nur bei neuen Daten und an den zwei Fenstergrenzen (ein setTimeout).
 *
 * Platzreserve: Die Daten kommen erst im Browser. Bis der erste Abruf da ist (und solange
 * der Radio-Modus noch hochfährt), steht ein Gerüst. Gerüst und Inhalt teilen dieselben
 * Bausteine fester Höhe (Kopf, Zeile „als nächstes“) und dasselbe Raster mit immer fünf
 * Plätzen; die Kachelhöhe folgt aus der Breite (quadratisch). So sind beide bei jeder
 * Breite und bei 1 bis 5 Kandidaten gleich hoch. Blendet sich der Abschnitt aus (Channel
 * aus, Kill-Switch, Abruf gescheitert), fällt die Lücke zusammen.
 */

import { useState, useEffect, useRef, useCallback, type CSSProperties } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSession } from 'next-auth/react';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useChannelAccent } from '@/hooks/useChannelAccent';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { RADIO_CONFIG, channelDisplayLabel } from '@/lib/constants';
import { showVanity } from '@/lib/vanity';
import { TIER_ORDER, type TrustTier } from '@/lib/badges';
import { recordMyVote } from '@/lib/agency-picks';
import type { Candidate, CrowdControlState } from '@/lib/radio-types';
import { PixelIcon } from '@/components/kbk/icons';

/** Immer fünf Plätze im Raster, damit die Höhe nicht von der Kandidatenzahl abhängt. */
const SLOTS = 5;
const EIGENE_UPLOADS = '/api/uploads/';

// Bausteine fester Höhe; Gerüst und Inhalt nutzen dieselben Klassen.
// Breit: eine Reihe mit fünf quadratischen Kacheln (bei weniger Kandidaten mittig, gleiche
// Kachelbreite). Schmal: zwei Spalten, der fünfte Platz läuft breit als flache Zeile.
// Leere Plätze (weniger als fünf Kandidaten) halten schmal die Höhe und fallen breit weg.
const CROWD_CSS = `
.kbk-crowd-head { display: flex; align-items: center; gap: 12px; height: 40px; margin-bottom: 12px; }
.kbk-crowd-next { display: flex; align-items: center; gap: 8px; height: 32px; margin-bottom: 14px; min-width: 0; }
.kbk-crowd-grid {
  --gap: 12px;
  display: grid;
  gap: var(--gap);
  grid-template-columns: repeat(var(--n, 5), minmax(0, calc((100% - 4 * var(--gap)) / 5)));
  justify-content: center;
}
.kbk-crowd-tile {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1 / 1;
  padding: 0;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(255,255,255,0.04);
  color: #fff;
  text-align: left;
  font: inherit;
}
.kbk-crowd-tile.kbk-crowd-slot-empty { display: none; }
button.kbk-crowd-tile { cursor: pointer; transition: border-color 0.15s ease, opacity 0.15s ease; }
button.kbk-crowd-tile:disabled { cursor: default; }
.kbk-crowd-cover { position: absolute; inset: 0; background: rgba(255,255,255,0.06); }
.kbk-crowd-text {
  position: absolute; left: 0; right: 0; bottom: 0;
  padding: 28px 10px 12px;
  background: linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.82) 70%);
}
.kbk-crowd-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kbk-crowd-bar { position: absolute; left: 0; bottom: 0; height: 4px; transition: width 0.4s ease; pointer-events: none; }
.kbk-crowd-badge {
  position: absolute; top: 6px; right: 6px;
  display: flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 6px;
  background: rgba(0,0,0,0.72);
}
.kbk-crowd-count {
  position: absolute; top: 6px; left: 6px;
  padding: 2px 6px; border-radius: 6px;
  background: rgba(0,0,0,0.72);
  font-family: var(--font-mono); font-size: 12px; font-weight: 700;
}
@media (max-width: 640px) {
  .kbk-crowd-grid { --gap: 10px; grid-template-columns: 1fr 1fr; }
  .kbk-crowd-tile.kbk-crowd-slot-empty { display: block; visibility: hidden; }
  .kbk-crowd-grid > :nth-child(5) { grid-column: 1 / -1; aspect-ratio: auto; height: 72px; }
  .kbk-crowd-grid > :nth-child(5) .kbk-crowd-cover { right: auto; width: 72px; }
  .kbk-crowd-grid > :nth-child(5) .kbk-crowd-text {
    left: 72px; top: 0; padding: 0 40px 0 12px;
    display: flex; flex-direction: column; justify-content: center;
    background: none;
  }
  .kbk-crowd-grid > :nth-child(5) .kbk-crowd-count { left: auto; right: 36px; top: 50%; transform: translateY(-50%); }
  .kbk-crowd-grid > :nth-child(5) .kbk-crowd-badge { top: 50%; transform: translateY(-50%); }
}

/* Restzeit-Ring: zwei Deck-Halbscheiben drehen sich über die volle Fensterdauer und
   decken den Akzentring im Uhrzeigersinn ab. Nur transform, also ohne Neuzeichnen. */
.kbk-crowd-ring { position: relative; flex-shrink: 0; width: 40px; height: 40px; margin-left: auto; }
.kbk-crowd-ring-disc {
  position: absolute; inset: 0; border-radius: 50%; overflow: hidden;
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px));
}
.kbk-crowd-ring-half { position: absolute; top: 0; bottom: 0; width: 50%; overflow: hidden; }
.kbk-crowd-ring-half.r { right: 0; }
.kbk-crowd-ring-half.l { left: 0; }
.kbk-crowd-ring-cover { position: absolute; top: 0; bottom: 0; width: 200%; }
.kbk-crowd-ring-half.r .kbk-crowd-ring-cover {
  right: 0;
  background: linear-gradient(to right, var(--ring-track) 50%, transparent 50%);
  transform-origin: 50% 50%;
  animation-name: kbk-crowd-ring-a;
}
.kbk-crowd-ring-half.l .kbk-crowd-ring-cover {
  left: 0;
  background: linear-gradient(to right, transparent 50%, var(--ring-track) 50%);
  transform-origin: 50% 50%;
  animation-name: kbk-crowd-ring-b;
}
.kbk-crowd-ring-num {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: #fff; letter-spacing: -0.02em;
}
@keyframes kbk-crowd-ring-a { 0% { transform: rotate(0deg); } 50%, 100% { transform: rotate(180deg); } }
@keyframes kbk-crowd-ring-b { 0%, 50% { transform: rotate(0deg); } 100% { transform: rotate(180deg); } }
@media (prefers-reduced-motion: reduce) {
  .kbk-crowd-ring-half { display: none; }
}
`;

/** POST-Ergebnis, auf die Fälle reduziert, die das Widget unterscheidet. */
type VoteResult =
  | { ok: true }
  | { ok: false; status: number; error?: string };

export default function CrowdControlSection() {
  const t = useTranslations('home.crowd');
  const { selectedChannel, radioMode, radioLoading, getServerNow } = usePlayer();
  const { data: session } = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const accent = useChannelAccent();

  const [state, setState] = useState<CrowdControlState | null>(null);
  // Zählt eintreffende Daten; setzt den Ring je Abruf einmal neu.
  const [rev, setRev] = useState(0);
  // Erster Abruf gescheitert und noch keine Daten: Gerüst aufgeben statt ewig reservieren.
  const [loadFailed, setLoadFailed] = useState(false);
  // Wird nur an den zwei Fenstergrenzen erhöht (öffnet, schließt), nicht im Sekundentakt.
  const [, setBoundaryTick] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const channelRef = useRef(selectedChannel);
  channelRef.current = selectedChannel;
  // Callback-Ref: Das Gerüst hat keinen Beobachter; erst der fertige Abschnitt meldet sich.
  const [sectionEl, setSectionEl] = useState<HTMLElement | null>(null);
  const active = useActiveInView(sectionEl);

  const isAuthed = !!session?.user?.id;
  const tier = (session?.user as { trustTier?: string } | undefined)?.trustTier as TrustTier | undefined;
  const canVote = isAuthed && (TIER_ORDER[tier ?? 'T0'] ?? 0) >= TIER_ORDER.T1;
  // Ein alter Server liefert das Feld nicht: undefined zählt wie false.
  const guestMode = !isAuthed && state?.guestVoting === true;

  // --- Poll des Crowd-Control-Zustands ---
  const fetchState = useCallback(async (): Promise<CrowdControlState | null> => {
    const ch = channelRef.current;
    if (!ch) return null;
    try {
      const res = await fetch(`/api/radio/crowd-control?channel=${encodeURIComponent(ch)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      // Antwort für einen inzwischen verlassenen Channel verwerfen (30.11.2026):
      // Nach dem Antippen eines Channels ohne Sendung und dem Rückwechsel konnte
      // dessen späte Antwort (active:false) den frischen Stand überschreiben,
      // und der Abschnitt blieb bis zum nächsten Abruf verschwunden.
      if (ch !== channelRef.current) return null;
      if (json?.success) {
        const next = json.data as CrowdControlState;
        setState(next);
        setRev((r) => r + 1);
        return next;
      }
      setLoadFailed(true);
    } catch (err) {
      console.error('[CrowdControl] fetch failed:', err);
      setLoadFailed(true);
    }
    return null;
  }, []);

  // Verdeckter Tab pollt nicht (Phase 5); beim Zurückkommen sofort einmal holen.
  useEffect(() => {
    fetchState();
    const id = setInterval(() => {
      if (document.hidden) return;
      fetchState();
    }, RADIO_CONFIG.crowdControlPollMs);
    const onVis = () => {
      if (!document.hidden) fetchState();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [fetchState, selectedChannel]);

  // --- Fenstergrenzen: genau ein Zeitgeber bis zur nächsten Grenze ---
  // Öffnet das Fenster oder läuft es ab, muss der Abschnitt neu rendern (Kacheln frei
  // bzw. gesperrt), auch wenn der nächste Abruf noch ein paar Sekunden entfernt ist.
  const windowStartIso = state?.windowStartsAt ?? null;
  const windowEndIso = state?.windowEndsAt ?? null;
  const stateLocked = state?.locked ?? false;
  useEffect(() => {
    if (stateLocked) return;
    const now = getServerNow();
    const start = windowStartIso ? new Date(windowStartIso).getTime() : 0;
    const end = windowEndIso ? new Date(windowEndIso).getTime() : 0;
    const next = start > now ? start : end > now ? end : 0;
    if (!next) return;
    const id = setTimeout(() => setBoundaryTick((n) => n + 1), next - now + 50);
    return () => clearTimeout(id);
  }, [rev, windowStartIso, windowEndIso, stateLocked, getServerNow]);

  // --- POST, für Gast und Mitglied gleich; nur der Schein unterscheidet sich ---
  const postVote = useCallback(
    async (
      base: CrowdControlState,
      candidateTrackId: string,
      guestToken: string | null,
    ): Promise<VoteResult> => {
      try {
        const res = await fetch('/api/radio/vote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: base.channel,
            decisionSeq: base.decisionSeq,
            candidateTrackId,
            ...(guestToken ? { guestToken } : {}),
          }),
        });
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success) return { ok: true };
        return { ok: false, status: res.status, error: json?.error };
      } catch {
        return { ok: false, status: 0 };
      }
    },
    [],
  );

  const goToLogin = useCallback(() => {
    // Der Vote-Moment ist der Conversion-Moment (ADR-035 P0.4). Weg zum Login mit
    // Rücksprung auf die aktuelle Seite (analog Track-Vote).
    toast({ type: 'info', message: t('toastLogin') });
    const cb = encodeURIComponent(window.location.pathname + window.location.search);
    setTimeout(() => router.push(`/login?callbackUrl=${cb}`), 1200);
  }, [toast, t, router]);

  // --- Vote abgeben (optimistisch) ---
  const vote = useCallback(
    async (candidateTrackId: string) => {
      if (!state || state.locked) return;
      // Fenster noch nicht offen (öffnet 20s nach Track-Start)? Kacheln sind dann
      // bereits disabled — defensiver Guard gegen den clock-korrigierten Server-Stand.
      const wStart = state.windowStartsAt ? new Date(state.windowStartsAt).getTime() : 0;
      if (wStart && getServerNow() < wStart) return;

      // Weg 1: Gast ohne Gast-Abstimmung → Anmeldung (wie bisher).
      if (!isAuthed && !guestMode) {
        goToLogin();
        return;
      }
      // Weg 2: Mitglied ohne T1 → Hinweis (wie bisher).
      if (isAuthed && !canVote) {
        toast({ type: 'info', message: t('toastVerify') });
        return;
      }
      if (state.myVote === candidateTrackId) return; // schon gewählt

      // Ab hier stimmen Mitglied und Gast gleich ab; der Gast schickt seinen Schein mit.
      const prev = state;
      setBusyId(candidateTrackId);
      setState((s) => (s ? applyVote(s, candidateTrackId) : s));

      let base = prev;
      let result = await postVote(base, candidateTrackId, guestMode ? prev.guestToken ?? null : null);

      // Gast-Schein ungültig oder abgelaufen: einmal still frisch laden, einmal wiederholen.
      if (!result.ok && result.status === 403 && guestMode) {
        const fresh = await fetchState();
        const stillThere =
          fresh &&
          !fresh.locked &&
          fresh.decisionSeq === prev.decisionSeq &&
          fresh.candidates.some((c) => c.trackId === candidateTrackId);
        if (fresh && stillThere) {
          base = fresh;
          if (fresh.myVote !== candidateTrackId) {
            setState(applyVote(fresh, candidateTrackId));
            result = await postVote(fresh, candidateTrackId, fresh.guestToken ?? null);
          } else {
            result = { ok: true };
          }
        } else {
          result = { ok: false, status: fresh ? 409 : 0 };
        }
      }

      if (result.ok) {
        // Agency-Loop (18.06.2026): erfolgreichen Vote im localStorage merken — der Vote
        // gilt dem ÜBERNÄCHSTEN Lied (N+2) für genau dieses Fenster (base.decisionSeq).
        // Läuft der Track später als decisionSeq+2, erkennt der MiniPlayer „mein Pick läuft".
        // Gilt auch für Gäste: die Erinnerung liegt nur im eigenen Browser.
        recordMyVote(base.channel, base.decisionSeq, candidateTrackId);
      } else {
        setState(base); // Rollback auf den letzten Server-Stand
        if (result.status === 401 && !isAuthed) {
          // Gäste in diesem Fenster aus: Weg zur Anmeldung.
          goToLogin();
        } else if (result.status === 409) {
          toast({ type: 'info', message: t('toastWindowChanged') });
          fetchState();
        } else if (result.status === 429) {
          toast({ type: 'info', message: t('toastThrottled') });
        } else if (result.status === 403 && guestMode) {
          toast({ type: 'info', message: t('toastVoteFailed') });
        } else {
          // API-Texte sind englisch; angezeigt wird der Text der gewählten Sprache.
          toast({ type: 'error', message: t('toastVoteFailed') });
        }
      }
      setBusyId(null);
    },
    [state, isAuthed, guestMode, canVote, toast, fetchState, t, getServerNow, goToLogin, postVote],
  );

  // Gerüst in Endgröße, solange noch nicht feststeht, ob der Abschnitt erscheint:
  // erster Abruf läuft, oder Daten sind da, aber der Radio-Modus fährt noch hoch.
  const pending =
    (!state && !loadFailed) || (!!state?.active && !radioMode && radioLoading);
  if (pending) return <CrowdControlSkeleton />;

  // Nichts anzeigen, wenn der Channel off-air ist / Crowd Control aus / < 2 Kandidaten.
  if (!radioMode || !state || !state.active) return null;

  const totalVotes = state.candidates.reduce((s, c) => s + c.votes, 0);
  // Vanity-Gate: in der ruhigen Phase keine kleinen Zahlen zeigen. Voting bleibt voll
  // funktional; die Zahl erscheint ab VANITY_MIN.votesCast und nur, wenn sie über 0 liegt.
  const showVotes = showVanity(totalVotes, 'votesCast');
  // Radio Sync v2: Fenster gegen die clock-korrigierte SERVER-Zeit rechnen, nicht gegen
  // die Browser-Uhr — ein Uhren-Offset darf den Timer nicht verschieben.
  const serverNow = getServerNow();
  const windowStart = state.windowStartsAt ? new Date(state.windowStartsAt).getTime() : 0;
  const windowEnd = state.windowEndsAt ? new Date(state.windowEndsAt).getTime() : 0;
  const preOpen = !state.locked && windowStart > 0 && serverNow < windowStart;
  const votingOpen = !state.locked && !preOpen && (windowEnd === 0 || serverNow < windowEnd);
  // Fenster-Zeit vorbei, aber Server-Lock noch nicht durchgepollt (bis ~9s Lag).
  const windowClosed = !state.locked && !preOpen && windowEnd > 0 && serverNow >= windowEnd;
  const lockedTrack = state.lockedTrackId
    ? state.candidates.find((c) => c.trackId === state.lockedTrackId)
    : null;

  const accentColor = accent.color;
  const shown = state.candidates.slice(0, SLOTS);
  const emptySlots = SLOTS - shown.length;

  // Ring: Phase und Beschriftung.
  const ringPhase: RingPhase = state.locked
    ? 'locked'
    : windowClosed
      ? 'closing'
      : preOpen
        ? 'preOpen'
        : 'open';
  const ringLockedLabel = lockedTrack ? t('lockedNext', { title: lockedTrack.title }) : t('lockedSet');

  return (
    <section ref={setSectionEl} className="kbk-raster kbk-home-section" aria-labelledby="kbk-vote-titel">
      <style>{CROWD_CSS}</style>
      <div>
        <div
          className="kbk-obsidian framed"
          style={{
            ...obsidianFrameVars(accentColor),
            padding: 24,
            borderRadius: 14,
          }}
        >
          {/* Kopf: Überschrift, Channel-Tag, Restzeit-Ring */}
          <div className="kbk-crowd-head">
            <h2
              id="kbk-vote-titel"
              className="font-heading"
              style={{
                // Gleiche Größe wie die übrigen Abschnittsköpfe (SectionTitle).
                fontSize: 28,
                fontWeight: 900,
                letterSpacing: '0.02em',
                lineHeight: 1,
                margin: 0,
                color: '#fff',
                textShadow: `0 0 22px ${accentColor}55`,
              }}
            >
              {t('heading')}
            </h2>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '3px 8px',
                borderRadius: 6,
                border: `1px solid ${accentColor}66`,
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                letterSpacing: '0.22em',
                color: accentColor,
                textTransform: 'uppercase',
              }}
            >
              <PixelIcon name="auraPulse" size={16} alt="" />
              {channelDisplayLabel(state.channel)}
            </span>
            <TimeRing
              key={`${state.decisionSeq}-${rev}`}
              phase={ringPhase}
              accentColor={accentColor}
              windowStart={windowStart}
              windowEnd={windowEnd}
              getServerNow={getServerNow}
              active={active}
              lockedLabel={ringLockedLabel}
            />
          </div>

          {/* Als nächstes (N+1): fix, kein Vote. Platz bleibt auch ohne Daten reserviert. */}
          <div
            className="kbk-crowd-next"
            role={state.upNextTrackId ? 'group' : undefined}
            aria-label={
              state.upNextTrackId
                ? [t('upNext'), [state.upNextTitle, state.upNextArtist].filter(Boolean).join(', ')].join(': ')
                : undefined
            }
            aria-hidden={state.upNextTrackId ? undefined : true}
          >
            {state.upNextTrackId && (
              <>
                <PixelIcon name="skipNext" size={16} alt="" style={{ flexShrink: 0, opacity: 0.85 }} />
                <span className="kbk-crowd-line" style={{ minWidth: 0, fontSize: 14 }}>
                  <span style={{ fontWeight: 800, color: '#fff' }}>{state.upNextTitle}</span>
                  {state.upNextArtist && (
                    <span style={{ color: 'rgba(255,255,255,0.6)' }}> · {state.upNextArtist}</span>
                  )}
                </span>
              </>
            )}
            {/* Slot-Übergang: Sendeplan zeigt schon das neue Genre, dieses Fenster läuft
                aber noch aus dem vorigen Pool. Kurzer Hinweis in derselben Zeile. */}
            {state.transitioning && (
              <span
                className="kbk-crowd-line"
                style={{
                  marginLeft: 'auto',
                  flexShrink: 0,
                  maxWidth: '45%',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'rgba(255,255,255,0.65)',
                }}
              >
                {t('genreSwitchSoon')}
              </span>
            )}
          </div>

          {/* Kandidaten fürs ÜBERNÄCHSTE Lied (N+2) — hierüber wird gevotet. */}
          <div
            className="kbk-crowd-grid"
            style={{ ['--n' as string]: Math.max(1, shown.length) }}
          >
            {shown.map((c, i) => {
              const isMine = state.myVote === c.trackId;
              const isWinner = state.locked && state.lockedTrackId === c.trackId;
              const countVisible = showVotes && c.votes > 0;
              return (
                <CandidateTile
                  key={c.trackId}
                  candidate={c}
                  wideOnNarrow={i === SLOTS - 1}
                  accentColor={accentColor}
                  selected={isMine || isWinner}
                  badge={isWinner ? 'key' : isMine && !state.locked ? 'check' : null}
                  dimmed={state.locked && !isWinner}
                  // Während eine Stimme unterwegs ist, nur Klicks ignorieren statt die
                  // Knöpfe zu sperren: so bleibt der Tastaturfokus auf der Kachel.
                  disabled={state.locked || !votingOpen}
                  share={totalVotes > 0 ? c.votes / totalVotes : 0}
                  countVisible={countVisible}
                  ariaLabel={
                    `${c.title}, ${c.artist}` + (countVisible ? `, ${t('votes', { count: c.votes })}` : '')
                  }
                  onVote={() => {
                    if (busyId === null) vote(c.trackId);
                  }}
                />
              );
            })}
            {Array.from({ length: emptySlots }, (_, i) => (
              <div key={`leer-${i}`} className="kbk-crowd-tile kbk-crowd-slot-empty" aria-hidden="true" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Optimistische Stimme: alte abziehen, neue addieren, myVote setzen. */
function applyVote(s: CrowdControlState, candidateTrackId: string): CrowdControlState {
  const candidates = s.candidates.map((c) => {
    let votes = c.votes;
    if (c.trackId === s.myVote) votes = Math.max(0, votes - 1);
    if (c.trackId === candidateTrackId) votes = votes + 1;
    return { ...c, votes };
  });
  return { ...s, candidates, myVote: candidateTrackId };
}

/**
 * true, solange das Element (teilweise) im Bild ist und der Tab im Vordergrund liegt.
 * Ohne IntersectionObserver gilt „im Bild“, damit die Zahl nicht stehen bleibt.
 */
function useActiveInView(el: HTMLElement | null): boolean {
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const onVis = () => setTabVisible(document.visibilityState === 'visible');
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) setInView(e.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [el]);

  return inView && tabVisible;
}

type RingPhase = 'preOpen' | 'open' | 'closing' | 'locked';

const RING_TRACK = 'rgba(255,255,255,0.14)';

/**
 * Restzeit-Ring. Wird je Abruf neu gemountet (key), setzt die CSS-Animation dabei genau
 * einmal: Dauer = volle Fensterlänge, negative Verzögerung = schon verstrichene Zeit.
 * Die Sekundenzahl lebt in RingSeconds und tickt nur, solange `active` gilt.
 *   open    → Akzentring leert sich, Sekunden bis Fensterende
 *   preOpen → Ring voll und gedämpft, Sekunden bis Fensterbeginn
 *   closing → leerer Ring, Pixel-Symbol „loading“ (Sperre noch nicht durchgepollt)
 *   locked  → voller Akzentring, Pixel-Symbol „key“
 */
function TimeRing({
  phase,
  accentColor,
  windowStart,
  windowEnd,
  getServerNow,
  active,
  lockedLabel,
}: {
  phase: RingPhase;
  accentColor: string;
  windowStart: number;
  windowEnd: number;
  getServerNow: () => number;
  active: boolean;
  lockedLabel: string;
}) {
  const t = useTranslations('home.crowd');
  // Einmal beim Mount berechnet (also einmal je eintreffendem Abruf).
  const [anim] = useState(() => {
    const now = getServerNow();
    if (!windowEnd || now >= windowEnd) return null;
    const start = windowStart && windowStart < windowEnd ? windowStart : now;
    return { total: windowEnd - start, elapsed: Math.max(0, now - start) };
  });

  const discColor =
    phase === 'open' || phase === 'locked'
      ? accentColor
      : phase === 'preOpen'
        ? `${accentColor}55`
        : RING_TRACK;
  const coverAnim: CSSProperties | undefined =
    phase === 'open' && anim
      ? {
          animationDuration: `${anim.total}ms`,
          animationDelay: `-${anim.elapsed}ms`,
          animationTimingFunction: 'linear',
          animationFillMode: 'forwards',
          animationIterationCount: 1,
        }
      : undefined;

  return (
    <div className="kbk-crowd-ring" style={{ ['--ring-track' as string]: RING_TRACK }}>
      <div className="kbk-crowd-ring-disc" aria-hidden="true" style={{ background: discColor }}>
        {coverAnim && (
          <>
            <div className="kbk-crowd-ring-half r">
              <div className="kbk-crowd-ring-cover" style={coverAnim} />
            </div>
            <div className="kbk-crowd-ring-half l">
              <div className="kbk-crowd-ring-cover" style={coverAnim} />
            </div>
          </>
        )}
      </div>
      {phase === 'locked' || phase === 'closing' ? (
        <span
          className="kbk-crowd-ring-num"
          role="img"
          aria-label={phase === 'locked' ? lockedLabel : t('votingClosing')}
          title={phase === 'locked' ? lockedLabel : t('votingClosing')}
        >
          <PixelIcon name={phase === 'locked' ? 'key' : 'loading'} size={16} alt="" />
        </span>
      ) : (
        <RingSeconds
          target={phase === 'preOpen' ? windowStart : windowEnd}
          getServerNow={getServerNow}
          active={active}
          labelFor={(s) =>
            phase === 'preOpen' ? t('votingOpensIn', { seconds: s }) : t('votingClosesIn', { seconds: s })
          }
        />
      )}
    </div>
  );
}

/**
 * Sekunden bis `target` (Server-Zeit). Eigener Zustand, damit nur diese Zahl neu rendert;
 * der 1s-Zeitgeber läuft nur, solange `active` (im Bild, Tab vorn) gilt.
 */
function RingSeconds({
  target,
  getServerNow,
  active,
  labelFor,
}: {
  target: number;
  getServerNow: () => number;
  active: boolean;
  labelFor: (seconds: number) => string;
}) {
  const calc = useCallback(
    () => (target ? Math.max(0, Math.round((target - getServerNow()) / 1000)) : 0),
    [target, getServerNow],
  );
  const [seconds, setSeconds] = useState(calc);

  useEffect(() => {
    if (!active) return;
    setSeconds(calc());
    const id = setInterval(() => setSeconds(calc()), 1000);
    return () => clearInterval(id);
  }, [active, calc]);

  return (
    // title: am Desktop erklärt der Tooltip die Zahl (Sichtung 30.11.2026, Fund 19).
    <span className="kbk-crowd-ring-num" role="timer" aria-label={labelFor(seconds)} title={labelFor(seconds)}>
      {/* Als Uhrzeit-Form (2:53), damit die Zahl als Restzeit lesbar ist. */}
      <span aria-hidden="true">{seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : seconds}</span>
    </span>
  );
}

/** Eine Cover-Kachel. Antippen = Stimme; Rahmen + Häkchen markieren die eigene Wahl. */
function CandidateTile({
  candidate: c,
  wideOnNarrow,
  accentColor,
  selected,
  badge,
  dimmed,
  disabled,
  share,
  countVisible,
  ariaLabel,
  onVote,
}: {
  candidate: Candidate;
  wideOnNarrow: boolean;
  accentColor: string;
  selected: boolean;
  badge: 'check' | 'key' | null;
  dimmed: boolean;
  disabled: boolean;
  share: number;
  countVisible: boolean;
  ariaLabel: string;
  onVote: () => void;
}) {
  const barPct = Math.round(share * 100);
  // Schmal läuft die fünfte Kachel als flache Zeile mit 72px-Cover.
  const sizes = wideOnNarrow
    ? '(max-width: 640px) 72px, (max-width: 1176px) calc((100vw - 144px) / 5), 200px'
    : '(max-width: 640px) calc((100vw - 106px) / 2), (max-width: 1176px) calc((100vw - 144px) / 5), 200px';
  return (
    <button
      type="button"
      className="kbk-crowd-tile"
      onClick={onVote}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={ariaLabel}
      title={`${c.title}, ${c.artist}`}
      style={{
        border: `2px solid ${selected ? accentColor : 'rgba(255,255,255,0.10)'}`,
        opacity: dimmed ? 0.35 : 1,
      }}
    >
      <span className="kbk-crowd-cover" aria-hidden="true">
        {c.coverUrl ? (
          <Image
            src={c.coverUrl}
            alt=""
            fill
            sizes={sizes}
            // Fremde Adressen (z.B. SoundCloud) kennt der Bild-Dienst nicht: unverändert laden.
            unoptimized={!c.coverUrl.startsWith(EIGENE_UPLOADS)}
            style={{ objectFit: 'cover' }}
          />
        ) : null}
      </span>
      <span className="kbk-crowd-text" aria-hidden="true">
        <span className="kbk-crowd-line" style={{ display: 'block', fontWeight: 700, fontSize: 13 }}>
          {c.title}
        </span>
        <span
          className="kbk-crowd-line"
          style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,0.65)' }}
        >
          {c.artist}
        </span>
      </span>
      {countVisible && (
        <span className="kbk-crowd-count" aria-hidden="true">
          {c.votes}
        </span>
      )}
      {badge && (
        <span className="kbk-crowd-badge" aria-hidden="true">
          <PixelIcon name={badge} size={16} alt="" />
        </span>
      )}
      {barPct > 0 && (
        <span
          className="kbk-crowd-bar"
          aria-hidden="true"
          style={{ width: `${barPct}%`, background: accentColor }}
        />
      )}
    </button>
  );
}

/** Gerüst: dieselben Bausteine fester Höhe und dasselbe Raster mit fünf Plätzen wie der
 *  Inhalt, nur ohne Text. Keine Animation. */
function CrowdControlSkeleton() {
  const place: CSSProperties = { borderRadius: 8, background: 'rgba(255,255,255,0.03)' };
  return (
    <section className="kbk-raster kbk-home-section" aria-hidden="true">
      <style>{CROWD_CSS}</style>
      <div>
        <div
          className="kbk-obsidian"
          style={{
            padding: 24,
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div className="kbk-crowd-head">
            <div style={{ ...place, width: 96, height: 28 }} />
            <div style={{ ...place, width: 72, height: 22 }} />
            <div style={{ ...place, borderRadius: '50%', width: 40, height: 40, marginLeft: 'auto' }} />
          </div>
          <div className="kbk-crowd-next">
            <div style={{ ...place, width: '40%', height: 16 }} />
          </div>
          <div className="kbk-crowd-grid">
            {Array.from({ length: SLOTS }, (_, i) => (
              <div
                key={i}
                className="kbk-crowd-tile"
                style={{ border: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.03)' }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
