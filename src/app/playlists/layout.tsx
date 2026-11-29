import SegmentMessages from '@/components/providers/SegmentMessages';

/**
 * Reicht die Übersetzungen der Client-Komponenten unter /playlists weiter
 * (Handy-Gewicht, Plan 5.1; Liste in src/i18n/client-messages.ts).
 */
export default function PlaylistsLayout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="playlists">{children}</SegmentMessages>;
}
