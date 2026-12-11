import express from 'express';
import { list, getById, findOne, upsert, update, remove, appendSystemLog } from '../data/store.js';
import { DEFAULT_RESUME_BUILDER } from '../data/seedData.js';
import { requireAuth, sanitizeUser } from '../middleware/auth.js';
import { searchJobs, indexCandidate } from '../services/searchService.js';
import { sendJobAlertDigest } from '../services/notificationService.js';

const router = express.Router();

const VALID_WORK_PREFS = ['hybrid', 'remote', 'onsite'];

function normalizeSkillObject(rawSkills, fallback = {}) {
  if (Array.isArray(rawSkills)) {
    return {
      technical: rawSkills,
      frameworks: [],
      tools: [],
      soft: []
    };
  }
  if (rawSkills && typeof rawSkills === 'object') {
    return {
      technical: Array.isArray(rawSkills.technical) ? rawSkills.technical : [],
      frameworks: Array.isArray(rawSkills.frameworks) ? rawSkills.frameworks : [],
      tools: Array.isArray(rawSkills.tools) ? rawSkills.tools : [],
      soft: Array.isArray(rawSkills.soft) ? rawSkills.soft : []
    };
  }
  return fallback && typeof fallback === 'object' && !Array.isArray(fallback)
    ? fallback
    : { technical: [], frameworks: [], tools: [], soft: [] };
}

function flattenSkills(skillObj = {}) {
  if (Array.isArray(skillObj)) {
    return [...new Set(skillObj.map(s => String(s || '').trim()).filter(Boolean))];
  }
  const combined = [
    ...(skillObj.technical || []),
    ...(skillObj.frameworks || []),
    ...(skillObj.tools || []),
    ...(skillObj.soft || [])
  ]
    .map(s => String(s || '').trim())
    .filter(Boolean);
  return [...new Set(combined)];
}

function computeCompletionPct(builderData = {}, user = {}, profile = {}) {
  let score = 0;
  const personal = builderData.personal || {};
  if (personal.name || user.name) score += 10;
  if (personal.email || user.email) score += 10;
  if (personal.phone || user.phone || profile.phone) score += 10;
  if (user.avatar || profile.avatarUrl || profile.avatar) score += 10;
  if (Array.isArray(builderData.education) && builderData.education.length > 0) score += 15;
  if (Array.isArray(builderData.experience) && builderData.experience.length > 0) score += 15;
  if (flattenSkills(builderData.skills).length > 0 || (profile.skills || []).length > 0) score += 10;
  if (
    (builderData.preferences?.workPreference || profile.workPreference) &&
    (builderData.preferences?.preferredLocation || profile.preferredLocation || personal.location)
  ) {
    score += 10;
  }
  if (user.resumeUrl || profile.resumeUrl) score += 10;
  return Math.min(100, score);
}

async function getOrProvisionProfile(user) {
  let profile = await findOne('candidate_profiles', 'userId', user.id);
  if (!profile) {
    profile = await getById('candidate_profiles', `prof-${user.id}`);
  }
  if (profile) return profile;

  const rb = user.resumeBuilderData || DEFAULT_RESUME_BUILDER;
  const flatSkills = flattenSkills(rb.skills);
  const completionPct = computeCompletionPct(rb, user, {});

  const created = {
    id: `prof-${user.id}`,
    userId: user.id,
    name: user.name,
    title: user.title || 'Jobify Seeker',
    email: user.email,
    phone: user.phone || rb.personal?.phone || '',
    avatar: user.avatar,
    avatarUrl: user.avatar,
    workPreference: user.workPreference || rb.preferences?.workPreference || 'hybrid',
    preferredLocation: user.preferredLocation || rb.preferences?.preferredLocation || rb.personal?.location || 'Bengaluru, India',
    location: user.preferredLocation || rb.preferences?.preferredLocation || rb.personal?.location || 'Bengaluru, India',
    locationRadiusKm: Number(user.locationRadiusKm || rb.preferences?.locationRadiusKm || 50),
    expectedSalary: Number(user.expectedSalary || rb.preferences?.expectedSalary || 0),
    experienceYears: 2,
    experience: '2 Years',
    searchable: user.searchable !== false,
    skills: flatSkills.length > 0 ? flatSkills : ['React', 'JavaScript'],
    verifiedBadges: user.verifiedBadges || [],
    resumeUrl: user.resumeUrl || null,
    resumeProvider: user.storageProvider || null,
    atsScore: user.resumeDetails?.atsScore || 75,
    resumeBuilderData: rb,
    profileCompletionPct: completionPct,
    createdAt: new Date().toISOString()
  };

  await upsert('candidate_profiles', created.id, created);
  return created;
}

