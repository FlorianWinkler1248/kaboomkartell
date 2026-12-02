/**
 * Track Detail API Route
 *
 * GET    /api/tracks/[id] - Track-Metadaten abrufen
 * PUT    /api/tracks/[id] - Track aktualisieren (nur Admin)
 * DELETE /api/tracks/[id] - Track archivieren (nur Admin, Soft-Delete)
 */

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import {
  boomyOnlyDefaults,
  hybridFeaturingDefaults,
  moveTrackToGenrePool,
  syncTrackYearPool,
} from '@/lib/boomy';
import { parseReleaseDate } from '@/lib/year-pools';
import { coverFieldsChanged, ensureTrackCover } from '@/lib/track-cover';
import { auth } from '@/lib/auth';
import { updateTrackSchema } from '@/lib/validations';
import { slugify } from '@/lib/utils';
import { publishedAtOnUpdate } from '@/lib/track-publish';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/tracks/[id] - Track-Metadaten
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    const track = await prisma.track.findUnique({
      where: { id },
      include: {
        artist: {
          select: { id: true, username: true, displayName: true },
        },
      },
    });

    if (!track) {
      return NextResponse.json(
        { success: false, error: 'Track not found.' },
        { status: 404 }
      );
    }

    // Nur öffentliche Tracks für nicht-Admins
    const session = await auth();
    const isAdmin = session?.user?.role === 'ADMIN';

    if (!track.isPublic && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Track not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ...track,
        streamUrl: `/api/tracks/${track.id}/stream`,
      },
    });
  } catch (error) {
    console.error('Track detail error:', error);
    return NextResponse.json(
      { success: false, error: 'Error loading track.' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/tracks/[id] - Track aktualisieren
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Not authorized.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    // Validierung
    const result = updateTrackSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation error',
          details: result.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // Track prüfen
    const existing = await prisma.track.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Track not found.' },
        { status: 404 }
      );
    }

    // Slug aktualisieren wenn Titel sich ändert
    const updateData: Record<string, unknown> = { ...result.data };
    // Erscheinungsdatum (E-4): Tag als Datum speichern, null löscht es.
    if (result.data.releasedAt !== undefined) {
      if (result.data.releasedAt === null) {
        updateData.releasedAt = null;
      } else {
        const releasedAt = parseReleaseDate(result.data.releasedAt);
        if (!releasedAt) {
          return NextResponse.json(
            { success: false, error: 'Release date is invalid or in the future.' },
            { status: 400 }
          );
        }
        updateData.releasedAt = releasedAt;
      }
    }
    // Externer Künstler (ADR-041): die Boomy-Regeln gelten für ihn nicht.
    const external = Boolean(existing.artistProfileId);
    // Wird der Track öffentlich und hat noch kein publishedAt, bekommt er es
    // jetzt; ein vorhandenes bleibt (lib/track-publish.ts).
    Object.assign(updateData, publishedAtOnUpdate(existing, result.data.isPublic));
    // Hybrid-Regel: Wird der Track auf ai_assisted gestellt, trägt er Boomy
    // als Feature; ein schon gesetztes Featuring bleibt. Stand Boomy als
    // Hauptkünstler drin, übernimmt der Admin diese Rolle.
    if (!external) Object.assign(
      updateData,
      await hybridFeaturingDefaults(
        result.data.aiDisclosure,
        {
          featuringArtistId: existing.featuringArtistId,
          aiSource: result.data.aiSource ?? existing.aiSource,
          artistId: existing.artistId,
        },
        session.user.id
      )
    );
    // Boomy-only-Regel: Wird der Track auf ai_generated gestellt, wird Boomy
    // Hauptkünstler und ein Featuring fällt weg (Black Sky, 15.11.2026).
    if (!external) Object.assign(updateData, await boomyOnlyDefaults(result.data.aiDisclosure));
    if (result.data.title && result.data.title !== existing.title) {
      let newSlug = slugify(result.data.title);
      const existingSlug = await prisma.track.findFirst({
        where: { slug: newSlug, id: { not: id } },
      });
      if (existingSlug) {
        newSlug = `${newSlug}-${Date.now().toString(36)}`;
      }
      updateData.slug = newSlug;
    }

    const track = await prisma.track.update({
      where: { id },
      data: updateData,
      include: {
        artist: {
          select: { id: true, username: true, displayName: true },
        },
      },
    });

    // Genre korrigiert: Track in den passenden Genre-Pool umziehen. Nur die
    // SoundCloud-Einbettungen externer Künstler stehen in keinem Genre-Pool;
    // ihre hochgeladenen Tracks schon (E-4).
    const showcaseOnly = Boolean(existing.artistProfileId) && existing.trackType !== 'LOCAL';
    if (!showcaseOnly && track.genre !== existing.genre) {
      await moveTrackToGenrePool(id, existing.genre, track.genre);
    }
    // Jahres-Pool nachziehen: Genre, Erscheinungsdatum oder die
    // Veröffentlichung können das Jahr verschieben.
    await syncTrackYearPool(id);

    // Steht auf dem Sprite etwas anderes als vorher (Titel, Künstler, Genre,
    // KI-Farbe), oder fehlt es, wird es neu erzeugt. Fremd-Artwork bleibt.
    let coverUrl = track.coverUrl;
    if (!track.coverUrl || coverFieldsChanged(existing, track)) {
      const cover = await ensureTrackCover(id, { force: true });
      if ('coverUrl' in cover) coverUrl = cover.coverUrl;
    }

    // Verknüpften Release-Slot synchronisieren wenn der Track öffentlich wird
    if (result.data.isPublic === true) {
      const linkedSlot = await prisma.releaseSlot.findFirst({
        where: { trackId: id },
      });
      if (linkedSlot && linkedSlot.status !== 'PUBLISHED') {
        await prisma.releaseSlot.update({
          where: { id: linkedSlot.id },
          data: { status: 'PUBLISHED' },
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Track updated.',
      data: {
        ...track,
        coverUrl,
        streamUrl: `/api/tracks/${track.id}/stream`,
      },
    });
  } catch (error) {
    console.error('Track update error:', error);
    return NextResponse.json(
      { success: false, error: 'Error updating track.' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tracks/[id] - Track archivieren (Soft-Delete)
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Not authorized.' },
        { status: 403 }
      );
    }

    const { id } = await params;

    const existing = await prisma.track.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Track not found.' },
        { status: 404 }
      );
    }

    // Soft-Delete: Status auf ARCHIVED + nicht mehr öffentlich (kein Airplay).
    await prisma.track.update({
      where: { id },
      data: { status: 'ARCHIVED', isPublic: false },
    });

    return NextResponse.json({
      success: true,
      message: 'Track archived.',
    });
  } catch (error) {
    console.error('Track delete error:', error);
    return NextResponse.json(
      { success: false, error: 'Error archiving track.' },
      { status: 500 }
    );
  }
}
