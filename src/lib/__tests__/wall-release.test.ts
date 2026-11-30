import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ default: {} }));

import { releaseWallContent } from '@/lib/boomy';
import { releasePostHref, releasePostTitles, releaseSlugsByTitle } from '@/lib/wall-release';

describe('Release-Eintrag auf der Wall', () => {
  it('speichert nur den Titel, ohne Anführungszeichen und Zusatz', () => {
    expect(releaseWallContent('  Hello Stranger ')).toBe('Hello Stranger');
  });

  it('sucht nur Titel von SHOUTOUT-Beiträgen, jeden einmal', () => {
    expect(
      releasePostTitles([
        { type: 'SHOUTOUT', content: 'Hello Stranger' },
        { type: 'SHOUTOUT', content: 'Hello Stranger ' },
        { type: 'MESSAGE', content: 'Black Sky' },
        { type: 'SHOUTOUT', content: '  ' },
      ])
    ).toEqual(['Hello Stranger']);
  });

  it('verlinkt bei genauem Titel auf den neuesten Track', () => {
    const slugs = releaseSlugsByTitle([
      { title: 'Hello Stranger', slug: 'hello-stranger-2' },
      { title: 'Hello Stranger', slug: 'hello-stranger' },
    ]);
    expect(releasePostHref('Hello Stranger', slugs)).toBe('/tracks/hello-stranger-2');
  });

  it('lässt alte lange Texte ohne Link', () => {
    const slugs = releaseSlugsByTitle([{ title: 'Hello Stranger', slug: 'hello-stranger' }]);
    expect(
      releasePostHref('New drop alert: breaking out "Hello Stranger" (low-end menace).', slugs)
    ).toBeNull();
  });
});
