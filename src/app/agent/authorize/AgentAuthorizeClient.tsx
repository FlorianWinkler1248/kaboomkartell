'use client';

/**
 * <AgentAuthorizeClient /> (P2.5 / ADR-035)
 *
 * Code eingeben → Scopes ansehen → bestätigen. Boomy begrüßt den Agenten seines Gastes.
 * Texte aus dem Katalog (agentAuthorize). Der PAT wird hier NICHT angezeigt — er geht an
 * den pollenden Agenten.
 */

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useToast } from '@/components/providers/ToastProvider';

const ACCENT = '#3FCF4A';

// Scope → Katalog-Schlüssel; unbekannte Scopes erscheinen roh.
const SCOPE_KEY: Record<string, 'scopeVote'> = {
  vote: 'scopeVote',
};

export default function AgentAuthorizeClient() {
  const { toast } = useToast();
  const t = useTranslations('agentAuthorize');
  const params = useSearchParams();
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [info, setInfo] = useState<{ scopes: string[]; tokenName: string } | null>(null);
  const [approving, setApproving] = useState(false);
  const [done, setDone] = useState(false);

  const check = useCallback(
    async (c: string) => {
      const trimmed = c.trim();
      if (!trimmed) return;
      setChecking(true);
      setInfo(null);
      try {
        const res = await fetch(`/api/agent/authorize?code=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        if (data.success && data.found) {
          setInfo({ scopes: data.scopes, tokenName: data.tokenName });
        } else {
          toast({ type: 'error', message: t('toastInvalid') });
        }
      } catch {
        toast({ type: 'error', message: t('toastCheckFailed') });
      } finally {
        setChecking(false);
      }
    },
    [toast, t],
  );

  useEffect(() => {
    const c = params.get('code');
    if (c) {
      setCode(c);
      check(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const approve = async () => {
    if (approving) return;
    setApproving(true);
    try {
      const res = await fetch('/api/agent/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCode: code.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDone(true);
        toast({ type: 'success', message: t('toastAuthorized') });
      } else {
        toast({ type: 'error', message: t('toastFailed') });
      }
    } catch {
      toast({ type: 'error', message: t('toastFailed') });
    } finally {
      setApproving(false);
    }
  };

  return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '48px 20px', color: '#fff' }}>
      <div style={{ fontSize: 12, color: ACCENT, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 10 }}>
        {t('kicker')}
      </div>

      {done ? (
        <div style={{ border: `1px solid ${ACCENT}`, background: `${ACCENT}14`, borderRadius: 12, padding: 24 }}>
          <h1 style={{ fontSize: 22, fontWeight: 900, margin: '0 0 8px' }}>{t('doneTitle')}</h1>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
            {t('doneBody')}
          </p>
        </div>
      ) : (
        <>
          <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 8px' }}>{t('title')}</h1>
          <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, lineHeight: 1.6, margin: '0 0 24px' }}>
            {t('intro')}
          </p>

          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && check(code)}
              placeholder="XXXX-XXXX"
              maxLength={12}
              style={{ flex: 1, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '12px 14px', borderRadius: 8, fontSize: 18, letterSpacing: '0.14em', fontFamily: 'var(--font-mono, monospace)', textAlign: 'center', outline: 'none' }}
            />
            <button onClick={() => check(code)} disabled={checking || !code.trim()} style={{ ...btnGhost, opacity: checking || !code.trim() ? 0.5 : 1 }}>
              {checking ? '…' : t('check')}
            </button>
          </div>

          {info && (
            <div style={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: 18, marginBottom: 18 }}>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', marginBottom: 10 }}>
                {t.rich('wantsTo', {
                  tokenName: info.tokenName,
                  name: (chunks) => <strong style={{ color: '#fff' }}>{chunks}</strong>,
                })}
              </div>
              <ul style={{ margin: '0 0 16px', paddingLeft: 18, color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 1.7 }}>
                {info.scopes.map((s) => (
                  <li key={s}>{SCOPE_KEY[s] ? t(SCOPE_KEY[s]) : s}</li>
                ))}
              </ul>
              <button onClick={approve} disabled={approving} style={{ ...btnPrimary, width: '100%', opacity: approving ? 0.6 : 1 }}>
                {approving ? '…' : t('authorize')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const btnPrimary: React.CSSProperties = {
  background: ACCENT,
  color: '#0A0B0C',
  border: 'none',
  padding: '12px 18px',
  borderRadius: 8,
  fontWeight: 900,
  fontSize: 14,
  letterSpacing: '0.08em',
  cursor: 'pointer',
};

const btnGhost: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  color: 'rgba(255,255,255,0.85)',
  border: '1px solid rgba(255,255,255,0.15)',
  padding: '12px 16px',
  borderRadius: 8,
  fontSize: 14,
  cursor: 'pointer',
};
