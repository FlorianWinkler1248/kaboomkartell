'use client';

/**
 * AiBadge: Herkunfts-Tag eines Tracks (KI oder HUMAN) im einen Tag-Baustein
 * (components/kbk/Tag.tsx), damit Track-Seite, Bibliothek, Hero und Pack
 * dasselbe Tag zeigen (Sichtung 30.11.2026, Funde 17, 18).
 *
 * Die genaue Art (KI-generiert, KI-unterstützt, von Menschen gemacht) und die
 * Quelle (z. B. suno) stehen im Tooltip. Bei hohem sus-Anteil (≥ 80 %) kommt
 * ein zweites Tag in derselben Form mit dem SUS-Symbol dazu.
 */

import { useTranslations } from 'next-intl';
import { VOTING_CONFIG } from '@/lib/constants';
import { Tag, originOf } from '@/components/kbk/Tag';
import { PixelIcon } from '@/components/kbk/icons';

interface AiBadgeProps {
  aiDisclosure: string | null;
  aiSource?: string | null;
  susPercentage?: number;
  /** Ohne Wirkung, alle Tags haben dieselbe Größe. Bleibt für bestehende Aufrufer. */
  size?: 'sm' | 'md';
}

const ART: Record<string, 'aiGenerated' | 'aiAssisted' | 'humanMade'> = {
  ai_generated: 'aiGenerated',
  ai_assisted: 'aiAssisted',
  human: 'humanMade',
};

export default function AiBadge({ aiDisclosure, aiSource, susPercentage }: AiBadgeProps) {
  const t = useTranslations('widgetsUi');
  const tPlayer = useTranslations('player');
  const origin = originOf(aiDisclosure);
  if (!aiDisclosure || !origin || !ART[aiDisclosure]) return null;

  const title = aiDisclosure === 'ai_generated' && aiSource ? `${t(ART[aiDisclosure])} (${aiSource})` : t(ART[aiDisclosure]);
  const sus = susPercentage != null && susPercentage >= VOTING_CONFIG.susThreshold;

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <Tag kind="origin" origin={origin} label={origin === 'ai' ? tPlayer('tagAi') : undefined} title={title} />
      {sus && (
        <span
          role="img"
          aria-label={t('likelyAi')}
          title={t('likelyAi')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'border-box',
            height: 18,
            padding: '0 4px',
            border: '1px solid #E63B2E',
          }}
        >
          <PixelIcon name="eyeGlitch" size={12} alt="" />
        </span>
      )}
    </span>
  );
}
