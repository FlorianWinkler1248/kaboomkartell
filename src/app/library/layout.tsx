import SegmentMessages from '@/components/providers/SegmentMessages';

/**
 * Reicht die Übersetzungen der Client-Komponenten unter /library weiter
 * (Handy-Gewicht, Plan 5.1; Liste in src/i18n/client-messages.ts).
 */
export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="library">{children}</SegmentMessages>;
}
