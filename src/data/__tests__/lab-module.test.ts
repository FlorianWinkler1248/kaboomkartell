import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LAB_MODULE } from '../lab-module';
import de from '../../../messages/de.json';
import en from '../../../messages/en.json';
import es from '../../../messages/es.json';
import fr from '../../../messages/fr.json';

// Die Lab-Übersicht (/learn) rendert je Eintrag eine Karte; jedes Modul braucht Bild und Texte in allen Sprachen.
describe('Lab-Module', () => {
  it('haben eindeutige Schlüssel und das Synth Lab sowie das DJ-Pult als erste Karten', () => {
    const slugs = LAB_MODULE.map((m) => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.slice(0, 2)).toEqual(['synth', 'dj']);
  });

  it('verlinken intern auf /learn/... oder extern auf eine kaboomkartell.com-Subdomain per https', () => {
    for (const m of LAB_MODULE) {
      if (m.extern) expect(m.href).toMatch(/^https:\/\/[a-z0-9-]+\.kaboomkartell\.com\/?$/);
      else expect(m.href.startsWith('/learn/')).toBe(true);
    }
  });

  it('haben ihr Bild unter public/', () => {
    for (const m of LAB_MODULE) expect(existsSync(join(process.cwd(), 'public', m.bild))).toBe(true);
  });

  it('haben Name, Zeile und Hover-Text in allen vier Sprachen', () => {
    for (const sprache of [de, en, es, fr] as Array<{ learn: { modules: Record<string, Record<string, string>> } }>) {
      for (const m of LAB_MODULE) {
        const t = sprache.learn.modules[m.slug];
        expect(t?.name, m.slug).toBeTruthy();
        expect(t?.line, m.slug).toBeTruthy();
        expect(t?.more, m.slug).toBeTruthy();
      }
    }
  });
});
