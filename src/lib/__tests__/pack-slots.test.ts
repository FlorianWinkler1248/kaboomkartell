// Spec für die freien Plätze im Pack (Entscheidung E-2): je Genre des Packs
// einer, solange dort kein öffentlicher menschlicher Track läuft.

import { describe, it, expect } from 'vitest'
import { freeHumanSlots } from '../pack'

describe('freeHumanSlots', () => {
  const pack = ['Tekno', 'Phonk', 'Brazilian Phonk', 'Phonk']

  it('ohne menschliche Tracks: ein Platz je Genre, feste Reihenfolge, ohne Doppel', () => {
    expect(freeHumanSlots(pack, [])).toEqual(['Phonk', 'Brazilian Phonk', 'Tekno'])
  })

  it('ein Genre mit menschlichem Track ist besetzt', () => {
    expect(freeHumanSlots(pack, ['Brazilian Phonk'])).toEqual(['Phonk', 'Tekno'])
  })

  it('alle besetzt: keine Plätze; fremde Genres zählen nicht', () => {
    expect(freeHumanSlots(pack, ['Phonk', 'Brazilian Phonk', 'Tekno', 'Raggatek'])).toEqual([])
    expect(freeHumanSlots(pack, ['Raggatek'])).toEqual(['Phonk', 'Brazilian Phonk', 'Tekno'])
  })

  it('leeres Pack: keine Plätze', () => {
    expect(freeHumanSlots([], [])).toEqual([])
  })
})
