import express from 'express';
import { randomUUID } from 'node:crypto';
import { demoMode, permittedIdentity } from '../config/security.js';
import bcrypt from 'bcryptjs';
import { initFirebase } from '../config/firebase.js';
import { ensureSeeded, findOne, getById, list, upsert, update, appendSystemLog } from '../data/store.js';
import { DEFAULT_RESUME_BUILDER } from '../data/seedData.js';
import {
  optionalAuth,
  requireAuth,
  getRoleAvatar,
  sanitizeUser,
  signToken
} from '../middleware/auth.js';
import { normalizePhone, sendEmail, sendOtp, verifyOtp } from '../services/notificationService.js';
import { indexCandidate } from '../services/searchService.js';

const router = express.Router();

const SELF_SIGNUP_ROLES = ['candidate', 'recruiter'];
const DEMO_ROLES = ['candidate', 'recruiter', 'admin'];

function normalizeSignupRole(role) {
  return SELF_SIGNUP_ROLES.includes(role) ? role : 'candidate';
}

function defaultTitleForRole(role) {
  if (role === 'recruiter') return 'Senior Talent Acquisition Partner';
  if (role === 'admin') return 'Platform Super Admin';
  return 'Fullstack Software Architect';
}

async function provisionCandidateProfile(user) {
  const existing = await getById('candidate_profiles', `prof-${user.id}`);
  if (existing) return existing;

  const profile = {
    id: `prof-${user.id}`,
    userId: user.id,
    name: user.name,
    title: user.title || 'Jobify Seeker',
    email: user.email,
    phone: user.phone || '',
    avatar: user.avatar,
    avatarUrl: user.avatar,
    workPreference: 'hybrid',
    preferredLocation: 'Bengaluru, India',
    location: 'Bengaluru, India',
    locationRadiusKm: 50,
    expectedSalary: 0,
    experienceYears: 1,
    experience: '1 Year',
    searchable: true,
    skills: ['JavaScript', 'React'],
    verifiedBadges: [],
    resumeUrl: null,
    atsScore: 70,
    resumeBuilderData: user.resumeBuilderData || DEFAULT_RESUME_BUILDER,
    profileCompletionPct: 45,
    createdAt: new Date().toISOString()
  };

  await upsert('candidate_profiles', profile.id, profile);
  await indexCandidate(profile).catch(() => {});
  return profile;
}

