/**
 * CORS und Range für die DJ-Software auf dj.kaboomkartell.com.
 *
 * Die DJ-Software läuft auf einer eigenen Subdomain und holt Trackliste und Audio
 * von hier. Erlaubt ist nur diese eine Herkunft (plus DJ_ORIGINS aus der Umgebung,
 * kommagetrennt, etwa für lokale Tests). Andere Herkünfte bekommen keine CORS-Header.
 *
 * parseRange liest einen HTTP-Range-Header nach RFC 7233 für genau einen Bereich:
 *   - "bytes=500-999"  -> 500..999
 *   - "bytes=500-"     -> 500..Ende
 *   - "bytes=-500"     -> die letzten 500 Bytes (Suffix-Range; vorher 416)
 *   - Ende hinter der Datei wird auf das Dateiende gekürzt (vorher 416)
 * Ungültig oder nicht erfüllbar: null.
 */

export const DJ_ORIGIN = 'https://dj.kaboomkartell.com';

export function djOrigins(): string[] {
  const extra = (process.env.DJ_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return [DJ_ORIGIN, ...extra];
}

export function djCorsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !djOrigins().includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Range',
    'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function parseRange(header: string, fileSize: number): { start: number; end: number } | null {
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!match || fileSize <= 0) return null;
  const [, a, b] = match;
  if (a === '' && b === '') return null;
  if (a === '') {
    // Suffix: die letzten N Bytes
    const n = parseInt(b, 10);
    if (n <= 0) return null;
    return { start: Math.max(0, fileSize - n), end: fileSize - 1 };
  }
  const start = parseInt(a, 10);
  const end = b === '' ? fileSize - 1 : Math.min(parseInt(b, 10), fileSize - 1);
  if (start >= fileSize || start > end) return null;
  return { start, end };
}
