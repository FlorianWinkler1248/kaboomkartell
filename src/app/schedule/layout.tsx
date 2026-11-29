import SegmentMessages from '@/components/providers/SegmentMessages';

/**
 * Reicht die Übersetzungen der Client-Komponenten unter /schedule weiter
 * (Handy-Gewicht, Plan 5.1; Liste in src/i18n/client-messages.ts).
 */
export default function ScheduleLayout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="schedule">{children}</SegmentMessages>;
}