async function provisionCompanyForRecruiter(user, companyName) {
  if (user.companyId) {
    const existing = await getById('companies', user.companyId);
    if (existing) return existing;
  }
  const cleanName = (companyName || `${user.name.split(' ')[0]} Labs`).trim();
  const baseSlug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `company-${Date.now()}`;
  const id = `comp-${randomUUID()}`;
  const slug = `${baseSlug.slice(0, 60)}-${id.slice(5, 13)}`;

  const company = {
    id,
    ownerUserId: user.id,
    name: cleanName,
    slug,
    tagline: `${cleanName} — Hiring on Jobify`,
    industry: 'Technology & Services',
    size: '10-50 employees',
    website: '',
    location: 'India (Hybrid)',
    culture: 'Collaborative builders focused on quality and customer impact.',
    benefits: ['Health Insurance', 'Flexible Work Hours'],
    logoUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=4F46E5&color=fff&size=128`,
    bannerUrl: '',
    isVerified: false,
    activePlan: 'free',
    creditsBalance: 10,
    createdAt: new Date().toISOString()
  };

  await upsert('companies', id, company);
  await update('users', user.id, { companyId: id, companyName: cleanName, companySlug: slug });
  return company;
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role, phone, companyName } = req.body || {};
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ error: 'Password must be 12 or more characters and at most 72 bytes.' });
    }
    if (role === 'admin') {
      return res.status(403).json({ error: 'Admin accounts cannot be created via public signup.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: 'Invalid email address.' });
    const existing = await findOne('users', 'email', cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const userRole = normalizeSignupRole(role);
    const passwordHash = await bcrypt.hash(password, 10);
    const id = `user-${randomUUID()}`;

    let newUser = await upsert('users', id, {
      id,
      name: name.trim(),
      title: defaultTitleForRole(userRole),
      email: cleanEmail,
      phone: phone?.trim() || '',
      passwordHash,
      role: userRole,
      emailVerified: false,
      phoneVerified: false,
      isBlocked: false,
      avatar: getRoleAvatar(userRole),
      subscriptionTier: 'free',
      creditsBalance: userRole === 'recruiter' ? 10 : 0,
      appliedJobIds: [],
      savedJobIds: [],
      registeredOpportunityIds: [],
      verifiedBadges: [],
      resumeUploaded: false,
      resumeUrl: null,
      resumeDetails: null,
      resumeBuilderData: {
        ...DEFAULT_RESUME_BUILDER,
        personal: {
          ...DEFAULT_RESUME_BUILDER.personal,
          name: name.trim(),
          email: cleanEmail,
          phone: phone?.trim() || DEFAULT_RESUME_BUILDER.personal.phone
        }
      },
      createdAt: new Date().toISOString()
    });

    if (userRole === 'candidate') {
      await provisionCandidateProfile(newUser);
    } else if (userRole === 'recruiter') {
      const comp = await provisionCompanyForRecruiter(newUser, companyName);
      newUser = await getById('users', newUser.id);
      newUser.companyId = comp.id;
    }

    await appendSystemLog('info', `New ${userRole} registered on Jobify: ${cleanEmail}`);
    await sendEmail({
      to: cleanEmail,
      subject: 'Welcome to Jobify!',
      text: `Hi ${newUser.name}, welcome to Jobify as a ${userRole}. Verify your email/phone anytime from your dashboard.`,
      templateType: 'welcome'
    }).catch(() => {});

    const token = signToken(newUser);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  } catch {
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await findOne('users', 'email', cleanEmail);
    if (!permittedIdentity(user) || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        error: 'This account has been blocked by a Jobify administrator.'
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/demo — explicit one-click demo persona sign-in (candidate / recruiter / admin)
router.post('/demo', async (req, res) => {
  try {
    if (!demoMode) {
      return res.status(403).json({ error: 'Demo login is disabled in this environment.' });
    }

    await ensureSeeded();
    const requested = req.body?.role;
    const role = DEMO_ROLES.includes(requested) ? requested : 'candidate';
    const user = await getById('users', `demo-${role}`);
    if (!user) {
      return res.status(404).json({ error: `Demo persona not found for role: ${role}` });
    }
    if (user.isBlocked) {
      return res.status(403).json({ error: 'Demo account is currently blocked.' });
    }

    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user), isDemo: true });
  } catch {
    res.status(500).json({ error: 'Demo login failed' });
  }
});

// POST /api/auth/firebase — verifies Firebase ID token (Google OAuth / Firebase Email Auth)
router.post('/firebase', async (req, res) => {
  try {
    const { idToken, role } = req.body || {};
    const { isFirebaseEnabled, auth } = initFirebase();
    const userRole = normalizeSignupRole(role);

    if (isFirebaseEnabled && auth && idToken) {
      const decoded = await auth.verifyIdToken(idToken, true);
      let user = await getById('users', decoded.uid);
      if (!user) {
        user = await upsert('users', decoded.uid, {
          id: decoded.uid,
          name: decoded.name || decoded.email?.split('@')[0] || 'Jobify User',
          title: defaultTitleForRole(userRole),
          email: (decoded.email || '').toLowerCase(),
          phone: '',
          role: userRole,
          emailVerified: Boolean(decoded.email_verified),
          phoneVerified: false,
          isBlocked: false,
          avatar: decoded.picture || getRoleAvatar(userRole),
          subscriptionTier: 'free',
          creditsBalance: userRole === 'recruiter' ? 10 : 0,
          appliedJobIds: [],
          savedJobIds: [],
          registeredOpportunityIds: [],
          verifiedBadges: [],
          resumeUploaded: false,
          resumeUrl: null,
          resumeDetails: null,
          resumeBuilderData: DEFAULT_RESUME_BUILDER,
          createdAt: new Date().toISOString()
        });
        if (userRole === 'candidate') {
          await provisionCandidateProfile(user);
        } else {
          await provisionCompanyForRecruiter(user);
          user = await getById('users', user.id);
        }
      }

      if (user.isBlocked) {
        return res.status(403).json({ error: 'Your account has been suspended by Jobify.' });
      }

      const token = signToken(user);
      return res.json({ token, user: sanitizeUser(user) });
    }

    return res.status(503).json({ error: 'Verified Google sign-in is unavailable.' });
  } catch {
    res.status(401).json({ error: 'Google sign-in failed. Please try again.' });
  }
});

// GET /api/auth/me
router.get('/me', optionalAuth, async (req, res) => {
  res.json({
    authenticated: req.isAuthenticated,
    user: sanitizeUser(req.user)
  });
});

// PATCH /api/auth/role — switch between candidate and recruiter (never escalates to admin)
router.patch('/role', requireAuth, async (req, res) => {
  try {
    const requested = req.body?.role;
    if (!SELF_SIGNUP_ROLES.includes(requested)) {
      return res.status(403).json({
        error: 'Role switching is restricted to candidate or recruiter workspaces.'
      });
    }
    if (req.user.role === 'admin') {
      return res.json({ user: sanitizeUser(req.user) });
    }

    const updated = await update('users', req.user.id, {
      role: requested
    });
    if (requested === 'recruiter' && !updated.companyId) {
      await provisionCompanyForRecruiter(updated);
    } else if (requested === 'candidate') {
      await provisionCandidateProfile(updated);
    }
    const fresh = await getById('users', req.user.id);
    res.json({ user: sanitizeUser(fresh), token: signToken(fresh) });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/auth/otp/send
router.post('/otp/send', optionalAuth, async (req, res) => {
  try {
    const { email, phone, identifier, target, channel, purpose = 'verify' } = req.body || {};
    const targetChannel = channel === 'sms' || (!email && phone) ? 'sms' : 'email';
    const targetId = identifier || target || (targetChannel === 'sms' ? phone : email);

    if (!targetId?.trim()) {
      return res.status(400).json({ error: 'Email or phone number is required.' });
    }

    if (!['verify', 'login'].includes(purpose) || (purpose === 'verify' && !req.user)) return res.status(400).json({ error: 'Invalid verification request.' });
    const result = await sendOtp({
      identifier: targetId.trim(),
      channel: targetChannel,
      purpose
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Could not send the code. Please try again.' });
  }
});

// POST /api/auth/otp/verify
router.post('/otp/verify', optionalAuth, async (req, res) => {
  try {
    const { email, phone, identifier, target, channel, code, purpose = 'verify' } = req.body || {};
    const rawTarget = (identifier || target || email || phone || '').trim();
    const resolvedChannel = channel || (rawTarget.includes('@') || email ? 'email' : 'sms');
    if (!['verify', 'login'].includes(purpose) || !['sms','email'].includes(resolvedChannel)) return res.status(400).json({ error: 'Invalid verification request.' });
    const result = await verifyOtp({
      identifier: rawTarget,
      code,
      purpose,
      channel: resolvedChannel
    });

    if (!result.valid) {
      return res.status(400).json({ verified: false, error: result.error });
    }

    const normalize = value => result.channel === 'sms'
      ? normalizePhone(value) : String(value || '').trim().toLowerCase();
    const field = result.channel === 'sms' ? 'phone' : 'email';
    let user = req.user;
    if (purpose === 'login') {
      // Unverified, self-asserted phone numbers are never login identifiers.
      const matched = (await list('users')).filter(u => permittedIdentity(u) &&
        normalize(u[field]) === result.identifier && (field !== 'phone' || u.phoneVerified));
      user = matched.length === 1 ? matched[0] : null;
    }
    if (!permittedIdentity(user) || normalize(user[field]) !== result.identifier) {
      return res.status(403).json({ error: 'Challenge does not match this account.' });
    }
    user = await update('users', user.id, { [field === 'phone' ? 'phoneVerified' : 'emailVerified']: true });
    return res.json({ verified: true, channel: result.channel, user: sanitizeUser(user),
      ...(purpose === 'login' ? { token: signToken(user) } : {}) });
  } catch {
    res.status(500).json({ error: 'OTP verification failed' });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email?.trim()) {
      return res.status(400).json({ error: 'Email is required.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const user = await findOne('users', 'email', cleanEmail);
    if (permittedIdentity(user)) {
      await sendOtp({ identifier: cleanEmail, channel: 'email', purpose: 'reset' }).catch(() => {});
    }
    res.json({ ok: true, message: 'If the account is eligible and email delivery is available, a code will be sent.' });
  } catch {
    res.status(500).json({ error: 'Forgot password request failed' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, newPassword } = req.body || {};
    if (!email?.trim() || !code?.trim() || !newPassword) {
      return res.status(400).json({ error: 'Email, reset code, and newPassword are required.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 12 || Buffer.byteLength(newPassword) > 72) {
      return res.status(400).json({ error: 'New password must be 12 or more characters and at most 72 bytes.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const check = await verifyOtp({ identifier: cleanEmail, code, purpose: 'reset' });
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const user = await findOne('users', 'email', cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await update('users', user.id, { passwordHash, emailVerified: true, sessionVersion: randomUUID() });
    await appendSystemLog('info', `Password reset completed for ${cleanEmail}`);

    res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
  } catch {
    res.status(500).json({ error: 'Password reset failed' });
  }
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await update('users', req.user.id, { sessionVersion: randomUUID() });
    res.sendStatus(204);
  } catch (err) { next(err); }
});

export default router;
