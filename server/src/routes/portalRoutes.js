import crypto from 'node:crypto';
import { Router } from 'express';
import { signAuthToken, verifyAuthToken } from '../utils/auth.js';
import {
  authenticateExecutive,
  authenticateMember,
  cancelMemberRegistration,
  changeExecutivePassword,
  changeExecutiveUserId,
  createAnnouncement,
  createBlogPost,
  createContactMessage,
  createCtfChallenge,
  createEvent,
  createEventRegistration,
  createExecutiveAccount,
  createGalleryItem,
  createTeamMember,
  deleteAnnouncement,
  deleteBlogPost,
  deleteCtfChallenge,
  deleteEventBySlug,
  deleteGalleryItem,
  deleteTeamMember,
  findMemberByEmail,
  getActiveExecutive,
  getAllCtfChallenges,
  getAnnouncements,
  getAuditLogs,
  getBlogPostBySlug,
  getBlogPosts,
  getEvents,
  getGalleryItems,
  getLeaderboard,
  getMemberApplications,
  getPatronage,
  getPublicCtfChallenges,
  getRegistrations,
  getResources,
  getSiteSettings,
  getTeamMembers,
  isDbConnected,
  listExecutiveAccounts,
  recordAuditEntry,
  toggleRegistrationCheckin,
  updateBlogPost,
  updateCtfChallenge,
  updateEventBySlug,
  updateExecutiveAccount,
  updateMemberApplicationStatus,
  updateMemberProfile,
  updateRegistrationPaymentStatus,
  updateSiteSettings,
  updateTeamMember,
  verifyCtfFlag,
} from '../services/dataStore.js';

const router = Router();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function getRequestContext(req) {
  return {
    ip: req.ip || req.socket?.remoteAddress || 'unknown',
    userAgent: String(req.get('user-agent') || '').slice(0, 220),
  };
}

function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ error: message });
    }
    recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    return next();
  };
}

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
});

const publicWriteRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'Too many requests from this IP. Please slow down and try again shortly.',
});

const publicReadRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  message: 'Too many requests from this IP. Please slow down and try again shortly.',
});

const committeeRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Too many portal requests. Please wait a moment and try again.',
});

function getBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

function signExecutiveToken(officer) {
  return signAuthToken({
    scope: 'executive',
    userId: officer.userId,
    name: officer.name,
    role: officer.role,
    photoUrl: officer.photoUrl || '',
    tokenVersion: officer.tokenVersion || 0,
  });
}

async function requireCommitteeAuth(req, res, next) {
  try {
    const token = getBearerToken(req);
    const claims = verifyAuthToken(token);
    if (!claims || claims.scope !== 'executive') {
      return res.status(401).json({
        error: 'Executive sign-in required. Please log in with your Executive ID and password.',
      });
    }
    const activeOfficer = await getActiveExecutive(claims.userId, claims.tokenVersion ?? 0);
    if (!activeOfficer) {
      return res.status(401).json({
        error: 'This Executive session is inactive, expired, or has been revoked.',
      });
    }
    req.officer = activeOfficer;
    return next();
  } catch (error) {
    return next(error);
  }
}

function requirePasswordChanged(req, res, next) {
  if (req.officer?.mustChangePassword) {
    return res.status(403).json({
      error: 'You must change your temporary password before accessing portal operations.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
  }
  return next();
}

function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    if (!req.officer || !allowedRoles.includes(req.officer.role)) {
      await recordAuditEntry(
        req.officer,
        'Blocked unauthorized role action',
        `${req.method} ${req.originalUrl}`,
        { ...getRequestContext(req), outcome: 'blocked' }
      );
      return res.status(403).json({
        error: 'Insufficient role permissions for this action.',
      });
    }
    return next();
  };
}

async function requireMemberAuth(req, res, next) {
  try {
    const token = getBearerToken(req);
    const claims = verifyAuthToken(token);
    if (!claims || claims.scope !== 'member') {
      return res.status(401).json({
        error: 'Member sign-in required.',
      });
    }
    const session = await findMemberByEmail(claims.email, claims.tokenVersion ?? 0);
    req.memberEmail = session.member.email;
    req.memberSession = session;
    return next();
  } catch (error) {
    if (error.statusCode === 401 || error.statusCode === 404) {
      return res.status(401).json({ error: 'Member session is invalid or expired.' });
    }
    return next(error);
  }
}

