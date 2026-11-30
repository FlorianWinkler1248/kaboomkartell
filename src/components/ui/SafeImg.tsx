"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { getImageProps } from "next/image";

interface SafeImgProps {
  src: string | null | undefined;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  fallback: ReactNode;
  /**
   * Kantenlänge der Anzeige in CSS-Pixeln. Ist sie gesetzt und liegt das Bild
   * im eigenen Upload-Ordner, liefert der Bild-Dienst von Next eine passend
   * kleine WebP-Fassung (einfach und doppelt für scharfe Displays) statt des
   * rohen Originals. Ohne Angabe bleibt die Adresse, wie sie ist.
   */
  px?: number;
  /** Sofort laden statt verzögert: nur für das eine große Bild im ersten Sichtfeld. */
  eager?: boolean;
}

const EIGENE_UPLOADS = "/api/uploads/";

/**
 * Baut src und srcSet für ein Bild. Fremde Adressen (SoundCloud, Avatare von
 * außen) und Bilder ohne Größenangabe gehen unverändert durch.
 */
export function bildQuelle(
  src: string,
  px?: number,
): { src: string; srcSet?: string } {
  if (!px || !src.startsWith(EIGENE_UPLOADS)) return { src };
  const { props } = getImageProps({ src, alt: "", width: px, height: px });
  return { src: props.src, srcSet: props.srcSet };
}

// Rendert <img> mit onError-Fallback. Wenn src leer oder Bild kaputt
// (z.B. 404/503 vom Bild-Backend), wird das fallback-Element gerendert,
// damit nicht der nackte Alt-Text vom Browser sichtbar wird.
export function SafeImg({ src, alt = "", className, style, fallback, px, eager = false }: SafeImgProps) {
  const [errored, setErrored] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setErrored(false);
    // Bilder im ersten Sichtfeld laden schon vor der Hydration. Schlägt eines
    // dann fehl, kommt onError nie an und es bliebe ein leeres Quadrat
    // (Fund 36). Deshalb nach dem Einhängen nachsehen.
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setErrored(true);
  }, [src]);

  if (!src || errored) return <>{fallback}</>;

  const quelle = bildQuelle(src, px);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={quelle.src}
      srcSet={quelle.srcSet}
      alt={alt}
      className={className}
      style={style}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      onError={() => setErrored(true)}
    />
  );
}
