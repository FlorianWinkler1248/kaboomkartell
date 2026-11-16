import { describe, it, expect } from 'vitest';
import { bildQuelle } from '../SafeImg';

describe('bildQuelle', () => {
  it('schickt eigene Cover mit Größenangabe über den Bild-Dienst, einfach und doppelt', () => {
    const q = bildQuelle('/api/uploads/covers/track-a.png?v=abc', 40);
    expect(q.src).toContain('/_next/image?url=');
    expect(q.src).toContain(encodeURIComponent('/api/uploads/covers/track-a.png?v=abc'));
    expect(q.srcSet).toMatch(/ 1x, .* 2x$/);
  });

  it('lässt eigene Cover ohne Größenangabe unverändert', () => {
    expect(bildQuelle('/api/uploads/covers/track-a.png')).toEqual({
      src: '/api/uploads/covers/track-a.png',
    });
  });

  it('lässt fremde Adressen unverändert, auch mit Größenangabe', () => {
    const fremd = 'https://i1.sndcdn.com/artworks-x-large.jpg';
    expect(bildQuelle(fremd, 40)).toEqual({ src: fremd });
  });
});
