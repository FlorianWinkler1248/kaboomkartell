'use client';

/**
 * PlayerQueueDrawer: die Liste über der Player-Leiste.
 *
 * Zeigt, was läuft und was kommt, und lässt beides ändern: anspringen,
 * verschieben, entfernen. Bewusst als Klappe über der Leiste statt als eigene
 * Seite — wer die Reihenfolge ändert, will dabei weiterhören.
 *
 * Umsortiert wird über Knöpfe statt Drag & Drop: das funktioniert mit Finger,
 * Maus und Tastatur gleichermaßen — und ist damit die einzige Art, die
 * Reihenfolge zu ändern (die Vollbild-Ansicht nimmt per Drag & Drop nur neue
 * Dateien entgegen, sie sortiert nicht um).
 *
 * 30.11.2026 (Wunsch des Inhabers: „einen Button für das Öffnen der Liste,
 * damit ich mir einzelne Lieder manuell raussuchen kann"):
 *  - Geöffnet über den Knopf „Liste" der Player-Leiste.
 *  - Je Zeile Titel, Artist, Tag AI/HUMAN und Dauer; der laufende Titel ist
 *    markiert und beim Öffnen in die Mitte gerollt.
 *  - Suchfeld filtert nach Titel und Artist; beim Filtern ruhen die
 *    Verschiebe-Knöpfe (Nachbarn im Filter sind keine Nachbarn in der Liste).
 *  - Schließen per Knopf, Escape und Antippen daneben; der Fokus bleibt in der
 *    Klappe, solange sie offen ist.
 *  - Runde 2: deckender Grund in der Hausfarbe. Am Desktop (feiner Zeiger)
 *    liegt der Fokus beim Öffnen im Suchfeld, am Handy auf dem laufenden
 *    Titel (keine aufspringende Tastatur). Solange die Klappe offen ist,
 *    ruhen die globalen Tastenkürzel des Players (`data-kbk-shortcuts-off`);
 *    Pfeil hoch/runter wandert durch die Titel, Enter spielt.
 *  - Lange Listen (bis 500 Titel): jede Zeile trägt `content-visibility: auto`,
 *    der Browser zeichnet nur, was zu sehen ist. Die Zeilen selbst entstehen
 *    nur neu, wenn sich Liste, laufender Titel oder Suche ändern, nicht bei
 *    jedem anderen Wechsel im Player-Zustand.
 */

import { useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePlayer } from '@/components/providers/PlayerProvider';
import { trackTag } from '@/lib/track-display';
import { formatTime } from '@/lib/utils';
import { PixelIcon } from './icons';
import { Tag } from './Tag';

interface PlayerQueueDrawerProps {
  accent: string;
  /** `restoreFocus`: Fokus zurück auf den Öffner (Knopf, Escape), nicht beim Antippen daneben. */
  onClose: (opts: { restoreFocus: boolean }) => void;
}

/** Elemente, die der Fokus in der Klappe ansteuern darf. */
const FOCUSABLE = 'button:not([disabled]), input, [href], [tabindex]:not([tabindex="-1"])';

