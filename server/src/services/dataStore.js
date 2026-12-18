import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import Event from '../models/Event.js';
import TeamMember from '../models/TeamMember.js';
import Announcement from '../models/Announcement.js';
import Resource from '../models/Resource.js';
import MemberApplication from '../models/MemberApplication.js';
import EventRegistration from '../models/EventRegistration.js';
import ContactMessage from '../models/ContactMessage.js';
import GalleryItem from '../models/GalleryItem.js';
import CtfChallenge from '../models/CtfChallenge.js';
import ExecutiveAccount from '../models/ExecutiveAccount.js';
import BlogPost from '../models/BlogPost.js';
import SiteSettings from '../models/SiteSettings.js';
import AuditLog from '../models/AuditLog.js';
import {
  VALID_EXEC_ROLES,
  getRoleRank,
  hashPassword,
  isSuperAdminRole,
  sanitizeUrl,
  timingSafeStringEqual,
  validatePasswordStrength,
  verifyPassword,
} from '../utils/auth.js';
import {
  asCleanCustomResponses,
  asCleanEmail,
  asCleanExecUserId,
  asCleanString,
  asCleanStringArray,
  asPrimitiveString,
  badRequest,
  isValidDbObjectId,
} from '../utils/validate.js';
import {
  CORE_FORM_FIELDS,
  DEFAULT_COLLECT_FIELDS,
  SEED_ANNOUNCEMENTS,
  SEED_APPLICATIONS,
  SEED_BLOGS,
  SEED_CTF_CHALLENGES,
  SEED_EVENTS,
  SEED_EXECUTIVE_PROFILES,
  SEED_GALLERY,
  SEED_LEADERBOARD,
  SEED_PATRONAGE,
  SEED_RESOURCES,
  SEED_SITE_SETTINGS,
  SEED_TEAM,
} from '../data/seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE_PATH = path.resolve(__dirname, '../data/db.json');

const MAX_LOGIN_FAILURES = 5;
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOCAL_AUDIT_ENTRIES = 500;

const VALID_EVENT_CATEGORIES = [
  'Inauguration',
  'Guest Session',
  'Hackathon',
  'Workshop',
  'College Fest',
  'SOC Simulation',
  'CTF',
  'Project Showcase',
];
const VALID_BLOG_CATEGORIES = ['Event Report', 'Technical Writeup', 'Research'];
const VALID_TEAM_GROUPS = ['faculty', 'executive', 'steering', 'operations', 'tech'];
const VALID_GALLERY_CATEGORIES = ['Events & Talks', 'CTF & Labs', 'College Fest', 'Campus'];
const VALID_CTF_CATEGORIES = ['Web', 'Cryptography', 'Forensics', 'OSINT', 'Reverse', 'Pwn', 'Misc'];
const VALID_CTF_DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const VALID_COLLECT_FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'email',
  'tel',
  'select',
  'radio',
  'checkbox',
  'date',
  'url',
  'image',
];
const CORE_FIELD_KEYS = new Set([
  'fullName',
  'email',
  'rollNumber',
  'collegeName',
  'branch',
  'yearOfStudy',
]);

function buildNonPredictableExecId(name, usedIds) {
  const base = String(name || 'officer')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 14) || 'exec';
  for (let i = 0; i < 10; i += 1) {
    const suffix = crypto.randomBytes(3).toString('hex');
    const candidate = `${base}.${suffix}@ouce`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
  }
  const fallback = `exec.${crypto.randomBytes(5).toString('hex')}@ouce`;
  usedIds.add(fallback);
  return fallback;
}

function buildSeedExecutives() {
  const usedIds = new Set();
  const credentialsForConsole = [];
  const accounts = SEED_EXECUTIVE_PROFILES.map((acc) => {
    const userId = buildNonPredictableExecId(acc.name, usedIds);
    const tempPassword = crypto.randomBytes(12).toString('base64url');
    credentialsForConsole.push({
      userId,
      role: acc.role,
      name: acc.name,
      tempPassword,
    });
    return {
      userId,
      name: acc.name,
      role: acc.role,
      photoUrl: acc.photoUrl || '',
      passwordHash: hashPassword(tempPassword),
      active: true,
      mustChangePassword: true,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      lockUntil: null,
    };
  });

  console.warn('\n================ [CIPHER BOOTSTRAP CREDENTIALS] ================');
  console.warn('Generated unique one-time executive credentials (password change required on first login):');
  for (const cred of credentialsForConsole) {
    console.warn(`  Role: ${cred.role} (${cred.name}) | User ID: ${cred.userId} | Temp Password: ${cred.tempPassword}`);
  }
  console.warn('Save these immediately — they are NOT written to disk in plaintext and will NOT be printed again.');
  console.warn('================================================================\n');

  return accounts;
}

function buildInitialStore({ seedExecutives = true } = {}) {
  return {
    events: structuredClone(SEED_EVENTS),
    team: structuredClone(SEED_TEAM),
    announcements: SEED_ANNOUNCEMENTS.map((a, i) => ({
      _id: `ann-seed-${i + 1}`,
      ...a,
    })),
    resources: structuredClone(SEED_RESOURCES),
    gallery: SEED_GALLERY.map((g, i) => ({
      _id: `gal-seed-${i + 1}`,
      ...g,
      createdAt: new Date().toISOString(),
    })),
    ctfChallenges: structuredClone(SEED_CTF_CHALLENGES),
    blogs: structuredClone(SEED_BLOGS),
    siteSettings: structuredClone(SEED_SITE_SETTINGS),
    executives: seedExecutives ? buildSeedExecutives() : [],
    applications: SEED_APPLICATIONS.map((app, i) => ({
      _id: `app-seed-${i + 1}`,
      ...app,
      createdAt: new Date().toISOString(),
    })),
    registrations: [],
    contacts: [],
    auditLog: [],
  };
}

function loadLocalStore() {
  const allowSeedExecs = !process.env.MONGO_URI;
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE_PATH, 'utf8'));
      const hasExecs = Array.isArray(parsed.executives) && parsed.executives.length > 0;
      const defaults = buildInitialStore({ seedExecutives: allowSeedExecs && !hasExecs });
      return {
        ...defaults,
        ...parsed,
        ctfChallenges: Array.isArray(parsed.ctfChallenges)
          ? parsed.ctfChallenges
          : defaults.ctfChallenges,
        blogs: Array.isArray(parsed.blogs) ? parsed.blogs : defaults.blogs,
        siteSettings:
          parsed.siteSettings && typeof parsed.siteSettings === 'object'
            ? { ...defaults.siteSettings, ...parsed.siteSettings }
            : defaults.siteSettings,
        executives: hasExecs ? parsed.executives : defaults.executives,
        auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      };
    }
  } catch (err) {
    console.warn('[cipher-db] failed to load local store, using seed:', err.message);
  }
  return buildInitialStore({ seedExecutives: allowSeedExecs });
}

const memoryStore = loadLocalStore();

export function ensureLocalFallbackSeeded() {
  if (isDbConnected()) return;
  if (!Array.isArray(memoryStore.executives) || memoryStore.executives.length === 0) {
    memoryStore.executives = buildSeedExecutives();
    saveLocalStore();
  }
}

function saveLocalStore() {
  if (isDbConnected()) return;
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(memoryStore, null, 2), 'utf8');
  } catch (err) {
    console.warn('[cipher-db] failed to persist local store:', err.message);
  }
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export async function ensureSeededIfConnected() {
  if (!isDbConnected()) return;

  const existingSettings = await SiteSettings.findOne({ key: 'main' }).lean();
  if (existingSettings?.seededDefaults) {
    return;
  }

  const [eventCount, teamCount, annCount, resCount, galCount, ctfCount, execCount, blogCount] =
    await Promise.all([
      Event.countDocuments(),
      TeamMember.countDocuments(),
      Announcement.countDocuments(),
      Resource.countDocuments(),
      GalleryItem.countDocuments(),
      CtfChallenge.countDocuments(),
      ExecutiveAccount.countDocuments(),
      BlogPost.countDocuments(),
    ]);

  if (eventCount === 0) await Event.insertMany(SEED_EVENTS);
  if (teamCount === 0) await TeamMember.insertMany(SEED_TEAM);
  if (annCount === 0) await Announcement.insertMany(SEED_ANNOUNCEMENTS);
  if (resCount === 0) await Resource.insertMany(SEED_RESOURCES);
  if (galCount === 0 && SEED_GALLERY.length > 0) await GalleryItem.insertMany(SEED_GALLERY);
  if (ctfCount === 0) await CtfChallenge.insertMany(SEED_CTF_CHALLENGES);
  if (execCount === 0) await ExecutiveAccount.insertMany(buildSeedExecutives());
  if (blogCount === 0 && SEED_BLOGS.length > 0) await BlogPost.insertMany(SEED_BLOGS);

  await SiteSettings.findOneAndUpdate(
    { key: 'main' },
    {
      $setOnInsert: { ...SEED_SITE_SETTINGS },
      $set: { seededDefaults: true },
    },
    { upsert: true }
  );
}

/* ---------------- Persistent Audit Logging ---------------- */

export async function recordAuditEntry(actor, action, target = '', context = {}) {
  const actorLabel = actor?.name
    ? `${actor.name} (${actor.role || 'Officer'})`
    : typeof actor === 'string' && actor
    ? actor
    : 'System';
  const entryDoc = {
    actor: String(actorLabel).slice(0, 160),
    actorId: String(actor?.userId || actor?.email || '').slice(0, 120),
    actorRole: String(actor?.role || '').slice(0, 80),
    action: String(action || '').slice(0, 160),
    target: String(target || '').slice(0, 200),
    outcome: ['success', 'failure', 'blocked'].includes(context.outcome)
      ? context.outcome
      : 'success',
    ip: String(context.ip || 'unknown').slice(0, 64),
    userAgent: String(context.userAgent || '').slice(0, 220),
  };

  if (isDbConnected()) {
    try {
      const created = await AuditLog.create(entryDoc);
      const obj = created.toObject();
      return {
        id: String(obj._id),
        ...entryDoc,
        timestamp: (obj.createdAt || new Date()).toISOString(),
      };
    } catch (err) {
      console.error('[cipher-audit] failed to write audit log to DB:', err.message);
    }
  }

  const localEntry = {
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    ...entryDoc,
    timestamp: new Date().toISOString(),
  };
  memoryStore.auditLog.unshift(localEntry);
  memoryStore.auditLog = memoryStore.auditLog.slice(0, MAX_LOCAL_AUDIT_ENTRIES);
  saveLocalStore();
  return localEntry;
}

export async function getAuditLogs(limit = 100) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  if (isDbConnected()) {
    const rows = await AuditLog.find().sort({ createdAt: -1 }).limit(safeLimit).lean();
    return rows.map((row) => ({
      id: String(row._id),
      actor: row.actor,
      actorId: row.actorId || '',
      actorRole: row.actorRole || '',
      action: row.action,
      target: row.target || '',
      outcome: row.outcome || 'success',
      ip: row.ip || 'unknown',
      userAgent: row.userAgent || '',
      timestamp: (row.createdAt || new Date()).toISOString(),
    }));
  }
  return memoryStore.auditLog.slice(0, safeLimit);
}

/* ---------------- Account Lockout Helpers ---------------- */

function isAccountLocked(account) {
  if (!account?.lockUntil) return false;
  return new Date(account.lockUntil).getTime() > Date.now();
}

