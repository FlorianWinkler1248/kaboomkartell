import { describe, it, expect } from 'vitest';
import { dataEqual, keepIfEqual, shallowEqualObject } from '@/lib/stable-state';

describe('dataEqual', () => {
  it('vergleicht Primitive', () => {
    expect(dataEqual(1, 1)).toBe(true);
    expect(dataEqual('a', 'b')).toBe(false);
    expect(dataEqual(null, null)).toBe(true);
    expect(dataEqual(null, undefined)).toBe(false);
    expect(dataEqual(NaN, NaN)).toBe(true);
  });

  it('vergleicht Listen nach Inhalt und Reihenfolge', () => {
    expect(dataEqual(['phonk', 'hardtek'], ['phonk', 'hardtek'])).toBe(true);
    expect(dataEqual(['phonk', 'hardtek'], ['hardtek', 'phonk'])).toBe(false);
    expect(dataEqual(['phonk'], ['phonk', 'hardtek'])).toBe(false);
    expect(dataEqual([], {})).toBe(false);
  });

  it('vergleicht verschachtelte Objekte', () => {
    const a = { id: 's1', label: 'Set', type: 'weekly', extra: { subgenre: null } };
    expect(dataEqual(a, { ...a, extra: { subgenre: null } })).toBe(true);
    expect(dataEqual(a, { ...a, label: 'Anders' })).toBe(false);
    expect(dataEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  });

  it('wertet Nicht-Daten nur über den Bezug', () => {
    const f = () => 1;
    expect(dataEqual(f, f)).toBe(true);
    expect(dataEqual(() => 1, () => 1)).toBe(false);
    expect(dataEqual(new Date(0), new Date(0))).toBe(false);
  });
});

describe('keepIfEqual', () => {
  it('gibt bei gleichem Inhalt den alten Bezug zurück', () => {
    const prev = { id: 't1', title: 'X', aiDisclosure: null };
    const next = { id: 't1', title: 'X', aiDisclosure: null };
    expect(keepIfEqual(prev, next)).toBe(prev);
  });

  it('gibt bei Änderung den neuen Wert zurück', () => {
    const prev = ['phonk'];
    const next = ['phonk', 'hardtek'];
    expect(keepIfEqual(prev, next)).toBe(next);
    expect(keepIfEqual<string[] | null>(null, next)).toBe(next);
  });
});

describe('shallowEqualObject', () => {
  it('ist wahr bei gleichen Bezügen je Schlüssel', () => {
    const play = () => {};
    const tracks: string[] = [];
    expect(shallowEqualObject({ play, tracks, n: 1 }, { play, tracks, n: 1 })).toBe(true);
  });

  it('ist falsch bei neuem Bezug, auch bei gleichem Inhalt', () => {
    expect(shallowEqualObject({ tracks: [] }, { tracks: [] })).toBe(false);
    expect(shallowEqualObject({ n: 1 }, { n: 2 })).toBe(false);
  });

  it('ist falsch bei abweichenden Schlüsseln', () => {
    expect(shallowEqualObject({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(shallowEqualObject({ a: undefined }, { b: undefined })).toBe(false);
  });
});