export default function PlayerQueueDrawer({ accent, onClose }: PlayerQueueDrawerProps) {
  const t = useTranslations('player');
  const { playlist, playTrackAtIndex, removeFromQueue } = usePlayer();
  const nextUp = playlist.upNext[0] ?? null;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  // Tippen bleibt flüssig, auch wenn 500 Zeilen gefiltert werden.
  const deferredQuery = useDeferredValue(query);
  const needle = deferredQuery.trim().toLowerCase();
  const filtering = needle.length > 0;

  const { tracks, currentIndex, moveTrack } = playlist;

  // Antippen daneben schließt. Der Öffner-Knopf ist ausgenommen, er schaltet selbst.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || dialogRef.current?.contains(target)) return;
      if (target.closest('[data-kbk-list-toggle]')) return;
      onClose({ restoreFocus: false });
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [onClose]);

  // Beim Öffnen: laufenden Titel in die Mitte rollen. Fokus am Desktop ins
  // Suchfeld (wer lostippt, sucht), am Handy auf den laufenden Titel: dort
  // klappte sonst sofort die Tastatur auf und verdeckte die Liste.
  useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && current) {
      const row = current.closest('li') ?? current;
      list.scrollTop = row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2;
    }
    const finePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
    const search = finePointer ? searchRef.current : null;
    const first = search ?? current ?? dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus({ preventScroll: true });
    // Nur beim Öffnen.
  }, []);

  // Escape schließt, Tab bleibt in der Klappe.
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose({ restoreFocus: true });
        return;
      }
      // Pfeil hoch/runter: von Titel zu Titel, aus dem Suchfeld in die Liste.
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && listRef.current) {
        const rowsInList = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-kbk-row]'));
        if (rowsInList.length === 0) return;
        const at = rowsInList.indexOf(document.activeElement as HTMLElement);
        let next: HTMLElement | undefined;
        if (at === -1) {
          if (e.key !== 'ArrowDown' || document.activeElement !== searchRef.current) return;
          next = rowsInList[0];
        } else if (e.key === 'ArrowDown') {
          next = rowsInList[Math.min(at + 1, rowsInList.length - 1)];
        } else if (at === 0 && searchRef.current) {
          next = searchRef.current;
        } else {
          next = rowsInList[Math.max(at - 1, 0)];
        }
        e.preventDefault();
        next.focus();
        next.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [onClose]
  );

  // 44 px: Tippziel der ganzen App (Runde 2, vorher 30 px).
  const rowButton: React.CSSProperties = {
    width: 44,
    height: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'transparent',
    border: '1px solid rgba(255,255,255,0.18)',
    color: 'rgba(255,255,255,0.75)',
    cursor: 'pointer',
    flexShrink: 0,
  };

  const visibleCount = useMemo(() => {
    if (!filtering) return tracks.length;
    return tracks.filter((tr) => `${tr.title}\n${tr.artist}`.toLowerCase().includes(needle)).length;
  }, [tracks, needle, filtering]);

  // Die Zeilen entstehen nur neu, wenn sich etwas an ihnen ändert. Der Player-
  // Context wechselt öfter (Hörzeit alle 5 s, Wiedergabe-Zustand); dieselben
  // Elemente überspringt React dann beim Abgleich.
  const rows = useMemo(
    () =>
      tracks.map((track, index) => {
        if (filtering && !`${track.title}\n${track.artist}`.toLowerCase().includes(needle)) return null;
        const isCurrent = index === currentIndex;
        const tag = trackTag(track.aiDisclosure);
        return (
          <li
            key={`${track.id}-${index}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '0 6px',
              background: isCurrent ? `${accent}1f` : 'transparent',
              borderLeft: `2px solid ${isCurrent ? accent : 'transparent'}`,
              // Nur Sichtbares zeichnen; die Höhe davor/danach schätzt der Browser.
              contentVisibility: 'auto',
              containIntrinsicSize: 'auto 48px',
            }}
          >
            <button
              type="button"
              onClick={() => playTrackAtIndex(index)}
              data-kbk-row=""
              aria-current={isCurrent ? 'true' : undefined}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                textAlign: 'left',
                background: 'transparent',
                border: 'none',
                color: isCurrent ? '#fff' : 'rgba(255,255,255,0.8)',
                cursor: 'pointer',
                padding: '4px 2px',
              }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    display: 'block',
                    fontFamily: 'var(--font-display)',
                    fontSize: 12,
                    fontWeight: isCurrent ? 900 : 700,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isCurrent && (
                    <PixelIcon
                      name="play"
                      size={12}
                      alt={t('queue.nowPlaying')}
                      style={{ marginRight: 6, verticalAlign: '-1px' }}
                    />
                  )}
                  {track.title}
                </span>
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 9,
                    letterSpacing: '0.12em',
                    color: 'rgba(255,255,255,0.55)',
                    minWidth: 0,
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {track.artist}
                  </span>
                  {tag && (
                    <Tag kind="origin" origin={tag.kind} label={tag.kind === 'ai' ? t('tagAi') : undefined} />
                  )}
                </span>
              </span>
              <span
                style={{
                  flexShrink: 0,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  color: 'rgba(255,255,255,0.55)',
                }}
              >
                {track.duration > 0 ? formatTime(track.duration) : ''}
              </span>
            </button>

            {!filtering && (
              <>
                <button
                  type="button"
                  onClick={() => moveTrack(index, index - 1)}
                  disabled={index === 0}
                  aria-label={t('queue.moveUp', { title: track.title })}
                  title={t('queue.moveUp', { title: track.title })}
                  style={{ ...rowButton, opacity: index === 0 ? 0.3 : 1 }}
                >
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path d="M12 19V5M5 12l7-7 7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => moveTrack(index, index + 1)}
                  disabled={index === tracks.length - 1}
                  aria-label={t('queue.moveDown', { title: track.title })}
                  title={t('queue.moveDown', { title: track.title })}
                  style={{ ...rowButton, opacity: index === tracks.length - 1 ? 0.3 : 1 }}
                >
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path d="M12 5v14M19 12l-7 7-7-7" />
                  </svg>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => removeFromQueue(track.id)}
              aria-label={t('queue.remove', { title: track.title })}
              title={t('queue.remove', { title: track.title })}
              style={rowButton}
            >
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </li>
        );
      }),
    // rowButton ist ein konstantes Literal, t ändert sich nur mit der Sprache.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tracks, currentIndex, needle, filtering, accent, t, playTrackAtIndex, moveTrack, removeFromQueue]
  );

  return (
    <div
      ref={dialogRef}
      id="kbk-player-list"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
      data-kbk-shortcuts-off=""
      style={{
        position: 'relative',
        zIndex: 10,
        background: 'var(--kbk-black)',
        maxWidth: 1400,
        margin: '0 auto',
        borderBottom: `1px solid ${accent}33`,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 14px 6px',
        }}
      >
        <h2
          id={titleId}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontFamily: 'var(--font-display)',
            fontSize: 11,
            fontWeight: 900,
            letterSpacing: '0.18em',
            color: accent,
            margin: 0,
            flexShrink: 0,
          }}
        >
          <PixelIcon name="menu" size={16} alt="" />
          {filtering ? `${visibleCount} / ${tracks.length}` : tracks.length}
          <span className="sr-only">{t('queue.title')}</span>
        </h2>
        {tracks.length > 0 && (
          <label style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <PixelIcon name="search" size={16} alt="" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('list.search')}
              aria-label={t('list.search')}
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              style={{
                flex: 1,
                minWidth: 0,
                height: 34,
                padding: '0 8px',
                background: 'rgba(10,11,12,0.9)',
                border: `1px solid ${accent}66`,
                color: '#fff',
                fontFamily: 'var(--font-mono)',
                // 16 px: kleiner zoomt iOS beim Fokus die ganze Seite heran.
                fontSize: 16,
                outline: 'none',
              }}
            />
          </label>
        )}
        <button
          type="button"
          onClick={() => onClose({ restoreFocus: true })}
          aria-label={t('list.close')}
          title={t('list.close')}
          style={{ ...rowButton, width: 34, height: 34, marginLeft: 'auto' }}
        >
          <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* „Als Nächstes" ist im Shuffle die einzige ehrliche Auskunft: die Liste
          unten steht in Listen-Reihenfolge, gespielt wird aber die gemischte. */}
      {nextUp && !filtering && (
        <p
          style={{
            padding: '0 14px 8px',
            margin: 0,
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.12em',
            color: 'rgba(255,255,255,0.6)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {t('queue.upNext', { title: nextUp.title })}
        </p>
      )}

      {tracks.length === 0 ? (
        <p
          style={{
            padding: '0 14px 12px',
            margin: 0,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'rgba(255,255,255,0.55)',
          }}
        >
          {t('queue.empty')}
        </p>
      ) : (
        <>
          <ol
            ref={listRef}
            style={{
              listStyle: 'none',
              margin: 0,
              padding: '0 8px 10px',
              // Bezug für offsetTop der Zeilen (Rollen zum laufenden Titel).
              position: 'relative',
              // Höhe gedeckelt: die Klappe darf nie den ganzen Bildschirm fressen.
              maxHeight: '42vh',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
            }}
          >
            {rows}
          </ol>
          {filtering && visibleCount === 0 && (
            <p
              role="status"
              style={{
                padding: '0 14px 12px',
                margin: 0,
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: 'rgba(255,255,255,0.55)',
              }}
            >
              {t('list.noMatches')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
