import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
if (!process.env.AUTH_SECRET && !process.env.COMMITTEE_PASSCODE) {
  console.warn(
    '[cipher-auth] AUTH_SECRET is not set; using an ephemeral per-boot secret (tokens reset on restart).'
  );
}

const TOKEN_SECRET =
  process.env.AUTH_SECRET || process.env.COMMITTEE_PASSCODE || EPHEMERAL_FALLBACK_SECRET;

export function sanitizeUrl(rawUrl, { allowRelative = true, allowDataImage = false } = {}) {
  let val = String(rawUrl || '').trim();
  if (!val) return '';
  if (allowRelative && val.startsWith('/') && !val.startsWith('//')) {
    return val;
  }
  if (allowDataImage && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return val;
  }
  // If pasted with accidental surrounding label/whitespace (e.g. "Link: https://forms.gle/abc"), extract the https URL
  const embeddedHttp = val.match(/https?:\/\/[^\s"'<>]+/i);
  if (embeddedHttp) {
    val = embeddedHttp[0];
  } else if (
    !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(val) &&
    /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?|#)/.test(val)
  ) {
    // Auto-add https:// if user pasted a domain URL without protocol (e.g. forms.gle/abc)
    val = `https://${val}`;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or dangerous URL schemes (javascript:, data:text/html, etc.)
  }
  return '';
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signAuthToken(payload, expiresInMs = 1000 * 60 * 60 * 12) {
  const body = {
    ...payload,
    exp: Date.now() + expiresInMs,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