async function recordFailedLoginAttempt({
  model,
  query,
  memList,
  memFinder,
  identifier,
  actorLabel,
  context,
}) {
  if (isDbConnected()) {
    const doc = await model.findOne(query).lean();
    if (!doc) {
      await recordAuditEntry(actorLabel, 'Failed login attempt', identifier, {
        ...context,
        outcome: 'failure',
      });
      return { lockedNow: false };
    }
    const nextAttempts = (doc.failedLoginAttempts || 0) + 1;
    if (nextAttempts >= MAX_LOGIN_FAILURES) {
      const lockUntil = new Date(Date.now() + ACCOUNT_LOCKOUT_MS);
      await model.updateOne(
        { _id: doc._id },
        { $set: { failedLoginAttempts: 0, lockUntil } }
      );
      console.warn(
        `[SECURITY ALERT] Account locked for ${identifier} after ${MAX_LOGIN_FAILURES} consecutive failed logins (IP: ${context.ip || 'unknown'}).`
      );
      await recordAuditEntry(actorLabel, 'Account locked after repeated failed logins', identifier, {
        ...context,
        outcome: 'blocked',
      });
      return { lockedNow: true };
    }
    await model.updateOne({ _id: doc._id }, { $set: { failedLoginAttempts: nextAttempts } });
    await recordAuditEntry(actorLabel, 'Failed login attempt', identifier, {
      ...context,
      outcome: 'failure',
    });
    return { lockedNow: false };
  }

  const idx = memList.findIndex(memFinder);
  if (idx === -1) {
    await recordAuditEntry(actorLabel, 'Failed login attempt', identifier, {
      ...context,
      outcome: 'failure',
    });
    return { lockedNow: false };
  }
  const nextAttempts = (memList[idx].failedLoginAttempts || 0) + 1;
  if (nextAttempts >= MAX_LOGIN_FAILURES) {
    memList[idx].failedLoginAttempts = 0;
    memList[idx].lockUntil = new Date(Date.now() + ACCOUNT_LOCKOUT_MS).toISOString();
    saveLocalStore();
    console.warn(
      `[SECURITY ALERT] Account locked for ${identifier} after ${MAX_LOGIN_FAILURES} consecutive failed logins (IP: ${context.ip || 'unknown'}).`
    );
    await recordAuditEntry(actorLabel, 'Account locked after repeated failed logins', identifier, {
      ...context,
      outcome: 'blocked',
    });
    return { lockedNow: true };
  }
  memList[idx].failedLoginAttempts = nextAttempts;
  saveLocalStore();
  await recordAuditEntry(actorLabel, 'Failed login attempt', identifier, {
    ...context,
    outcome: 'failure',
  });
  return { lockedNow: false };
}

async function clearFailedLoginAttempts({ model, query, memList, memFinder }) {
  if (isDbConnected()) {
    await model.updateOne(query, { $set: { failedLoginAttempts: 0, lockUntil: null } });
    return;
  }
  const idx = memList.findIndex(memFinder);
  if (idx !== -1) {
    memList[idx].failedLoginAttempts = 0;
    memList[idx].lockUntil = null;
    saveLocalStore();
  }
}

/* ---------------- Executive Accounts (ID, Password, RBAC) ---------------- */

export async function authenticateExecutive(userId, password, context = {}) {
  const normId = asPrimitiveString(userId, 64).toLowerCase();
  if (!normId || typeof password !== 'string' || !password) {
    throw badRequest('Executive User ID and Password are required.');
  }

  let account = null;
  if (isDbConnected()) {
    account = await ExecutiveAccount.findOne({ userId: normId }).lean();
  } else {
    account = memoryStore.executives.find((e) => e.userId.toLowerCase() === normId) || null;
  }

  if (account && isAccountLocked(account)) {
    console.warn(
      `[SECURITY ALERT] Login attempted on locked executive account ${normId} (IP: ${context.ip || 'unknown'}).`
    );
    await recordAuditEntry('Executive Auth', 'Executive login blocked (account locked)', normId, {
      ...context,
      outcome: 'blocked',
    });
    throw Object.assign(
      new Error('Account temporarily locked due to repeated failed sign-in attempts. Please try again later.'),
      { statusCode: 429 }
    );
  }

  if (!account || !account.active || !verifyPassword(password, account.passwordHash)) {
    const { lockedNow } = await recordFailedLoginAttempt({
      model: ExecutiveAccount,
      query: { userId: normId },
      memList: memoryStore.executives,
      memFinder: (e) => e.userId.toLowerCase() === normId,
      identifier: normId,
      actorLabel: 'Executive Auth',
      context,
    });
    if (lockedNow) {
      throw Object.assign(
        new Error('Account temporarily locked due to repeated failed sign-in attempts. Please try again later.'),
        { statusCode: 429 }
      );
    }
    throw Object.assign(new Error('Invalid Executive ID or password.'), { statusCode: 401 });
  }

  if (account.failedLoginAttempts > 0 || account.lockUntil) {
    await clearFailedLoginAttempts({
      model: ExecutiveAccount,
      query: { userId: normId },
      memList: memoryStore.executives,
      memFinder: (e) => e.userId.toLowerCase() === normId,
    });
  }

  const officer = {
    userId: account.userId,
    name: account.name,
    role: account.role,
    photoUrl: account.photoUrl || '',
    mustChangePassword: Boolean(account.mustChangePassword),
    tokenVersion: account.tokenVersion || 0,
  };

  await recordAuditEntry(officer, 'Executive signed in', officer.userId, {
    ...context,
    outcome: 'success',
  });

  return officer;
}

export async function getActiveExecutive(userId, expectedTokenVersion = null) {
  const normId = asPrimitiveString(userId, 64).toLowerCase();
  if (!normId) return null;
  let account = null;
  if (isDbConnected()) {
    account = await ExecutiveAccount.findOne({ userId: normId, active: true })
      .select('-passwordHash')
      .lean();
  } else {
    account =
      memoryStore.executives.find((e) => e.userId.toLowerCase() === normId && e.active) || null;
  }
  if (!account) return null;
  const currentVersion = account.tokenVersion || 0;
  if (expectedTokenVersion !== null && expectedTokenVersion !== currentVersion) {
    return null;
  }
  return {
    userId: account.userId,
    name: account.name,
    role: account.role,
    photoUrl: account.photoUrl || '',
    mustChangePassword: Boolean(account.mustChangePassword),
    tokenVersion: currentVersion,
  };
}

export async function listExecutiveAccounts() {
  if (isDbConnected()) {
    return ExecutiveAccount.find()
      .select('-passwordHash')
      .sort({ createdAt: 1 })
      .lean();
  }
  return memoryStore.executives.map(({ passwordHash: _h, ...rest }) => rest);
}

export async function createExecutiveAccount(payload, actorOfficer = null) {
  if (actorOfficer && !isSuperAdminRole(actorOfficer.role)) {
    throw Object.assign(
      new Error('Only the President or Technical Secretary can create executive accounts.'),
      { statusCode: 403 }
    );
  }

  const userId = asCleanExecUserId(payload.userId, { field: 'User ID' });
  const name = asCleanString(payload.name, { field: 'Full Name', min: 2, max: 100, required: true });
  const role = asCleanString(payload.role, { field: 'Role', min: 2, max: 60, required: true });

  if (!VALID_EXEC_ROLES.includes(role)) {
    throw badRequest(`Invalid executive role. Allowed roles: ${VALID_EXEC_ROLES.join(', ')}.`);
  }
  if (
    actorOfficer &&
    getRoleRank(role) >= getRoleRank(actorOfficer.role) &&
    !isSuperAdminRole(actorOfficer.role)
  ) {
    throw Object.assign(new Error('Cannot assign a role equal to or higher than your own.'), {
      statusCode: 403,
    });
  }

  const password = typeof payload.password === 'string' ? payload.password : '';
  const pwCheck = validatePasswordStrength(password, { minLength: 10, maxLength: 128 });
  if (!pwCheck.valid) {
    throw badRequest(pwCheck.reason);
  }

  const doc = {
    userId,
    name,
    role,
    photoUrl: sanitizeUrl(payload.photoUrl, { allowRelative: true, allowDataImage: true }),
    passwordHash: hashPassword(password),
    active: true,
    mustChangePassword: payload.mustChangePassword !== false,
    tokenVersion: 0,
    failedLoginAttempts: 0,
    lockUntil: null,
  };

  if (isDbConnected()) {
    const exists = await ExecutiveAccount.findOne({ userId }).lean();
    if (exists) {
      throw Object.assign(new Error('An executive account with this User ID already exists.'), {
        statusCode: 409,
      });
    }
    const created = await ExecutiveAccount.create(doc);
    const { passwordHash: _h, ...safe } = created.toObject();
    return safe;
  }

  if (memoryStore.executives.some((e) => e.userId.toLowerCase() === userId)) {
    throw Object.assign(new Error('An executive account with this User ID already exists.'), {
      statusCode: 409,
    });
  }
  memoryStore.executives.push(doc);
  saveLocalStore();
  const { passwordHash: _h, ...safe } = doc;
  return safe;
}

