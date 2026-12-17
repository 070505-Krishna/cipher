import { Router } from 'express';
import { signAuthToken, verifyAuthToken } from '../utils/auth.js';
import {
  authenticateExecutive,
  authenticateMember,
  cancelMemberRegistration,
  changeExecutivePassword,
  createAnnouncement,
  createContactMessage,
  createCtfChallenge,
  createEvent,
  createEventRegistration,
  createExecutiveAccount,
  createGalleryItem,
  createMemberApplication,
  createTeamMember,
  deleteAnnouncement,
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
  updateSiteSettings,
  updateTeamMember,
  verifyCtfFlag,
  createBlogPost,
  deleteBlogPost,
} from '../services/dataStore.js';

const router = Router();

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

function getBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

async function requireCommitteeAuth(req, res, next) {
  const token = getBearerToken(req);
  const claims = verifyAuthToken(token);
  if (!claims || claims.scope !== 'executive') {
    return res.status(401).json({
      error: 'Executive sign-in required. Please log in with your Executive ID and password.',
    });
  }
  const activeOfficer = await getActiveExecutive(claims.userId);
  if (!activeOfficer) {
    return res.status(401).json({
      error: 'This Executive account is inactive or no longer authorized.',
    });
  }
  req.officer = activeOfficer;
  return next();
}

function requireMemberAuth(req, res, next) {
  const token = getBearerToken(req);
  const claims = verifyAuthToken(token);
  if (!claims || claims.scope !== 'member') {
    return res.status(401).json({
      error: 'Member sign-in required.',
    });
  }
  req.memberEmail = claims.email;
  return next();
}

router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    club: 'Cipher Club — OUCE',
    database: isDbConnected() ? 'mongodb' : 'json-file-persistence',
    timestamp: new Date().toISOString(),
  });
});

