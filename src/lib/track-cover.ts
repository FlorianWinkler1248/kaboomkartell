/**
 * Cover bei Anlage und Bearbeitung: Jeder hochgeladene Track bekommt sofort ein
 * Cover-Sprite (Flow, 15.11.2026). Vorher entstand es erst über den
 * Batch-Knopf oder Boomys Release-Lauf, Hybride blieben oft ohne.
 *
 * Fehler beim Generator brechen die Anlage nie ab; der Track steht dann ohne
 * Cover da und der Batch-Knopf holt es nach.
 */

import prisma from '@/lib/db';
import { generateCoverForTrack, masterHubConfigured } from '@/lib/cover-generator';

/** Cover, die KBK selbst erzeugt hat (lokal gespiegelt, auch mit voller Domain). */
export function isOwnCover(coverUrl: string | null | undefined): boolean {
  return !coverUrl || coverUrl.includes('/api/uploads/covers/');
}

/** Felder, deren Änderung ein neues Cover verlangt: sie stehen auf dem Sprite. */
export function coverFieldsChanged(
  before: { title: string; genre: string | null; aiDisclosure: string | null; artistId: string },
  after: { title: string; genre: string | null; aiDisclosure: string | null; artistId: string }
): boolean {
  return (
    before.title !== after.title ||
    before.genre !== after.genre ||
    before.aiDisclosure !== after.aiDisclosure ||
    before.artistId !== after.artistId
  );
}

/**
 * Erzeugt das Cover für einen Track und schreibt es in die DB. Ohne `force`
 * bleibt ein vorhandenes Cover stehen. Fremde Cover (SoundCloud-Artwork)
 * werden nie überschrieben. Die URL trägt eine Version, weil die Cover-Route
 * einen Tag lang `immutable` cachen lässt und ein neues
 * Sprite unter demselben Dateinamen sonst unsichtbar bliebe.
 */
export async function ensureTrackCover(
  trackId: string,
  opts: { force?: boolean } = {}
): Promise<{ coverUrl: string } | { skipped: string } | { error: string }> {
  if (!masterHubConfigured()) return { skipped: 'Cover service not configured.' };

  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: {
      id: true,
      title: true,
      genre: true,
      aiDisclosure: true,
      coverUrl: true,
      artistProfileId: true,
      artistProfile: { select: { name: true } },
      artist: { select: { displayName: true, username: true } },
    },
  });
  if (!track) return { error: 'Track not found.' };
  if (!isOwnCover(track.coverUrl)) return { skipped: 'Foreign cover kept.' };
  // Das Cover eines externen Künstlers ist seines und wird nie überschrieben,
  // auch wenn es im eigenen Upload-Ordner liegt (ADR-041).
  if (track.artistProfileId && track.coverUrl) return { skipped: 'Artist cover kept.' };
  if (track.coverUrl && !opts.force) return { skipped: 'Cover exists.' };

  const artistName =
    track.artistProfile?.name?.trim() || track.artist.displayName || track.artist.username || 'UNKNOWN';
  try {
    const result = await generateCoverForTrack(track, artistName);
    if ('error' in result) {
      console.warn(`[track-cover] ${trackId}: ${result.error}`);
      return result;
    }
    const coverUrl = `${result.url}${result.url.includes('?') ? '&' : '?'}v=${Date.now().toString(36)}`;
    await prisma.track.update({ where: { id: trackId }, data: { coverUrl } });
    return { coverUrl };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[track-cover] ${trackId}: ${message}`);
    return { error: message };
  }
}
