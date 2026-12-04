import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

// Guide §10.2. Token = v1.<sessionId>.<window>.<HMAC-SHA256 (base64url, 22 chars = 132 bits)>.
// Valid for its own window and the next one (15–30 s with the default 15 s window).
const VERSION = 'v1';
const b64url = (b: Buffer) => b.toString('base64url');

export function currentWindow(windowSeconds: number, nowMs = Date.now()) {
  return Math.floor(nowMs / 1000 / windowSeconds);
}

function sign(secret: string, sessionId: string, window: number) {
  return b64url(
    createHmac('sha256', Buffer.from(secret, 'base64')).update(`${VERSION}|${sessionId}|${window}`).digest(),
  ).slice(0, 22);
}

export function issueToken(secret: string, sessionId: string, windowSeconds: number, nowMs = Date.now()) {
  const w = currentWindow(windowSeconds, nowMs);
  return {
    token: `${VERSION}.${sessionId}.${w}.${sign(secret, sessionId, w)}`,
    windowEndsAt: new Date((w + 1) * windowSeconds * 1000).toISOString(),
    serverNow: new Date(nowMs).toISOString(),
  };
}

export type VerifyResult = { ok: true; sessionId: string } | { ok: false; code: 'CODE_INVALID' | 'CODE_EXPIRED' };

export function verifyToken(secret: string, token: string, windowSeconds: number, nowMs = Date.now()): VerifyResult {
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) return { ok: false, code: 'CODE_INVALID' };
  const [, sessionId, wStr, sig] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !/^\d+$/.test(wStr)) return { ok: false, code: 'CODE_INVALID' };
  const w = Number(wStr);
  const expected = Buffer.from(sign(secret, sessionId, w));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, code: 'CODE_INVALID' };
  const cur = currentWindow(windowSeconds, nowMs);
  if (w !== cur && w !== cur - 1) return { ok: false, code: 'CODE_EXPIRED' }; // current or previous window only
  return { ok: true, sessionId };
}
