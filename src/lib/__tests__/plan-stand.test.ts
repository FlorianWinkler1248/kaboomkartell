import { describe, expect, it } from 'vitest'
import { toStandGroups } from '../plan-stand'
import de from '../../../messages/de.json'
import en from '../../../messages/en.json'
import fr from '../../../messages/fr.json'
import es from '../../../messages/es.json'

describe('toStandGroups', () => {
  it('ordnet Gruppen fest und Zeilen nach Nummer', () => {
    const groups = toStandGroups({
      next: { label: 'KOMMT', items: { '1': 'C' } },
      live: { label: 'LÄUFT', items: { '10': 'zehn', '2': 'zwei', '1': 'eins' } },
    })
    expect(groups.map((g) => g.key)).toEqual(['live', 'next'])
    expect(groups[0].items).toEqual(['eins', 'zwei', 'zehn'])
  })

  it('verwirft leere Zeilen, fremde Schlüssel und Gruppen ohne Zeilen', () => {
    const groups = toStandGroups({
      live: { label: 'LÄUFT', items: { '1': '  ', '2': 'Radio', x: 'fremd', '3': 7 } },
      building: { label: 'BAUSTELLE', items: {} },
      next: { label: '', items: { '1': 'ohne Wort' } },
    })
    expect(groups).toEqual([{ key: 'live', label: 'LÄUFT', items: ['Radio'] }])
  })

  it('übersteht unbrauchbare Eingaben', () => {
    expect(toStandGroups(null)).toEqual([])
    expect(toStandGroups('plan')).toEqual([])
    expect(toStandGroups([])).toEqual([])
  })

  it('liefert in allen vier Sprachen dieselbe Gestalt', () => {
    const shape = (m: { plan: { stand: unknown } }) =>
      toStandGroups(m.plan.stand).map((g) => [g.key, g.items.length])
    const ref = shape(en)
    expect(ref.length).toBe(3)
    expect(shape(de)).toEqual(ref)
    expect(shape(fr)).toEqual(ref)
    expect(shape(es)).toEqual(ref)
  })
})
