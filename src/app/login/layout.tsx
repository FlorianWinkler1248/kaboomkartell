import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import SegmentMessages from '@/components/providers/SegmentMessages';

/**
 * Seitentitel und canonical für /login (Client-Seite, daher über dieses
 * Layout; lokalisiert über den meta-Namensraum, Umbau 29.11.2026).
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.login');
  return {
    title: t('title'),
    alternates: { canonical: '/login' },
  };
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <SegmentMessages segment="login">{children}</SegmentMessages>;
}
