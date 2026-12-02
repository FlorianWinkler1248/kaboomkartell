/**
 * Upload für einen externen Künstler (ADR-041, E-4): POST /api/tracks mit
 * Artist-Profil, eigenem Cover und Erscheinungsdatum. Prisma, Anmeldung und
 * Nebenwirkungen sind ersetzt; geprüft wird, was geschrieben würde.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../route';

vi.mock('@/lib/db', () => ({
  default: {
    track: { findUnique: vi.fn(), create: vi.fn() },
    artistProfile: { findUnique: vi.fn() },
  },
}));
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/boomy', () => ({
  attachTrackToPool: vi.fn(),
  syncTrackYearPool: vi.fn(async () => 'brazilian-phonk-2026'),
  boomyOnlyDefaults: vi.fn(async () => ({ artistId: 'boomy', featuringArtistId: null })),
  hybridFeaturingDefaults: vi.fn(async () => ({ featuringArtistId: 'boomy' })),
}));
vi.mock('@/lib/track-cover', () => ({ ensureTrackCover: vi.fn(async () => ({ skipped: 'x' })) }));
vi.mock('@/lib/soundcloud', () => ({ fetchSoundcloudMetadata: vi.fn() }));
vi.mock('@/lib/storage', () => ({
  getAbsolutePath: vi.fn((p: string) => p),
  fileExists: vi.fn(() => true),
}));
vi.mock('@/lib/mp3-duration', () => ({ tryGetMp3Duration: vi.fn(() => 150) }));

function req(body: unknown) {
  return { json: async () => body, headers: new Headers() } as never;
}

const BODY = {
  title: 'SEM PARAR',
  genre: 'Brazilian Phonk',
  aiDisclosure: 'human',
  fileName: 'sem-parar.mp3',
  filePath: 'tracks/sem-parar.mp3',
  fileSize: 5000,
  duration: 150,
  artistProfileId: 'profile-t-mac-1',
  coverPath: 'covers/sem-parar-abc.jpg',
  releasedAt: '2026-10-30',
};

async function setup() {
  const prisma = (await import('@/lib/db')).default;
  const { auth } = await import('@/lib/auth');
  vi.mocked(auth).mockResolvedValue({ user: { id: 'admin', role: 'ADMIN' } } as never);
  vi.mocked(prisma.track.findUnique).mockResolvedValue(null as never);
  vi.mocked(prisma.artistProfile.findUnique).mockResolvedValue({ id: 'profile-t-mac-1' } as never);
  vi.mocked(prisma.track.create).mockImplementation((async (args: { data: Record<string, unknown> }) => ({
    id: 't1', ...args.data,
  })) as never);
  return prisma;
}

function created(prisma: Awaited<ReturnType<typeof setup>>) {
  return vi.mocked(prisma.track.create).mock.calls[0][0].data as Record<string, unknown>;
}

describe('POST /api/tracks für einen externen Künstler', () => {
  beforeEach(() => vi.clearAllMocks());

  it('speichert Profil, Cover und Erscheinungsdatum und hängt in beide Pools', async () => {
    const prisma = await setup();
    const boomy = await import('@/lib/boomy');

    const res = await POST(req(BODY));
    expect(res.status).toBe(201);

    const data = created(prisma);
    expect(data.artistProfileId).toBe('profile-t-mac-1');
    expect(data.coverUrl).toBe('/api/uploads/covers/sem-parar-abc.jpg');
    expect((data.releasedAt as Date).toISOString()).toBe('2026-10-30T00:00:00.000Z');
    expect(boomy.attachTrackToPool).toHaveBeenCalledWith('t1', 'brazilian-phonk');
    expect(boomy.syncTrackYearPool).toHaveBeenCalledWith('t1');

    const json = await (res as Response).json();
    expect(json.data.yearPool).toBe('brazilian-phonk-2026');
  });

  it('wendet die Boomy-Regeln nicht an, auch nicht bei KI-Anteil', async () => {
    const prisma = await setup();
    const boomy = await import('@/lib/boomy');

    await POST(req({ ...BODY, aiDisclosure: 'ai_assisted' }));

    const data = created(prisma);
    expect(boomy.hybridFeaturingDefaults).not.toHaveBeenCalled();
    expect(boomy.boomyOnlyDefaults).not.toHaveBeenCalled();
    expect(data.artistId).toBe('admin');
    expect(data.featuringArtistId).toBeUndefined();
  });

  it('wendet die Boomy-Regeln ohne Profil weiter an', async () => {
    const prisma = await setup();
    const { artistProfileId: _weg, coverPath: _cover, ...own } = BODY;

    await POST(req({ ...own, aiDisclosure: 'ai_generated' }));

    expect(created(prisma).artistId).toBe('boomy');
  });

  it('lehnt ein unbekanntes Profil und ein Datum in der Zukunft ab', async () => {
    const prisma = await setup();
    vi.mocked(prisma.artistProfile.findUnique).mockResolvedValue(null as never);
    expect((await POST(req(BODY))).status).toBe(400);

    await setup();
    expect((await POST(req({ ...BODY, releasedAt: '2999-01-01' }))).status).toBe(400);
    expect(prisma.track.create).not.toHaveBeenCalled();
  });

  it('lehnt einen Cover-Pfad außerhalb des Upload-Ordners ab', async () => {
    const prisma = await setup();
    expect((await POST(req({ ...BODY, coverPath: '../secrets/x.jpg' }))).status).toBe(400);
    expect(prisma.track.create).not.toHaveBeenCalled();
  });
});
