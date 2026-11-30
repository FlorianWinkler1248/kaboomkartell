'use client';

/**
 * ArtistApplication: Bewerbung als menschliches Mitglied (Teil von /plan).
 *
 * Herausgelöst aus der früheren HumanArtistsSection, ohne deren Werbetext.
 * Die Regeln sind unverändert (Spec kbk-artist-onboarding):
 *   - Ohne Anmeldung kein Formular, nur der Weg zur Registrierung (und als
 *     Symbol zum Login mit Rücksprung nach /plan).
 *   - T2-Pflicht (2FA); darunter der Weg zu den Sicherheits-Einstellungen.
 *   - Genau eine Bewerbung je Konto (DB-unique). Deshalb steht die Warnung VOR
 *     dem Senden, und gesendet wird erst nach einem Bestätigungsschritt mit
 *     Pflicht-Haken.
 *   - Die Ziel-Adresse bleibt auf dem Server; der Client kennt nur
 *     /api/artist-application (Schutz vor Adress-Sammlern).
 *   - Der Zustand „schon beworben" kommt aus GET /api/artist-application,
 *     vorsichtig gelesen.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { TIER_ORDER } from '@/lib/badges';
import { useToast } from '@/components/providers/ToastProvider';
import { PixelIcon } from '@/components/kbk/icons';

const GREEN = '#3FCF4A';
const RED = '#E63B2E';
const YELLOW = '#F5D02E';

const MESSAGE_MIN = 20;
const MESSAGE_MAX = 2000;
const MAX_LINKS = 5;

const ctaBase: React.CSSProperties = {
  fontFamily: 'var(--font-display)',
  fontSize: 12,
  fontWeight: 900,
  letterSpacing: '0.12em',
  padding: '12px 22px',
  minHeight: 44,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  textDecoration: 'none',
  clipPath: 'polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%)',
  whiteSpace: 'nowrap',
};

const iconButton: React.CSSProperties = {
  width: 44,
  minWidth: 44,
  height: 44,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'transparent',
  border: '1px solid rgba(255,255,255,0.2)',
  padding: 0,
  cursor: 'pointer',
};

const monoText: React.CSSProperties = {
  fontFamily: 'var(--font-mono)',
  fontSize: 12,
  color: 'rgba(255,255,255,0.65)',
  lineHeight: 1.6,
  margin: 0,
};

const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontFamily: 'var(--font-mono)',
  fontSize: 10,
  color: 'rgba(255,255,255,0.55)',
  letterSpacing: '0.2em',
  marginBottom: 6,
};

// Kein `outline: none`: der globale :focus-visible-Rahmen soll sichtbar bleiben.
const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.15)',
  color: '#fff',
  fontFamily: 'var(--font-mono)',
  fontSize: 13,
  padding: '10px 12px',
};

type ApplyPhase = 'checking' | 'form' | 'confirm' | 'sending' | 'applied' | 'success';

export default function ArtistApplication() {
  const { data: session, status: sessionStatus } = useSession();
  const t = useTranslations('plan.apply');
  const { toast } = useToast();

  const isLoggedIn = Boolean(session?.user);
  const tierRank = TIER_ORDER[(session?.user?.trustTier ?? 'T0') as keyof typeof TIER_ORDER] ?? 0;
  const isT2 = tierRank >= TIER_ORDER.T2;

  const [phase, setPhase] = useState<ApplyPhase>('checking');
  const [message, setMessage] = useState('');
  const [links, setLinks] = useState<string[]>(['']);
  const [confirmChecked, setConfirmChecked] = useState(false);

  // Zustand „schon beworben" nur für T2 nötig (darunter gibt es kein Formular).
  useEffect(() => {
    if (!isT2) return;
    let cancelled = false;
    fetch('/api/artist-application')
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const payload = await res.json().catch(() => null);
          // Vertrag der Route: { success: true, data: { applied: bool } };
          // flache Varianten werden ebenfalls angenommen.
          const data = payload && typeof payload === 'object' ? (payload.data ?? payload) : null;
          const applied =
            data && typeof data === 'object' && typeof data.applied === 'boolean'
              ? data.applied
              : false;
          setPhase(applied ? 'applied' : 'form');
        } else {
          // 404 heißt keine Bewerbung; sonst trotzdem das Formular zeigen,
          // die harte Grenze ist das DB-unique beim POST.
          setPhase('form');
        }
      })
      .catch(() => {
        if (!cancelled) setPhase('form');
      });
    return () => {
      cancelled = true;
    };
  }, [isT2]);

  if (sessionStatus === 'loading') return null;

  // Nicht angemeldet: Bewerben beginnt mit einem Konto (Registrierung);
  // wer schon eins hat, meldet sich über das Symbol an und kommt zurück.
  if (!isLoggedIn) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Link
          href="/register"
          style={{ ...ctaBase, color: '#0A0B0C', background: GREEN, boxShadow: `0 0 16px ${GREEN}66` }}
        >
          <PixelIcon name="userPlus" size={16} alt="" />
          {t('apply')}
        </Link>
        <Link
          href="/login?callbackUrl=%2Fplan"
          aria-label={t('login')}
          title={t('login')}
          style={iconButton}
        >
          <PixelIcon name="login" size={16} alt="" />
        </Link>
      </div>
    );
  }

  // Angemeldet unter T2: Hinweis und Weg zu den Sicherheits-Einstellungen.
  if (!isT2) {
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <p style={{ ...monoText, color: YELLOW }}>{t('tierHint')}</p>
        <Link
          href="/settings/security"
          style={{ ...ctaBase, color: '#0A0B0C', background: YELLOW, boxShadow: `0 0 16px ${YELLOW}66` }}
        >
          <PixelIcon name="shield" size={16} alt="" />
          {t('tierCta')}
        </Link>
      </div>
    );
  }

  if (phase === 'checking') {
    return (
      <p role="status" style={monoText}>
        <PixelIcon name="loading" size={16} alt={t('checking')} />
      </p>
    );
  }

  if (phase === 'applied' || phase === 'success') {
    return (
      <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            fontWeight: 700,
            color: GREEN,
            border: `1px solid ${GREEN}`,
            padding: '6px 12px',
            letterSpacing: '0.15em',
            alignSelf: 'flex-start',
          }}
        >
          <PixelIcon name="check" size={16} alt="" />
          {t('receivedTitle')}
        </span>
        <p style={monoText}>{t('receivedBody')}</p>
      </div>
    );
  }

  const cleanLinks = links.map((l) => l.trim()).filter(Boolean);

  const handleReview = () => {
    const msg = message.trim();
    if (msg.length < MESSAGE_MIN || msg.length > MESSAGE_MAX) {
      toast({ type: 'error', message: t('toastValidation') });
      return;
    }
    if (
      cleanLinks.length > MAX_LINKS ||
      cleanLinks.some((l) => !/^https?:\/\/\S+$/i.test(l))
    ) {
      toast({ type: 'error', message: t('toastValidation') });
      return;
    }
    setConfirmChecked(false);
    setPhase('confirm');
  };

  const handleSend = async () => {
    if (!confirmChecked) return;
    setPhase('sending');
    try {
      const res = await fetch('/api/artist-application', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim(), links: cleanLinks }),
      });
      if (res.ok) {
        // 201 auch bei Mail-Fehlschlag (Spec): sichtbar ist immer der Erfolg.
        setPhase('success');
        toast({ type: 'success', message: t('receivedTitle') });
      } else if (res.status === 409) {
        // Schon beworben: die Ein-Versuch-Regel hat gegriffen.
        setPhase('applied');
      } else if (res.status === 403) {
        toast({ type: 'error', message: t('tierHint') });
        setPhase('form');
      } else if (res.status === 400) {
        toast({ type: 'error', message: t('toastValidation') });
        setPhase('form');
      } else if (res.status === 429) {
        toast({ type: 'error', message: t('toastRateLimit') });
        setPhase('form');
      } else {
        toast({ type: 'error', message: t('toastError') });
        setPhase('form');
      }
    } catch {
      toast({ type: 'error', message: t('toastError') });
      setPhase('form');
    }
  };

  const warning = (
    <p
      style={{
        ...monoText,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        color: 'rgba(255,255,255,0.85)',
        border: `1px solid ${RED}66`,
        background: 'rgba(230,59,46,0.08)',
        padding: '10px 14px',
      }}
    >
      <PixelIcon name="warning" size={16} alt="" style={{ flexShrink: 0 }} />
      {t('warning')}
    </p>
  );

  // Bestätigungsschritt: Pflicht-Haken, erst dann senden.
  if (phase === 'confirm' || phase === 'sending') {
    const sending = phase === 'sending';
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 14,
            fontWeight: 900,
            color: RED,
            letterSpacing: '0.12em',
            margin: 0,
          }}
        >
          {t('confirmTitle')}
        </h3>
        <label
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
            cursor: 'pointer',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            color: '#fff',
            lineHeight: 1.5,
          }}
        >
          <input
            type="checkbox"
            checked={confirmChecked}
            onChange={(e) => setConfirmChecked(e.target.checked)}
            disabled={sending}
            style={{ marginTop: 2, accentColor: RED, width: 16, height: 16, flexShrink: 0 }}
          />
          {t('confirmCheckbox')}
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            onClick={() => setPhase('form')}
            disabled={sending}
            aria-label={t('back')}
            title={t('back')}
            style={{ ...iconButton, cursor: sending ? 'not-allowed' : 'pointer' }}
          >
            <PixelIcon name="arrowLeft" size={16} alt="" />
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={!confirmChecked || sending}
            aria-busy={sending}
            style={{
              ...ctaBase,
              border: 'none',
              color: '#0A0B0C',
              background: confirmChecked ? RED : 'rgba(255,255,255,0.15)',
              cursor: confirmChecked && !sending ? 'pointer' : 'not-allowed',
              boxShadow: confirmChecked ? `0 0 16px ${RED}66` : 'none',
            }}
          >
            <PixelIcon name={sending ? 'loading' : 'send'} size={16} alt="" />
            {sending ? t('sending') : t('send')}
          </button>
        </div>
      </div>
    );
  }

  // Formular (phase === 'form'): Warnung steht vor den Feldern.
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {warning}

      <div>
        <label htmlFor="artist-apply-message" style={fieldLabel}>
          {t('messageLabel')}
        </label>
        <textarea
          id="artist-apply-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('messagePlaceholder')}
          rows={5}
          maxLength={MESSAGE_MAX}
          aria-describedby="artist-apply-count"
          style={{ ...inputStyle, resize: 'vertical' }}
        />
        <div
          id="artist-apply-count"
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'rgba(255,255,255,0.35)',
            textAlign: 'right',
            marginTop: 2,
          }}
        >
          {message.trim().length}/{MESSAGE_MAX}
        </div>
      </div>

      <fieldset style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
        <legend style={{ ...fieldLabel, padding: 0 }}>{t('linksLabel')}</legend>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {links.map((link, i) => (
            <div key={i} style={{ display: 'flex', gap: 8 }}>
              <input
                type="url"
                value={link}
                onChange={(e) =>
                  setLinks((prev) => prev.map((l, idx) => (idx === i ? e.target.value : l)))
                }
                placeholder={t('linkPlaceholder')}
                aria-label={`${t('linksLabel')} ${i + 1}`}
                style={{ ...inputStyle, flex: 1, minWidth: 0 }}
              />
              {links.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLinks((prev) => prev.filter((_, idx) => idx !== i))}
                  aria-label={t('removeLink')}
                  title={t('removeLink')}
                  style={iconButton}
                >
                  <PixelIcon name="close" size={16} alt="" />
                </button>
              )}
            </div>
          ))}
        </div>
        {links.length < MAX_LINKS && (
          <button
            type="button"
            onClick={() => setLinks((prev) => [...prev, ''])}
            aria-label={t('addLink')}
            title={t('addLink')}
            style={{ ...iconButton, marginTop: 8 }}
          >
            <PixelIcon name="plus" size={16} alt="" />
          </button>
        )}
      </fieldset>

      <button
        type="button"
        onClick={handleReview}
        style={{
          ...ctaBase,
          border: 'none',
          color: '#0A0B0C',
          background: GREEN,
          cursor: 'pointer',
          boxShadow: `0 0 16px ${GREEN}66`,
          alignSelf: 'flex-start',
        }}
      >
        <PixelIcon name="arrowRight" size={16} alt="" />
        {t('next')}
      </button>
    </div>
  );
}
