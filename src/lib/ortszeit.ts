/**
 * Ortszeit: Zeiten in der Zeitzone des Besuchers, in seiner Sprache
 * (Sichtung 30.11.2026, Funde 22, 23, 43).
 *
 * Startseite (Sendeplan-Kacheln) und /schedule nutzen dieselben Helfer, damit
 * beide dieselbe Zeitbasis und dasselbe Format zeigen: 24-Stunden-Uhr in jeder
 * Sprache, relative Angaben über Intl.RelativeTimeFormat („in 47 Min.",
 * „dans 47 min", „heute", „morgen"). Ein „heute Abend" gibt es nicht mehr:
 * „heute 14:00" ist immer richtig, „Abend" wäre es erst ab 18 Uhr.
 *
 * `timeZone` undefined heißt: Zeitzone des Browsers. Auf dem Server rendert
 * der erste Durchgang mit RUECKFALL_ZONE, der Browser rechnet danach in seiner
 * eigenen Zone nach.
 *
 * Client-tauglich: keine Server-Importe.
 */

/** Zone für den ersten Server-Durchgang, bevor der Browser übernimmt. */
export const RUECKFALL_ZONE = 'Europe/Berlin';

const MINUTE = 60_000;

/** „14:00", 24-Stunden-Uhr in jeder Sprache. */
export function uhrzeit(d: Date, locale: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(d);
}

/** Kurzname der Zone in der Sprache, z. B. „MEZ", „CET", „UTC+1". */
export function zonenName(d: Date, locale: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZoneName: 'short', timeZone }).formatToParts(d);
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
}

/** Volles Datum mit Uhrzeit und Zone, für title-Attribute. */
export function langeZeit(d: Date, locale: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
    timeZone,
  }).format(d);
}

/** Kalendertag (JJJJ-MM-TT) in der Zone, für Heute/Morgen-Vergleiche. */
function tagKennung(d: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(d);
}

/** Minuten seit Mitternacht in der Zone. */
export function minuteDesTages(d: Date, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

/** Versatz der Zone gegenüber UTC in Minuten zum Zeitpunkt `d` (MEZ: +60). */
export function zonenVersatz(d: Date, timeZone?: string): number {
  const utc = d.getUTCHours() * 60 + d.getUTCMinutes();
  let diff = minuteDesTages(d, timeZone) - utc;
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  return diff;
}

/**
 * Wann etwas beginnt, kurz: „jetzt live" (liveWort), „in 47 Min.", „in 3 Std.",
 * „heute 14:00", „morgen 02:00", „Fr. 18:00".
 */
export function bis(start: Date, now: Date, locale: string, liveWort: string, timeZone?: string): string {
  const diffMin = Math.round((start.getTime() - now.getTime()) / MINUTE);
  if (diffMin <= 0) return liveWort;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (diffMin < 60) return rtf.format(diffMin, 'minute');
  if (diffMin < 180) return rtf.format(Math.round(diffMin / 60), 'hour');
  const zeit = uhrzeit(start, locale, timeZone);
  const heute = tagKennung(now, timeZone);
  const morgen = tagKennung(new Date(now.getTime() + 24 * 60 * MINUTE), timeZone);
  const tag = tagKennung(start, timeZone);
  if (tag === heute) return `${rtf.format(0, 'day')} ${zeit}`;
  if (tag === morgen) return `${rtf.format(1, 'day')} ${zeit}`;
  const wochentag = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone }).format(start);
  return `${wochentag} ${zeit}`;
}
