import SegmentMessages from '@/components/providers/SegmentMessages';

/**
 * Reicht die Übersetzungen der Client-Komponenten unter /settings weiter
 * (Handy-Gewicht, Plan 5.1; Liste in src/i18n/client-messages.ts).
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="settings">{children}</SegmentMessages>;
}
