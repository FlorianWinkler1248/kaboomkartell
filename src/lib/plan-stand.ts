/**
 * Stand-Liste für /plan: bereitet den Roh-Block `plan.stand` aus messages auf.
 *
 * Pflege: Jede Gruppe (live, building, next) hat ein Wort (`label`) und unter
 * `items` nummerierte Zeilen ("1", "2", …). Eine Zeile hinzufügen heißt, den
 * nächsten Schlüssel in allen vier Sprachen anzulegen; die Reihenfolge folgt
 * der Nummer, nicht der Schreibreihenfolge. Leere oder fremde Werte fallen weg,
 * eine Gruppe ohne Zeilen wird nicht angezeigt.
 */

export const STAND_GROUPS = ['live', 'building', 'next'] as const;

export type StandGroupKey = (typeof STAND_GROUPS)[number];

export interface StandGroup {
  key: StandGroupKey;
  label: string;
  items: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function toStandGroups(raw: unknown): StandGroup[] {
  if (!isRecord(raw)) return [];
  const groups: StandGroup[] = [];
  for (const key of STAND_GROUPS) {
    const group = raw[key];
    if (!isRecord(group)) continue;
    const label = typeof group.label === 'string' ? group.label.trim() : '';
    const items = isRecord(group.items)
      ? Object.entries(group.items)
          .filter(([nr, text]) => /^\d+$/.test(nr) && typeof text === 'string' && text.trim() !== '')
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([, text]) => (text as string).trim())
      : [];
    if (!label || items.length === 0) continue;
    groups.push({ key, label, items });
  }
  return groups;
}
