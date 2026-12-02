/**
 * publishedAt auf den Wegen, die einen Track öffentlich machen und es bis
 * 30.11.2026 nicht setzten: Upload (POST /api/tracks, eigene Datei und
 * SoundCloud) und Bearbeiten (PUT /api/tracks/[id], auch „Publish Now" im
 * Boomy-Pool und der Status-Schalter der Admin-Liste).
 *
 * Prisma, Anmeldung und Nebenwirkungen (Cover, Pool, Dateien) sind ersetzt;
 * geprüft wird nur, was in die Datenbank geschrieben würde.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../route';
import { PUT } from '../[id]/route';

vi.mock('@/lib/db', () => ({
  default: {
    track: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    releaseSlot: { findFirst: vi.fn(), update: vi.fn() },
  },
}));
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/boomy', () => ({
  attachTrackToPool: vi.fn(),
  boomyOnlyDefaults: vi.fn(async () => ({})),
  hybridFeaturingDefaults: vi.fn(async () => ({})),
  moveTrackToGenrePool: vi.fn(),
  syncTrackYearPool: vi.fn(async () => null),
}));
vi.mock('@/lib/track-cover', () => ({
  ensureTrackCover: vi.fn(async () => ({ skipped: true })),
  coverFieldsChanged: vi.fn(() => false),
}));
vi.mock('@/lib/soundcloud', () => ({
  fetchSoundcloudMetadata: vi.fn(async () => ({ title: 'SC', embedUrl: 'e', artworkUrl: null, description: null })),
}));
vi.mock('@/lib/storage', () => ({
  getAbsolutePath: vi.fn((p: string) => p),
  fileExists: vi.fn(() => true),
}));
vi.mock('@/lib/mp3-duration', () => ({ tryGetMp3Duration: vi.fn(() => 180) }));

function req(body: unknown) {
  return { json: async () => body, headers: new Headers() } as never;
}

async function setup() {
  const prisma = (await import('@/lib/db')).default;
  const { auth } = await import('@/lib/auth');
  vi.mocked(auth).mockResolvedValue({ user: { id: 'admin', role: 'ADMIN' } } as never);
  vi.mocked(prisma.track.findUnique).mockResolvedValue(null as never);
  vi.mocked(prisma.track.create).mockImplementation((async (args: { data: Record<string, unknown> }) => ({
    id: 't1', coverUrl: null, ...args.data,
  })) as never);
  vi.mocked(prisma.track.update).mockImplementation((async (args: { data: Record<string, unknown> }) => ({
    id: 't1', coverUrl: '/c.png', genre: null, ...args.data,
  })) as never);
  return prisma;
}

const LOCAL = { title: 'Come Closer', fileName: 'c.mp3', filePath: 'tracks/c.mp3', fileSize: 1000, duration: 180 };

describe('POST /api/tracks setzt publishedAt', () => {
  beforeEach(() => vi.clearAllMocks());

  it('öffentlicher Upload bekommt publishedAt', async () => {
    const prisma = await setup();
    const res = await POST(req({ ...LOCAL, isPublic: true }));
    expect(res.status).toBe(201);
    const data = vi.mocked(prisma.track.create).mock.calls[0][0].data as Record<string, unknown>;
    expect(data.isPublic).toBe(true);
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it('nicht öffentlicher Upload bleibt ohne publishedAt', async () => {
    const prisma = await setup();
    await POST(req({ ...LOCAL, isPublic: false }));
    const data = vi.mocked(prisma.track.create).mock.calls[0][0].data as Record<string, unknown>;
    expect(data.publishedAt).toBeNull();
  });

  it('öffentlicher SoundCloud-Track bekommt publishedAt', async () => {
    const prisma = await setup();
    await POST(req({ trackType: 'SOUNDCLOUD', soundcloudUrl: 'https://soundcloud.com/a/b', isPublic: true }));
    const data = vi.mocked(prisma.track.create).mock.calls[0][0].data as Record<string, unknown>;
    expect(data.publishedAt).toBeInstanceOf(Date);
  });
});

describe('PUT /api/tracks/[id] setzt publishedAt beim Veröffentlichen', () => {
  beforeEach(() => vi.clearAllMocks());

  async function put(existing: Record<string, unknown>, body: unknown) {
    const prisma = await setup();
    vi.mocked(prisma.track.findUnique).mockResolvedValue({
      id: 't1', title: 'Come Closer', genre: null, artistProfileId: null, featuringArtistId: null,
      aiSource: null, artistId: 'a', coverUrl: '/c.png', ...existing,
    } as never);
    const res = await PUT(req(body), { params: Promise.resolve({ id: 't1' }) });
    expect(res.status).toBe(200);
    return vi.mocked(prisma.track.update).mock.calls[0][0].data as Record<string, unknown>;
  }

  it('wird öffentlich ohne publishedAt: setzt es', async () => {
    const data = await put({ isPublic: false, publishedAt: null }, { isPublic: true });
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it('vorhandenes publishedAt bleibt beim erneuten Veröffentlichen', async () => {
    const data = await put({ isPublic: false, publishedAt: new Date('2026-07-01') }, { isPublic: true });
    expect('publishedAt' in data).toBe(false);
  });

  it('Zurücknehmen lässt publishedAt stehen', async () => {
    const data = await put({ isPublic: true, publishedAt: new Date('2026-07-01') }, { isPublic: false });
    expect('publishedAt' in data).toBe(false);
    expect(data.isPublic).toBe(false);
  });
});
