/**
 * PackCard und PackGrid: die Karten des Packs auf der Startseite und auf
 * /artists (Sichtung 30.11.2026, Funde 15, 16, 49).
 *
 * Eine Karte je Mitglied, an beiden Orten gleich: Anfangsbuchstabe oder Avatar
 * in der Mitgliedsfarbe, Name, Rollen-Tags, Genre-Tags. Die ganze Karte ist ein
 * Link zum Profil. Server-tauglich (keine Hooks); Daten aus
 * lib/home-data.ts: getPackMembers, Rollen aus lib/pack.ts: packRoleKeys,
 * Rollenwörter aus home.wolfpack. Das Profil nutzt dieselben Quellen.
 *
 * Verwendung:
 *   const t = await getTranslations('home.wolfpack');
 *   const tPlayer = await getTranslations('player');
 *   <PackGrid members={members} labels={packLabels(t, tPlayer('tagAi'))} />
 */

import Link from 'next/link';
import { obsidianFrameVars } from '@/lib/obsidian-frame';
import { packRoleKeys, type PackMember, type PackRoleKey } from '@/lib/pack';
import { Tag } from '@/components/kbk/Tag';

export interface PackLabels {
  /** Rollenwörter je Schlüssel aus home.wolfpack. */
  roles: Record<PackRoleKey, string>;
  /** KI-Wort je Sprache (player.tagAi). */
  ai: string;
  /** aria-label des Profil-Links. */
  profileOf: (name: string) => string;
}

const ROLE_KEYS: PackRoleKey[] = ['roleChief', 'roleArtist', 'roleMod', 'roleWolf', 'tagMember', 'tagSteward'];

/** Rollenwörter aus home.wolfpack plus KI-Wort. */
export function packLabels(
  t: (key: string, values?: Record<string, string>) => string,
  ai: string,
): PackLabels {
  return {
    roles: Object.fromEntries(ROLE_KEYS.map((k) => [k, t(k)])) as Record<PackRoleKey, string>,
    ai,
    profileOf: (name) => t('profileOf', { name }),
  };
}

export function PackCard({ member: m, labels }: { member: PackMember; labels: PackLabels }) {
  return (
    <Link
      href={`/profile/${m.username}`}
      aria-label={labels.profileOf(m.name)}
      className="kbk-obsidian framed kbk-pack-card"
      style={{
        ...obsidianFrameVars(m.accent),
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: 16,
        minHeight: 88,
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 48,
          height: 48,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          background: `${m.accent}20`,
          border: `1px solid ${m.accent}`,
          color: m.accent,
          fontFamily: 'var(--font-display)',
          fontSize: 20,
          fontWeight: 900,
        }}
      >
        {m.avatarUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element -- Avatar-URL von außen, beliebige Herkunft */
          <img src={m.avatarUrl} alt="" width={48} height={48} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          m.name.charAt(0).toUpperCase()
        )}
      </span>
      <span style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 16,
            fontWeight: 900,
            color: '#fff',
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {m.name}
        </span>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {m.isBot && <Tag kind="origin" origin="ai" label={labels.ai} />}
          {packRoleKeys(m).map((r) => (
            <Tag key={r} kind="role" label={labels.roles[r]} />
          ))}
          {m.genres.map((g) => (
            <Tag key={g} kind="genre" genre={g} />
          ))}
        </span>
      </span>
    </Link>
  );
}

/**
 * Raster der Pack-Karten: füllt die Breite, höchstens drei Spalten; bei zwei
 * Mitgliedern zwei halbe Breiten statt zwei schmaler Karten am linken Rand.
 */
export function PackGrid({ members, labels }: { members: PackMember[]; labels: PackLabels }) {
  return (
    <div className="kbk-pack-grid">
      {members.map((m) => (
        <PackCard key={m.username} member={m} labels={labels} />
      ))}
    </div>
  );
}
