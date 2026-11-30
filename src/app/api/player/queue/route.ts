/**
 * GET /api/player/queue: eine Auswahl öffentlicher Tracks als Warteschlange.
 *
 * Für den Genre-Wechsel der Player-Leiste und für „Alle abspielen" in der
 * Bibliothek. Dieselben Parameter wie /library, damit beide dieselbe Auswahl
 * in derselben Reihenfolge meinen:
 *
 *   genre  Genre (Altwert „Hardtek" wird zu „Tekno"), leer = alle
 *   pool   Pool-Slug
 *   artist Benutzername (Haupt- oder Feature-Artist)
 *   human  1 = nur menschliche Tracks (wirkt nur, wenn es welche gibt)
 *   sort   newest (Standard) | oldest | alphabetical | plays
 *
 * Antwort: { success, data: { tracks: PlayerTrack[], total } }. `tracks` hat
 * höchstens PLAYER_QUEUE_MAX Einträge, `total` ist die volle Anzahl.
 * Nur öffentliche, im Player abspielbare Tracks (LOCAL mit Länge).
 */

import { NextRequest, NextResponse } from 'next/server';
import { normalizeGenre } from '@/lib/constants';
import { humanFilterActive } from '@/lib/human-tracks';
import { countPublicHumanTracks } from '@/lib/human-tracks-db';
import { parseLibrarySort } from '@/lib/library-query';
import { loadPlayerQueue } from '@/lib/player-queue-data';

/** Kurz cachebar: für alle Besucher gleich, ändert sich selten. */
const CACHE_HEADER = 'public, max-age=30, s-maxage=60, stale-while-revalidate=300';

function param(sp: URLSearchParams, key: string): string {
  return (sp.get(key) ?? '').trim().slice(0, 100);
}

export async function GET(request: NextRequest) {
  try {
    const sp = new URL(request.url).searchParams;
    const genreParam = param(sp, 'genre');
    const humanParam = param(sp, 'human');
    const humanOnly = humanParam
      ? humanFilterActive(humanParam, await countPublicHumanTracks())
      : false;

    const data = await loadPlayerQueue(
      {
        genre: genreParam ? normalizeGenre(genreParam) : null,
        pool: param(sp, 'pool'),
        artist: param(sp, 'artist'),
        humanOnly,
      },
      parseLibrarySort(param(sp, 'sort'))
    );

    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': CACHE_HEADER } }
    );
  } catch (error) {
    console.error('Player queue error:', error);
    return NextResponse.json(
      { success: false, error: 'Error loading tracks.' },
      { status: 500 }
    );
  }
}
