import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SectionTitle } from '@/components/kbk/SectionTitle';
import HelpCenterView from './HelpCenterView';

/**
 * Öffentliches Hilfe-Center (/help).
 *
 * Zeigt die für Gäste freigegebenen Anleitungen aus der Prozess-Bibliothek als
 * durchsuchbare Liste mit Detailfenster. Quelle ist die öffentliche API
 * /api/processes; sie liefert nur Anleitungen, deren Frontmatter sie
 * ausschließlich für Nutzer bestimmt (isPublicProcess, schon beim Bauen des
 * Bündels geprüft). Text auf Deutsch für de, sonst Englisch.
 */

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta.help');
  return {
    title: t('title'),
    description: t('description'),
  };
}

export default async function HelpPage() {
  const t = await getTranslations('help');

  return (
    <section className="kbk-raster kbk-seite">
      {/* Ohne Kürzel und Werbetext: nur die Überschrift (Funde 1, 51). */}
      <SectionTitle level={1} title={t('title')} />
      <div style={{ marginTop: 20 }}>
        <HelpCenterView />
      </div>
    </section>
  );
}
