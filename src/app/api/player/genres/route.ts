/**
 * GET /api/player/genres: die Genres für den Genre-Wechsel der Player-Leiste.
 *
 * Alle Genres mit mindestens einem öffentlichen, im Player abspielbaren Track,
 * aus den Daten statt fest verdrahtet. Altwert „Hardtek" zählt bei „Tekno".
 *
 * Antwort: { success, data: { genres: [{ genre, count }], total } }.
 */

import { NextResponse } from 'next/server';
import { loadPlayerGenres } from '@/lib/player-queue-data';

const CACHE_HEADER = 'public, max-age=60, s-maxage=60, stale-while-revalidate=300';

// Ohne Anfrage-Eingang würde Next die Route beim Bauen einmal ausrechnen und
// den Stand des Build-Zeitpunkts ausliefern. Gecacht wird im Speicher (30 s).
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await loadPlayerGenres();
    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': CACHE_HEADER } }
    );
  } catch (error) {
    console.error('Player genres error:', error);
    return NextResponse.json(
      { success: false, error: 'Error loading genres.' },
      { status: 500 }
    );
  }
}