export async function updateExecutiveAccount(userId, updates, actorOfficer = null) {
  if (actorOfficer && !isSuperAdminRole(actorOfficer.role)) {
    throw Object.assign(
      new Error('Only the President or Technical Secretary can modify executive accounts.'),
      { statusCode: 403 }
    );
  }

  const normId = asPrimitiveString(userId, 64).toLowerCase();
  if (!normId) throw badRequest('Valid target User ID is required.');

  let target = null;
  if (isDbConnected()) {
    target = await ExecutiveAccount.findOne({ userId: normId }).lean();
  } else {
    target = memoryStore.executives.find((e) => e.userId.toLowerCase() === normId) || null;
  }
  if (!target) throw Object.assign(new Error('Executive account not found'), { statusCode: 404 });

  const patch = {};
  let bumpTokenVersion = false;

  if (updates.name !== undefined) {
    patch.name = asCleanString(updates.name, { field: 'Name', min: 2, max: 100, required: true });
  }
  if (updates.userId !== undefined) {
    const nextId = asCleanExecUserId(updates.userId, { field: 'User ID' });
    if (nextId !== normId) {
      if (isDbConnected()) {
        const collision = await ExecutiveAccount.findOne({ userId: nextId }).lean();
        if (collision) {
          throw Object.assign(new Error('An executive account with this User ID already exists.'), {
            statusCode: 409,
          });
        }
      } else if (memoryStore.executives.some((e) => e.userId.toLowerCase() === nextId)) {
        throw Object.assign(new Error('An executive account with this User ID already exists.'), {
          statusCode: 409,
        });
      }
      patch.userId = nextId;
      bumpTokenVersion = true;
    }
  }
  if (updates.role !== undefined) {
    const nextRole = asCleanString(updates.role, { field: 'Role', min: 2, max: 60, required: true });
    if (!VALID_EXEC_ROLES.includes(nextRole)) {
      throw badRequest(`Invalid executive role. Allowed roles: ${VALID_EXEC_ROLES.join(', ')}.`);
    }
    if (isSuperAdminRole(target.role) && !isSuperAdminRole(nextRole)) {
      const allAccounts = await listExecutiveAccounts();
      const otherActiveAdmins = allAccounts.filter(
        (a) => a.active && isSuperAdminRole(a.role) && a.userId.toLowerCase() !== normId
      );
      if (otherActiveAdmins.length === 0) {
        throw badRequest('Cannot demote the only active Admin (President / Technical Secretary) account.');
      }
    }
    if (nextRole !== target.role) bumpTokenVersion = true;
    patch.role = nextRole;
  }
  if (updates.active !== undefined) {
    const nextActive = Boolean(updates.active);
    if (!nextActive && actorOfficer && target.userId.toLowerCase() === actorOfficer.userId.toLowerCase()) {
      throw badRequest('You cannot deactivate your own executive account.');
    }
    if (!nextActive && isSuperAdminRole(target.role)) {
      const allAccounts = await listExecutiveAccounts();
      const otherActiveAdmins = allAccounts.filter(
        (a) => a.active && isSuperAdminRole(a.role) && a.userId.toLowerCase() !== normId
      );
      if (otherActiveAdmins.length === 0) {
        throw badRequest('Cannot deactivate the only active Admin (President / Technical Secretary) account.');
      }
    }
    if (nextActive !== target.active) bumpTokenVersion = true;
    patch.active = nextActive;
  }
  if (updates.newPassword !== undefined && updates.newPassword !== '') {
    const pwCheck = validatePasswordStrength(updates.newPassword, { minLength: 10, maxLength: 128 });
    if (!pwCheck.valid) {
      throw badRequest(pwCheck.reason);
    }
    patch.passwordHash = hashPassword(updates.newPassword);
    patch.mustChangePassword = true;
    patch.failedLoginAttempts = 0;
    patch.lockUntil = null;
    bumpTokenVersion = true;
  }

  if (Object.keys(patch).length === 0) {
    throw badRequest('No valid executive account update fields were provided.');
  }

  if (isDbConnected()) {
    const updateOp = { $set: patch };
    if (bumpTokenVersion) updateOp.$inc = { tokenVersion: 1 };
    const updated = await ExecutiveAccount.findOneAndUpdate({ userId: normId }, updateOp, {
      new: true,
    })
      .select('-passwordHash')
      .lean();
    if (!updated) throw Object.assign(new Error('Executive account not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.executives.findIndex((e) => e.userId.toLowerCase() === normId);
  if (idx === -1) throw Object.assign(new Error('Executive account not found'), { statusCode: 404 });
  memoryStore.executives[idx] = {
    ...memoryStore.executives[idx],
    ...patch,
    tokenVersion: (memoryStore.executives[idx].tokenVersion || 0) + (bumpTokenVersion ? 1 : 0),
  };
  saveLocalStore();
  const { passwordHash: _h, ...safe } = memoryStore.executives[idx];
  return safe;
}

export async function changeExecutivePassword(userId, currentPassword, newPassword) {
  const normId = asPrimitiveString(userId, 64).toLowerCase();
  if (!normId || typeof currentPassword !== 'string' || !currentPassword) {
    throw badRequest('Current password and new password are required.');
  }
  const pwCheck = validatePasswordStrength(newPassword, { minLength: 10, maxLength: 128 });
  if (!pwCheck.valid) {
    throw badRequest(pwCheck.reason);
  }
  if (currentPassword === newPassword) {
    throw badRequest('New password must be different from your current password.');
  }

  let account = null;
  if (isDbConnected()) {
    account = await ExecutiveAccount.findOne({ userId: normId, active: true }).lean();
  } else {
    account =
      memoryStore.executives.find((e) => e.userId.toLowerCase() === normId && e.active) || null;
  }
  if (!account || !verifyPassword(currentPassword, account.passwordHash)) {
    throw Object.assign(new Error('Current password is incorrect.'), { statusCode: 401 });
  }

  const passwordHash = hashPassword(newPassword);
  if (isDbConnected()) {
    const updated = await ExecutiveAccount.findOneAndUpdate(
      { userId: normId },
      {
        $set: {
          passwordHash,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockUntil: null,
        },
        $inc: { tokenVersion: 1 },
      },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    return {
      userId: updated.userId,
      name: updated.name,
      role: updated.role,
      photoUrl: updated.photoUrl || '',
      mustChangePassword: false,
      tokenVersion: updated.tokenVersion || 0,
    };
  }

  const idx = memoryStore.executives.findIndex((e) => e.userId.toLowerCase() === normId);
  memoryStore.executives[idx] = {
    ...memoryStore.executives[idx],
    passwordHash,
    mustChangePassword: false,
    failedLoginAttempts: 0,
    lockUntil: null,
    tokenVersion: (memoryStore.executives[idx].tokenVersion || 0) + 1,
  };
  saveLocalStore();
  const updated = memoryStore.executives[idx];
  return {
    userId: updated.userId,
    name: updated.name,
    role: updated.role,
    photoUrl: updated.photoUrl || '',
    mustChangePassword: false,
    tokenVersion: updated.tokenVersion,
  };
}

export async function changeExecutiveUserId(currentUserId, newUserId, currentPassword) {
  const normCurrent = asPrimitiveString(currentUserId, 64).toLowerCase();
  const cleanNext = asCleanExecUserId(newUserId, { field: 'New User ID' });
  if (!normCurrent || typeof currentPassword !== 'string' || !currentPassword) {
    throw badRequest('Current password and new User ID are required.');
  }

  let account = null;
  if (isDbConnected()) {
    account = await ExecutiveAccount.findOne({ userId: normCurrent, active: true }).lean();
  } else {
    account =
      memoryStore.executives.find((e) => e.userId.toLowerCase() === normCurrent && e.active) || null;
  }
  if (!account || !verifyPassword(currentPassword, account.passwordHash)) {
    throw Object.assign(new Error('Current password is incorrect.'), { statusCode: 401 });
  }
  if (cleanNext === normCurrent) {
    throw badRequest('New User ID must be different from your current User ID.');
  }

  if (isDbConnected()) {
    const exists = await ExecutiveAccount.findOne({ userId: cleanNext }).lean();
    if (exists) {
      throw Object.assign(new Error('That User ID is already in use.'), { statusCode: 409 });
    }
    const updated = await ExecutiveAccount.findOneAndUpdate(
      { userId: normCurrent },
      { $set: { userId: cleanNext }, $inc: { tokenVersion: 1 } },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    return {
      userId: updated.userId,
      name: updated.name,
      role: updated.role,
      photoUrl: updated.photoUrl || '',
      mustChangePassword: Boolean(updated.mustChangePassword),
      tokenVersion: updated.tokenVersion || 0,
    };
  }

  if (memoryStore.executives.some((e) => e.userId.toLowerCase() === cleanNext)) {
    throw Object.assign(new Error('That User ID is already in use.'), { statusCode: 409 });
  }
  const idx = memoryStore.executives.findIndex((e) => e.userId.toLowerCase() === normCurrent);
  memoryStore.executives[idx] = {
    ...memoryStore.executives[idx],
    userId: cleanNext,
    tokenVersion: (memoryStore.executives[idx].tokenVersion || 0) + 1,
  };
  saveLocalStore();
  const updated = memoryStore.executives[idx];
  return {
    userId: updated.userId,
    name: updated.name,
    role: updated.role,
    photoUrl: updated.photoUrl || '',
    mustChangePassword: Boolean(updated.mustChangePassword),
    tokenVersion: updated.tokenVersion,
  };
}

/* ---------------- Events ---------------- */

function normalizeEventRecord(ev) {
  return {
    ...ev,
    registrationMode: ev.registrationMode === 'website_form' ? 'website_form' : 'google_form',
    registrationOpen: Boolean(ev.registrationOpen),
    formTitle: ev.formTitle || '',
    formDescription: ev.formDescription || '',
    paymentEnabled: Boolean(ev.paymentEnabled),
    paymentAmount: ev.paymentAmount || '',
    paymentInstructions: ev.paymentInstructions || '',
    paymentQrUrl: ev.paymentQrUrl || '',
    collectFields: getEffectiveEventFields(ev),
  };
}

export async function getEvents({ category, status } = {}) {
  const cleanCategory = asPrimitiveString(category, 60);
  const cleanStatus = asPrimitiveString(status, 20);
  const filter = {};
  if (cleanCategory && cleanCategory !== 'All') filter.category = cleanCategory;
  if (cleanStatus && cleanStatus !== 'all') filter.status = cleanStatus;

  if (isDbConnected()) {
    const docs = await Event.find(filter).sort({ monthKey: 1, scheduledDate: 1, createdAt: 1 }).lean();
    return docs.map(normalizeEventRecord);
  }

  return memoryStore.events
    .filter((item) => {
      if (filter.category && item.category !== filter.category) return false;
      if (filter.status && item.status !== filter.status) return false;
      return true;
    })
    .sort((a, b) => {
      const m = (a.monthKey || '').localeCompare(b.monthKey || '');
      if (m !== 0) return m;
      return (a.scheduledDate || '').localeCompare(b.scheduledDate || '');
    })
    .map(normalizeEventRecord);
}

export function getPatronage() {
  return SEED_PATRONAGE;
}

/* ---------------- Team ---------------- */

export async function getTeamMembers() {
  if (isDbConnected()) {
    return TeamMember.find().sort({ order: 1, createdAt: 1 }).lean();
  }
  return [...memoryStore.team].sort((a, b) => a.order - b.order);
}

export async function createTeamMember(payload) {
  const group = VALID_TEAM_GROUPS.includes(payload.group) ? payload.group : 'tech';
  const name = asCleanString(payload.name, { field: 'Member name', min: 2, max: 100, required: true });
  const role = asCleanString(payload.role, { field: 'Role', min: 2, max: 100, required: true });

  const existing = await getTeamMembers();
  const nextOrder = existing.reduce((max, m) => Math.max(max, m.order || 0), 0) + 1;

  const doc = {
    name,
    role,
    group,
    track: asCleanString(payload.track, { field: 'Track', max: 120 }),
    department: asCleanString(payload.department ?? 'OUCE', { field: 'Department', max: 80 }) || 'OUCE',
    bio: asCleanString(payload.bio, { field: 'Bio', max: 600 }),
    photoUrl: sanitizeUrl(payload.photoUrl, { allowRelative: true, allowDataImage: true }),
    github: sanitizeUrl(payload.github, { allowRelative: false }),
    linkedin: sanitizeUrl(payload.linkedin, { allowRelative: false }),
    order: Number.isFinite(Number(payload.order)) ? Math.max(0, Math.round(Number(payload.order))) : nextOrder,
  };

  if (isDbConnected()) {
    const created = await TeamMember.create(doc);
    return created.toObject();
  }
  const entry = { _id: `team-${Date.now()}`, ...doc };
  memoryStore.team.push(entry);
  saveLocalStore();
  return entry;
}

export async function updateTeamMember(orderOrName, updates) {
  const cleanKey = asPrimitiveString(orderOrName, 120);
  if (!cleanKey) throw badRequest('Valid team member identifier is required.');

  const allowed = {};
  if (updates.name !== undefined) {
    allowed.name = asCleanString(updates.name, { field: 'Name', min: 2, max: 100, required: true });
  }
  if (updates.role !== undefined) {
    allowed.role = asCleanString(updates.role, { field: 'Role', min: 2, max: 100, required: true });
  }
  if (updates.group !== undefined) {
    if (!VALID_TEAM_GROUPS.includes(updates.group)) {
      throw badRequest('Invalid team group.');
    }
    allowed.group = updates.group;
  }
  if (updates.track !== undefined) {
    allowed.track = asCleanString(updates.track, { field: 'Track', max: 120 });
  }
  if (updates.department !== undefined) {
    allowed.department = asCleanString(updates.department, { field: 'Department', max: 80 });
  }
  if (updates.bio !== undefined) {
    allowed.bio = asCleanString(updates.bio, { field: 'Bio', max: 600 });
  }
  if (updates.photoUrl !== undefined) {
    allowed.photoUrl = sanitizeUrl(updates.photoUrl, { allowRelative: true, allowDataImage: true });
  }
  if (updates.github !== undefined) {
    const raw = asCleanString(updates.github, { field: 'GitHub URL', max: 500 });
    if (raw && !sanitizeUrl(raw, { allowRelative: false })) {
      throw badRequest('Invalid GitHub URL.');
    }
    allowed.github = raw ? sanitizeUrl(raw, { allowRelative: false }) : '';
  }
  if (updates.linkedin !== undefined) {
    const raw = asCleanString(updates.linkedin, { field: 'LinkedIn URL', max: 500 });
    if (raw && !sanitizeUrl(raw, { allowRelative: false })) {
      throw badRequest('Invalid LinkedIn URL.');
    }
    allowed.linkedin = raw ? sanitizeUrl(raw, { allowRelative: false }) : '';
  }

  if (Object.keys(allowed).length === 0) {
    throw badRequest('No valid team member fields provided.');
  }

  const numericOrder = Number(cleanKey);
  if (isDbConnected()) {
    const query = Number.isFinite(numericOrder) ? { order: numericOrder } : { name: cleanKey };
    const updated = await TeamMember.findOneAndUpdate(query, { $set: allowed }, { new: true }).lean();
    if (!updated) throw Object.assign(new Error('Team member not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.team.findIndex((m) =>
    Number.isFinite(numericOrder) ? m.order === numericOrder : m.name === cleanKey
  );
  if (idx === -1) throw Object.assign(new Error('Team member not found'), { statusCode: 404 });
  memoryStore.team[idx] = { ...memoryStore.team[idx], ...allowed };
  saveLocalStore();
  return memoryStore.team[idx];
}

export async function deleteTeamMember(orderNum) {
  const order = Number(asPrimitiveString(orderNum, 20));
  if (!Number.isFinite(order)) {
    throw badRequest('Valid member order is required.');
  }
  if (isDbConnected()) {
    const deleted = await TeamMember.findOneAndDelete({ order }).lean();
    if (!deleted) throw Object.assign(new Error('Team member not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.team.findIndex((m) => m.order === order);
  if (idx === -1) throw Object.assign(new Error('Team member not found'), { statusCode: 404 });
  const [removed] = memoryStore.team.splice(idx, 1);
  saveLocalStore();
  return removed;
}

/* ---------------- Announcements & Gallery & Resources ---------------- */

export async function getAnnouncements() {
  if (isDbConnected()) {
    return Announcement.find().sort({ pinned: -1, createdAt: -1 }).lean();
  }
  return memoryStore.announcements;
}

export async function createAnnouncement(payload) {
  const doc = {
    title: asCleanString(payload.title, { field: 'Title', min: 2, max: 200, required: true }),
    badge: (asCleanString(payload.badge ?? 'NOTICE', { field: 'Badge', max: 30 }) || 'NOTICE').toUpperCase(),
    summary: asCleanString(payload.summary, { field: 'Summary', min: 2, max: 1000, required: true }),
    dateLabel: asCleanString(payload.dateLabel ?? 'Active Notice', { field: 'Date label', max: 60 }) || 'Active Notice',
    pinned: Boolean(payload.pinned),
  };

  if (isDbConnected()) {
    const created = await Announcement.create(doc);
    return created.toObject();
  }

  const entry = { _id: `ann-${Date.now()}`, ...doc };
  memoryStore.announcements.unshift(entry);
  saveLocalStore();
  return entry;
}

export async function deleteAnnouncement(id) {
  const cleanId = asPrimitiveString(id, 64);
  if (isDbConnected()) {
    if (!isValidDbObjectId(cleanId)) {
      throw badRequest('Invalid announcement ID.');
    }
    const deleted = await Announcement.findByIdAndDelete(cleanId).lean();
    if (!deleted) throw Object.assign(new Error('Announcement not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.announcements.findIndex((a) => a._id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Announcement not found'), { statusCode: 404 });
  const [removed] = memoryStore.announcements.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function getGalleryItems({ category } = {}) {
  const cleanCategory = asPrimitiveString(category, 60);
  const filter = {};
  if (cleanCategory && cleanCategory !== 'All') filter.category = cleanCategory;

  if (isDbConnected()) {
    return GalleryItem.find(filter).sort({ createdAt: -1 }).lean();
  }
  return memoryStore.gallery
    .filter((item) => (!filter.category ? true : item.category === filter.category))
    .slice()
    .reverse();
}

export async function createGalleryItem(payload) {
  const title = asCleanString(payload.title, { field: 'Photo title', min: 2, max: 150, required: true });
  const category = VALID_GALLERY_CATEGORIES.includes(payload.category) ? payload.category : 'Campus';
  const imageUrl = sanitizeUrl(payload.imageUrl, { allowRelative: true, allowDataImage: true });
  if (!imageUrl) {
    throw badRequest('A valid image URL (https://, /media/..., or base64 image under 2MB) is required.');
  }
  const doc = {
    title,
    category,
    dateLabel: asCleanString(payload.dateLabel, { field: 'Date label', max: 60 }),
    caption: asCleanString(payload.caption, { field: 'Caption', max: 600 }),
    imageUrl,
  };

  if (isDbConnected()) {
    const created = await GalleryItem.create(doc);
    return created.toObject();
  }

  const entry = {
    _id: `gal-${Date.now()}`,
    ...doc,
    createdAt: new Date().toISOString(),
  };
  memoryStore.gallery.push(entry);
  saveLocalStore();
  return entry;
}

export async function deleteGalleryItem(id) {
  const cleanId = asPrimitiveString(id, 64);
  if (isDbConnected()) {
    if (!isValidDbObjectId(cleanId)) {
      throw badRequest('Invalid gallery item ID.');
    }
    const deleted = await GalleryItem.findByIdAndDelete(cleanId).lean();
    if (!deleted) throw Object.assign(new Error('Gallery item not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.gallery.findIndex((g) => g._id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Gallery item not found'), { statusCode: 404 });
  const [removed] = memoryStore.gallery.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function getResources({ track, level } = {}) {
  const cleanTrack = asPrimitiveString(track, 60);
  const cleanLevel = asPrimitiveString(level, 40);
  const filter = {};
  if (cleanTrack && cleanTrack !== 'All') filter.track = cleanTrack;
  if (cleanLevel && cleanLevel !== 'All') filter.level = cleanLevel;

  if (isDbConnected()) {
    return Resource.find(filter).sort({ createdAt: 1 }).lean();
  }

  return memoryStore.resources.filter((item) => {
    if (filter.track && item.track !== filter.track) return false;
    if (filter.level && item.level !== filter.level) return false;
    return true;
  });
}

/* ---------------- CTF & Per-Challenge Attempt Limiter ---------------- */

const ctfIdentityAttempts = new Map();
const ctfGlobalBurstAttempts = new Map();
const CTF_COOLDOWN_STEPS_SEC = [30, 60, 120, 300, 900];
const CTF_FREE_ATTEMPTS = 5;
const CTF_GLOBAL_BURST_WINDOW_MS = 5 * 60 * 1000;
const CTF_GLOBAL_BURST_MAX = 60;

function checkCtfThrottle(challengeId, identity) {
  const now = Date.now();
  const idKey = `${challengeId}::${identity}`;
  const idRec = ctfIdentityAttempts.get(idKey);
  if (idRec && idRec.cooldownUntil > now) {
    return Math.ceil((idRec.cooldownUntil - now) / 1000);
  }
  const globalRec = ctfGlobalBurstAttempts.get(challengeId);
  if (globalRec && globalRec.cooldownUntil > now) {
    return Math.ceil((globalRec.cooldownUntil - now) / 1000);
  }
  return 0;
}

function recordCtfWrongAttempt(challengeId, identity) {
  const now = Date.now();
  const idKey = `${challengeId}::${identity}`;
  const prev = ctfIdentityAttempts.get(idKey) || { failures: 0, cooldownUntil: 0, lastAt: 0 };
  // Reset streak if older than 1 hour
  const failures = now - prev.lastAt > 60 * 60 * 1000 ? 1 : prev.failures + 1;
  let cooldownUntil = 0;
  if (failures >= CTF_FREE_ATTEMPTS) {
    const stepIdx = Math.min(failures - CTF_FREE_ATTEMPTS, CTF_COOLDOWN_STEPS_SEC.length - 1);
    cooldownUntil = now + CTF_COOLDOWN_STEPS_SEC[stepIdx] * 1000;
  }
  ctfIdentityAttempts.set(idKey, { failures, cooldownUntil, lastAt: now });

  // Distributed multi-IP burst protection per challenge
  const gPrev = ctfGlobalBurstAttempts.get(challengeId) || { timestamps: [], cooldownUntil: 0 };
  const recent = gPrev.timestamps.filter((t) => now - t < CTF_GLOBAL_BURST_WINDOW_MS);
  recent.push(now);
  const gCooldownUntil = recent.length >= CTF_GLOBAL_BURST_MAX ? now + 60 * 1000 : 0;
  ctfGlobalBurstAttempts.set(challengeId, { timestamps: recent, cooldownUntil: gCooldownUntil });

  if (ctfIdentityAttempts.size > 10000) {
    for (const [k, v] of ctfIdentityAttempts.entries()) {
      if (now - v.lastAt > 60 * 60 * 1000) ctfIdentityAttempts.delete(k);
    }
  }
}

function clearCtfAttempts(challengeId, identity) {
  ctfIdentityAttempts.delete(`${challengeId}::${identity}`);
}

export async function getPublicCtfChallenges() {
  if (isDbConnected()) {
    return CtfChallenge.find().select('-flag').sort({ createdAt: 1 }).lean();
  }
  return memoryStore.ctfChallenges.map(({ flag: _hiddenFlag, ...rest }) => rest);
}

export async function getAllCtfChallenges() {
  if (isDbConnected()) {
    return CtfChallenge.find().sort({ createdAt: 1 }).lean();
  }
  return memoryStore.ctfChallenges;
}

export async function createCtfChallenge(payload) {
  const title = asCleanString(payload.title, { field: 'Title', min: 2, max: 150, required: true });
  const prompt = asCleanString(payload.prompt, { field: 'Prompt', min: 2, max: 4000, required: true });
  const flag = asCleanString(payload.flag, { field: 'Flag', min: 2, max: 200, required: true });
  const category = VALID_CTF_CATEGORIES.includes(payload.category) ? payload.category : 'Cryptography';
  const difficulty = VALID_CTF_DIFFICULTIES.includes(payload.difficulty) ? payload.difficulty : 'Easy';
  const pointsNum = Number(payload.points);
  const points = Number.isFinite(pointsNum) ? Math.min(Math.max(Math.round(pointsNum), 10), 5000) : 100;

  const idBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  const doc = {
    id: `${idBase || 'chal'}-${Date.now().toString().slice(-4)}`,
    title,
    category,
    difficulty,
    points,
    prompt,
    hint: asCleanString(payload.hint, { field: 'Hint', max: 500 }),
    flag,
  };

  if (isDbConnected()) {
    const created = await CtfChallenge.create(doc);
    return created.toObject();
  }
  memoryStore.ctfChallenges.push(doc);
  saveLocalStore();
  return doc;
}

export async function updateCtfChallenge(id, payload) {
  const cleanId = asPrimitiveString(id, 80);
  if (!cleanId) throw badRequest('Valid challenge ID is required.');

  const updates = {};
  if (payload.title !== undefined) {
    updates.title = asCleanString(payload.title, { field: 'Title', min: 2, max: 150, required: true });
  }
  if (payload.category !== undefined) {
    if (!VALID_CTF_CATEGORIES.includes(payload.category)) throw badRequest('Invalid CTF category.');
    updates.category = payload.category;
  }
  if (payload.difficulty !== undefined) {
    if (!VALID_CTF_DIFFICULTIES.includes(payload.difficulty)) throw badRequest('Invalid CTF difficulty.');
    updates.difficulty = payload.difficulty;
  }
  if (payload.points !== undefined) {
    const p = Number(payload.points);
    if (!Number.isFinite(p)) throw badRequest('Points must be a number.');
    updates.points = Math.min(Math.max(Math.round(p), 10), 5000);
  }
  if (payload.prompt !== undefined) {
    updates.prompt = asCleanString(payload.prompt, { field: 'Prompt', min: 2, max: 4000, required: true });
  }
  if (payload.hint !== undefined) {
    updates.hint = asCleanString(payload.hint, { field: 'Hint', max: 500 });
  }
  if (payload.flag !== undefined) {
    updates.flag = asCleanString(payload.flag, { field: 'Flag', min: 2, max: 200, required: true });
  }

  if (isDbConnected()) {
    const updated = await CtfChallenge.findOneAndUpdate(
      { id: cleanId },
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.ctfChallenges.findIndex((c) => c.id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
  memoryStore.ctfChallenges[idx] = { ...memoryStore.ctfChallenges[idx], ...updates };
  saveLocalStore();
  return memoryStore.ctfChallenges[idx];
}

export async function deleteCtfChallenge(id) {
  const cleanId = asPrimitiveString(id, 80);
  if (!cleanId) throw badRequest('Valid challenge ID is required.');
  if (isDbConnected()) {
    const deleted = await CtfChallenge.findOneAndDelete({ id: cleanId }).lean();
    if (!deleted) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.ctfChallenges.findIndex((c) => c.id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
  const [removed] = memoryStore.ctfChallenges.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function verifyCtfFlag(challengeId, submittedFlag, identity = 'anonymous') {
  const cleanId = asCleanString(challengeId, { field: 'Challenge ID', min: 1, max: 100, required: true });
  const normalized = asCleanString(submittedFlag, { field: 'Flag', min: 1, max: 200, required: true });
  const cleanIdentity = asPrimitiveString(identity, 160) || 'anonymous';

  const waitSec = checkCtfThrottle(cleanId, cleanIdentity);
  if (waitSec > 0) {
    return {
      found: true,
      throttled: true,
      retryAfterSeconds: waitSec,
      correct: false,
      points: 0,
    };
  }

  let challenge = null;
  if (isDbConnected()) {
    challenge = await CtfChallenge.findOne({ id: cleanId }).lean();
  } else {
    challenge = memoryStore.ctfChallenges.find((c) => c.id === cleanId);
  }
  if (!challenge) {
    return { found: false, correct: false, points: 0 };
  }

  const correct = timingSafeStringEqual(normalized, challenge.flag);
  if (correct) {
    clearCtfAttempts(cleanId, cleanIdentity);
  } else {
    recordCtfWrongAttempt(cleanId, cleanIdentity);
  }

  return {
    found: true,
    throttled: false,
    correct,
    points: correct ? challenge.points : 0,
    title: challenge.title,
  };
}

export function getLeaderboard() {
  return SEED_LEADERBOARD;
}

/* ---------------- Member Applications & Member Auth ---------------- */

export async function createMemberApplication(payload) {
  const fullName = asCleanString(payload.fullName, { field: 'Full Name', min: 2, max: 120, required: true });
  const rollNumber = asCleanString(payload.rollNumber, { field: 'Roll Number', min: 2, max: 40, required: true });
  const branch = asCleanString(payload.branch, { field: 'Branch', min: 1, max: 80, required: true });
  const yearOfStudy = asCleanString(payload.yearOfStudy, { field: 'Year of Study', min: 1, max: 40, required: true });
  const email = asCleanEmail(payload.email, { field: 'Email', required: true });
  const phone = asCleanString(payload.phone, { field: 'Phone', max: 30 });
  const githubOrHandle = asCleanString(payload.githubOrHandle, { field: 'GitHub / Handle', max: 120 });
  const preferredTrack = asCleanString(payload.preferredTrack, { field: 'Preferred Track', min: 2, max: 100, required: true });
  const experienceLevel = ['Beginner', 'Intermediate', 'Competitive'].includes(payload.experienceLevel)
    ? payload.experienceLevel
    : 'Beginner';
  const motivation = asCleanString(payload.motivation, { field: 'Motivation', min: 10, max: 1500, required: true });

  const password = typeof payload.password === 'string' ? payload.password : '';
  const pwCheck = validatePasswordStrength(password, { minLength: 10, maxLength: 128 });
  if (!pwCheck.valid) {
    throw badRequest(pwCheck.reason);
  }

  const docPayload = {
    fullName,
    rollNumber,
    branch,
    yearOfStudy,
    email,
    phone,
    githubOrHandle,
    preferredTrack,
    experienceLevel,
    motivation,
    passwordHash: hashPassword(password),
    tokenVersion: 0,
    failedLoginAttempts: 0,
    lockUntil: null,
    status: 'pending',
  };

  if (isDbConnected()) {
    const existing = await MemberApplication.findOne({ email }).lean();
    if (existing) {
      throw Object.assign(new Error('An application with this email already exists.'), {
        statusCode: 409,
      });
    }
    const doc = await MemberApplication.create(docPayload);
    const { passwordHash: _h, ...safe } = doc.toObject();
    return safe;
  }

  if (memoryStore.applications.some((a) => a.email.toLowerCase() === email)) {
    throw Object.assign(new Error('An application with this email already exists.'), {
      statusCode: 409,
    });
  }

  const record = {
    _id: `app-${Date.now()}`,
    ...docPayload,
    createdAt: new Date().toISOString(),
  };
  memoryStore.applications.push(record);
  saveLocalStore();
  const { passwordHash: _h, ...safe } = record;
  return safe;
}

export async function getMemberApplications() {
  if (isDbConnected()) {
    return MemberApplication.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
  }
  return [...memoryStore.applications]
    .reverse()
    .map(({ passwordHash: _h, ...rest }) => rest);
}

export async function updateMemberApplicationStatus(id, status) {
  const cleanId = asPrimitiveString(id, 64);
  if (!['pending', 'reviewed', 'accepted'].includes(status)) {
    throw badRequest('Invalid application status');
  }

  if (isDbConnected()) {
    if (!isValidDbObjectId(cleanId)) {
      throw badRequest('Invalid application ID.');
    }
    const updated = await MemberApplication.findByIdAndUpdate(
      cleanId,
      { $set: { status } },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!updated) throw Object.assign(new Error('Application not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.applications.findIndex((a) => a._id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Application not found'), { statusCode: 404 });
  memoryStore.applications[idx] = { ...memoryStore.applications[idx], status };
  saveLocalStore();
  const { passwordHash: _h, ...safe } = memoryStore.applications[idx];
  return safe;
}

export async function authenticateMember(identifier, password, context = {}) {
  const normIdent = asPrimitiveString(identifier, 254).toLowerCase();
  const normSecret = typeof password === 'string' ? password : '';
  if (!normIdent || !normSecret) {
    throw badRequest('Email (or Roll Number) and Password are required.');
  }

  const escapedRegex = new RegExp(`^${normIdent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const query = { $or: [{ email: normIdent }, { rollNumber: escapedRegex }] };
  const memFinder = (a) =>
    a.email.toLowerCase() === normIdent || a.rollNumber.toLowerCase() === normIdent;

  let member = null;
  if (isDbConnected()) {
    member = await MemberApplication.findOne(query).lean();
  } else {
    member = memoryStore.applications.find(memFinder) || null;
  }

  if (member && isAccountLocked(member)) {
    console.warn(
      `[SECURITY ALERT] Login attempted on locked member account ${member.email} (IP: ${context.ip || 'unknown'}).`
    );
    await recordAuditEntry('Member Auth', 'Member login blocked (account locked)', member.email, {
      ...context,
      outcome: 'blocked',
    });
    throw Object.assign(
      new Error('Account temporarily locked due to repeated failed sign-in attempts. Please try again later.'),
      { statusCode: 429 }
    );
  }

  // Strictly require a real password hash — never fall back to roll number as a credential.
  const passwordValid = Boolean(
    member && member.passwordHash && verifyPassword(normSecret, member.passwordHash)
  );

  if (!passwordValid) {
    const { lockedNow } = await recordFailedLoginAttempt({
      model: MemberApplication,
      query,
      memList: memoryStore.applications,
      memFinder,
      identifier: normIdent,
      actorLabel: 'Member Auth',
      context,
    });
    if (lockedNow) {
      throw Object.assign(
        new Error('Account temporarily locked due to repeated failed sign-in attempts. Please try again later.'),
        { statusCode: 429 }
      );
    }
    throw Object.assign(new Error('Invalid credentials.'), { statusCode: 401 });
  }

  if (member.failedLoginAttempts > 0 || member.lockUntil) {
    await clearFailedLoginAttempts({
      model: MemberApplication,
      query: { _id: member._id },
      memList: memoryStore.applications,
      memFinder,
    });
  }

  let registrations = [];
  if (isDbConnected()) {
    registrations = await EventRegistration.find({ email: member.email.toLowerCase() })
      .sort({ createdAt: -1 })
      .lean();
  } else {
    registrations = memoryStore.registrations.filter(
      (r) => r.email.toLowerCase() === member.email.toLowerCase()
    );
  }

  await recordAuditEntry(
    { name: member.fullName, role: 'Member', email: member.email },
    'Member signed in',
    member.email,
    { ...context, outcome: 'success' }
  );

  const { passwordHash: _h, ...safeMember } = member;
  return { member: safeMember, registrations, tokenVersion: member.tokenVersion || 0 };
}

export async function findMemberByEmail(email, expectedTokenVersion = null) {
  const normEmail = asPrimitiveString(email, 254).toLowerCase();
  if (!normEmail) throw Object.assign(new Error('Member not found.'), { statusCode: 404 });

  let member = null;
  if (isDbConnected()) {
    member = await MemberApplication.findOne({ email: normEmail }).select('-passwordHash').lean();
  } else {
    const found = memoryStore.applications.find((a) => a.email.toLowerCase() === normEmail);
    if (found) {
      const { passwordHash: _h, ...safe } = found;
      member = safe;
    }
  }
  if (!member) throw Object.assign(new Error('Member not found.'), { statusCode: 404 });
  if (expectedTokenVersion !== null && (member.tokenVersion || 0) !== expectedTokenVersion) {
    throw Object.assign(new Error('Session invalidated. Please sign in again.'), { statusCode: 401 });
  }

  let registrations = [];
  if (isDbConnected()) {
    registrations = await EventRegistration.find({ email: normEmail })
      .sort({ createdAt: -1 })
      .lean();
  } else {
    registrations = memoryStore.registrations.filter(
      (r) => r.email.toLowerCase() === normEmail
    );
  }
  return { member, registrations };
}

export async function updateMemberProfile(email, updates) {
  const normEmail = asPrimitiveString(email, 254).toLowerCase();

  const allowed = {};
  if (updates.phone !== undefined) {
    allowed.phone = asCleanString(updates.phone, { field: 'Phone', max: 30 });
  }
  if (updates.githubOrHandle !== undefined) {
    allowed.githubOrHandle = asCleanString(updates.githubOrHandle, {
      field: 'GitHub / Handle',
      max: 120,
    });
  }
  if (updates.preferredTrack !== undefined) {
    allowed.preferredTrack = asCleanString(updates.preferredTrack, {
      field: 'Preferred Track',
      min: 2,
      max: 100,
      required: true,
    });
  }
  if (updates.experienceLevel !== undefined) {
    if (!['Beginner', 'Intermediate', 'Competitive'].includes(updates.experienceLevel)) {
      throw badRequest('Invalid experience level.');
    }
    allowed.experienceLevel = updates.experienceLevel;
  }

  let bumpTokenVersion = false;
  if (updates.newPassword !== undefined && updates.newPassword !== '') {
    const pwCheck = validatePasswordStrength(updates.newPassword, { minLength: 10, maxLength: 128 });
    if (!pwCheck.valid) {
      throw badRequest(pwCheck.reason);
    }
    allowed.passwordHash = hashPassword(updates.newPassword);
    bumpTokenVersion = true;
  }

  if (Object.keys(allowed).length === 0) {
    throw badRequest('No valid profile update fields provided.');
  }

  if (isDbConnected()) {
    const updateOp = { $set: allowed };
    if (bumpTokenVersion) updateOp.$inc = { tokenVersion: 1 };
    const updated = await MemberApplication.findOneAndUpdate({ email: normEmail }, updateOp, {
      new: true,
    })
      .select('-passwordHash')
      .lean();
    if (!updated) throw Object.assign(new Error('Member not found.'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.applications.findIndex((a) => a.email.toLowerCase() === normEmail);
  if (idx === -1) throw Object.assign(new Error('Member not found.'), { statusCode: 404 });
  memoryStore.applications[idx] = {
    ...memoryStore.applications[idx],
    ...allowed,
    tokenVersion: (memoryStore.applications[idx].tokenVersion || 0) + (bumpTokenVersion ? 1 : 0),
  };
  saveLocalStore();
  const { passwordHash: _h, ...safe } = memoryStore.applications[idx];
  return safe;
}

export async function cancelMemberRegistration(eventSlug, email) {
  const cleanSlug = asPrimitiveString(eventSlug, 100);
  const normEmail = asPrimitiveString(email, 254).toLowerCase();

  if (isDbConnected()) {
    const deleted = await EventRegistration.findOneAndDelete({
      eventSlug: cleanSlug,
      email: normEmail,
    }).lean();
    if (!deleted) {
      throw Object.assign(new Error('Registration not found.'), { statusCode: 404 });
    }
    await Event.updateOne(
      { slug: cleanSlug, seatsTaken: { $gt: 0 } },
      { $inc: { seatsTaken: -1 } }
    );
    return deleted;
  }

  const idx = memoryStore.registrations.findIndex(
    (r) => r.eventSlug === cleanSlug && r.email.toLowerCase() === normEmail
  );
  if (idx === -1) {
    throw Object.assign(new Error('Registration not found.'), { statusCode: 404 });
  }
  const [removed] = memoryStore.registrations.splice(idx, 1);
  const ev = memoryStore.events.find((e) => e.slug === cleanSlug);
  if (ev && ev.seatsTaken > 0) ev.seatsTaken -= 1;
  saveLocalStore();
  return removed;
}

/* ---------------- Event Registrations & Check-In ---------------- */

async function isClubMemberEmail(email) {
  const normEmail = asPrimitiveString(email, 254).toLowerCase();
  if (isDbConnected()) {
    const found = await MemberApplication.findOne({
      email: normEmail,
      status: { $in: ['accepted', 'reviewed', 'pending'] },
    }).lean();
    return Boolean(found);
  }
  return memoryStore.applications.some((a) => a.email.toLowerCase() === normEmail);
}

function getEffectiveEventFields(event) {
  const existing = Array.isArray(event?.collectFields) ? event.collectFields : [];
  const existingKeys = new Set(existing.map((f) => f.key));
  const missingCore = CORE_FORM_FIELDS.filter((cf) => !existingKeys.has(cf.key)).map((cf) => ({
    ...cf,
  }));
  return [...missingCore, ...existing];
}

export async function createEventRegistration(payload) {
  const eventSlug = asCleanString(payload.eventSlug, {
    field: 'Event slug',
    min: 1,
    max: 120,
    required: true,
  });

  let event;
  if (isDbConnected()) {
    event = await Event.findOne({ slug: eventSlug }).lean();
  } else {
    event = memoryStore.events.find((e) => e.slug === eventSlug);
  }

  if (!event) {
    throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  }

  if (event.status === 'past') {
    throw Object.assign(new Error('Registration is closed because this event has ended.'), {
      statusCode: 403,
    });
  }

  if (event.registrationMode !== 'website_form' || !event.registrationOpen) {
    throw Object.assign(
      new Error('Website registration is currently closed or paused for this event.'),
      { statusCode: 403 }
    );
  }

  if (event.seatsTaken >= event.seatsTotal) {
    throw Object.assign(new Error('This event has reached full strength / capacity.'), {
      statusCode: 409,
    });
  }

  const rawCustom = asCleanCustomResponses(payload.customResponses);
  const fields = getEffectiveEventFields(event);
  const fieldMap = new Map(fields.map((f) => [f.key, f]));

  const readFieldValue = (key) => {
    if (payload[key] !== undefined && payload[key] !== null && payload[key] !== '') {
      return payload[key];
    }
    return rawCustom[key];
  };

  // Core fields (all toggleable via collectFields)
  const fullNameCfg = fieldMap.get('fullName');
  const fullName =
    fullNameCfg?.enabled !== false
      ? asCleanString(readFieldValue('fullName'), {
          field: fullNameCfg?.label || 'Full Name',
          min: fullNameCfg?.required ? 2 : 0,
          max: 120,
          required: Boolean(fullNameCfg?.required),
        })
      : '';

  const emailCfg = fieldMap.get('email');
  const email =
    emailCfg?.enabled !== false
      ? asCleanEmail(readFieldValue('email'), {
          field: emailCfg?.label || 'Email Address',
          required: Boolean(emailCfg?.required),
        })
      : '';

  const rollCfg = fieldMap.get('rollNumber');
  const rollNumber =
    rollCfg?.enabled !== false
      ? asCleanString(readFieldValue('rollNumber'), {
          field: rollCfg?.label || 'Roll Number',
          min: rollCfg?.required ? 2 : 0,
          max: 40,
          required: Boolean(rollCfg?.required),
        })
      : '';

  if (!email && !rollNumber) {
    throw badRequest('Either an Email Address or Roll Number is required to register.');
  }

  const collegeCfg = fieldMap.get('collegeName');
  const institutionType = payload.institutionType === 'other_college' ? 'other_college' : 'uceou';
  let collegeName = '';
  if (collegeCfg?.enabled !== false) {
    if (institutionType === 'other_college') {
      collegeName = asCleanString(readFieldValue('collegeName'), {
        field: collegeCfg?.label || 'College / University Name',
        min: collegeCfg?.required ? 2 : 0,
        max: 200,
        required: Boolean(collegeCfg?.required),
      });
    } else {
      collegeName = 'OUCE (Osmania University)';
    }
  }

  if (event.audienceScope === 'uceou_only' && institutionType === 'other_college') {
    throw Object.assign(new Error('This event is restricted to OUCE students only.'), {
      statusCode: 403,
    });
  }

  const branchCfg = fieldMap.get('branch');
  const branch =
    branchCfg?.enabled !== false
      ? asCleanString(readFieldValue('branch'), {
          field: branchCfg?.label || 'Branch',
          min: 0,
          max: 80,
          required: Boolean(branchCfg?.required),
        })
      : '';

  const yearCfg = fieldMap.get('yearOfStudy');
  const yearOfStudy =
    yearCfg?.enabled !== false
      ? asCleanString(readFieldValue('yearOfStudy'), {
          field: yearCfg?.label || 'Year of Study',
          min: 0,
          max: 40,
          required: Boolean(yearCfg?.required),
        })
      : '';

  if (event.membershipScope === 'club_only') {
    if (!email) {
      throw Object.assign(
        new Error('A club member Email Address is required for members-only events.'),
        { statusCode: 403 }
      );
    }
    const memberOk = await isClubMemberEmail(email);
    if (!memberOk) {
      throw Object.assign(
        new Error(
          'This event is for Cipher Club members only. Please apply via Join Club using this email first.'
        ),
        { statusCode: 403 }
      );
    }
  }

  // Validate all enabled custom fields (supports all Google-Form-like types + payment screenshot image)
  const validatedCustom = {};
  for (const field of fields) {
    if (CORE_FIELD_KEYS.has(field.key) || field.isCore || field.enabled === false) continue;
    const rawVal = rawCustom[field.key];

    if (field.type === 'checkbox') {
      const arr = Array.isArray(rawVal)
        ? rawVal.map((v) => String(v).trim()).filter(Boolean)
        : typeof rawVal === 'string' && rawVal.trim()
        ? [rawVal.trim()]
        : [];
      if (field.required && arr.length === 0) {
        throw badRequest(`"${field.label}" requires at least one selection.`);
      }
      if (Array.isArray(field.options) && field.options.length > 0) {
        for (const item of arr) {
          if (!field.options.includes(item)) {
            throw badRequest(`Invalid option "${item}" for "${field.label}".`);
          }
        }
      }
      if (arr.length > 0) validatedCustom[field.key] = arr;
      continue;
    }

    if (field.type === 'image') {
      const strVal = typeof rawVal === 'string' ? rawVal.trim() : '';
      if (field.required && !strVal) {
        throw badRequest(`"${field.label}" image upload is required.`);
      }
      if (strVal) {
        const cleanedImg = sanitizeUrl(strVal, { allowRelative: false, allowDataImage: true });
        if (!cleanedImg) {
          throw badRequest(
            `"${field.label}" must be a valid PNG/JPG/WEBP/GIF image (under 2 MB).`
          );
        }
        validatedCustom[field.key] = cleanedImg;
      }
      continue;
    }

    const maxLen = field.type === 'textarea' ? 2000 : 400;
    const strVal =
      rawVal !== undefined && rawVal !== null
        ? asCleanString(rawVal, { field: field.label, max: maxLen, required: field.required })
        : '';

    if (field.required && !strVal) {
      throw badRequest(`"${field.label}" is required.`);
    }
    if (!strVal) continue;

    if (strVal.startsWith('data:')) {
      throw badRequest(`Invalid value for "${field.label}".`);
    }

    if (field.type === 'email') {
      validatedCustom[field.key] = asCleanEmail(strVal, { field: field.label, required: true });
    } else if (field.type === 'number') {
      if (!Number.isFinite(Number(strVal))) {
        throw badRequest(`"${field.label}" must be a valid number.`);
      }
      validatedCustom[field.key] = strVal;
    } else if (field.type === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(strVal)) {
        throw badRequest(`"${field.label}" must use YYYY-MM-DD format.`);
      }
      validatedCustom[field.key] = strVal;
    } else if (field.type === 'url') {
      const cleanedUrl = sanitizeUrl(strVal, { allowRelative: false });
      if (!cleanedUrl) {
        throw badRequest(`"${field.label}" must be a valid https:// URL.`);
      }
      validatedCustom[field.key] = cleanedUrl;
    } else if ((field.type === 'select' || field.type === 'radio') && field.options?.length > 0) {
      if (!field.options.includes(strVal)) {
        throw badRequest(`Invalid selection for "${field.label}".`);
      }
      validatedCustom[field.key] = strVal;
    } else {
      validatedCustom[field.key] = strVal;
    }
  }

  const cleanDoc = {
    eventSlug,
    eventTitle: event.title,
    fullName,
    institutionType,
    collegeName,
    rollNumber,
    email,
    branch,
    yearOfStudy,
    customResponses: validatedCustom,
    checkedIn: false,
    paymentStatus: event.paymentEnabled ? 'pending' : 'not_required',
    paymentNote: '',
    verifiedBy: '',
  };

  const dupQuery = email
    ? { eventSlug, email }
    : { eventSlug, rollNumber: new RegExp(`^${rollNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };

  if (isDbConnected()) {
    const existing = await EventRegistration.findOne(dupQuery).lean();
    if (existing) {
      throw Object.assign(
        new Error(
          email
            ? 'This email is already registered for this event.'
            : 'This roll number is already registered for this event.'
        ),
        { statusCode: 409 }
      );
    }
    const reg = await EventRegistration.create(cleanDoc);
    await Event.updateOne({ slug: event.slug }, { $inc: { seatsTaken: 1 } });
    return reg.toObject();
  }

  const duplicate = memoryStore.registrations.find((r) =>
    email
      ? r.eventSlug === eventSlug && r.email.toLowerCase() === email
      : r.eventSlug === eventSlug && r.rollNumber.toLowerCase() === rollNumber.toLowerCase()
  );
  if (duplicate) {
    throw Object.assign(
      new Error(
        email
          ? 'This email is already registered for this event.'
          : 'This roll number is already registered for this event.'
      ),
      { statusCode: 409 }
    );
  }

  const record = {
    _id: `reg-${Date.now()}`,
    ...cleanDoc,
    createdAt: new Date().toISOString(),
  };
  memoryStore.registrations.push(record);
  event.seatsTaken += 1;
  saveLocalStore();
  return record;
}

export async function getRegistrations(eventSlug) {
  const cleanSlug = asPrimitiveString(eventSlug, 120);
  const filter = cleanSlug && cleanSlug !== 'all' ? { eventSlug: cleanSlug } : {};
  if (isDbConnected()) {
    return EventRegistration.find(filter).sort({ createdAt: -1 }).lean();
  }
  return memoryStore.registrations
    .filter((r) => (!filter.eventSlug ? true : r.eventSlug === filter.eventSlug))
    .reverse();
}

export async function toggleRegistrationCheckin(id, checkedIn) {
  const cleanId = asPrimitiveString(id, 64);
  if (isDbConnected()) {
    if (!isValidDbObjectId(cleanId)) {
      throw badRequest('Invalid registration ID.');
    }
    const updated = await EventRegistration.findByIdAndUpdate(
      cleanId,
      { $set: { checkedIn: Boolean(checkedIn) } },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Registration not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.registrations.findIndex((r) => r._id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Registration not found'), { statusCode: 404 });
  memoryStore.registrations[idx] = {
    ...memoryStore.registrations[idx],
    checkedIn: Boolean(checkedIn),
  };
  saveLocalStore();
  return memoryStore.registrations[idx];
}

export async function updateRegistrationPaymentStatus(id, payload, officer = null) {
  const cleanId = asPrimitiveString(id, 64);
  const status = asPrimitiveString(payload?.paymentStatus, 20);
  if (!['pending', 'verified', 'rejected'].includes(status)) {
    throw badRequest('Payment status must be pending, verified, or rejected.');
  }
  const paymentNote = asCleanString(payload?.paymentNote, { field: 'Payment note', max: 300 });
  const verifiedBy = officer?.name ? `${officer.name} (${officer.role})` : 'Executive';

  const patch = { paymentStatus: status, verifiedBy };
  if (payload?.paymentNote !== undefined) patch.paymentNote = paymentNote;

  if (isDbConnected()) {
    if (!isValidDbObjectId(cleanId)) {
      throw badRequest('Invalid registration ID.');
    }
    const updated = await EventRegistration.findByIdAndUpdate(
      cleanId,
      { $set: patch },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Registration not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.registrations.findIndex((r) => r._id === cleanId);
  if (idx === -1) throw Object.assign(new Error('Registration not found'), { statusCode: 404 });
  memoryStore.registrations[idx] = {
    ...memoryStore.registrations[idx],
    ...patch,
  };
  saveLocalStore();
  return memoryStore.registrations[idx];
}

/* ---------------- Event CRUD ---------------- */

function sanitizeEventPayload(body, isCreate = false) {
  const out = {};
  if (body.title !== undefined) {
    out.title = asCleanString(body.title, { field: 'Title', min: 2, max: 200, required: isCreate });
  }
  if (body.category !== undefined) {
    const cat = asCleanString(body.category, { field: 'Category', min: 2, max: 60, required: isCreate });
    if (!VALID_EVENT_CATEGORIES.includes(cat)) {
      throw badRequest('Invalid event category.');
    }
    out.category = cat;
  }
  if (body.status !== undefined) out.status = body.status === 'past' ? 'past' : 'upcoming';
  if (body.scheduledDate !== undefined) {
    const d = asCleanString(body.scheduledDate, { field: 'Scheduled date', max: 20 });
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      throw badRequest('Scheduled date must use YYYY-MM-DD format.');
    }
    out.scheduledDate = d;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      out.monthKey = d.slice(0, 7);
    }
  }
  if (body.monthKey !== undefined) {
    out.monthKey = asCleanString(body.monthKey, { field: 'Month key', max: 20 });
  }
  if (body.dateLabel !== undefined) {
    out.dateLabel = asCleanString(body.dateLabel, { field: 'Date label', max: 80 });
  }
  if (body.timeLabel !== undefined) {
    out.timeLabel = asCleanString(body.timeLabel, { field: 'Time label', max: 100 });
  }
  if (body.venue !== undefined) {
    out.venue = asCleanString(body.venue, { field: 'Venue', min: 2, max: 200, required: isCreate });
  }
  if (body.summary !== undefined) {
    out.summary = asCleanString(body.summary, { field: 'Summary', min: 2, max: 1000, required: isCreate });
  }
  if (Array.isArray(body.activities)) {
    out.activities = asCleanStringArray(body.activities, {
      field: 'Activities',
      maxItems: 30,
      maxItemLength: 400,
    });
  }
  if (Array.isArray(body.tags)) {
    out.tags = asCleanStringArray(body.tags, {
      field: 'Tags',
      maxItems: 15,
      maxItemLength: 40,
    });
  }
  if (body.membershipScope !== undefined) {
    out.membershipScope = body.membershipScope === 'club_only' ? 'club_only' : 'open';
  }
  if (body.audienceScope !== undefined) {
    out.audienceScope = body.audienceScope === 'uceou_only' ? 'uceou_only' : 'all_colleges';
  }
  if (body.seatsTotal !== undefined) {
    const parsed = Number(body.seatsTotal);
    if (Number.isFinite(parsed) && parsed > 0) {
      out.seatsTotal = Math.min(Math.round(parsed), 10000);
    }
  }
  if (body.registrationMode !== undefined) {
    out.registrationMode =
      body.registrationMode === 'website_form' ? 'website_form' : 'google_form';
  }
  if (body.registrationOpen !== undefined) {
    out.registrationOpen = Boolean(body.registrationOpen);
  }
  if (body.formTitle !== undefined) {
    out.formTitle = asCleanString(body.formTitle, { field: 'Form title', max: 200 });
  }
  if (body.formDescription !== undefined) {
    out.formDescription = asCleanString(body.formDescription, {
      field: 'Form description',
      max: 2000,
    });
  }
  if (body.paymentEnabled !== undefined) {
    out.paymentEnabled = Boolean(body.paymentEnabled);
  }
  if (body.paymentAmount !== undefined) {
    out.paymentAmount = asCleanString(body.paymentAmount, { field: 'Payment amount', max: 80 });
  }
  if (body.paymentInstructions !== undefined) {
    out.paymentInstructions = asCleanString(body.paymentInstructions, {
      field: 'Payment instructions',
      max: 1000,
    });
  }
  if (body.paymentQrUrl !== undefined) {
    const rawQr = asCleanString(body.paymentQrUrl, {
      field: 'Payment QR image',
      max: 3 * 1024 * 1024,
    });
    if (!rawQr) {
      out.paymentQrUrl = '';
    } else {
      const cleanedQr = sanitizeUrl(rawQr, { allowRelative: true, allowDataImage: true });
      if (!cleanedQr) {
        throw badRequest(
          'Payment QR must be a valid image URL (https:// or /media/...) or PNG/JPG/WEBP/GIF upload under 2 MB.'
        );
      }
      out.paymentQrUrl = cleanedQr;
    }
  }
  if (body.registrationUrl !== undefined) {
    const rawReg = asCleanString(body.registrationUrl, { field: 'Registration URL', max: 500 });
    if (!rawReg) {
      out.registrationUrl = '';
    } else {
      const cleaned = sanitizeUrl(rawReg, { allowRelative: false });
      if (!cleaned) {
        throw badRequest(
          'Invalid Google Form URL. Paste a valid link starting with https:// (e.g. https://forms.gle/...).'
        );
      }
      out.registrationUrl = cleaned;
    }
  }
  if (Array.isArray(body.collectFields)) {
    if (body.collectFields.length > 30) {
      throw badRequest('Too many form fields (max 30).');
    }
    const sanitizedFields = body.collectFields.map((f) => {
      const rawKey = String(f?.key || f?.label || 'field')
        .trim()
        .replace(/[^a-zA-Z0-9_]+/g, '_')
        .slice(0, 64);
      const key = CORE_FIELD_KEYS.has(String(f?.key || '').trim())
        ? String(f.key).trim()
        : rawKey.toLowerCase();
      return {
        key: key || 'field',
        label: asCleanString(f?.label ?? 'Field', { field: 'Field label', max: 120 }) || 'Field',
        description: asCleanString(f?.description ?? '', {
          field: 'Field description',
          max: 300,
        }),
        type: VALID_COLLECT_FIELD_TYPES.includes(f?.type) ? f.type : 'text',
        required: Boolean(f?.required),
        enabled: f?.enabled !== false,
        isCore: Boolean(f?.isCore) || CORE_FIELD_KEYS.has(key),
        options: Array.isArray(f?.options)
          ? asCleanStringArray(f.options, {
              field: 'Field options',
              maxItems: 30,
              maxItemLength: 100,
            })
          : [],
      };
    });

    const hasIdentifier = sanitizedFields.some(
      (f) => (f.key === 'email' || f.key === 'rollNumber') && f.enabled && f.required
    );
    if (out.registrationMode === 'website_form' && !hasIdentifier) {
      throw badRequest(
        'Keep at least Email Address or Roll Number enabled and mandatory so duplicate registrations can be prevented.'
      );
    }
    out.collectFields = sanitizedFields;
  } else if (isCreate) {
    out.collectFields = structuredClone([...CORE_FORM_FIELDS, ...DEFAULT_COLLECT_FIELDS]);
  }

  return out;
}

export async function createEvent(body) {
  const clean = sanitizeEventPayload(body, true);
  if (!clean.title || !clean.category || !clean.monthKey || !clean.venue || !clean.summary) {
    throw badRequest('Title, category, month/date, venue, and summary are required.');
  }
  const slugBase = clean.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const slug = `${clean.monthKey}-${slugBase}-${Date.now().toString().slice(-4)}`;
  const newEvent = {
    slug,
    dateLabel: clean.dateLabel || clean.monthKey,
    seatsTaken: 0,
    seatsTotal: clean.seatsTotal || 100,
    featured: false,
    ...clean,
  };

  if (isDbConnected()) {
    const doc = await Event.create(newEvent);
    return normalizeEventRecord(doc.toObject());
  }
  memoryStore.events.push(newEvent);
  saveLocalStore();
  return normalizeEventRecord(newEvent);
}

export async function updateEventBySlug(slug, body) {
  const cleanSlug = asPrimitiveString(slug, 120);
  if (!cleanSlug) throw badRequest('Valid event slug is required.');

  const updates = sanitizeEventPayload(body, false);
  if (Object.keys(updates).length === 0) {
    throw badRequest('No update fields were received by the server.');
  }

  if (isDbConnected()) {
    const updated = await Event.findOneAndUpdate(
      { slug: cleanSlug },
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
    return normalizeEventRecord(updated);
  }

  const idx = memoryStore.events.findIndex((e) => e.slug === cleanSlug);
  if (idx === -1) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  memoryStore.events[idx] = { ...memoryStore.events[idx], ...updates };
  saveLocalStore();
  return normalizeEventRecord(memoryStore.events[idx]);
}

export async function deleteEventBySlug(slug) {
  const cleanSlug = asPrimitiveString(slug, 120);
  if (!cleanSlug) throw badRequest('Valid event slug is required.');
  if (isDbConnected()) {
    const deleted = await Event.findOneAndDelete({ slug: cleanSlug }).lean();
    if (!deleted) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.events.findIndex((e) => e.slug === cleanSlug);
  if (idx === -1) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  const [removed] = memoryStore.events.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function createContactMessage(payload) {
  const cleanDoc = {
    name: asCleanString(payload.name, { field: 'Name', min: 1, max: 100, required: true }),
    email: asCleanEmail(payload.email, { field: 'Email', required: true }),
    subject: asCleanString(payload.subject, { field: 'Subject', min: 1, max: 200, required: true }),
    message: asCleanString(payload.message, { field: 'Message', min: 1, max: 3000, required: true }),
  };

  if (isDbConnected()) {
    const doc = await ContactMessage.create(cleanDoc);
    return doc.toObject();
  }
  const record = {
    _id: `msg-${Date.now()}`,
    ...cleanDoc,
    createdAt: new Date().toISOString(),
  };
  memoryStore.contacts.push(record);
  saveLocalStore();
  return record;
}

/* ---------------- Site Settings (Social & Default Links) ---------------- */

export async function getSiteSettings() {
  if (isDbConnected()) {
    let settings = await SiteSettings.findOne({ key: 'main' }).lean();
    if (!settings) {
      const created = await SiteSettings.create(SEED_SITE_SETTINGS);
      settings = created.toObject();
    }
    return {
      contactEmail: settings.contactEmail || SEED_SITE_SETTINGS.contactEmail,
      instagramUrl: settings.instagramUrl || '',
      linkedinUrl: settings.linkedinUrl || '',
      defaultRegistrationFormUrl: settings.defaultRegistrationFormUrl || '',
    };
  }
  return {
    contactEmail: memoryStore.siteSettings.contactEmail || SEED_SITE_SETTINGS.contactEmail,
    instagramUrl: memoryStore.siteSettings.instagramUrl || '',
    linkedinUrl: memoryStore.siteSettings.linkedinUrl || '',
    defaultRegistrationFormUrl: memoryStore.siteSettings.defaultRegistrationFormUrl || '',
  };
}

export async function updateSiteSettings(payload) {
  const patch = {};
  if (payload.contactEmail !== undefined) {
    const email = asCleanEmail(payload.contactEmail, { field: 'Contact email', required: false });
    patch.contactEmail = email || SEED_SITE_SETTINGS.contactEmail;
  }
  for (const [field, label] of [
    ['instagramUrl', 'Instagram URL'],
    ['linkedinUrl', 'LinkedIn URL'],
    ['defaultRegistrationFormUrl', 'Default Google Form URL'],
  ]) {
    if (payload[field] !== undefined) {
      const raw = asCleanString(payload[field], { field: label, max: 500 });
      if (!raw) {
        patch[field] = '';
      } else {
        const cleaned = sanitizeUrl(raw, { allowRelative: false });
        if (!cleaned) {
          throw badRequest(`Invalid ${label}. Paste a valid link starting with https://.`);
        }
        patch[field] = cleaned;
      }
    }
  }

  if (isDbConnected()) {
    const updated = await SiteSettings.findOneAndUpdate(
      { key: 'main' },
      { $set: patch },
      { upsert: true, new: true }
    ).lean();
    return {
      contactEmail: updated.contactEmail,
      instagramUrl: updated.instagramUrl || '',
      linkedinUrl: updated.linkedinUrl || '',
      defaultRegistrationFormUrl: updated.defaultRegistrationFormUrl || '',
    };
  }

  memoryStore.siteSettings = { ...memoryStore.siteSettings, ...patch };
  saveLocalStore();
  return getSiteSettings();
}

/* ---------------- Blog Posts & Event Reports ---------------- */

export async function getBlogPosts({ category, includeDrafts = false } = {}) {
  const cleanCategory = asPrimitiveString(category, 60);
  const filter = {};
  if (!includeDrafts) filter.published = true;
  if (cleanCategory && cleanCategory !== 'All') filter.category = cleanCategory;

  if (isDbConnected()) {
    return BlogPost.find(filter).sort({ featured: -1, createdAt: -1 }).lean();
  }

  return memoryStore.blogs
    .filter((post) => {
      if (!includeDrafts && post.published === false) return false;
      if (filter.category && post.category !== filter.category) return false;
      return true;
    })
    .slice()
    .reverse();
}

export async function getBlogPostBySlug(slug, includeDrafts = false) {
  const cleanSlug = asPrimitiveString(slug, 120);
  if (!cleanSlug) return null;
  if (isDbConnected()) {
    const query = includeDrafts ? { slug: cleanSlug } : { slug: cleanSlug, published: true };
    return BlogPost.findOne(query).lean();
  }
  return (
    memoryStore.blogs.find(
      (b) => b.slug === cleanSlug && (includeDrafts || b.published !== false)
    ) || null
  );
}

export async function createBlogPost(payload) {
  const title = asCleanString(payload.title, { field: 'Blog title', min: 2, max: 200, required: true });
  const summary = asCleanString(payload.summary, { field: 'Blog summary', min: 2, max: 600, required: true });
  const content = asCleanString(payload.content, { field: 'Article content', min: 10, max: 50000, required: true });

  const slugBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const slug = `${slugBase || 'post'}-${Date.now().toString().slice(-4)}`;

  const doc = {
    slug,
    title,
    category: VALID_BLOG_CATEGORIES.includes(payload.category)
      ? payload.category
      : 'Event Report',
    authorName: asCleanString(payload.authorName ?? 'Cipher Club Editorial', {
      field: 'Author name',
      max: 100,
    }) || 'Cipher Club Editorial',
    authorRole: asCleanString(payload.authorRole ?? 'Executive Committee · OUCE', {
      field: 'Author role',
      max: 100,
    }) || 'Executive Committee · OUCE',
    dateLabel:
      asCleanString(payload.dateLabel, { field: 'Date label', max: 60 }) ||
      new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
    coverImage: sanitizeUrl(payload.coverImage, { allowRelative: true, allowDataImage: true }),
    summary,
    content,
    tags: asCleanStringArray(payload.tags, { field: 'Tags', maxItems: 15, maxItemLength: 40 }),
    published: payload.published !== false,
    featured: Boolean(payload.featured),
  };

  if (isDbConnected()) {
    const created = await BlogPost.create(doc);
    return created.toObject();
  }

  const entry = {
    _id: `blog-${Date.now()}`,
    ...doc,
    createdAt: new Date().toISOString(),
  };
  memoryStore.blogs.push(entry);
  saveLocalStore();
  return entry;
}

export async function updateBlogPost(slug, payload) {
  const cleanSlug = asPrimitiveString(slug, 120);
  if (!cleanSlug) throw badRequest('Valid blog slug is required.');

  const patch = {};
  if (payload.title !== undefined) {
    patch.title = asCleanString(payload.title, { field: 'Blog title', min: 2, max: 200, required: true });
  }
  if (payload.category !== undefined) {
    if (!VALID_BLOG_CATEGORIES.includes(payload.category)) {
      throw badRequest('Invalid blog category.');
    }
    patch.category = payload.category;
  }
  if (payload.authorName !== undefined) {
    patch.authorName = asCleanString(payload.authorName, { field: 'Author name', max: 100 });
  }
  if (payload.authorRole !== undefined) {
    patch.authorRole = asCleanString(payload.authorRole, { field: 'Author role', max: 100 });
  }
  if (payload.dateLabel !== undefined) {
    patch.dateLabel = asCleanString(payload.dateLabel, { field: 'Date label', max: 60 });
  }
  if (payload.coverImage !== undefined) {
    patch.coverImage = sanitizeUrl(payload.coverImage, { allowRelative: true, allowDataImage: true });
  }
  if (payload.summary !== undefined) {
    patch.summary = asCleanString(payload.summary, { field: 'Summary', min: 2, max: 600, required: true });
  }
  if (payload.content !== undefined) {
    patch.content = asCleanString(payload.content, { field: 'Content', min: 10, max: 50000, required: true });
  }
  if (Array.isArray(payload.tags)) {
    patch.tags = asCleanStringArray(payload.tags, { field: 'Tags', maxItems: 15, maxItemLength: 40 });
  }
  if (payload.published !== undefined) patch.published = Boolean(payload.published);
  if (payload.featured !== undefined) patch.featured = Boolean(payload.featured);

  if (Object.keys(patch).length === 0) {
    throw badRequest('No valid blog update fields provided.');
  }

  if (isDbConnected()) {
    const updated = await BlogPost.findOneAndUpdate({ slug: cleanSlug }, { $set: patch }, { new: true }).lean();
    if (!updated) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.blogs.findIndex((b) => b.slug === cleanSlug);
  if (idx === -1) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
  memoryStore.blogs[idx] = { ...memoryStore.blogs[idx], ...patch };
  saveLocalStore();
  return memoryStore.blogs[idx];
}

export async function deleteBlogPost(slug) {
  const cleanSlug = asPrimitiveString(slug, 120);
  if (!cleanSlug) throw badRequest('Valid blog slug is required.');
  if (isDbConnected()) {
    const deleted = await BlogPost.findOneAndDelete({ slug: cleanSlug }).lean();
    if (!deleted) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
    return deleted;
  }

  const idx = memoryStore.blogs.findIndex((b) => b.slug === cleanSlug);
  if (idx === -1) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
  const [removed] = memoryStore.blogs.splice(idx, 1);
  saveLocalStore();
  return removed;
}
