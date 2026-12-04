import { describe, expect, it } from 'vitest';
import { currentWindow, issueToken, verifyToken } from '@/lib/qr/token';

const SECRET = Buffer.alloc(32, 7).toString('base64');
const SESSION = '40000000-0000-4000-8000-000000000001';
const W = 15;
const T0 = Date.UTC(2026, 11, 4, 0, 30, 0); // fixed clock

describe('QR token (Guide §10.2)', () => {
  it('round-trips a fresh token', () => {
    const { token } = issueToken(SECRET, SESSION, W, T0);
    expect(verifyToken(SECRET, token, W, T0)).toEqual({ ok: true, sessionId: SESSION });
  });

  it('accepts the previous window (15–30 s validity)', () => {
    const { token } = issueToken(SECRET, SESSION, W, T0);
    expect(verifyToken(SECRET, token, W, T0 + W * 1000).ok).toBe(true);
  });

  it('TC-QR-02 rejects a token from two windows ago as CODE_EXPIRED', () => {
    const { token } = issueToken(SECRET, SESSION, W, T0);
    expect(verifyToken(SECRET, token, W, T0 + 2 * W * 1000)).toEqual({ ok: false, code: 'CODE_EXPIRED' });
  });

  it('rejects a token from a future window', () => {
    const { token } = issueToken(SECRET, SESSION, W, T0 + 5 * W * 1000);
    expect(verifyToken(SECRET, token, W, T0)).toEqual({ ok: false, code: 'CODE_EXPIRED' });
  });

  it('TC-QR-03 rejects a tampered signature, session or window', () => {
    const { token } = issueToken(SECRET, SESSION, W, T0);
    const [v, s, w, sig] = token.split('.');
    const flip = (c: string) => (c === 'A' ? 'B' : 'A');
    expect(verifyToken(SECRET, `${v}.${s}.${w}.${flip(sig[0])}${sig.slice(1)}`, W, T0).ok).toBe(false);
    expect(verifyToken(SECRET, `${v}.${s.replace('1', '2')}.${w}.${sig}`, W, T0)).toEqual({ ok: false, code: 'CODE_INVALID' });
    expect(verifyToken(SECRET, `${v}.${s}.${Number(w) - 1}.${sig}`, W, T0)).toEqual({ ok: false, code: 'CODE_INVALID' });
  });

  it('TC-QR-03 rejects malformed tokens and other secrets', () => {
    for (const bad of ['', 'hello', 'v1.x.y.z', 'v2.a.b.c.d', `v1.${SESSION}.abc.sig`]) {
      expect(verifyToken(SECRET, bad, W, T0)).toEqual({ ok: false, code: 'CODE_INVALID' });
    }
    const { token } = issueToken(Buffer.alloc(32, 9).toString('base64'), SESSION, W, T0);
    expect(verifyToken(SECRET, token, W, T0)).toEqual({ ok: false, code: 'CODE_INVALID' });
  });

  it('reports when the current window ends', () => {
    const r = issueToken(SECRET, SESSION, W, T0 + 4000);
    expect(new Date(r.windowEndsAt).getTime()).toBe((currentWindow(W, T0 + 4000) + 1) * W * 1000);
    expect(r.serverNow).toBe(new Date(T0 + 4000).toISOString());
  });
});
