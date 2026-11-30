'use client';

/**
 * AiBadge — Zeigt den KI-Disclosure-Status eines Tracks an
 *
 * Drei Varianten: AI Generated (violett), AI Assisted (bernstein),
 * Human Made (grün). Sichtbar ist nur das Tag (AI / HUMAN) mit Pixel-Symbol,
 * die genaue Art steht im Tooltip (Tag-Maß, Umbau 29.11.2026). Bei hohem
 * sus-Prozentsatz (≥80%) kommt das SUS-Symbol mit Tooltip dazu.
 */

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { VOTING_CONFIG } from '@/lib/constants';
import { trackTag } from '@/lib/track-display';
import { PixelIcon } from '@/components/kbk/icons';

interface AiBadgeProps {
  aiDisclosure: string | null;
  aiSource?: string | null;
  susPercentage?: number;
  size?: 'sm' | 'md';
}

// Badge-Konfiguration je nach Disclosure-Typ
const BADGE_VARIANTS: Record<
  string,
  {
    labelKey: 'aiGenerated' | 'aiAssisted' | 'humanMade';
    icon: string;
    className: string;
  }
> = {
  ai_generated: {
    labelKey: 'aiGenerated',
    icon: 'bot',
    className: 'bg-violet-400/10 text-violet-400 border border-violet-400/20',
  },
  ai_assisted: {
    labelKey: 'aiAssisted',
    icon: 'robotFriendly',
    className: 'bg-amber-400/10 text-amber-400 border border-amber-400/20',
  },
  human: {
    labelKey: 'humanMade',
    icon: 'user',
    className: 'bg-emerald-400/10 text-emerald-400 border border-emerald-400/20',
  },
};

export default function AiBadge({
  aiDisclosure,
  aiSource,
  susPercentage,
  size = 'sm',
}: AiBadgeProps) {
  const t = useTranslations('widgetsUi');
  const tPlayer = useTranslations('player');
  // Kein Badge wenn kein Disclosure gesetzt
  if (!aiDisclosure) return null;

  const variant = BADGE_VARIANTS[aiDisclosure];
  if (!variant) return null;

  const isSm = size === 'sm';
  const iconSize = isSm ? 12 : 16;
  const tag = trackTag(aiDisclosure);

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {/* Haupt-Badge */}
      <span
        title={t(variant.labelKey)}
        className={cn(
          'inline-flex items-center gap-1 rounded-full font-medium',
          variant.className,
          isSm ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'
        )}
      >
        <PixelIcon name={variant.icon} size={iconSize} alt="" />
        {/* KI-Tag je Sprache (AI/KI/IA), HUMAN bleibt überall gleich. */}
        {tag?.kind === 'ai' ? tPlayer('tagAi') : tag?.label}
        {/* Quelle anzeigen bei AI Generated (z.B. "suno", "udio") */}
        {aiDisclosure === 'ai_generated' && aiSource && (
          <span className="opacity-60 ml-0.5">({aiSource})</span>
        )}
      </span>

      {/* "Likely AI"-Warnung bei hohem sus-Prozentsatz */}
      {susPercentage != null &&
        susPercentage >= VOTING_CONFIG.susThreshold && (
          <span
            role="img"
            aria-label={t('likelyAi')}
            title={t('likelyAi')}
            className={cn(
              'inline-flex items-center gap-1 rounded-full font-medium',
              'bg-red-500/10 text-red-400 border border-red-500/20',
              isSm ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'
            )}
          >
            <PixelIcon name="eyeGlitch" size={iconSize} alt="" />
          </span>
        )}
    </div>
  );
}
