// Vitest-Spec: mapPoolTracks reicht die BPM an den Radio-Titel durch (für den
// Radio-Visualizer). Läuft mit `pnpm test`.

import { describe, it, expect } from 'vitest'
import { mapPoolTracks, type PoolTrackRow } from '../radio'

const row = (id: string, bpm?: number | null): PoolTrackRow => ({
  track: {
    id,
    title: `Titel ${id}`,
    duration: 180,
    coverUrl: null,
    isPublic: true,
    trackType: 'LOCAL',
    artist: { username: 'flow', displayName: '4Flow' },
    featuringArtist: null,
    aiDisclosure: 'human',
    ...(bpm === undefined ? {} : { bpm }),
  },
})

describe('mapPoolTracks und BPM', () => {
  it('übernimmt die BPM des Titels', () => {
    const [t] = mapPoolTracks([row('a', 152)])
    expect(t.bpm).toBe(152)
  })

  it('ohne BPM steht null, nicht undefined', () => {
    const [withNull, missing] = mapPoolTracks([row('b', null), row('c')])
    expect(withNull.bpm).toBeNull()
    expect(missing.bpm).toBeNull()
  })

  it('die übrigen Felder bleiben unverändert', () => {
    const [t] = mapPoolTracks([row('d', 200)])
    expect(t).toEqual({
      id: 'd',
      title: 'Titel d',
      artist: '4Flow',
      duration: 180,
      streamUrl: '/api/tracks/d/stream',
      coverUrl: null,
      aiDisclosure: 'human',
      bpm: 200,
    })
  })
})
