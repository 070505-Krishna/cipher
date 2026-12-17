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
import { hashPassword, sanitizeUrl, verifyPassword } from '../utils/auth.js';
import {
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
const INITIAL_EXEC_PASSWORD = process.env.INITIAL_EXEC_PASSWORD || 'Cipher@2026';

function buildSeedExecutives() {
  return SEED_EXECUTIVE_PROFILES.map((acc) => ({
    userId: acc.userId.toLowerCase(),
    name: acc.name,
    role: acc.role,
    photoUrl: acc.photoUrl || '',
    passwordHash: hashPassword(INITIAL_EXEC_PASSWORD),
    active: true,
  }));
}

function buildInitialStore() {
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
    executives: buildSeedExecutives(),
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
  const defaults = buildInitialStore();
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE_PATH, 'utf8'));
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
        executives:
          Array.isArray(parsed.executives) && parsed.executives.length > 0
            ? parsed.executives
            : defaults.executives,
        auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      };
    }
  } catch (err) {
    console.warn('[cipher-db] failed to load local store, using seed:', err.message);
  }
  return defaults;
}

const memoryStore = loadLocalStore();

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
    // Already seeded once: never re-insert items that admins intentionally deleted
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

export function recordAuditEntry(actor, action, target) {
  const entry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor: actor?.name ? `${actor.name} (${actor.role})` : 'System',
    action,
    target,
    timestamp: new Date().toISOString(),
  };
  memoryStore.auditLog.unshift(entry);
  memoryStore.auditLog = memoryStore.auditLog.slice(0, 40);
  saveLocalStore();
  return entry;
}

export function getAuditLogs() {
  return memoryStore.auditLog;
}

/* ---------------- Executive Accounts (ID & Password) ---------------- */

export async function authenticateExecutive(userId, password) {
  const normId = String(userId || '').trim().toLowerCase();
  if (!normId || !password) {
    throw Object.assign(new Error('Executive User ID and Password are required.'), {
      statusCode: 400,
    });
  }

  let account = null;
  if (isDbConnected()) {
    account = await ExecutiveAccount.findOne({ userId: normId }).lean();
  } else {
    account = memoryStore.executives.find((e) => e.userId.toLowerCase() === normId) || null;
  }

  if (!account || !account.active || !verifyPassword(password, account.passwordHash)) {
    throw Object.assign(new Error('Invalid Executive ID or password.'), { statusCode: 401 });
  }

  return {
    userId: account.userId,
    name: account.name,
    role: account.role,
    photoUrl: account.photoUrl || '',
  };
}

