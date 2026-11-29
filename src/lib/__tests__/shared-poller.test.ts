import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSharedPoller, type SharedPollerEnv } from '@/lib/shared-poller';

function makeEnv() {
  let hidden = false;
  let visCb: (() => void) | null = null;
  const env: SharedPollerEnv = {
    now: () => Date.now(),
    isHidden: () => hidden,
    onVisibilityChange: (cb) => {
      visCb = cb;
      return () => {
        visCb = null;
      };
    },
  };
  return {
    env,
    setHidden(v: boolean) {
      hidden = v;
      visCb?.();
    },
    hasVisListener: () => visCb !== null,
  };
}

/** Lässt ausstehende Promise-Ketten durchlaufen. */
async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

describe('createSharedPoller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fragt für zwei Abnehmer nur einmal je Takt', async () => {
    const load = vi.fn(async () => 'live');
    const { env } = makeEnv();
    const poller = createSharedPoller(load, 30_000, env);
    const a = vi.fn();
    const b = vi.fn();
    poller.subscribe(a);
    poller.subscribe(b);
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledWith('live');
    expect(b).toHaveBeenCalledWith('live');

    await vi.advanceTimersByTimeAsync(30_000);
    expect(load).toHaveBeenCalledTimes(2);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
  });

  it('gibt einem späten Abnehmer das frische Ergebnis ohne neue Abfrage', async () => {
    const load = vi.fn(async () => 1);
    const { env } = makeEnv();
    const poller = createSharedPoller(load, 30_000, env);
    poller.subscribe(() => {});
    await flush();
    await vi.advanceTimersByTimeAsync(10_000);
    const late = vi.fn();
    poller.subscribe(late);
    expect(late).toHaveBeenCalledWith(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('setzt bei verdecktem Tab aus und holt beim Zurückkommen nach', async () => {
    const load = vi.fn(async () => 'x');
    const ctl = makeEnv();
    const poller = createSharedPoller(load, 30_000, ctl.env);
    poller.subscribe(() => {});
    await flush();
    expect(load).toHaveBeenCalledTimes(1);

    ctl.setHidden(true);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(load).toHaveBeenCalledTimes(1);

    ctl.setHidden(false);
    await flush();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('holt beim Sichtbarwerden nicht nach, wenn das Ergebnis noch frisch ist', async () => {
    const load = vi.fn(async () => 'x');
    const ctl = makeEnv();
    const poller = createSharedPoller(load, 30_000, ctl.env);
    poller.subscribe(() => {});
    await flush();
    ctl.setHidden(true);
    await vi.advanceTimersByTimeAsync(5_000);
    ctl.setHidden(false);
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('stoppt den Takt, wenn der letzte Abnehmer geht', async () => {
    const load = vi.fn(async () => 'x');
    const ctl = makeEnv();
    const poller = createSharedPoller(load, 30_000, ctl.env);
    const off = poller.subscribe(() => {});
    await flush();
    off();
    expect(ctl.hasVisListener()).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('ein werfender Abnehmer hält die anderen nicht auf', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { env } = makeEnv();
    const poller = createSharedPoller(async () => 'x', 30_000, env);
    const good = vi.fn();
    poller.subscribe(() => {
      throw new Error('kaputt');
    });
    poller.subscribe(good);
    await flush();
    expect(good).toHaveBeenCalledWith('x');
    errSpy.mockRestore();
  });
});
