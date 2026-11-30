/**
 * Raster: der eine Seiten-Container (Sichtung 30.11.2026, Funde 19, 26, 49, 57).
 *
 * Gleiche linke Kante und Höchstbreite für Kopfzeile, Startseiten-Abschnitte,
 * Seitenköpfe und Fußzeile: Innenabstand 24 px (16 px bis 768 px Breite),
 * Höchstbreite 1600 px, mittig. Bis 1600 px Fensterbreite liegt die linke
 * Kante also genau bei 24 px wie auf den Unterseiten mit `padding: 24px`.
 *
 * Die Maße stehen nur in globals.css (Klasse `kbk-raster`), damit auch reine
 * CSS-Stellen sie nutzen können. Unterseiten nehmen dazu `kbk-seite` für den
 * senkrechten Abstand (Runde 2: das frühere `kbk-seitenraster` ist darin
 * aufgegangen); Kartenraster wie `kbk-karten-raster` liegen innerhalb.
 * Verwendung:
 *   <Raster as="section" style={{ paddingBlock: 20 }}>…</Raster>
 *   oder className="kbk-raster" an einem eigenen Element.
 * Senkrechte Abstände setzt der Aufrufer, waagerechte nie.
 */

import type { CSSProperties, ElementType, ReactNode } from 'react';

interface RasterProps {
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export function Raster({ as: Tag = 'div', className, children, ...rest }: RasterProps) {
  return (
    <Tag className={className ? `kbk-raster ${className}` : 'kbk-raster'} {...rest}>
      {children}
    </Tag>
  );
}

export default Raster;
