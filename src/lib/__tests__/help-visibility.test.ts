// Sichtbarkeit des öffentlichen Hilfe-Centers (/help, /api/processes).
// Garantie: Gäste sehen nur Anleitungen, die das Frontmatter AUSSCHLIESSLICH für
// Nutzer bestimmt; interne Anleitungen kommen weder in die Liste noch über die
// direkte Adresse. Die Regel steht zweimal (Bau-Skript und Laufzeit) und muss
// gleich entscheiden.
// Lauf: `pnpm exec vitest run src/lib/__tests__/help-visibility.test.ts`.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import path from 'node:path'
import { createRequire } from 'node:module'
import type { ProcessEntry, ProcessesBundle } from '../processes-bundle'

const nodeRequire = createRequire(import.meta.url)
const buildScript = nodeRequire(
  path.resolve(process.cwd(), 'scripts', 'build-processes-bundle.cjs'),
) as { isPublicFrontmatter: (fm: Record<string, unknown>) => boolean }

let bundle: ProcessesBundle

vi.mock('../processes-bundle', async (importOriginal) => {
  const real = await importOriginal<typeof import('../processes-bundle')>()
  return { ...real, loadProcessesBundle: () => bundle }
})

const { isPublicFrontmatter, isPublicProcess } = await import('../processes-bundle')
const listRoute = await import('../../app/api/processes/route')
const detailRoute = await import('../../app/api/processes/[id]/route')

function entry(id: string, fm: Record<string, unknown>, pub?: boolean): ProcessEntry {
  return {
    id,
    idRaw: id,
    module: 'kbk',
    relPath: `${id}.md`,
    frontmatter: { name: `Titel ${id}`, title_en: `Title ${id}`, summary: 'Kurz', summary_en: 'Short', ...fm },
    bodyDe: `Deutscher Text ${id}`,
    bodyEn: `English text ${id}`,
    public: pub ?? buildScript.isPublicFrontmatter(fm),
  }
}

const CASES: Array<[string, Record<string, unknown>, boolean]> = [
  ['nur Nutzer, live', { audiences: ['end-user'], status: 'live' }, true],
  ['Nutzer plus Entwickler', { audiences: ['end-user', 'developer'], status: 'live' }, false],
  ['Nutzer plus Prüfer', { audiences: ['end-user', 'auditor'], status: 'live' }, false],
  ['nur power-user', { audiences: ['power-user'], status: 'live' }, false],
  ['Nutzer, aber Code-Verweise', { audiences: ['end-user'], status: 'live', related_code: ['src/a.ts'] }, false],
  ['Nutzer, Entwurf', { audiences: ['end-user'], status: 'draft' }, false],
  ['Nutzer, geplant', { audiences: ['end-user'], status: 'geplant' }, false],
  ['ohne audiences', { status: 'live' }, false],
  ['audiences als Text', { audiences: 'end-user', status: 'live' }, false],
  ['leere audiences', { audiences: [], status: 'live' }, false],
]

describe('Regel für öffentliche Anleitungen', () => {
  for (const [name, fm, expected] of CASES) {
    it(`${name}: ${expected ? 'öffentlich' : 'intern'}, Bau und Laufzeit gleich`, () => {
      expect(buildScript.isPublicFrontmatter(fm)).toBe(expected)
      expect(isPublicFrontmatter(fm)).toBe(expected)
    })
  }

  it('ohne Freigabe aus dem Bau bleibt auch eine passende Anleitung intern', () => {
    const fm = { audiences: ['end-user'], status: 'live' }
    expect(isPublicProcess(entry('a', fm, false))).toBe(false)
    const old = entry('b', fm)
    delete old.public
    expect(isPublicProcess(old)).toBe(false)
  })

  it('eine falsche Freigabe im Bündel öffnet keine interne Anleitung', () => {
    expect(isPublicProcess(entry('c', { audiences: ['end-user', 'developer'], status: 'live' }, true))).toBe(false)
  })
})

describe('öffentliche Routen', () => {
  beforeEach(() => {
    bundle = {
      generatedAt: '',
      count: 3,
      countWithEn: 3,
      processes: [
        entry('kbk-oeffentlich', { audiences: ['end-user'], status: 'live' }),
        entry('kbk-intern', { audiences: ['end-user', 'developer'], status: 'live' }),
        entry('kbk-intern-markiert', { audiences: ['developer'], status: 'live' }, true),
      ],
    }
  })

  function req(url: string, ip: string) {
    return new Request(url, { headers: { 'x-forwarded-for': ip } })
  }

  it('Liste enthält nur die öffentliche Anleitung, in der verlangten Sprache', async () => {
    const de = await (await listRoute.GET(req('http://x/api/processes?lang=de', '10.0.0.1'))).json()
    expect(de.items.map((i: { id: string }) => i.id)).toEqual(['kbk-oeffentlich'])
    expect(de.items[0].title).toBe('Titel kbk-oeffentlich')
    const en = await (await listRoute.GET(req('http://x/api/processes?lang=en', '10.0.0.2'))).json()
    expect(en.items[0].title).toBe('Title kbk-oeffentlich')
  })

  it('direkte Adresse einer internen Anleitung liefert 404 ohne Inhalt', async () => {
    for (const id of ['kbk-intern', 'kbk-intern-markiert', 'gibt-es-nicht']) {
      const res = await detailRoute.GET(req(`http://x/api/processes/${id}?lang=de`, '10.0.0.3'), {
        params: Promise.resolve({ id }),
      })
      expect(res.status).toBe(404)
      const text = await res.text()
      expect(text).not.toContain('Text')
    }
  })

  it('Detail einer öffentlichen Anleitung: de deutsch, sonst englisch', async () => {
    const id = 'kbk-oeffentlich'
    const de = await (
      await detailRoute.GET(req(`http://x/api/processes/${id}?lang=de`, '10.0.0.4'), { params: Promise.resolve({ id }) })
    ).json()
    expect(de.process.body).toBe('Deutscher Text kbk-oeffentlich')
    expect(de.process.title).toBe('Titel kbk-oeffentlich')
    const en = await (
      await detailRoute.GET(req(`http://x/api/processes/${id}?lang=en`, '10.0.0.5'), { params: Promise.resolve({ id }) })
    ).json()
    expect(en.process.body).toBe('English text kbk-oeffentlich')
    expect(en.process.title).toBe('Title kbk-oeffentlich')
    expect(en.process).not.toHaveProperty('relPath')
  })
})