export async function getActiveExecutive(userId) {
  const normId = String(userId || '').trim().toLowerCase();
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
  return {
    userId: account.userId,
    name: account.name,
    role: account.role,
    photoUrl: account.photoUrl || '',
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

export async function createExecutiveAccount(payload) {
  const userId = String(payload.userId || '').trim().toLowerCase();
  const name = String(payload.name || '').trim();
  const role = String(payload.role || '').trim();
  const password = String(payload.password || '');

  if (!userId || !name || !role || password.length < 6) {
    throw Object.assign(
      new Error('User ID, Name, Role, and Password (min 6 chars) are required.'),
      { statusCode: 400 }
    );
  }

  const doc = {
    userId,
    name,
    role,
    photoUrl: String(payload.photoUrl || '').trim(),
    passwordHash: hashPassword(password),
    active: true,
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

export async function updateExecutiveAccount(userId, updates) {
  const normId = String(userId || '').trim().toLowerCase();
  const patch = {};
  if (updates.name !== undefined) patch.name = String(updates.name).trim();
  if (updates.role !== undefined) patch.role = String(updates.role).trim();
  if (updates.active !== undefined) patch.active = Boolean(updates.active);
  if (updates.newPassword) {
    if (String(updates.newPassword).length < 6) {
      throw Object.assign(new Error('New password must be at least 6 characters.'), {
        statusCode: 400,
      });
    }
    patch.passwordHash = hashPassword(String(updates.newPassword));
  }

  if (isDbConnected()) {
    const updated = await ExecutiveAccount.findOneAndUpdate(
      { userId: normId },
      { $set: patch },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!updated) throw Object.assign(new Error('Executive account not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.executives.findIndex((e) => e.userId.toLowerCase() === normId);
  if (idx === -1) throw Object.assign(new Error('Executive account not found'), { statusCode: 404 });
  memoryStore.executives[idx] = { ...memoryStore.executives[idx], ...patch };
  saveLocalStore();
  const { passwordHash: _h, ...safe } = memoryStore.executives[idx];
  return safe;
}

export async function changeExecutivePassword(userId, currentPassword, newPassword) {
  const normId = String(userId || '').trim().toLowerCase();
  if (!newPassword || String(newPassword).length < 6) {
    throw Object.assign(new Error('New password must be at least 6 characters.'), {
      statusCode: 400,
    });
  }
  await authenticateExecutive(normId, currentPassword);
  return updateExecutiveAccount(normId, { newPassword });
}

/* ---------------- Events ---------------- */

export async function getEvents({ category, status } = {}) {
  const filter = {};
  if (category && category !== 'All') filter.category = category;
  if (status && status !== 'all') filter.status = status;

  if (isDbConnected()) {
    return Event.find(filter).sort({ monthKey: 1, scheduledDate: 1, createdAt: 1 }).lean();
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
    });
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
  const validGroups = ['faculty', 'executive', 'steering', 'operations', 'tech'];
  const group = validGroups.includes(payload.group) ? payload.group : 'tech';
  const name = String(payload.name || '').trim();
  const role = String(payload.role || '').trim();
  if (!name || !role) {
    throw Object.assign(new Error('Member name and role are required.'), { statusCode: 400 });
  }

  const existing = await getTeamMembers();
  const nextOrder = existing.reduce((max, m) => Math.max(max, m.order || 0), 0) + 1;

  const doc = {
    name,
    role,
    group,
    track: String(payload.track || '').trim(),
    department: String(payload.department || 'OUCE').trim(),
    bio: String(payload.bio || '').trim(),
    photoUrl: sanitizeUrl(payload.photoUrl, { allowRelative: true, allowDataImage: true }),
    github: sanitizeUrl(payload.github, { allowRelative: false }),
    linkedin: sanitizeUrl(payload.linkedin, { allowRelative: false }),
    order: Number.isFinite(Number(payload.order)) ? Number(payload.order) : nextOrder,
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
  const allowed = {};
  for (const key of ['name', 'role', 'group', 'track', 'department', 'bio', 'photoUrl', 'github', 'linkedin']) {
    if (updates[key] !== undefined) allowed[key] = String(updates[key]).trim();
  }

  if (isDbConnected()) {
    const query = Number.isFinite(Number(orderOrName))
      ? { order: Number(orderOrName) }
      : { name: orderOrName };
    const updated = await TeamMember.findOneAndUpdate(query, { $set: allowed }, { new: true }).lean();
    if (!updated) throw Object.assign(new Error('Team member not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.team.findIndex((m) =>
    Number.isFinite(Number(orderOrName))
      ? m.order === Number(orderOrName)
      : m.name === orderOrName
  );
  if (idx === -1) throw Object.assign(new Error('Team member not found'), { statusCode: 404 });
  memoryStore.team[idx] = { ...memoryStore.team[idx], ...allowed };
  saveLocalStore();
  return memoryStore.team[idx];
}

export async function deleteTeamMember(orderNum) {
  const order = Number(orderNum);
  if (!Number.isFinite(order)) {
    throw Object.assign(new Error('Valid member order is required.'), { statusCode: 400 });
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
    title: String(payload.title).trim(),
    badge: String(payload.badge || 'NOTICE').trim().toUpperCase(),
    summary: String(payload.summary).trim(),
    dateLabel: String(payload.dateLabel || 'Active Notice').trim(),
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
  if (isDbConnected()) {
    const deleted = await Announcement.findByIdAndDelete(id).lean();
    if (!deleted) throw Object.assign(new Error('Announcement not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.announcements.findIndex((a) => a._id === id);
  if (idx === -1) throw Object.assign(new Error('Announcement not found'), { statusCode: 404 });
  const [removed] = memoryStore.announcements.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function getGalleryItems({ category } = {}) {
  const filter = {};
  if (category && category !== 'All') filter.category = category;

  if (isDbConnected()) {
    return GalleryItem.find(filter).sort({ createdAt: -1 }).lean();
  }
  return memoryStore.gallery
    .filter((item) => (!filter.category ? true : item.category === filter.category))
    .slice()
    .reverse();
}

export async function createGalleryItem(payload) {
  const doc = {
    title: String(payload.title || '').trim(),
    category: payload.category || 'Campus',
    dateLabel: String(payload.dateLabel || '').trim(),
    caption: String(payload.caption || '').trim(),
    imageUrl: sanitizeUrl(payload.imageUrl, { allowRelative: true, allowDataImage: true }),
  };

  if (!doc.title || !doc.imageUrl) {
    throw Object.assign(new Error('Photo title and image are required.'), { statusCode: 400 });
  }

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
  if (isDbConnected()) {
    const deleted = await GalleryItem.findByIdAndDelete(id).lean();
    if (!deleted) throw Object.assign(new Error('Gallery item not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.gallery.findIndex((g) => g._id === id);
  if (idx === -1) throw Object.assign(new Error('Gallery item not found'), { statusCode: 404 });
  const [removed] = memoryStore.gallery.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function getResources({ track, level } = {}) {
  const filter = {};
  if (track && track !== 'All') filter.track = track;
  if (level && level !== 'All') filter.level = level;

  if (isDbConnected()) {
    return Resource.find(filter).sort({ createdAt: 1 }).lean();
  }

  return memoryStore.resources.filter((item) => {
    if (filter.track && item.track !== filter.track) return false;
    if (filter.level && item.level !== filter.level) return false;
    return true;
  });
}

/* ---------------- CTF ---------------- */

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
  const title = String(payload.title || '').trim();
  const prompt = String(payload.prompt || '').trim();
  const flag = String(payload.flag || '').trim();
  if (!title || !prompt || !flag) {
    throw Object.assign(new Error('Title, prompt, and flag are required.'), { statusCode: 400 });
  }
  const idBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  const doc = {
    id: `${idBase || 'chal'}-${Date.now().toString().slice(-4)}`,
    title,
    category: payload.category || 'Cryptography',
    difficulty: payload.difficulty || 'Easy',
    points: Math.max(10, Number(payload.points) || 100),
    prompt,
    hint: String(payload.hint || '').trim(),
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
  const updates = {};
  if (payload.title !== undefined) updates.title = String(payload.title).trim();
  if (payload.category !== undefined) updates.category = String(payload.category).trim();
  if (payload.difficulty !== undefined) updates.difficulty = String(payload.difficulty).trim();
  if (payload.points !== undefined) updates.points = Math.max(10, Number(payload.points) || 100);
  if (payload.prompt !== undefined) updates.prompt = String(payload.prompt).trim();
  if (payload.hint !== undefined) updates.hint = String(payload.hint).trim();
  if (payload.flag !== undefined) updates.flag = String(payload.flag).trim();

  if (isDbConnected()) {
    const updated = await CtfChallenge.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.ctfChallenges.findIndex((c) => c.id === id);
  if (idx === -1) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
  memoryStore.ctfChallenges[idx] = { ...memoryStore.ctfChallenges[idx], ...updates };
  saveLocalStore();
  return memoryStore.ctfChallenges[idx];
}

export async function deleteCtfChallenge(id) {
  if (isDbConnected()) {
    const deleted = await CtfChallenge.findOneAndDelete({ id }).lean();
    if (!deleted) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.ctfChallenges.findIndex((c) => c.id === id);
  if (idx === -1) throw Object.assign(new Error('Challenge not found'), { statusCode: 404 });
  const [removed] = memoryStore.ctfChallenges.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function verifyCtfFlag(challengeId, submittedFlag) {
  let challenge = null;
  if (isDbConnected()) {
    challenge = await CtfChallenge.findOne({ id: challengeId }).lean();
  } else {
    challenge = memoryStore.ctfChallenges.find((c) => c.id === challengeId);
  }
  if (!challenge) {
    return { found: false, correct: false, points: 0 };
  }
  const normalized = String(submittedFlag || '').trim();
  const correct = normalized === challenge.flag;
  return {
    found: true,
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
  const { password, ...rest } = payload;
  const docPayload = {
    ...rest,
    passwordHash: password ? hashPassword(password) : '',
  };

  if (isDbConnected()) {
    const existing = await MemberApplication.findOne({ email: rest.email.toLowerCase() }).lean();
    if (existing) {
      throw Object.assign(new Error('An application with this email already exists.'), {
        statusCode: 409,
      });
    }
    const doc = await MemberApplication.create(docPayload);
    const { passwordHash: _h, ...safe } = doc.toObject();
    return safe;
  }

  if (memoryStore.applications.some((a) => a.email.toLowerCase() === rest.email.toLowerCase())) {
    throw Object.assign(new Error('An application with this email already exists.'), {
      statusCode: 409,
    });
  }

  const record = {
    _id: `app-${Date.now()}`,
    ...docPayload,
    status: 'pending',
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
  if (!['pending', 'reviewed', 'accepted'].includes(status)) {
    throw Object.assign(new Error('Invalid application status'), { statusCode: 400 });
  }

  if (isDbConnected()) {
    const updated = await MemberApplication.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!updated) throw Object.assign(new Error('Application not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.applications.findIndex((a) => a._id === id);
  if (idx === -1) throw Object.assign(new Error('Application not found'), { statusCode: 404 });
  memoryStore.applications[idx] = { ...memoryStore.applications[idx], status };
  saveLocalStore();
  const { passwordHash: _h, ...safe } = memoryStore.applications[idx];
  return safe;
}

export async function authenticateMember(identifier, secret) {
  const normIdent = String(identifier || '').trim().toLowerCase();
  const normSecret = String(secret || '');
  if (!normIdent || !normSecret) {
    throw Object.assign(new Error('Email (or Roll Number) and Password are required.'), {
      statusCode: 400,
    });
  }

  let member = null;
  if (isDbConnected()) {
    member = await MemberApplication.findOne({
      $or: [{ email: normIdent }, { rollNumber: new RegExp(`^${normIdent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }],
    }).lean();
  } else {
    member =
      memoryStore.applications.find(
        (a) =>
          a.email.toLowerCase() === normIdent || a.rollNumber.toLowerCase() === normIdent
      ) || null;
  }

  if (!member) {
    throw Object.assign(new Error('No member account found for that Email or Roll Number.'), {
      statusCode: 404,
    });
  }

  const passwordValid = member.passwordHash
    ? verifyPassword(normSecret, member.passwordHash)
    : member.rollNumber.toLowerCase() === normSecret.toLowerCase();

  if (!passwordValid) {
    throw Object.assign(new Error('Incorrect password for this member account.'), {
      statusCode: 401,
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

  const { passwordHash: _h, ...safeMember } = member;
  return { member: safeMember, registrations };
}

export async function findMemberByEmail(email) {
  const normEmail = String(email || '').trim().toLowerCase();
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
  const normEmail = String(email || '').trim().toLowerCase();

  const allowed = {};
  for (const key of ['phone', 'githubOrHandle', 'preferredTrack', 'experienceLevel']) {
    if (updates[key] !== undefined) allowed[key] = String(updates[key]).trim();
  }
  if (updates.newPassword) {
    if (String(updates.newPassword).length < 6) {
      throw Object.assign(new Error('Password must be at least 6 characters.'), {
        statusCode: 400,
      });
    }
    allowed.passwordHash = hashPassword(String(updates.newPassword));
  }

  if (isDbConnected()) {
    const updated = await MemberApplication.findOneAndUpdate(
      { email: normEmail },
      { $set: allowed },
      { new: true }
    )
      .select('-passwordHash')
      .lean();
    if (!updated) throw Object.assign(new Error('Member not found.'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.applications.findIndex((a) => a.email.toLowerCase() === normEmail);
  if (idx === -1) throw Object.assign(new Error('Member not found.'), { statusCode: 404 });
  memoryStore.applications[idx] = { ...memoryStore.applications[idx], ...allowed };
  saveLocalStore();
  const { passwordHash: _h, ...safe } = memoryStore.applications[idx];
  return safe;
}

export async function cancelMemberRegistration(eventSlug, email) {
  const normEmail = String(email || '').trim().toLowerCase();

  if (isDbConnected()) {
    const deleted = await EventRegistration.findOneAndDelete({
      eventSlug,
      email: normEmail,
    }).lean();
    if (!deleted) {
      throw Object.assign(new Error('Registration not found.'), { statusCode: 404 });
    }
    await Event.updateOne(
      { slug: eventSlug, seatsTaken: { $gt: 0 } },
      { $inc: { seatsTaken: -1 } }
    );
    return deleted;
  }

  const idx = memoryStore.registrations.findIndex(
    (r) => r.eventSlug === eventSlug && r.email.toLowerCase() === normEmail
  );
  if (idx === -1) {
    throw Object.assign(new Error('Registration not found.'), { statusCode: 404 });
  }
  const [removed] = memoryStore.registrations.splice(idx, 1);
  const ev = memoryStore.events.find((e) => e.slug === eventSlug);
  if (ev && ev.seatsTaken > 0) ev.seatsTaken -= 1;
  saveLocalStore();
  return removed;
}

/* ---------------- Event Registrations & Check-In ---------------- */

async function isClubMemberEmail(email) {
  const normEmail = String(email || '').trim().toLowerCase();
  if (isDbConnected()) {
    const found = await MemberApplication.findOne({
      email: normEmail,
      status: { $in: ['accepted', 'reviewed', 'pending'] },
    }).lean();
    return Boolean(found);
  }
  return memoryStore.applications.some((a) => a.email.toLowerCase() === normEmail);
}

export async function createEventRegistration(payload) {
  const institutionType = payload.institutionType === 'other_college' ? 'other_college' : 'uceou';
  const collegeName =
    institutionType === 'other_college'
      ? String(payload.collegeName || '').trim()
      : 'OUCE (Osmania University)';

  if (institutionType === 'other_college' && !collegeName) {
    throw Object.assign(new Error('Please enter your college / university name.'), {
      statusCode: 400,
    });
  }

  let event;
  if (isDbConnected()) {
    event = await Event.findOne({ slug: payload.eventSlug }).lean();
  } else {
    event = memoryStore.events.find((e) => e.slug === payload.eventSlug);
  }

  if (!event) {
    throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  }

  if (event.seatsTaken >= event.seatsTotal) {
    throw Object.assign(new Error('This event has reached full strength / capacity.'), {
      statusCode: 409,
    });
  }

  if (event.audienceScope === 'uceou_only' && institutionType === 'other_college') {
    throw Object.assign(new Error('This event is restricted to OUCE students only.'), {
      statusCode: 403,
    });
  }

  if (event.membershipScope === 'club_only') {
    const memberOk = await isClubMemberEmail(payload.email);
    if (!memberOk) {
      throw Object.assign(
        new Error(
          'This event is for Cipher Club members only. Please apply via Join Club using this email first.'
        ),
        { statusCode: 403 }
      );
    }
  }

  if (isDbConnected()) {
    const existing = await EventRegistration.findOne({
      eventSlug: payload.eventSlug,
      email: payload.email.toLowerCase(),
    });
    if (existing) {
      throw Object.assign(new Error('This email is already registered for this event.'), {
        statusCode: 409,
      });
    }
    const reg = await EventRegistration.create({
      ...payload,
      institutionType,
      collegeName,
      eventTitle: event.title,
      customResponses: payload.customResponses || {},
      checkedIn: false,
    });
    await Event.updateOne({ slug: event.slug }, { $inc: { seatsTaken: 1 } });
    return reg.toObject();
  }

  const duplicate = memoryStore.registrations.find(
    (r) =>
      r.eventSlug === payload.eventSlug &&
      r.email.toLowerCase() === payload.email.toLowerCase()
  );
  if (duplicate) {
    throw Object.assign(new Error('This email is already registered for this event.'), {
      statusCode: 409,
    });
  }

  const record = {
    _id: `reg-${Date.now()}`,
    ...payload,
    institutionType,
    collegeName,
    eventTitle: event.title,
    customResponses: payload.customResponses || {},
    checkedIn: false,
    createdAt: new Date().toISOString(),
  };
  memoryStore.registrations.push(record);
  event.seatsTaken += 1;
  saveLocalStore();
  return record;
}

export async function getRegistrations(eventSlug) {
  const filter = eventSlug && eventSlug !== 'all' ? { eventSlug } : {};
  if (isDbConnected()) {
    return EventRegistration.find(filter).sort({ createdAt: -1 }).lean();
  }
  return memoryStore.registrations
    .filter((r) => (!filter.eventSlug ? true : r.eventSlug === filter.eventSlug))
    .reverse();
}

export async function toggleRegistrationCheckin(id, checkedIn) {
  if (isDbConnected()) {
    const updated = await EventRegistration.findByIdAndUpdate(
      id,
      { $set: { checkedIn: Boolean(checkedIn) } },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Registration not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.registrations.findIndex((r) => r._id === id);
  if (idx === -1) throw Object.assign(new Error('Registration not found'), { statusCode: 404 });
  memoryStore.registrations[idx] = {
    ...memoryStore.registrations[idx],
    checkedIn: Boolean(checkedIn),
  };
  saveLocalStore();
  return memoryStore.registrations[idx];
}

/* ---------------- Event CRUD ---------------- */

function sanitizeEventPayload(body, isCreate = false) {
  const out = {};
  if (body.title !== undefined) out.title = String(body.title).trim();
  if (body.category !== undefined) out.category = String(body.category).trim();
  if (body.status !== undefined) out.status = body.status === 'past' ? 'past' : 'upcoming';
  if (body.scheduledDate !== undefined) {
    const d = String(body.scheduledDate).trim();
    out.scheduledDate = d;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      out.monthKey = d.slice(0, 7);
    }
  }
  if (body.monthKey !== undefined) out.monthKey = String(body.monthKey).trim();
  if (body.dateLabel !== undefined) out.dateLabel = String(body.dateLabel).trim();
  if (body.timeLabel !== undefined) out.timeLabel = String(body.timeLabel).trim();
  if (body.venue !== undefined) out.venue = String(body.venue).trim();
  if (body.summary !== undefined) out.summary = String(body.summary).trim();
  if (Array.isArray(body.activities)) {
    out.activities = body.activities.map((a) => String(a).trim()).filter(Boolean);
  }
  if (Array.isArray(body.tags)) {
    out.tags = body.tags.map((t) => String(t).trim()).filter(Boolean);
  }
  if (body.membershipScope !== undefined) {
    out.membershipScope = body.membershipScope === 'club_only' ? 'club_only' : 'open';
  }
  if (body.audienceScope !== undefined) {
    out.audienceScope = body.audienceScope === 'uceou_only' ? 'uceou_only' : 'all_colleges';
  }
  if (body.seatsTotal !== undefined) {
    const parsed = Number(body.seatsTotal);
    if (Number.isFinite(parsed) && parsed > 0) out.seatsTotal = Math.round(parsed);
  }
  if (body.registrationUrl !== undefined) {
    const rawReg = String(body.registrationUrl || '').trim();
    if (!rawReg) {
      out.registrationUrl = '';
    } else {
      const cleaned = sanitizeUrl(rawReg, { allowRelative: false });
      if (!cleaned) {
        throw Object.assign(
          new Error('Invalid Google Form URL. Paste a valid link starting with https:// (e.g. https://forms.gle/...).'),
          { statusCode: 400 }
        );
      }
      out.registrationUrl = cleaned;
    }
  }
  if (Array.isArray(body.collectFields)) {
    out.collectFields = body.collectFields.map((f) => ({
      key: String(f.key || f.label || 'field')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_'),
      label: String(f.label || 'Field').trim(),
      type: ['text', 'tel', 'email', 'select'].includes(f.type) ? f.type : 'text',
      required: Boolean(f.required),
      enabled: f.enabled !== false,
      options: Array.isArray(f.options) ? f.options.map((o) => String(o).trim()).filter(Boolean) : [],
    }));
  } else if (isCreate) {
    out.collectFields = structuredClone(DEFAULT_COLLECT_FIELDS);
  }

  return out;
}

export async function createEvent(body) {
  const clean = sanitizeEventPayload(body, true);
  if (!clean.title || !clean.category || !clean.monthKey || !clean.venue || !clean.summary) {
    throw Object.assign(
      new Error('Title, category, month/date, venue, and summary are required.'),
      { statusCode: 400 }
    );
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
    return doc.toObject();
  }
  memoryStore.events.push(newEvent);
  saveLocalStore();
  return newEvent;
}

export async function updateEventBySlug(slug, body) {
  const updates = sanitizeEventPayload(body, false);
  if (Object.keys(updates).length === 0) {
    throw Object.assign(new Error('No update fields were received by the server.'), {
      statusCode: 400,
    });
  }

  if (isDbConnected()) {
    const updated = await Event.findOneAndUpdate(
      { slug },
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.events.findIndex((e) => e.slug === slug);
  if (idx === -1) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  memoryStore.events[idx] = { ...memoryStore.events[idx], ...updates };
  saveLocalStore();
  return memoryStore.events[idx];
}

export async function deleteEventBySlug(slug) {
  if (isDbConnected()) {
    const deleted = await Event.findOneAndDelete({ slug }).lean();
    if (!deleted) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
    return deleted;
  }
  const idx = memoryStore.events.findIndex((e) => e.slug === slug);
  if (idx === -1) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  const [removed] = memoryStore.events.splice(idx, 1);
  saveLocalStore();
  return removed;
}

export async function createContactMessage(payload) {
  if (isDbConnected()) {
    const doc = await ContactMessage.create(payload);
    return doc.toObject();
  }
  const record = {
    _id: `msg-${Date.now()}`,
    ...payload,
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
    const email = String(payload.contactEmail).trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw Object.assign(new Error('Please enter a valid contact email address.'), {
        statusCode: 400,
      });
    }
    patch.contactEmail = email || SEED_SITE_SETTINGS.contactEmail;
  }
  for (const [field, label] of [
    ['instagramUrl', 'Instagram URL'],
    ['linkedinUrl', 'LinkedIn URL'],
    ['defaultRegistrationFormUrl', 'Default Google Form URL'],
  ]) {
    if (payload[field] !== undefined) {
      const raw = String(payload[field] || '').trim();
      if (!raw) {
        patch[field] = '';
      } else {
        const cleaned = sanitizeUrl(raw, { allowRelative: false });
        if (!cleaned) {
          throw Object.assign(
            new Error(`Invalid ${label}. Paste a valid link starting with https://.`),
            { statusCode: 400 }
          );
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
  const filter = {};
  if (!includeDrafts) filter.published = true;
  if (category && category !== 'All') filter.category = category;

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
  if (isDbConnected()) {
    const query = includeDrafts ? { slug } : { slug, published: true };
    return BlogPost.findOne(query).lean();
  }
  return (
    memoryStore.blogs.find(
      (b) => b.slug === slug && (includeDrafts || b.published !== false)
    ) || null
  );
}

export async function createBlogPost(payload) {
  const title = String(payload.title || '').trim();
  const summary = String(payload.summary || '').trim();
  const content = String(payload.content || '').trim();
  if (!title || !summary || !content) {
    throw Object.assign(new Error('Blog title, summary, and article content are required.'), {
      statusCode: 400,
    });
  }

  const slugBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const slug = `${slugBase || 'post'}-${Date.now().toString().slice(-4)}`;

  const doc = {
    slug,
    title,
    category: ['Event Report', 'Technical Writeup', 'Research'].includes(
      payload.category
    )
      ? payload.category
      : 'Event Report',
    authorName: String(payload.authorName || 'Cipher Club Editorial').trim(),
    authorRole: String(payload.authorRole || 'Executive Committee · OUCE').trim(),
    dateLabel:
      String(payload.dateLabel || '').trim() ||
      new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
    coverImage: sanitizeUrl(payload.coverImage, { allowRelative: true, allowDataImage: true }),
    summary,
    content,
    tags: Array.isArray(payload.tags)
      ? payload.tags.map((t) => String(t).trim()).filter(Boolean)
      : [],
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
  const patch = {};
  if (payload.title !== undefined) patch.title = String(payload.title).trim();
  if (payload.category !== undefined) patch.category = String(payload.category).trim();
  if (payload.authorName !== undefined) patch.authorName = String(payload.authorName).trim();
  if (payload.authorRole !== undefined) patch.authorRole = String(payload.authorRole).trim();
  if (payload.dateLabel !== undefined) patch.dateLabel = String(payload.dateLabel).trim();
  if (payload.coverImage !== undefined) {
    patch.coverImage = sanitizeUrl(payload.coverImage, { allowRelative: true, allowDataImage: true });
  }
  if (payload.summary !== undefined) patch.summary = String(payload.summary).trim();
  if (payload.content !== undefined) patch.content = String(payload.content).trim();
  if (Array.isArray(payload.tags)) {
    patch.tags = payload.tags.map((t) => String(t).trim()).filter(Boolean);
  }
  if (payload.published !== undefined) patch.published = Boolean(payload.published);
  if (payload.featured !== undefined) patch.featured = Boolean(payload.featured);

  if (isDbConnected()) {
    const updated = await BlogPost.findOneAndUpdate({ slug }, { $set: patch }, { new: true }).lean();
    if (!updated) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
    return updated;
  }

  const idx = memoryStore.blogs.findIndex((b) => b.slug === slug);
  if (idx === -1) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
  memoryStore.blogs[idx] = { ...memoryStore.blogs[idx], ...patch };
  saveLocalStore();
  return memoryStore.blogs[idx];
}

export async function deleteBlogPost(slug) {
  if (isDbConnected()) {
    const deleted = await BlogPost.findOneAndDelete({ slug }).lean();
    if (!deleted) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
    return deleted;
  }

  const idx = memoryStore.blogs.findIndex((b) => b.slug === slug);
  if (idx === -1) throw Object.assign(new Error('Blog post not found'), { statusCode: 404 });
  const [removed] = memoryStore.blogs.splice(idx, 1);
  saveLocalStore();
  return removed;
}
