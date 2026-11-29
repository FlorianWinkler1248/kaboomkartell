/**
 * Deckt die Übersetzungs-Auslieferung jede Client-Komponente? (Plan 5.1)
 *
 * Der Test folgt von jeder Einstiegsdatei unter src/app (page, layout, loading,
 * error, not-found) allen Importen innerhalb von src und sammelt jedes
 * useTranslations('x'). Was er findet, muss von GLOBAL_CLIENT_NAMESPACES oder
 * dem Segment der Datei gedeckt sein, sonst gäbe es zur Laufzeit
 * MISSING_MESSAGE. Er zählt eher zu viel als zu wenig: auch Server-Dateien auf
 * dem Weg werden durchsucht.
 *
 * Annahme: Ein Segment-Layout legt <SegmentMessages> um alles, was es rendert.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  GLOBAL_CLIENT_NAMESPACES,
  SEGMENT_CLIENT_NAMESPACES,
  mergeMessages,
  pickMessages,
  type ClientMessages,
} from '../client-messages';

const SRC = path.resolve(process.cwd(), 'src');
const APP = path.join(SRC, 'app');
const MESSAGES = path.resolve(process.cwd(), 'messages');
const ENTRY = /^(page|layout|loading|error|not-found|template|default|global-error)\.tsx$/;
const SEGMENTS = SEGMENT_CLIENT_NAMESPACES as Record<string, readonly string[]>;

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else return null;
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
    if (fs.existsSync(base + ext)) return base + ext;
  }
  return null;
}

const fileCache = new Map<string, { deps: string[]; namespaces: string[] }>();
function scan(file: string) {
  const cached = fileCache.get(file);
  if (cached) return cached;
  const source = fs.readFileSync(file, 'utf8');
  const deps: string[] = [];
  for (const m of source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
    const resolved = resolveImport(file, m[1]);
    if (resolved) deps.push(resolved);
  }
  // Ohne Zeichenketten-Argument (leer oder Variable) wird zu '*': nicht prüfbar.
  const namespaces = [...source.matchAll(/useTranslations\(\s*([^)]*?)\s*\)/g)].map((m) => {
    const literal = /^['"]([^'"]+)['"]$/.exec(m[1]);
    return literal ? literal[1] : '*';
  });
  const info = { deps, namespaces };
  fileCache.set(file, info);
  return info;
}

/** Namensraum → Dateien, die ihn nutzen, für alles, was `entry` erreicht. */
function reachableNamespaces(entry: string): Map<string, Set<string>> {
  const seen = new Set<string>();
  const out = new Map<string, Set<string>>();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const info = scan(file);
    for (const ns of info.namespaces) {
      if (!out.has(ns)) out.set(ns, new Set());
      out.get(ns)!.add(path.relative(SRC, file));
    }
    stack.push(...info.deps);
  }
  return out;
}

function entryFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (p !== path.join(APP, 'api')) out.push(...entryFiles(p));
    } else if (ENTRY.test(e.name)) out.push(p);
  }
  return out;
}

/** Segment-Schlüssel, unter dem eine Einstiegsdatei liegt (oder null). */
function segmentOf(file: string): string | null {
  const dir = path.relative(APP, path.dirname(file)).split(path.sep).join('/');
  for (const key of Object.keys(SEGMENTS)) {
    if (dir === key || dir.startsWith(key + '/')) return key;
  }
  return null;
}

function covers(paths: readonly string[], ns: string): boolean {
  return paths.some((p) => ns === p || ns.startsWith(p + '.'));
}

describe('Übersetzungen im Browser (client-messages)', () => {
  it('jede Seite bekommt jeden Namensraum, den ihre Client-Komponenten nutzen', () => {
    const missing: string[] = [];
    for (const entry of entryFiles(APP)) {
      const segment = segmentOf(entry);
      const available = [...GLOBAL_CLIENT_NAMESPACES, ...(segment ? SEGMENTS[segment] : [])];
      for (const [ns, users] of reachableNamespaces(entry)) {
        if (!covers(available, ns)) {
          missing.push(`${path.relative(SRC, entry)}: '${ns}' (${[...users].join(', ')})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('jedes Segment hängt SegmentMessages in seinem layout.tsx ein', () => {
    for (const key of Object.keys(SEGMENTS)) {
      const layout = path.join(APP, key, 'layout.tsx');
      expect(fs.existsSync(layout), layout).toBe(true);
      const source = fs.readFileSync(layout, 'utf8');
      expect(source).toContain(`<SegmentMessages segment="${key}">`);
    }
  });

  it('kein Segment liegt in einem anderen', () => {
    const keys = Object.keys(SEGMENTS);
    for (const a of keys) {
      for (const b of keys) {
        if (a !== b) expect(a.startsWith(b + '/'), `${a} in ${b}`).toBe(false);
      }
    }
  });

  it('jeder ausgelieferte Pfad steht in allen Katalogen', () => {
    const all = [...GLOBAL_CLIENT_NAMESPACES, ...Object.values(SEGMENTS).flat()];
    for (const file of fs.readdirSync(MESSAGES).filter((f) => f.endsWith('.json'))) {
      const catalog = JSON.parse(fs.readFileSync(path.join(MESSAGES, file), 'utf8')) as ClientMessages;
      for (const p of all) {
        const picked = pickMessages(catalog, [p]);
        expect(Object.keys(picked).length, `${file}: ${p}`).toBe(1);
      }
    }
  });

  it('pickMessages und mergeMessages führen verschachtelte Pfade zusammen', () => {
    const catalog: ClientMessages = {
      home: { crowd: { a: 'A' }, drops: { b: 'B' } },
      auth: { login: { c: 'C' }, register: { d: 'D' } },
      nav: { e: 'E' },
    };
    const global = pickMessages(catalog, ['nav', 'home.crowd']);
    expect(global).toEqual({ nav: { e: 'E' }, home: { crowd: { a: 'A' } } });
    expect(global.nav).toBe(catalog.nav);

    const segment = pickMessages(catalog, ['home.drops', 'auth.login', 'gibtsnicht']);
    expect(mergeMessages(global, segment)).toEqual({
      nav: { e: 'E' },
      home: { crowd: { a: 'A' }, drops: { b: 'B' } },
      auth: { login: { c: 'C' } },
    });
  });
});
