export function isLrn(s: string): boolean {
  return /^\d{12}$/.test(s);
}

/** Returns the 10-digit national part (9XXXXXXXXX) of a PH mobile number, or null. */
export function normalizePhMobile(raw: string): string | null {
  const digits = raw.replace(/[\s()-]/g, '');
  const m = digits.match(/^(?:\+?63|0)(9\d{9})$/);
  return m ? m[1] : null;
}

export function toE164(national9: string): string {
  return `+63${national9}`;
}

export function e164ToLocal(e164: string): string {
  return `0${e164.slice(3)}`;
}

/** Employee ID → lowercase; LRN → as is; mobile → 09XXXXXXXXX; email → lowercase. */
export function normalizeLoginId(raw: string): string {
  const s = raw.trim();
  if (s.includes('@')) return s.toLowerCase();
  const mobile = normalizePhMobile(s);
  if (mobile) return `0${mobile}`;
  return s.toLowerCase();
}

export function loginEmail(raw: string, domain: string): string {
  const id = normalizeLoginId(raw);
  return id.includes('@') ? id : `${id}@${domain}`;
}
