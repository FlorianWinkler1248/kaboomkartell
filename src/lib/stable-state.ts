/**
 * Bezugsgleichheit für Zustand, der aus Abfragen kommt.
 *
 * Jede Antwort von `/api/radio/now-playing` liefert neue Objekte und Listen,
 * auch wenn sich inhaltlich nichts geändert hat. Landen sie ungeprüft im
 * React-Zustand, gilt jeder Poll als Änderung, und alle Abnehmer des
 * PlayerProviders rendern neu. `keepIfEqual` gibt bei gleichem Inhalt den
 * alten Bezug zurück; React bricht das Update dann ab.
 *
 * Verglichen wird nur reine Daten-Struktur (Primitive, Arrays, schlichte
 * Objekte), wie sie aus JSON kommt. Funktionen, Datumswerte und Klassen
 * gelten als verschieden, sobald der Bezug abweicht.
 */

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** Tiefer Vergleich für JSON-artige Werte. */
export function dataEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!dataEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (isPlainObject(a)) {
    if (!isPlainObject(b)) return false;
    const keysA = Object.keys(a);
    if (keysA.length !== Object.keys(b).length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!dataEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

/** Alter Bezug bei gleichem Inhalt, sonst der neue Wert. Für `setState(prev => …)`. */
export function keepIfEqual<T>(prev: T, next: T): T {
  return dataEqual(prev, next) ? prev : next;
}

/**
 * Flacher Vergleich zweier Objekte: gleiche Schlüssel, je Schlüssel derselbe
 * Bezug (`Object.is`). Für Hook-Rückgaben, die bei jedem Render als neues
 * Objekt-Literal entstehen, deren Felder aber meist unverändert sind.
 */
export function shallowEqualObject(a: object, b: object): boolean {
  if (a === b) return true;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keysA = Object.keys(ra);
  if (keysA.length !== Object.keys(rb).length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(rb, k)) return false;
    if (!Object.is(ra[k], rb[k])) return false;
  }
  return true;
}