function resolveCtfIdentity(req) {
  const token = getBearerToken(req);
  const claims = verifyAuthToken(token);
  if (claims?.scope === 'member' && claims.email) {
    return `member:${String(claims.email).toLowerCase()}`;
  }
  if (claims?.scope === 'executive' && claims.userId) {
    return `exec:${String(claims.userId).toLowerCase()}`;
  }
  const { ip, userAgent } = getRequestContext(req);
  const uaHash = crypto.createHash('sha256').update(userAgent).digest('hex').slice(0, 12);
  return `ip:${ip}|ua:${uaHash}`;
}

/* ---------------- Public Routes ---------------- */

router.get('/health', publicReadRateLimiter, (_req, res) => {
  res.json({
    status: 'ok',
    club: 'Cipher Club — OUCE',
    database: isDbConnected() ? 'mongodb' : 'json-file-persistence',
    timestamp: new Date().toISOString(),
  });
});

router.get('/portal/overview', publicReadRateLimiter, async (_req, res, next) => {
  try {
    const [events, announcements, challenges, siteSettings] = await Promise.all([
      getEvents({ status: 'upcoming' }),
      getAnnouncements(),
      getPublicCtfChallenges(),
      getSiteSettings(),
    ]);

    res.json({
      club: {
        name: 'CIPHER CLUB',
        college: 'University College of Engineering, Osmania University (OUCE)',
        tagline: 'OWN THE CODE.',
        motto: 'Learn · Practice · Compete',
      },
      stats: {
        securityTracks: 6,
        upcomingEvents: events.length,
        practiceChallenges: challenges.length,
        activeWings: 'Red · Blue · Crypto · DFIR',
      },
      featuredEvents: events.slice(0, 3),
      announcements: announcements.slice(0, 3),
      patronage: getPatronage(),
      siteSettings,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/settings', publicReadRateLimiter, async (_req, res, next) => {
  try {
    const settings = await getSiteSettings();
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});

router.get('/blogs', publicReadRateLimiter, async (req, res, next) => {
  try {
    const posts = await getBlogPosts({ category: req.query.category, includeDrafts: false });
    res.json({ posts });
  } catch (error) {
    next(error);
  }
});

router.get('/blogs/:slug', publicReadRateLimiter, async (req, res, next) => {
  try {
    const post = await getBlogPostBySlug(req.params.slug, false);
    if (!post) return res.status(404).json({ error: 'Blog post not found.' });
    return res.json({ post });
  } catch (error) {
    return next(error);
  }
});

router.get('/events', publicReadRateLimiter, async (req, res, next) => {
  try {
    const { category, status } = req.query;
    const events = await getEvents({ category, status });
    res.json({ events });
  } catch (error) {
    next(error);
  }
});

router.post('/registrations', publicWriteRateLimiter, async (req, res, next) => {
  try {
    const registration = await createEventRegistration(req.body || {});
    return res.status(201).json({
      message: 'Registration confirmed for this Cipher Club event.',
      registration,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.get('/team', publicReadRateLimiter, async (_req, res, next) => {
  try {
    const members = await getTeamMembers();
    res.json({ patronage: getPatronage(), members });
  } catch (error) {
    next(error);
  }
});

router.get('/announcements', publicReadRateLimiter, async (_req, res, next) => {
  try {
    const announcements = await getAnnouncements();
    res.json({ announcements });
  } catch (error) {
    next(error);
  }
});

router.get('/gallery', publicReadRateLimiter, async (req, res, next) => {
  try {
    const items = await getGalleryItems({ category: req.query.category });
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

router.get('/resources', publicReadRateLimiter, async (req, res, next) => {
  try {
    const { track, level } = req.query;
    const resources = await getResources({ track, level });
    res.json({ resources });
  } catch (error) {
    next(error);
  }
});

router.get('/ctf', publicReadRateLimiter, async (_req, res, next) => {
  try {
    const challenges = await getPublicCtfChallenges();
    res.json({
      challenges,
      leaderboard: getLeaderboard(),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/ctf/verify', publicWriteRateLimiter, async (req, res, next) => {
  try {
    const { challengeId, flag } = req.body || {};
    if (!challengeId || !flag) {
      return res.status(400).json({ error: 'Challenge ID and flag are required.' });
    }
    const identity = resolveCtfIdentity(req);
    const result = await verifyCtfFlag(challengeId, flag, identity);
    if (result.throttled) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many incorrect flag attempts for this challenge. Please wait ${result.retryAfterSeconds}s before trying again.`,
      });
    }
    if (!result.found) {
      return res.status(404).json({ error: 'Challenge not found.' });
    }
    return res.json({
      found: result.found,
      correct: result.correct,
      points: result.points,
      title: result.title,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

/* ---------------- Member Application & Member Auth ---------------- */

router.post('/members/apply', publicWriteRateLimiter, (_req, res) => {
  return res.status(503).json({
    error: 'Student membership applications are currently closed and will open in the upcoming recruitment cycle.',
  });
});

router.post('/member/login', loginRateLimiter, async (req, res, next) => {
  try {
    const identifier = req.body?.identifier || req.body?.email || req.body?.rollNumber;
    const password = req.body?.password;
    const session = await authenticateMember(identifier, password, getRequestContext(req));
    const token = signAuthToken({
      scope: 'member',
      email: session.member.email,
      rollNumber: session.member.rollNumber,
      tokenVersion: session.tokenVersion || 0,
    });
    return res.json({ member: session.member, registrations: session.registrations, token });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.get('/member/me', publicReadRateLimiter, requireMemberAuth, (req, res) => {
  return res.json(req.memberSession);
});

router.patch('/member/profile', publicWriteRateLimiter, requireMemberAuth, async (req, res, next) => {
  try {
    const member = await updateMemberProfile(req.memberEmail, req.body || {});
    await recordAuditEntry(
      { name: member.fullName, role: 'Member', email: member.email },
      'Updated member profile',
      member.email,
      getRequestContext(req)
    );
    return res.json({ member, message: 'Member profile updated.' });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.delete(
  '/member/registrations/:eventSlug',
  publicWriteRateLimiter,
  requireMemberAuth,
  async (req, res, next) => {
    try {
      const removed = await cancelMemberRegistration(req.params.eventSlug, req.memberEmail);
      await recordAuditEntry(
        { name: req.memberEmail, role: 'Member', email: req.memberEmail },
        'Cancelled own event registration',
        req.params.eventSlug,
        getRequestContext(req)
      );
      return res.json({ removed, message: 'Event registration cancelled.' });
    } catch (error) {
      if (error.statusCode) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      return next(error);
    }
  }
);

/* ---------------- Executive Portal Auth & RBAC Management ---------------- */

router.post('/committee/login', loginRateLimiter, async (req, res, next) => {
  try {
    const { userId, password } = req.body || {};
    const officer = await authenticateExecutive(userId, password, getRequestContext(req));
    const token = signExecutiveToken(officer);
    return res.json({ authenticated: true, officer, token });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.use('/committee', committeeRateLimiter);

router.get('/committee/me', requireCommitteeAuth, (req, res) => {
  res.json({
    officer: req.officer,
    database: isDbConnected() ? 'mongodb' : 'json-file-persistence',
  });
});

router.post('/committee/change-password', requireCommitteeAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const updatedOfficer = await changeExecutivePassword(
      req.officer.userId,
      currentPassword,
      newPassword
    );
    const token = signExecutiveToken(updatedOfficer);
    await recordAuditEntry(
      updatedOfficer,
      'Changed own password',
      updatedOfficer.userId,
      getRequestContext(req)
    );
    return res.json({
      message: 'Your password has been updated.',
      officer: updatedOfficer,
      token,
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post(
  '/committee/change-userid',
  requireCommitteeAuth,
  requirePasswordChanged,
  async (req, res, next) => {
    try {
      const { currentPassword, newUserId } = req.body || {};
      const previousId = req.officer.userId;
      const updatedOfficer = await changeExecutiveUserId(
        previousId,
        newUserId,
        currentPassword
      );
      const token = signExecutiveToken(updatedOfficer);
      await recordAuditEntry(
        updatedOfficer,
        'Changed own User ID',
        `${previousId} -> ${updatedOfficer.userId}`,
        getRequestContext(req)
      );
      return res.json({
        message: 'Your Executive User ID has been updated.',
        officer: updatedOfficer,
        token,
      });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.get(
  '/committee/accounts',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (_req, res, next) => {
    try {
      const [accounts, auditLog] = await Promise.all([
        listExecutiveAccounts(),
        getAuditLogs(100),
      ]);
      return res.json({ accounts, auditLog });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  '/committee/accounts',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const account = await createExecutiveAccount(req.body || {}, req.officer);
      await recordAuditEntry(
        req.officer,
        'Created executive account',
        `${account.userId} (${account.role})`,
        getRequestContext(req)
      );
      return res.status(201).json({ account, message: 'Executive account created.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/accounts/:userId',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const account = await updateExecutiveAccount(req.params.userId, req.body || {}, req.officer);
      await recordAuditEntry(
        req.officer,
        'Updated executive account',
        account.userId,
        getRequestContext(req)
      );
      return res.json({ account, message: 'Executive account updated.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.post(
  '/committee/events',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const created = await createEvent(req.body || {});
      await recordAuditEntry(req.officer, 'Created event', created.title, getRequestContext(req));
      return res.status(201).json({ event: created, message: 'Event created on calendar.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/events/:slug',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const updated = await updateEventBySlug(req.params.slug, req.body || {});
      await recordAuditEntry(req.officer, 'Updated event', updated.title, getRequestContext(req));
      return res.json({ event: updated, message: 'Event updated and synced to calendar.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.delete(
  '/committee/events/:slug',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const removed = await deleteEventBySlug(req.params.slug);
      await recordAuditEntry(req.officer, 'Deleted event', removed.title, getRequestContext(req));
      return res.json({ event: removed, message: 'Event deleted from calendar.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.get(
  '/committee/ctf',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary', 'Technical Head'),
  async (_req, res, next) => {
    try {
      const challenges = await getAllCtfChallenges();
      return res.json({ challenges });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  '/committee/ctf',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary', 'Technical Head'),
  async (req, res, next) => {
    try {
      const challenge = await createCtfChallenge(req.body || {});
      await recordAuditEntry(
        req.officer,
        'Published CTF challenge',
        challenge.title,
        getRequestContext(req)
      );
      return res.status(201).json({ challenge, message: 'CTF challenge published.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/ctf/:id',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary', 'Technical Head'),
  async (req, res, next) => {
    try {
      const challenge = await updateCtfChallenge(req.params.id, req.body || {});
      await recordAuditEntry(
        req.officer,
        'Updated CTF challenge',
        challenge.title,
        getRequestContext(req)
      );
      return res.json({ challenge, message: 'CTF challenge updated.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.delete(
  '/committee/ctf/:id',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const removed = await deleteCtfChallenge(req.params.id);
      await recordAuditEntry(
        req.officer,
        'Deleted CTF challenge',
        removed.title,
        getRequestContext(req)
      );
      return res.json({ challenge: removed, message: 'CTF challenge removed.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.get(
  '/committee/registrations',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const registrations = await getRegistrations(req.query.eventSlug);
      return res.json({ registrations });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/committee/registrations/:id/checkin',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const registration = await toggleRegistrationCheckin(req.params.id, req.body?.checkedIn);
      await recordAuditEntry(
        req.officer,
        registration.checkedIn ? 'Checked in attendee' : 'Unchecked attendee',
        registration.fullName || registration.email || registration.rollNumber,
        getRequestContext(req)
      );
      return res.json({ registration });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/registrations/:id/payment',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const registration = await updateRegistrationPaymentStatus(
        req.params.id,
        req.body || {},
        req.officer
      );
      await recordAuditEntry(
        req.officer,
        `Marked payment ${registration.paymentStatus}`,
        registration.fullName || registration.email || registration.rollNumber,
        getRequestContext(req)
      );
      return res.json({ registration });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.get(
  '/committee/applications',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (_req, res, next) => {
    try {
      const applications = await getMemberApplications();
      return res.json({ applications });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/committee/applications/:id',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (req, res, next) => {
    try {
      const application = await updateMemberApplicationStatus(req.params.id, req.body?.status);
      await recordAuditEntry(
        req.officer,
        `Set application ${application.status}`,
        application.fullName,
        getRequestContext(req)
      );
      return res.json({ application });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.post(
  '/committee/announcements',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (req, res, next) => {
    try {
      const announcement = await createAnnouncement(req.body || {});
      await recordAuditEntry(
        req.officer,
        'Published notice',
        announcement.title,
        getRequestContext(req)
      );
      return res.status(201).json({ announcement });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.delete(
  '/committee/announcements/:id',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (req, res, next) => {
    try {
      const removed = await deleteAnnouncement(req.params.id);
      await recordAuditEntry(req.officer, 'Removed notice', removed.title, getRequestContext(req));
      return res.json({ announcement: removed });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.post(
  '/committee/team',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (req, res, next) => {
    try {
      const member = await createTeamMember(req.body || {});
      await recordAuditEntry(
        req.officer,
        'Added team member',
        member.name,
        getRequestContext(req)
      );
      return res.status(201).json({ member, message: 'Team member added.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/team/:orderOrName',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (req, res, next) => {
    try {
      const member = await updateTeamMember(req.params.orderOrName, req.body || {});
      await recordAuditEntry(
        req.officer,
        'Updated team member',
        member.name,
        getRequestContext(req)
      );
      return res.json({ member });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.delete(
  '/committee/team/:order',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary', 'Vice President', 'General Secretary'),
  async (req, res, next) => {
    try {
      const removed = await deleteTeamMember(req.params.order);
      await recordAuditEntry(
        req.officer,
        'Removed team member',
        removed.name,
        getRequestContext(req)
      );
      return res.json({ member: removed, message: 'Team member removed.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.post(
  '/committee/gallery',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary', 'Student Coordinator'),
  async (req, res, next) => {
    try {
      const item = await createGalleryItem(req.body || {});
      await recordAuditEntry(
        req.officer,
        'Added gallery photo',
        item.title,
        getRequestContext(req)
      );
      return res.status(201).json({ item, message: 'Photo added to Gallery.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.delete(
  '/committee/gallery/:id',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const removed = await deleteGalleryItem(req.params.id);
      await recordAuditEntry(
        req.officer,
        'Removed gallery photo',
        removed.title,
        getRequestContext(req)
      );
      return res.json({ item: removed, message: 'Photo removed from Gallery.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/settings',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const settings = await updateSiteSettings(req.body || {});
      await recordAuditEntry(
        req.officer,
        'Updated site settings & links',
        settings.contactEmail,
        getRequestContext(req)
      );
      return res.json({ settings, message: 'Site contact & social links updated.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.get(
  '/committee/blogs',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (_req, res, next) => {
    try {
      const posts = await getBlogPosts({ includeDrafts: true });
      return res.json({ posts });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  '/committee/blogs',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const post = await createBlogPost({
        ...(req.body || {}),
        authorName: req.officer.name,
        authorRole: req.officer.role,
      });
      await recordAuditEntry(req.officer, 'Published blog post', post.title, getRequestContext(req));
      return res.status(201).json({ post, message: 'Blog post published.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.patch(
  '/committee/blogs/:slug',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Vice President', 'General Secretary', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const post = await updateBlogPost(req.params.slug, req.body || {});
      await recordAuditEntry(req.officer, 'Updated blog post', post.title, getRequestContext(req));
      return res.json({ post, message: 'Blog post updated.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.delete(
  '/committee/blogs/:slug',
  requireCommitteeAuth,
  requirePasswordChanged,
  requireRole('President', 'Technical Secretary'),
  async (req, res, next) => {
    try {
      const removed = await deleteBlogPost(req.params.slug);
      await recordAuditEntry(req.officer, 'Deleted blog post', removed.title, getRequestContext(req));
      return res.json({ post: removed, message: 'Blog post deleted.' });
    } catch (error) {
      if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
      return next(error);
    }
  }
);

router.post('/contact', publicWriteRateLimiter, async (req, res, next) => {
  try {
    const saved = await createContactMessage(req.body || {});
    return res.status(201).json({
      message: 'Message sent to the Cipher Club OUCE coordinators.',
      contact: saved,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

export default router;