async function syncProfileAndBuilder(user, payload = {}) {
  const existingProfile = await getOrProvisionProfile(user);
  const prevBuilder = user.resumeBuilderData || existingProfile.resumeBuilderData || DEFAULT_RESUME_BUILDER;

  const personal = {
    ...(prevBuilder.personal || {}),
    ...(payload.personal || {})
  };
  const education = Array.isArray(payload.education)
    ? payload.education
    : Array.isArray(prevBuilder.education)
      ? prevBuilder.education
      : [];
  const experience = Array.isArray(payload.experience)
    ? payload.experience
    : Array.isArray(prevBuilder.experience)
      ? prevBuilder.experience
      : [];
  const skillsObj = normalizeSkillObject(payload.skills, prevBuilder.skills);
  const certifications = Array.isArray(payload.certifications)
    ? payload.certifications
    : Array.isArray(prevBuilder.certifications)
      ? prevBuilder.certifications
      : [];
  const achievements = Array.isArray(payload.achievements)
    ? payload.achievements
    : Array.isArray(prevBuilder.achievements)
      ? prevBuilder.achievements
      : [];

  const workPrefRaw = String(
    payload.workPreference || payload.preferences?.workPreference || existingProfile.workPreference || 'hybrid'
  ).toLowerCase();
  const workPreference = VALID_WORK_PREFS.includes(workPrefRaw) ? workPrefRaw : 'hybrid';

  const preferredLocation =
    payload.preferredLocation ??
    payload.preferences?.preferredLocation ??
    personal.location ??
    existingProfile.preferredLocation ??
    'Bengaluru, India';

  const locationRadiusKm = Number(
    payload.locationRadiusKm ?? payload.preferences?.locationRadiusKm ?? existingProfile.locationRadiusKm ?? 50
  );
  const expectedSalary = Number(
    payload.expectedSalary ?? payload.preferences?.expectedSalary ?? existingProfile.expectedSalary ?? 0
  ) || 0;
  const searchable =
    payload.searchable !== undefined
      ? Boolean(payload.searchable)
      : payload.preferences?.searchable !== undefined
        ? Boolean(payload.preferences.searchable)
        : existingProfile.searchable !== false;

  const resumeBuilderData = {
    personal,
    education,
    experience,
    skills: skillsObj,
    certifications,
    achievements,
    preferences: {
      workPreference,
      preferredLocation,
      locationRadiusKm,
      expectedSalary: expectedSalary ? String(expectedSalary) : '',
      searchable
    }
  };

  const flatSkills = flattenSkills(skillsObj);
  const atsScore = Math.max(
    user.resumeDetails?.atsScore || 0,
    Math.min(66 + flatSkills.length * 3 + experience.length * 4, 98)
  );

  // Preserve uploaded cloud URL & storage metadata; only fill text metrics
  const existingDetails = user.resumeDetails || null;
  const slug = (personal.name || user.name || 'user').toLowerCase().replace(/\s+/g, '_');
  const resumeDetails = {
    ...(existingDetails || {}),
    fileName: existingDetails?.fileName || `${slug}_resume.pdf`,
    resumeUrl: user.resumeUrl || existingDetails?.resumeUrl || null,
    storageProvider: user.storageProvider || existingDetails?.storageProvider || null,
    atsScore,
    skills: flatSkills.length > 0 ? flatSkills : existingDetails?.skills || ['React', 'JavaScript'],
    missingKeywords: ['TypeScript', 'CI/CD', 'Docker', 'PostgreSQL'].filter(
      k => !flatSkills.some(s => s.toLowerCase() === k.toLowerCase())
    ),
    improvements: existingDetails?.improvements || [
      "Include quantifiable metrics in experience descriptions (e.g., 'Improved performance by 35%').",
      'Add verified Jobify skill badges to boost recruiter search ranking.'
    ]
  };

  const nextAvatar = payload.avatar || payload.avatarUrl || user.avatar;
  const nextName = personal.name?.trim() || user.name;
  const nextTitle = payload.title?.trim() || personal.title?.trim() || user.title || existingProfile.title;
  const nextPhone = personal.phone?.trim() || payload.phone?.trim() || user.phone || '';
  const expYears =
    payload.experienceYears !== undefined
      ? Number(payload.experienceYears)
      : Math.max(existingProfile.experienceYears || 0, experience.length * 2 || 1);

  const completionPct = computeCompletionPct(
    resumeBuilderData,
    { ...user, name: nextName, phone: nextPhone, avatar: nextAvatar },
    existingProfile
  );

  const updatedUser = await update('users', user.id, {
    name: nextName,
    title: nextTitle,
    phone: nextPhone,
    ...(nextPhone !== user.phone ? { phoneVerified: false } : {}),
    avatar: nextAvatar,
    avatarUrl: nextAvatar,
    workPreference,
    preferredLocation,
    locationRadiusKm,
    expectedSalary,
    searchable,
    profileCompletionPct: completionPct,
    resumeBuilderData,
    resumeDetails
  });

  const updatedProfile = await upsert('candidate_profiles', existingProfile.id, {
    ...existingProfile,
    id: existingProfile.id,
    userId: user.id,
    name: nextName,
    title: nextTitle,
    email: user.email,
    phone: nextPhone,
    ...(nextPhone !== user.phone ? { phoneVerified: false } : {}),
    avatar: nextAvatar,
    avatarUrl: nextAvatar,
    workPreference,
    preferredLocation,
    location: preferredLocation,
    locationRadiusKm,
    lat: payload.lat !== undefined ? Number(payload.lat) : existingProfile.lat,
    lng: payload.lng !== undefined ? Number(payload.lng) : existingProfile.lng,
    expectedSalary,
    experienceYears: expYears,
    experience: `${expYears} Years`,
    searchable,
    skills: flatSkills,
    verifiedBadges: updatedUser.verifiedBadges || [],
    resumeUrl: updatedUser.resumeUrl || existingProfile.resumeUrl || null,
    resumeProvider: updatedUser.storageProvider || existingProfile.resumeProvider || null,
    atsScore,
    bio: payload.bio || existingProfile.bio || '',
    resumeBuilderData,
    profileCompletionPct: completionPct
  });

  await indexCandidate(updatedProfile).catch(() => {});

  return {
    profile: updatedProfile,
    resumeBuilderData: updatedUser.resumeBuilderData,
    resumeDetails: updatedUser.resumeDetails,
    profileCompletionPct: completionPct,
    user: sanitizeUser(updatedUser)
  };
}

