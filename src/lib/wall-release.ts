/**
 * Release-Einträge auf der Wall (Typ SHOUTOUT).
 *
 * Seit 30.11.2026 speichert ein Release als Inhalt nur den Track-Titel. Die
 * Profil-Anzeige verlinkt den Eintrag auf die Track-Seite, wenn es einen
 * öffentlichen Track genau dieses Titels gibt (Autor als Hauptkünstler oder
 * feat.). Alte, lange Texte finden keinen Treffer und bleiben reiner Text.
 */

export const RELEASE_POST_TYPE = 'SHOUTOUT';

/** Titel, nach denen für die gegebenen Beiträge gesucht werden muss. */
export function releasePostTitles(posts: ReadonlyArray<{ type: string; content: string }>): string[] {
  const titles = posts
    .filter((p) => p.type === RELEASE_POST_TYPE)
    .map((p) => p.content.trim())
    .filter((t) => t.length > 0);
  return [...new Set(titles)];
}

/**
 * Ordnet jedem Titel den Slug des ersten passenden Tracks zu. Die Tracks
 * kommen bereits sortiert (neuester zuerst); der erste Treffer gewinnt.
 */
export function releaseSlugsByTitle(
  tracks: ReadonlyArray<{ title: string; slug: string }>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const t of tracks) {
    const key = t.title.trim();
    if (!map.has(key)) map.set(key, t.slug);
  }
  return map;
}

/** Link auf die Track-Seite oder null, wenn der Inhalt keinem Track entspricht. */
export function releasePostHref(content: string, slugs: ReadonlyMap<string, string>): string | null {
  const slug = slugs.get(content.trim());
  return slug ? `/tracks/${slug}` : null;
}
