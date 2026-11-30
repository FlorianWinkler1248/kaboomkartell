/**
 * PlaylistCover: Cover einer Playlist, auf Übersicht und Detailseite gleich.
 *
 * Reihenfolge: eigenes Cover der Playlist, sonst Mosaik aus den ersten vier
 * Track-Covern (ab vier), sonst das erste Track-Cover, sonst das Noten-Symbol.
 * Füllt seinen Rahmen (Breite und Höhe setzt der Aufrufer).
 */

import { SafeImg } from '@/components/ui/SafeImg';
import { IcoTrack } from '@/components/kbk/icons';

interface Props {
  name: string;
  coverUrl: string | null;
  previewCovers: string[];
  /** Kantenlänge der Anzeige in CSS-Pixeln (für die Bildgröße). */
  px: number;
  /** Sofort laden statt verzögert: nur für Cover im ersten Bild (Runde 2). */
  eager?: boolean;
}

export default function PlaylistCover({ name, coverUrl, previewCovers, px, eager = false }: Props) {
  const empty = (
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <IcoTrack size={Math.max(24, Math.round(px / 4))} style={{ opacity: 0.3 }} />
    </div>
  );

  if (coverUrl) {
    return (
      <SafeImg
        px={px}
        eager={eager}
        src={coverUrl}
        alt={name}
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        fallback={empty}
      />
    );
  }

  if (previewCovers.length >= 4) {
    return (
      <div
        role="img"
        aria-label={name}
        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', width: '100%', height: '100%' }}
      >
        {previewCovers.slice(0, 4).map((cover, i) => (
          <SafeImg
            px={Math.ceil(px / 2)}
            eager={eager}
            key={i}
            src={cover}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', minWidth: 0, minHeight: 0 }}
            fallback={<div style={{ width: '100%', height: '100%', background: 'rgba(0,0,0,0.4)' }} />}
          />
        ))}
      </div>
    );
  }

  if (previewCovers.length > 0) {
    return (
      <SafeImg
        px={px}
        eager={eager}
        src={previewCovers[0]}
        alt={name}
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        fallback={empty}
      />
    );
  }

  return empty;
}