router.get('/portal/overview', async (_req, res, next) => {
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

router.get('/settings', async (_req, res, next) => {
  try {
    const settings = await getSiteSettings();
    res.json({ settings });
  } catch (error) {
    next(error);
  }
});

router.get('/blogs', async (req, res, next) => {
  try {
    const posts = await getBlogPosts({ category: req.query.category, includeDrafts: false });
    res.json({ posts });
  } catch (error) {
    next(error);
  }
});

router.get('/blogs/:slug', async (req, res, next) => {
  try {
    const post = await getBlogPostBySlug(req.params.slug, false);
    if (!post) return res.status(404).json({ error: 'Blog post not found.' });
    return res.json({ post });
  } catch (error) {
    return next(error);
  }
});

router.get('/events', async (req, res, next) => {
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
    const {
      eventSlug,
      fullName,
      institutionType,
      collegeName,
      rollNumber,
      email,
      branch,
      yearOfStudy,
      customResponses,
    } = req.body || {};

    if (!eventSlug || !fullName || !rollNumber || !email || !branch || !yearOfStudy) {
      return res.status(400).json({ error: 'All required registration fields must be filled.' });
    }

    const registration = await createEventRegistration({
      eventSlug: String(eventSlug).trim(),
      fullName: String(fullName).trim(),
      institutionType: institutionType === 'other_college' ? 'other_college' : 'uceou',
      collegeName: collegeName ? String(collegeName).trim() : '',
      rollNumber: String(rollNumber).trim(),
      email: String(email).trim().toLowerCase(),
      branch: String(branch).trim(),
      yearOfStudy: String(yearOfStudy).trim(),
      customResponses: customResponses && typeof customResponses === 'object' ? customResponses : {},
    });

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

router.get('/team', async (_req, res, next) => {
  try {
    const members = await getTeamMembers();
    res.json({ patronage: getPatronage(), members });
  } catch (error) {
    next(error);
  }
});

router.get('/announcements', async (_req, res, next) => {
  try {
    const announcements = await getAnnouncements();
    res.json({ announcements });
  } catch (error) {
    next(error);
  }
});

router.get('/gallery', async (req, res, next) => {
  try {
    const items = await getGalleryItems({ category: req.query.category });
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

router.get('/resources', async (req, res, next) => {
  try {
    const { track, level } = req.query;
    const resources = await getResources({ track, level });
    res.json({ resources });
  } catch (error) {
    next(error);
  }
});

router.get('/ctf', async (_req, res, next) => {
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
    const result = await verifyCtfFlag(String(challengeId), String(flag));
    if (!result.found) {
      return res.status(404).json({ error: 'Challenge not found.' });
    }
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

/* ---------------- Member Application & Member Auth ---------------- */

router.post('/members/apply', publicWriteRateLimiter, async (req, res, next) => {
  try {
    const {
      fullName,
      rollNumber,
      branch,
      yearOfStudy,
      email,
      password,
      phone,
      githubOrHandle,
      preferredTrack,
      experienceLevel,
      motivation,
    } = req.body || {};

    if (
      !fullName ||
      !rollNumber ||
      !branch ||
      !yearOfStudy ||
      !email ||
      !password ||
      !preferredTrack ||
      !motivation
    ) {
      return res.status(400).json({ error: 'Please complete all required application fields including password.' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const application = await createMemberApplication({
      fullName: String(fullName).trim(),
      rollNumber: String(rollNumber).trim(),
      branch: String(branch).trim(),
      yearOfStudy: String(yearOfStudy).trim(),
      email: String(email).trim().toLowerCase(),
      password: String(password),
      phone: String(phone || '').trim(),
      githubOrHandle: String(githubOrHandle || '').trim(),
      preferredTrack: String(preferredTrack).trim(),
      experienceLevel: experienceLevel || 'Beginner',
      motivation: String(motivation).trim(),
    });

    return res.status(201).json({
      message:
        'Application submitted! Sign in to the Member Portal using your Email/Roll No. and password.',
      application,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.post('/member/login', loginRateLimiter, async (req, res, next) => {
  try {
    const identifier = req.body?.identifier || req.body?.email || req.body?.rollNumber;
    const secret = req.body?.password || req.body?.rollNumber;
    const session = await authenticateMember(identifier, secret);
    const token = signAuthToken({
      scope: 'member',
      email: session.member.email,
      rollNumber: session.member.rollNumber,
    });
    return res.json({ ...session, token });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.get('/member/me', requireMemberAuth, async (req, res, next) => {
  try {
    const session = await findMemberByEmail(req.memberEmail);
    return res.json(session);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.patch('/member/profile', requireMemberAuth, async (req, res, next) => {
  try {
    const member = await updateMemberProfile(req.memberEmail, req.body || {});
    return res.json({ member, message: 'Member profile updated.' });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.delete('/member/registrations/:eventSlug', requireMemberAuth, async (req, res, next) => {
  try {
    const removed = await cancelMemberRegistration(req.params.eventSlug, req.memberEmail);
    return res.json({ removed, message: 'Event registration cancelled.' });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

/* ---------------- Executive Portal Auth & Management ---------------- */

router.post('/committee/login', loginRateLimiter, async (req, res, next) => {
  try {
    const { userId, password } = req.body || {};
    const officer = await authenticateExecutive(userId, password);
    const token = signAuthToken({
      scope: 'executive',
      userId: officer.userId,
      name: officer.name,
      role: officer.role,
      photoUrl: officer.photoUrl || '',
    });
    return res.json({ authenticated: true, officer, token });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    return next(error);
  }
});

router.get('/committee/me', requireCommitteeAuth, (req, res) => {
  res.json({
    officer: req.officer,
    database: isDbConnected() ? 'mongodb' : 'json-file-persistence',
  });
});

router.get('/committee/accounts', requireCommitteeAuth, async (_req, res, next) => {
  try {
    const accounts = await listExecutiveAccounts();
    return res.json({ accounts, auditLog: getAuditLogs() });
  } catch (error) {
    return next(error);
  }
});

router.post('/committee/accounts', requireCommitteeAuth, async (req, res, next) => {
  try {
    const account = await createExecutiveAccount(req.body || {});
    recordAuditEntry(req.officer, 'Created executive account', account.userId);
    return res.status(201).json({ account, message: 'Executive account created.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.patch('/committee/accounts/:userId', requireCommitteeAuth, async (req, res, next) => {
  try {
    const account = await updateExecutiveAccount(req.params.userId, req.body || {});
    recordAuditEntry(req.officer, 'Updated executive account', account.userId);
    return res.json({ account, message: 'Executive account updated.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/committee/change-password', requireCommitteeAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    await changeExecutivePassword(req.officer.userId, currentPassword, newPassword);
    recordAuditEntry(req.officer, 'Changed own password', req.officer.userId);
    return res.json({ message: 'Your password has been updated.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/committee/events', requireCommitteeAuth, async (req, res, next) => {
  try {
    const created = await createEvent(req.body || {});
    recordAuditEntry(req.officer, 'Created event', created.title);
    return res.status(201).json({ event: created, message: 'Event created on calendar.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.patch('/committee/events/:slug', requireCommitteeAuth, async (req, res, next) => {
  try {
    const updated = await updateEventBySlug(req.params.slug, req.body || {});
    recordAuditEntry(req.officer, 'Updated event', updated.title);
    return res.json({ event: updated, message: 'Event updated and synced to calendar.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.delete('/committee/events/:slug', requireCommitteeAuth, async (req, res, next) => {
  try {
    const removed = await deleteEventBySlug(req.params.slug);
    recordAuditEntry(req.officer, 'Deleted event', removed.title);
    return res.json({ event: removed, message: 'Event deleted from calendar.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.get('/committee/ctf', requireCommitteeAuth, async (_req, res, next) => {
  try {
    const challenges = await getAllCtfChallenges();
    return res.json({ challenges });
  } catch (error) {
    return next(error);
  }
});

router.post('/committee/ctf', requireCommitteeAuth, async (req, res, next) => {
  try {
    const challenge = await createCtfChallenge(req.body || {});
    recordAuditEntry(req.officer, 'Published CTF challenge', challenge.title);
    return res.status(201).json({ challenge, message: 'CTF challenge published.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.patch('/committee/ctf/:id', requireCommitteeAuth, async (req, res, next) => {
  try {
    const challenge = await updateCtfChallenge(req.params.id, req.body || {});
    recordAuditEntry(req.officer, 'Updated CTF challenge', challenge.title);
    return res.json({ challenge, message: 'CTF challenge updated.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.delete('/committee/ctf/:id', requireCommitteeAuth, async (req, res, next) => {
  try {
    const removed = await deleteCtfChallenge(req.params.id);
    recordAuditEntry(req.officer, 'Deleted CTF challenge', removed.title);
    return res.json({ challenge: removed, message: 'CTF challenge removed.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.get('/committee/registrations', requireCommitteeAuth, async (req, res, next) => {
  try {
    const registrations = await getRegistrations(req.query.eventSlug);
    return res.json({ registrations });
  } catch (error) {
    return next(error);
  }
});

router.patch('/committee/registrations/:id/checkin', requireCommitteeAuth, async (req, res, next) => {
  try {
    const registration = await toggleRegistrationCheckin(req.params.id, req.body?.checkedIn);
    recordAuditEntry(
      req.officer,
      registration.checkedIn ? 'Checked in attendee' : 'Unchecked attendee',
      registration.fullName
    );
    return res.json({ registration });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.get('/committee/applications', requireCommitteeAuth, async (_req, res, next) => {
  try {
    const applications = await getMemberApplications();
    return res.json({ applications });
  } catch (error) {
    return next(error);
  }
});

router.patch('/committee/applications/:id', requireCommitteeAuth, async (req, res, next) => {
  try {
    const application = await updateMemberApplicationStatus(req.params.id, req.body?.status);
    recordAuditEntry(
      req.officer,
      `Set application ${application.status}`,
      application.fullName
    );
    return res.json({ application });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/committee/announcements', requireCommitteeAuth, async (req, res, next) => {
  try {
    if (!req.body?.title || !req.body?.summary) {
      return res.status(400).json({ error: 'Announcement title and summary are required.' });
    }
    const announcement = await createAnnouncement(req.body);
    recordAuditEntry(req.officer, 'Published notice', announcement.title);
    return res.status(201).json({ announcement });
  } catch (error) {
    return next(error);
  }
});

router.delete('/committee/announcements/:id', requireCommitteeAuth, async (req, res, next) => {
  try {
    const removed = await deleteAnnouncement(req.params.id);
    recordAuditEntry(req.officer, 'Removed notice', removed.title);
    return res.json({ announcement: removed });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/committee/team', requireCommitteeAuth, async (req, res, next) => {
  try {
    const member = await createTeamMember(req.body || {});
    recordAuditEntry(req.officer, 'Added team member', member.name);
    return res.status(201).json({ member, message: 'Team member added.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.patch('/committee/team/:orderOrName', requireCommitteeAuth, async (req, res, next) => {
  try {
    const member = await updateTeamMember(req.params.orderOrName, req.body || {});
    recordAuditEntry(req.officer, 'Updated team member', member.name);
    return res.json({ member });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.delete('/committee/team/:order', requireCommitteeAuth, async (req, res, next) => {
  try {
    const removed = await deleteTeamMember(req.params.order);
    recordAuditEntry(req.officer, 'Removed team member', removed.name);
    return res.json({ member: removed, message: 'Team member removed.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/committee/gallery', requireCommitteeAuth, async (req, res, next) => {
  try {
    const item = await createGalleryItem(req.body || {});
    recordAuditEntry(req.officer, 'Added gallery photo', item.title);
    return res.status(201).json({ item, message: 'Photo added to Gallery.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.delete('/committee/gallery/:id', requireCommitteeAuth, async (req, res, next) => {
  try {
    const removed = await deleteGalleryItem(req.params.id);
    recordAuditEntry(req.officer, 'Removed gallery photo', removed.title);
    return res.json({ item: removed, message: 'Photo removed from Gallery.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.patch('/committee/settings', requireCommitteeAuth, async (req, res, next) => {
  try {
    const settings = await updateSiteSettings(req.body || {});
    recordAuditEntry(req.officer, 'Updated site settings & links', settings.contactEmail);
    return res.json({ settings, message: 'Site contact & social links updated.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.get('/committee/blogs', requireCommitteeAuth, async (_req, res, next) => {
  try {
    const posts = await getBlogPosts({ includeDrafts: true });
    return res.json({ posts });
  } catch (error) {
    return next(error);
  }
});

router.post('/committee/blogs', requireCommitteeAuth, async (req, res, next) => {
  try {
    const post = await createBlogPost({
      ...req.body,
      authorName: req.body?.authorName || req.officer.name,
      authorRole: req.body?.authorRole || req.officer.role,
    });
    recordAuditEntry(req.officer, 'Published blog post', post.title);
    return res.status(201).json({ post, message: 'Blog post published.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.patch('/committee/blogs/:slug', requireCommitteeAuth, async (req, res, next) => {
  try {
    const post = await updateBlogPost(req.params.slug, req.body || {});
    recordAuditEntry(req.officer, 'Updated blog post', post.title);
    return res.json({ post, message: 'Blog post updated.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.delete('/committee/blogs/:slug', requireCommitteeAuth, async (req, res, next) => {
  try {
    const removed = await deleteBlogPost(req.params.slug);
    recordAuditEntry(req.officer, 'Deleted blog post', removed.title);
    return res.json({ post: removed, message: 'Blog post deleted.' });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ error: error.message });
    return next(error);
  }
});

router.post('/contact', publicWriteRateLimiter, async (req, res, next) => {
  try {
    const { name, email, subject, message } = req.body || {};
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ error: 'All contact fields are required.' });
    }
    const saved = await createContactMessage({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      subject: String(subject).trim(),
      message: String(message).trim(),
    });
    return res.status(201).json({
      message: 'Message sent to the Cipher Club OUCE coordinators.',
      contact: saved,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
