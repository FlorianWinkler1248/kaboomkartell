import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/**
 * Seitentitel und canonical für /register (Client-Seite, daher über dieses
 * Layout; lokalisiert über den meta-Namensraum, Umbau 29.11.2026).
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.register');
  return {
    title: t('title'),
    alternates: { canonical: '/register' },
  };
}

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
