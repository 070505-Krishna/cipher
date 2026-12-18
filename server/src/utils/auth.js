import crypto from 'node:crypto';
import net from 'node:net';

const WEAK_SECRET_LITERALS = new Set([
  'replace-with-a-long-random-secret',
  'changeme',
  'secret',
  'default-secret',
]);

const WEAK_PASSWORDS = new Set([
  'cipher@2026',
  'changeme@2026',
  'password',
  'password123',
  'admin123',
  '12345678',
  '1234567890',
  'qwerty123',
]);

export const ROLE_HIERARCHY = Object.freeze({
  President: 4,
  'Technical Secretary': 4,
  'Vice President': 2,
  'General Secretary': 2,
  Treasurer: 1,
  'Technical Head': 1,
  'Student Coordinator': 1,
});

export const SUPER_ADMIN_ROLES = Object.freeze(['President', 'Technical Secretary']);

export function isSuperAdminRole(role) {
  return SUPER_ADMIN_ROLES.includes(String(role || '').trim());
}

export const VALID_EXEC_ROLES = Object.freeze(Object.keys(ROLE_HIERARCHY));

export function getRoleRank(role) {
  return ROLE_HIERARCHY[String(role || '').trim()] || 0;
}

export function hasMinRole(role, minRole) {
  return getRoleRank(role) >= getRoleRank(minRole);
}

export function validateStartupSecurityConfig() {
  const isProd = process.env.NODE_ENV === 'production';
  const rawSecret = String(process.env.AUTH_SECRET || '').trim();
  const rawInitialExecPw = String(process.env.INITIAL_EXEC_PASSWORD || '').trim();

  if (!rawSecret) {
    if (isProd) {
      throw new Error(
        '[cipher-auth] FATAL: AUTH_SECRET environment variable must be set in production (min 32 characters).'
      );
    }
    console.warn(
      '[cipher-auth] WARNING: AUTH_SECRET is not set; using an ephemeral per-boot secret (tokens reset on restart).'
    );
  } else if (rawSecret.length < 32 || WEAK_SECRET_LITERALS.has(rawSecret.toLowerCase())) {
    if (isProd) {
      throw new Error(
        '[cipher-auth] FATAL: AUTH_SECRET is too short or uses a placeholder value in production (min 32 chars required).'
      );
    }
    console.warn(
      '[cipher-auth] WARNING: AUTH_SECRET is shorter than 32 characters or uses a placeholder value.'
    );
  }

  if (rawInitialExecPw && WEAK_PASSWORDS.has(rawInitialExecPw.toLowerCase())) {
    if (isProd) {
      throw new Error(
        '[cipher-auth] FATAL: INITIAL_EXEC_PASSWORD is set to a known weak/default literal.'
      );
    }
    console.warn(
      '[cipher-auth] WARNING: INITIAL_EXEC_PASSWORD in environment is a known weak literal; seeded accounts use unique random passwords instead.'
    );
  } else if (isProd && !rawInitialExecPw) {
    console.warn(
      '[cipher-auth] SECURITY NOTICE: INITIAL_EXEC_PASSWORD is not set in production; first-time executive seeding generates unique random per-account passwords once to console.'
    );
  }
}

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getTokenSecret() {
  const envSecret = String(process.env.AUTH_SECRET || '').trim();
  return envSecret || EPHEMERAL_FALLBACK_SECRET;
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrLocalHostname(hostname) {
  const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    return true;
  }

  // Reject single-integer or hex/octal obfuscated IPv4 hostnames (e.g. 2130706433, 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return isPrivateIpv4(host);
  }
  if (ipVersion === 6) {
    const norm = host.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('::ffff:')) {
      const mapped = norm.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateIpv4(mapped);
    }
    // fc00::/7 unique local, fe80::/10 link-local
    const firstHextet = parseInt(norm.split(':')[0] || '0', 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
  }

  return false;
}

const MAX_DATA_IMAGE_LENGTH = 3 * 1024 * 1024; // 3MB base64 data URI cap
const MAX_URL_LENGTH = 2048;

export function sanitizeUrl(rawUrl, { allowRelative = true, allowDataImage = false } = {}) {
  if (typeof rawUrl !== 'string' && typeof rawUrl !== 'number') return '';
  let val = String(rawUrl || '').trim();
  if (!val) return '';

  // Reject control characters or embedded whitespace inside URLs
  if (/[\x00-\x1f\x7f]/.test(val)) return '';

  if (allowDataImage && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return val.length <= MAX_DATA_IMAGE_LENGTH ? val : '';
  }

  if (val.length > MAX_URL_LENGTH) return '';

  if (allowRelative && val.startsWith('/')) {
    // Reject protocol-relative //evil.com, backslash /\evil.com, or whitespace
    if (val.startsWith('//') || val.startsWith('/\\') || val.includes('\\') || /\s/.test(val)) {
      return '';
    }
    return val;
  }

  // Do not extract URLs from strings that start with a dangerous scheme like javascript:https://...
  const schemeMatch = val.match(/^([a-zA-Z][a-zA-Z\d+\-.]*):/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return '';
    }
  } else if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?|#)/.test(val)) {
    val = `https://${val}`;
  } else {
    return '';
  }

  if (/\s/.test(val)) return '';

  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    // Reject embedded credentials (e.g. https://trusted.com@evil.com)
    if (parsed.username || parsed.password) {
      return '';
    }
    // Reject localhost, loopback, link-local, metadata, and private network targets
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function validatePasswordStrength(password, { minLength = 10, maxLength = 128 } = {}) {
  if (typeof password !== 'string') {
    return { valid: false, reason: 'Password must be a string.' };
  }
  if (password.length < minLength || password.length > maxLength) {
    return {
      valid: false,
      reason: `Password must be between ${minLength} and ${maxLength} characters.`,
    };
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase())) {
    return {
      valid: false,
      reason: 'This password is too common or matches a retired default. Choose a stronger password.',
    };
  }
  let classes = 0;
  if (/[a-z]/.test(password)) classes += 1;
  if (/[A-Z]/.test(password)) classes += 1;
  if (/\d/.test(password)) classes += 1;
  if (/[^a-zA-Z0-9]/.test(password)) classes += 1;
  if (classes < 3) {
    return {
      valid: false,
      reason:
        'Password must include at least 3 of: uppercase letter, lowercase letter, number, or symbol.',
    };
  }
  return { valid: true };
}

export function timingSafeStringEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a ?? ''), 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(String(b ?? ''), 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || !storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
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
  const sig = crypto.createHmac('sha256', getTokenSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret())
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
