'use client';

/**
 * LibraryFilters — Filter- und Sortier-Bar für /library.
 *
 * Selects: Sort + Genre + Pool/Set (nur wenn die Sets mehr sind als die
 * Genres) + Artist, ohne sichtbare Beschriftung
 * (Umbau 29.11.2026): das Wort steht in aria-label und title, die erste Option
 * („Alle Genres" usw.) benennt den Filter. Beim Ändern wird die
 * URL via router.push aktualisiert (Server-Component liest searchParams +
 * lädt neue Tracks). Page-Param wird auf 1 zurückgesetzt, sobald ein
 * Filter wechselt — sonst landet man auf einer leeren Seite eines
 * gefilterten Sub-Sets.
 *
 * v2.24 (03.05.2026): Erste Iteration. Pure URL-State, keine clientseitige
 * Track-Liste — alles SSR.
 *
 * Mensch-Chip (`human=1`): nur gerendert, wenn die Seite `showHuman` setzt,
 * also ab einem öffentlichen menschlichen Track. Label ist das Mensch-Tag.
 */

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { IcoUser, PixelIcon } from '@/components/kbk/icons';
import { TRACK_TAGS } from '@/lib/track-display';

interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

interface Props {
  sort: string;
  genre: string;
  pool: string;
  artist: string;
  genres: FilterOption[];
  pools: FilterOption[];
  artists: FilterOption[];
  /** Mensch-Chip zeigen (es gibt öffentliche menschliche Tracks). */
  showHuman: boolean;
  /** Mensch-Filter aktiv. */
  human: boolean;
  hasActiveFilters: boolean;
}

// Sort-Werte sind URL-State (NICHT übersetzen) — Labels werden in der
// Component via t() lokalisiert. „A → Z" bleibt als Glyph universell.
const SORT_VALUES = ['newest', 'oldest', 'alphabetical', 'plays'] as const;

export default function LibraryFilters({
  sort,
  genre,
  pool,
  artist,
  genres,
  pools,
  artists,
  showHuman,
  human,
  hasActiveFilters,
}: Props) {
  const t = useTranslations('library');
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const sortOptions: FilterOption[] = SORT_VALUES.map((value) => ({
    value,
    label: t(`sort_${value}`),
  }));

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    // Page immer zurück auf 1, sobald ein Filter sich ändert.
    if (key !== 'page') params.delete('page');
    const queryString = params.toString();
    startTransition(() => {
      router.push(queryString ? `/library?${queryString}` : '/library');
    });
  };

  const clearAll = () => {
    startTransition(() => {
      router.push('/library');
    });
  };

  return (
    <div
      className="kbk-obsidian kbk-library-filters"
      style={{
        marginTop: 24,
        padding: '14px 16px',
        borderRadius: 10,
        display: 'flex',
        flexWrap: 'wrap',
        gap: 12,
        alignItems: 'center',
      }}
    >
      <PixelIcon name="sort" size={16} alt="" className="kbk-hide-on-mobile" />
      <FilterSelect
        label={t('filterSort')}
        value={sort}
        options={sortOptions}
        onChange={(v) => updateParam('sort', v === 'newest' ? '' : v)}
        showAllOption={false}
      />
      <PixelIcon name="filter" size={16} alt="" className="kbk-hide-on-mobile" />
      <FilterSelect
        label={t('filterGenre')}
        value={genre}
        options={genres}
        onChange={(v) => updateParam('genre', v)}
        allLabel={t('filterAllGenres')}
      />
      {/* Sets nur, wenn sie mehr sind als die Genres (die Seite reicht sonst []). */}
      {pools.length > 0 && (
        <FilterSelect
          label={t('filterSet')}
          value={pool}
          options={pools}
          onChange={(v) => updateParam('pool', v)}
          allLabel={t('filterAllSets')}
        />
      )}
      <FilterSelect
        label={t('filterArtist')}
        value={artist}
        options={artists}
        onChange={(v) => updateParam('artist', v)}
        allLabel={t('filterAllArtists')}
      />
      {showHuman && (
        <HumanChip active={human} onToggle={() => updateParam('human', human ? '' : '1')} />
      )}
      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearAll}
          aria-label={t('clearFilters')}
          title={t('clearFilters')}
          style={{
            marginLeft: 'auto',
            width: 44,
            height: 44,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 0,
            background: 'rgba(230,59,46,0.10)',
            border: '1px solid rgba(230,59,46,0.45)',
            cursor: 'pointer',
            borderRadius: 6,
          }}
        >
          <PixelIcon name="close" size={16} alt="" />
        </button>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
  allLabel,
  showAllOption = true,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
  allLabel?: string;
  showAllOption?: boolean;
}) {
  return (
    <label className="kbk-library-filter" style={{ display: 'inline-flex', minWidth: 0 }}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        title={label}
        style={{
          background: 'rgba(10,11,12,0.92)',
          border: '1px solid rgba(255,255,255,0.18)',
          color: '#fff',
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          letterSpacing: '0.06em',
          padding: '8px 28px 8px 12px',
          minHeight: 44,
          width: '100%',
          borderRadius: 6,
          cursor: 'pointer',
          appearance: 'none',
          // Pfeil-Icon als Background-Image (SVG inline)
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8' fill='%233FCF4A'><path d='M6 8L0 0h12z'/></svg>\")",
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'right 10px center',
          backgroundSize: '10px 6px',
          minWidth: 130,
        }}
      >
        {showAllOption && <option value="">{allLabel ?? 'All'}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
            {typeof opt.count === 'number' ? ` (${opt.count})` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Umschalter für den Mensch-Filter: Symbol plus Mensch-Tag, 44px Finger-Ziel. */
function HumanChip({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  const tag = TRACK_TAGS.human;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onToggle}
      style={{
        alignSelf: 'flex-end',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        minHeight: 44,
        padding: '0 12px',
        background: active ? tag.color : 'rgba(10,11,12,0.92)',
        border: `1px solid ${active ? tag.color : `rgba(${tag.rgb},0.45)`}`,
        color: active ? tag.ink : tag.color,
        fontFamily: 'var(--font-mono)',
        fontSize: 11,
        fontWeight: 900,
        letterSpacing: '0.15em',
        borderRadius: 6,
        cursor: 'pointer',
      }}
    >
      <span aria-hidden="true" style={{ display: 'inline-flex' }}>
        <IcoUser size={16} />
      </span>
      {tag.label}
    </button>
  );
}
