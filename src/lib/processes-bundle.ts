/**
 * Prozess-Bundle-Loader (Laufzeit, nicht Build-Import).
 *
 * Das Bundle (`src/data/processes-bundle.json`) ist server-resident: Es enthaelt
 * interne Prozess-Beschreibungen und liegt bewusst NICHT im oeffentlichen Repo.
 * Auf dem Server wird es per Symlink aus `data/` bereitgestellt (analog zu
 * `public/uploads`), lokal vom `prebuild` aus dem Brain generiert.
 *
 * Deshalb wird es zur Laufzeit per `fs` gelesen statt statisch importiert — ein
 * statischer `import … from '…json'` wuerde jeden Build ohne die Datei brechen
 * (CI hat weder Brain noch Symlink). Fehlt die Datei, ist die Prozess-Bibliothek
 * leer statt eines Crashes.
 */

import fs from 'node:fs';
import path from 'node:path';

export interface ProcessEntry {
  id: string;
  idRaw: string;
  module: string;
  relPath: string;
  frontmatter: Record<string, unknown>;
  bodyDe: string;
  bodyEn: string | null;
  /** Freigabe für das öffentliche Hilfe-Center, beim Bauen gesetzt. */
  public?: boolean;
}

export interface ProcessesBundle {
  generatedAt: string;
  count: number;
  countWithEn: number;
  processes: ProcessEntry[];
}

const EMPTY: ProcessesBundle = { generatedAt: '', count: 0, countWithEn: 0, processes: [] };
let cached: ProcessesBundle | null = null;

