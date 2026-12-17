import mongoose from 'mongoose';

export function badRequest(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

/**
 * Coerces a query or route param to a trimmed primitive string.
 * Prevents NoSQL operator injection when Express parses nested query objects (e.g. ?category[$ne]=x).
 */
export function asPrimitiveString(val, maxLength = 120) {
  if (typeof val === 'string') {
    return val.trim().slice(0, maxLength);
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim().slice(0, maxLength);
  }
  return '';
}

export function asCleanString(
  val,
  { field = 'Field', min = 0, max = 500, required = false, lowercase = false } = {}
) {
  if (val === undefined || val === null) {
    if (required) throw badRequest(`${field} is required.`);
    return '';
  }
  if (typeof val !== 'string' && typeof val !== 'number') {
    throw badRequest(`${field} must be a text value.`);
  }
  let s = String(val).trim();
  if (lowercase) s = s.toLowerCase();
  if (required && !s) {
    throw badRequest(`${field} is required.`);
  }
  if (s && s.length < min) {
    throw badRequest(`${field} must be at least ${min} characters.`);
  }
  if (s.length > max) {
    throw badRequest(`${field} must not exceed ${max} characters.`);
  }
  return s;
}

export function asCleanEmail(val, { field = 'Email', required = true } = {}) {
  const email = asCleanString(val, { field, max: 254, required, lowercase: true });
  if (!email) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw badRequest(`Please enter a valid ${field.toLowerCase()}.`);
  }
  return email;
}

export function asCleanExecUserId(val, { field = 'User ID', required = true } = {}) {
  const id = asCleanString(val, { field, min: 3, max: 64, required, lowercase: true });
  if (!id) return '';
  if (!/^[a-z0-9][a-z0-9._@-]{2,63}$/.test(id)) {
    throw badRequest(
      `${field} must be 3–64 characters and use only lowercase letters, numbers, '.', '_', '-', or '@'.`
    );
  }
  return id;
}

export function asCleanStringArray(
  val,
  { field = 'List', maxItems = 25, maxItemLength = 300 } = {}
) {
  if (!Array.isArray(val)) return [];
  if (val.length > maxItems) {
    throw badRequest(`${field} cannot contain more than ${maxItems} items.`);
  }
  const out = [];
  for (const item of val) {
    if (typeof item !== 'string' && typeof item !== 'number') {
      throw badRequest(`${field} items must be text values.`);
    }
    const clean = String(item).trim();
    if (!clean) continue;
    if (clean.length > maxItemLength) {
      throw badRequest(`Each item in ${field} must not exceed ${maxItemLength} characters.`);
    }
    out.push(clean);
  }
  return out;
}

export function asCleanCustomResponses(obj, { maxKeys = 20, maxValueLength = 500 } = {}) {
  if (obj === undefined || obj === null) return {};
  if (typeof obj !== 'object' || Array.isArray(obj)) {
    throw badRequest('Custom responses must be a key-value object.');
  }
  const entries = Object.entries(obj);
  if (entries.length > maxKeys) {
    throw badRequest(`Too many custom response fields (max ${maxKeys}).`);
  }
  const out = {};
  for (const [rawKey, rawVal] of entries) {
    const key = String(rawKey || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(key)) {
      throw badRequest('Invalid custom response field key.');
    }
    if (rawVal === undefined || rawVal === null) continue;
    if (typeof rawVal === 'object') {
      throw badRequest(`Custom response "${key}" must be a primitive value.`);
    }
    const val = String(rawVal).trim();
    if (val.length > maxValueLength) {
      throw badRequest(`Custom response "${key}" must not exceed ${maxValueLength} characters.`);
    }
    out[key] = val;
  }
  return out;
}

export function isValidDbObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}
