import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import SegmentMessages from '@/components/providers/SegmentMessages';

/**
 * Seitentitel für /reset-password/[token] (Client-Seite, daher über dieses Layout;
 * lokalisiert über den meta-Namensraum, Umbau 29.11.2026). Kein canonical:
 * die Adresse trägt ein Einmal-Token.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.reset');
  return {
    title: t('title'),
  };
}

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="reset-password">{children}</SegmentMessages>;
}