export function loadProcessesBundle(): ProcessesBundle {
  if (cached) return cached;
  try {
    const p = path.join(process.cwd(), 'src', 'data', 'processes-bundle.json');
    cached = JSON.parse(fs.readFileSync(p, 'utf8')) as ProcessesBundle;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

// ----------------------------------------------------------------------------
// Sichtbarkeit + Mapper (geteilt von Admin- und Public-Prozess-Routen)
// ----------------------------------------------------------------------------

/** Audiences, aus denen ein Workflow AUSSCHLIESSLICH bestehen darf, um im
 *  öffentlichen Hilfe-Center zu erscheinen. Der Admin sieht alles; die öffentlichen
 *  Routen filtern serverseitig (nie nur im Frontend, sonst gelangen interne
 *  Anleitungen nach draußen). */
export const PUBLIC_PROCESS_AUDIENCES = ['end-user'] as const;

/** Regel auf dem Frontmatter, gleichlautend mit `isPublicFrontmatter` in
 *  scripts/build-processes-bundle.cjs: nur Nutzer-Audiences, `status: live`,
 *  keine `related_code`-Verweise. Im Zweifel intern. */
export function isPublicFrontmatter(fm: Record<string, unknown>): boolean {
  const audiences = Array.isArray(fm.audiences) ? (fm.audiences as unknown[]) : [];
  if (audiences.length === 0) return false;
  if (!audiences.every((a) => (PUBLIC_PROCESS_AUDIENCES as readonly unknown[]).includes(a))) return false;
  if (fm.status !== 'live') return false;
  const relatedCode = Array.isArray(fm.related_code) ? fm.related_code : fm.related_code ? [fm.related_code] : [];
  if (relatedCode.length > 0) return false;
  return true;
}

/** Ist dieser Workflow für das öffentliche Hilfe-Center freigegeben? Verlangt die
 *  Freigabe aus dem Bau (`public: true`) UND die Regel zur Laufzeit. */
export function isPublicProcess(entry: ProcessEntry): boolean {
  return entry.public === true && isPublicFrontmatter(entry.frontmatter);
}

/** Gibt es mindestens eine öffentliche Anleitung? Sonst zeigt die Seite keinen
 *  Einstieg ins Hilfe-Center (Fuß, Sitemap); /help selbst bleibt erreichbar. */
export function hasPublicHelp(): boolean {
  return loadProcessesBundle().processes.some(isPublicProcess);
}

/** Öffentliche Sicht für eine Seitensprache: de liest den deutschen Text, alle
 *  anderen Sprachen den englischen (mit deutschem Rückfall, falls er fehlt). */
export function processLangFor(locale: string): 'en' | 'de' {
  return locale === 'de' ? 'de' : 'en';
}

export interface ProcessListItem {
  id: string;
  idRaw: string;
  module: string;
  title: string;
  summary: string;
  audiences: string[];
  status: string;
  tier: string;
  lastReviewed: string | null;
  hasEn: boolean;
  hasMermaid: boolean;
  /** Frontmatter-Flag `featured: true` (ADR-039) — featured Artikel sortieren
   *  im Hilfe-Center VOR der alphabetischen Liste und tragen eine Markierung. */
  featured: boolean;
}

export interface ProcessDetail {
  id: string;
  idRaw: string;
  module: string;
  relPath: string;
  title: string;
  titleDe: string;
  summary: string;
  summaryDe: string;
  audiences: string[];
  status: string;
  tier: string;
  lastReviewed: string | null;
  validation: string | null;
  relatedWorkflows: string[];
  relatedAdrs: string[];
  relatedCode: string[];
  readWhen: string[];
  visualisierung: string | null;
  hasEn: boolean;
  requestedLang: 'en' | 'de';
  actualLang: 'en' | 'de' | 'de-fallback';
  body: string;
}

/** Formt einen Bundle-Eintrag in ein Listen-Item (ohne Body). EN mit DE-Fallback
 *  auf Titel-/Summary-Ebene. Geteilt von Admin- und Public-Prozess-Liste. */
export function toProcessListItem(entry: ProcessEntry, lang: 'en' | 'de'): ProcessListItem {
  const fm = entry.frontmatter;
  const titleEn = (fm.title_en as string) || (fm.name as string) || entry.id;
  const summaryEn = (fm.summary_en as string) || (fm.summary as string) || '';
  const titleDe = (fm.name as string) || entry.id;
  const summaryDe = (fm.summary as string) || '';
  return {
    id: entry.id,
    idRaw: entry.idRaw,
    module: entry.module,
    title: lang === 'en' ? titleEn : titleDe,
    summary: lang === 'en' ? summaryEn : summaryDe,
    audiences: (fm.audiences as string[]) || [],
    status: (fm.status as string) || 'draft',
    tier: (fm.tier as string) || 'nice-to-have',
    lastReviewed: (fm.last_reviewed as string) || null,
    hasEn: !!entry.bodyEn,
    hasMermaid: entry.bodyDe.includes('```mermaid'),
    // Strikter Boolean-Check: nur echtes `featured: true` zaehlt (kein "true"-String).
    featured: fm.featured === true,
  };
}

/** Formt einen Bundle-Eintrag in die Detail-Ansicht inkl. Body. EN-Anfrage ohne
 *  bodyEn liefert den DE-Body mit actualLang='de-fallback' (Frontend-Badge). */
export function toProcessDetail(entry: ProcessEntry, requestedLang: 'en' | 'de'): ProcessDetail {
  let body: string;
  let actualLang: 'en' | 'de' | 'de-fallback';
  if (requestedLang === 'en') {
    if (entry.bodyEn) {
      body = entry.bodyEn;
      actualLang = 'en';
    } else {
      body = entry.bodyDe;
      actualLang = 'de-fallback';
    }
  } else {
    body = entry.bodyDe;
    actualLang = 'de';
  }
  const fm = entry.frontmatter;
  return {
    id: entry.id,
    idRaw: entry.idRaw,
    module: entry.module,
    relPath: entry.relPath,
    title: (fm.title_en as string) || (fm.name as string) || entry.id,
    titleDe: (fm.name as string) || entry.id,
    summary: (fm.summary_en as string) || (fm.summary as string) || '',
    summaryDe: (fm.summary as string) || '',
    audiences: (fm.audiences as string[]) || [],
    status: (fm.status as string) || 'draft',
    tier: (fm.tier as string) || 'nice-to-have',
    lastReviewed: (fm.last_reviewed as string) || null,
    validation: (fm.validation as string) || null,
    relatedWorkflows: (fm.related_workflows as string[]) || [],
    relatedAdrs: (fm.related_adrs as string[]) || [],
    relatedCode: (fm.related_code as string[]) || [],
    readWhen: (fm.read_when as string[]) || [],
    visualisierung: (fm.visualisierung as string) || null,
    hasEn: !!entry.bodyEn,
    requestedLang,
    actualLang,
    body,
  };
}