// GET /api/candidate/profile
router.get('/profile', requireAuth, async (req, res) => {
  try {
    const profile = await getOrProvisionProfile(req.user);
    const completionPct = computeCompletionPct(
      req.user.resumeBuilderData || profile.resumeBuilderData || {},
      req.user,
      profile
    );

    const mergedProfile = {
      ...profile,
      verifiedBadges: req.user.verifiedBadges || profile.verifiedBadges || [],
      resumeUrl: req.user.resumeUrl || profile.resumeUrl || null,
      storageProvider: req.user.storageProvider || profile.resumeProvider || '',
      avatarUrl: req.user.avatar || profile.avatarUrl || profile.avatar,
      resumeBuilderData: req.user.resumeBuilderData || profile.resumeBuilderData || DEFAULT_RESUME_BUILDER,
      profileCompletionPct: completionPct
    };

    res.json({
      profile: mergedProfile,
      profileCompletionPct: completionPct,
      resumeDetails: req.user.resumeDetails || null,
      resumeUrl: mergedProfile.resumeUrl,
      storageProvider: mergedProfile.storageProvider,
      user: sanitizeUser(req.user)
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PUT /api/candidate/profile
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const result = await syncProfileAndBuilder(req.user, req.body || {});
    res.json({ ok: true, ...result });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PUT /api/candidate/resume-builder
router.put('/resume-builder', requireAuth, async (req, res) => {
  try {
    const result = await syncProfileAndBuilder(req.user, req.body || {});
    res.json({ ok: true, ...result });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/candidate/subscription
router.post('/subscription', requireAuth, (_req, res) => res.status(503).json({ error: 'Billing is not enabled.' }));

// GET /api/candidate/applications — real-time stage, stageHistory, recruiterFeedback, screeningAnswers
router.get('/applications', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const [applications, candidates, jobs, companies, interviews] = await Promise.all([
      list('applications'),
      list('candidates'),
      list('jobs'),
      list('companies'),
      list('interviews')
    ]);

    const jobMap = new Map(jobs.map(j => [j.id, j]));
    const companyMap = new Map(companies.map(c => [c.id, c]));
    const myApps = applications.filter(a => a.userId === userId);
    const myCandRows = candidates.filter(c => c.userId === userId);

    // Reconcile applications with latest ATS stage/notes from candidates collection
    const byJobId = new Map();
    for (const app of myApps) {
      byJobId.set(app.jobId, app);
    }
    for (const cand of myCandRows) {
      if (cand.jobId && !byJobId.has(cand.jobId)) {
        byJobId.set(cand.jobId, {
          id: `app-${cand.id}`,
          jobId: cand.jobId,
          candidateId: cand.id,
          userId,
          companyId: cand.companyId || null,
          stage: cand.stage || 'Applied',
          atsScore: cand.atsScore || 85,
          resumeUrl: cand.resumeUrl || req.user.resumeUrl || '',
          screeningAnswers: cand.screeningAnswers || [],
          recruiterFeedback: cand.recruiterFeedback || '',
          stageHistory: cand.stageHistory || [{ stage: cand.stage || 'Applied', at: cand.createdAt }],
          createdAt: cand.createdAt
        });
      }
    }

    const enriched = Array.from(byJobId.values()).map(app => {
      const job = jobMap.get(app.jobId) || null;
      const candRow = myCandRows.find(
        c => c.id === app.candidateId || (c.jobId && c.jobId === app.jobId)
      );
      const company =
        (job?.companyId && companyMap.get(job.companyId)) ||
        (app.companyId && companyMap.get(app.companyId)) ||
        companies.find(c => c.name?.toLowerCase() === job?.company?.toLowerCase()) ||
        null;

      const latestStage = candRow?.stage || app.stage || 'Applied';
      const rawHistory = candRow?.stageHistory?.length
        ? candRow.stageHistory
        : app.stageHistory?.length
          ? app.stageHistory
          : [{ stage: latestStage, at: app.createdAt || new Date().toISOString() }];

      const normalizedHistory = rawHistory.map(h => ({
        ...h,
        at: h.at || h.timestamp,
        timestamp: h.timestamp || h.at
      }));

      const interview = interviews.find(
        i =>
          (i.candidateUserId === userId || (candRow?.id && i.candidateId === candRow.id)) &&
          (i.jobId === app.jobId || i.role === job?.title)
      );

      return {
        ...app,
        stage: latestStage,
        stageHistory: normalizedHistory,
        recruiterFeedback: candRow?.recruiterFeedback || app.recruiterFeedback || '',
        screeningAnswers: candRow?.screeningAnswers?.length
          ? candRow.screeningAnswers
          : app.screeningAnswers || [],
        resumeUrl: app.resumeUrl || candRow?.resumeUrl || req.user.resumeUrl || '',
        jobTitle: job?.title || app.jobTitle || candRow?.appliedFor || 'Open Role',
        companyName: company?.name || job?.company || app.companyName || 'Employer',
        companySlug: company?.slug || job?.companySlug || '',
        appliedAt: app.createdAt,
        interviewId: interview?.id || null,
        interviewRoomId: interview?.roomId || null,
        job
      };
    });

    enriched.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ applications: enriched });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/candidate/alerts
router.get('/alerts', requireAuth, async (req, res) => {
  try {
    const all = await list('job_alerts');
    const alerts = all
      .filter(a => a.userId === req.user.id)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ alerts });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/candidate/alerts
router.post('/alerts', requireAuth, async (req, res) => {
  try {
    const {
      name,
      query = '',
      location = '',
      radiusKm = 25,
      salaryMin = 0,
      workplaceType = 'All',
      frequency = 'daily',
      channels = { email: true, sms: false }
    } = req.body || {};

    if (!String(name || '').trim() && !String(query || '').trim()) {
      return res.status(400).json({ error: 'Alert name or search query is required.' });
    }

    const alert = {
      id: `alert-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId: req.user.id,
      name: String(name || `${query} Alert`).trim(),
      query: String(query || '').trim(),
      location: String(location || '').trim(),
      radiusKm: Number(radiusKm) || 25,
      salaryMin: Number(salaryMin) || 0,
      workplaceType: workplaceType || 'All',
      frequency: frequency === 'weekly' ? 'weekly' : 'daily',
      channels: {
        email: channels?.email !== undefined ? Boolean(channels.email) : true,
        sms: Boolean(channels?.sms)
      },
      isActive: true,
      lastSentAt: null,
      createdAt: new Date().toISOString()
    };

    await upsert('job_alerts', alert.id, alert);
    res.status(201).json({ alert });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PATCH /api/candidate/alerts/:id
router.patch('/alerts/:id', requireAuth, async (req, res) => {
  try {
    const existing = await getById('job_alerts', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Job alert not found' });
    }
    if (existing.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to edit this alert' });
    }

    const allowedFields = [
      'name',
      'query',
      'location',
      'radiusKm',
      'salaryMin',
      'workplaceType',
      'frequency',
      'channels',
      'isActive'
    ];
    const patch = {};
    for (const key of allowedFields) {
      if (req.body && key in req.body) {
        patch[key] = req.body[key];
      }
    }

    const updated = await update('job_alerts', existing.id, patch);
    res.json({ alert: updated });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// DELETE /api/candidate/alerts/:id
router.delete('/alerts/:id', requireAuth, async (req, res) => {
  try {
    const existing = await getById('job_alerts', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Job alert not found' });
    }
    if (existing.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to delete this alert' });
    }

    await remove('job_alerts', existing.id);
    res.json({ ok: true, deletedId: existing.id });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/candidate/alerts/:id/digest — executes search & sends Email/SMS digest
router.post('/alerts/:id/digest', requireAuth, async (req, res) => {
  try {
    const alert = await getById('job_alerts', req.params.id);
    if (!alert) {
      return res.status(404).json({ error: 'Job alert not found' });
    }
    if (alert.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to run this alert' });
    }

    const searchRes = await searchJobs({
      q: alert.query || '',
      location: alert.location || '',
      radiusKm: alert.radiusKm || 50,
      salaryMin: alert.salaryMin || undefined,
      workplaceType: alert.workplaceType || 'All',
      limit: 10
    });

    const digest = await sendJobAlertDigest({
      user: req.user,
      alert,
      matchedJobs: searchRes.jobs
    });

    const delivered = digest.dispatches.length > 0 && digest.dispatches.every(d => d.status === 'sent');
    const sentAt = delivered ? new Date().toISOString() : null;
    await update('job_alerts', alert.id, {
      ...(sentAt ? { lastSentAt: sentAt } : {}),
      lastMatchCount: searchRes.jobs.length
    });

    await appendSystemLog(
      'info',
      `Job alert digest "${alert.name}" dispatched to ${req.user.email} (${searchRes.jobs.length} matches)`
    );

    res.json({
      ok: true,
      deliveryConfirmed: delivered,
      alertId: alert.id,
      matchedJobs: searchRes.jobs,
      matchCount: searchRes.jobs.length,
      channels: alert.channels,
      dispatches: digest.dispatches,
      sentAt,
      message: delivered ? 'Digest accepted by the delivery provider.' : 'Matches prepared; delivery was not confirmed.'
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/candidate/interviews — candidate's scheduled interviews with WebRTC roomId
router.get('/interviews', requireAuth, async (req, res) => {
  try {
    const [allInterviews, candidates] = await Promise.all([
      list('interviews'),
      list('candidates')
    ]);
    const myCandIds = new Set(
      candidates.filter(c => c.userId === req.user.id).map(c => c.id)
    );
    const userEmail = (req.user.email || '').toLowerCase();


    const interviews = allInterviews
      .filter(
        i =>
          i.candidateUserId === req.user.id ||
          (i.candidateId && myCandIds.has(i.candidateId)) ||
          (!i.candidateUserId && req.user.emailVerified && userEmail && i.candidateEmail?.toLowerCase() === userEmail)
      )
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    res.json({ interviews });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
