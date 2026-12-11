import express from 'express';
import { clientMessage } from '../utils/errors.js';
import crypto from 'crypto';
import multer from 'multer';
import { list, getById, findOne, upsert, update, remove, appendSystemLog } from '../data/store.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadAsset, deleteAsset } from '../services/storageService.js';
import { searchCandidates, indexJob, removeJobFromIndex } from '../services/searchService.js';
import { rankCandidatesForJob } from '../services/matchingService.js';
import { sendStageUpdateNotification, sendInterviewNotification } from '../services/notificationService.js';

const router = express.Router();

// Enforce authenticated recruiter or admin session across all /api/recruiter/* endpoints
router.use(requireAuth, requireRole('recruiter', 'admin'));

const VALID_STAGES = [
  'Applied',
  'Viewed',
  'Shortlisted',
  'Screening',
  'Technical',
  'HR',
  'Offered',
  'Rejected'
];

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 2, fields: 12, parts: 14, fieldSize: 8192, fieldNameSize: 100, fileSize: 2 * 1024 * 1024 } // 2 MB cap per Storage Plan
});

function handleMulter(middleware) {
  return (req, res, next) => {
    middleware(req, res, err => {
      if (err) {
        const msg =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Company media file exceeds the 2 MB limit (1.5 MB/company MVP target).'
            : err.message || 'Invalid media upload.';
        return res.status(400).json({ error: msg });
      }
      return next();
    });
  };
}

function slugify(val = '') {
  return (
    String(val)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `company-${Date.now()}`
  );
}

function formatInrRange(minVal, maxVal, fallback = 'Competitive') {
  const min = Number(minVal) || 0;
  const max = Number(maxVal) || 0;
  if (!min && !max) return fallback;
  const fmt = n => `₹${n.toLocaleString('en-IN')}`;
  if (min && max && max >= min) return `${fmt(min)} - ${fmt(max)}`;
  return fmt(max || min);
}

function parseExpMinYears(val) {
  if (typeof val === 'number') return val;
  const m = String(val || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 2;
}

async function resolveRecruiterCompany(user) {
  const companies = await list('companies');
  let company =
    (user.companyId && companies.find(c => c.id === user.companyId)) ||
    companies.find(c => c.ownerUserId === user.id);

  if (!company) {
    const name = (user.companyName || `${user.name.split(' ')[0]} Labs`).trim();
    const id = `comp-${crypto.randomUUID()}`;
    const slug = `${slugify(name).slice(0, 60)}-${id.slice(5, 13)}`;
    company = {
      id,
      ownerUserId: user.id,
      name,
      slug,
      tagline: `${name} — Hiring on Jobify`,
      industry: 'Technology & Services',
      size: '51-200 employees',
      website: '',
      location: 'India (Hybrid)',
      culture: 'Collaborative builders focused on craftsmanship, transparency, and impact.',
      benefits: ['Health Insurance', 'Flexible Hybrid Schedule', 'Annual Learning Stipend'],
      logoUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=4F46E5&color=fff&size=128`,
      bannerUrl: '',
      isVerified: user.role === 'admin',
      activePlan: user.subscriptionTier || 'free',
      creditsBalance: Number(user.creditsBalance || 10),
      createdAt: new Date().toISOString()
    };
    await upsert('companies', id, company);
    await update('users', user.id, { companyId: id, companySlug: slug, companyName: name });
  }

  return company;
}

async function resolveOrPromoteCandidate(idOrUserId, company) {
  let cand = await getById('candidates', idOrUserId);
  if (!cand) {
    cand = (await list('candidates')).find(row => row.userId === idOrUserId && row.companyId === company.id);
  }
  if (cand) return cand.companyId === company.id ? cand : null;

  // Allow promoting a passive candidate_profile (e.g. from Boolean Search) into the ATS pipeline
  let profile = await getById('candidate_profiles', idOrUserId);
  if (!profile) {
    profile = await findOne('candidate_profiles', 'userId', idOrUserId);
  }
  if (!company.isVerified || !profile || profile.searchable === false) return null;

  const user = profile.userId ? await getById('users', profile.userId) : null;
  const now = new Date().toISOString();
  if (user?.isBlocked) return null;
  const promoted = {
    id: `cand-${profile.userId || profile.id}-${Date.now()}`,
    userId: profile.userId || null,
    profileId: profile.id,
    jobId: null,
    companyId: company?.id || null,
    name: user?.name || profile.name || 'Candidate',
    title: profile.title || user?.title || 'Candidate',
    avatar: user?.avatar || profile.avatarUrl || profile.avatar || '',
    atsScore: profile.atsScore || 85,
    skills: profile.skills || [],
    verifiedBadges: user?.verifiedBadges || profile.verifiedBadges || [],
    appliedFor: 'Sourced via Boolean Search',
    stage: 'Applied',
    experience: profile.experience || `${profile.experienceYears || 2} Years`,
    email: user?.email || profile.email || '',
    phone: user?.phone || profile.phone || '',
    resumeUrl: user?.resumeUrl || profile.resumeUrl || '',
    screeningAnswers: [],
    notes: [],
    stageHistory: [{ stage: 'Applied', at: now, timestamp: now }],
    createdAt: now
  };

  await upsert('candidates', promoted.id, promoted);
  return promoted;
}

// ------------------------------------------------------------------
// Company Branding Profile & Media
// ------------------------------------------------------------------

// GET /api/recruiter/company
router.get('/company', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    res.json({ company: { ...company, verified: Boolean(company.isVerified) } });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PUT /api/recruiter/company
router.put('/company', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    const body = req.body || {};

    const nextName = body.name?.trim() || company.name;
    const nextSlug = company.slug; // Stable identity; display names may collide.
    if (body.website && !/^https?:\/\//i.test(body.website)) return res.status(400).json({ error: 'Website requires HTTP or HTTPS.' });
    const benefits = Array.isArray(body.benefits)
      ? body.benefits.map(b => String(b || '').trim()).filter(Boolean)
      : company.benefits || [];

    const updated = await update('companies', company.id, {
      name: nextName,
      slug: nextSlug,
      tagline: body.tagline !== undefined ? String(body.tagline).trim() : company.tagline,
      industry: body.industry !== undefined ? String(body.industry).trim() : company.industry,
      size: body.size !== undefined ? String(body.size).trim() : company.size,
      website: body.website !== undefined ? String(body.website).trim() : company.website,
      location: body.location !== undefined ? String(body.location).trim() : company.location,
      culture: body.culture !== undefined ? String(body.culture).trim() : company.culture,
      benefits
    });

    await update('users', req.user.id, {
      companyId: company.id,
      companyName: nextName,
      companySlug: nextSlug
    });

    res.json({ company: { ...updated, verified: Boolean(updated.isVerified) } });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/recruiter/company/media — Logo/Banner <= 2 MB via storageService
router.post(
  '/company/media',
  handleMulter(mediaUpload.fields([{ name: 'file', maxCount: 1 }, { name: 'media', maxCount: 1 }, { name: 'logo', maxCount: 1 }, { name: 'banner', maxCount: 1 }])),
  async (req, res) => {
    try {
      const company = await resolveRecruiterCompany(req.user);
      const uploadedFile =
        req.files?.file?.[0] ||
        req.files?.media?.[0] ||
        req.files?.logo?.[0] ||
        req.files?.banner?.[0];

      if (!uploadedFile) {
        return res.status(400).json({ error: 'Please attach a logo or banner image file (<= 2 MB).' });
      }

      const rawType = String(
        req.body?.type || (req.files?.banner?.[0] ? 'banner' : 'logo')
      ).toLowerCase();
      const mediaType = rawType === 'banner' ? 'banner' : 'logo';

      const asset = await uploadAsset({
        buffer: uploadedFile.buffer,
        originalName: uploadedFile.originalname,
        mimeType: uploadedFile.mimetype,
        category: 'company_media',
        ownerId: req.user.id,
        companyId: company.id
      });

      const oldKey = mediaType === 'banner' ? company.bannerStorageKey : company.logoStorageKey;
      if (oldKey && oldKey !== asset.storageKey) {
        await deleteAsset(oldKey).catch(() => {});
      }

      const patch =
        mediaType === 'banner'
          ? {
              bannerUrl: asset.url,
              bannerStorageKey: asset.storageKey,
              bannerProvider: asset.provider
            }
          : {
              logoUrl: asset.url,
              logoStorageKey: asset.storageKey,
              logoProvider: asset.provider
            };

      const updated = await update('companies', company.id, patch);

      return res.json({
        ok: true,
        type: mediaType,
        url: asset.url,
        logoUrl: updated.logoUrl,
        bannerUrl: updated.bannerUrl,
        storageProvider: asset.provider,
        sizeBytes: asset.sizeBytes,
        company: { ...updated, verified: Boolean(updated.isVerified) }
      });
    } catch (err) {
      return res.status(400).json({ error: clientMessage(err, 'Logo or banner upload failed. Please try again.') });
    }
  }
);

// ------------------------------------------------------------------
// Recruiter Job Posting Engine (CRUD + AI Recommended Candidates)
// ------------------------------------------------------------------

// GET /api/recruiter/jobs
router.get('/jobs', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    const [allJobs, allPending] = await Promise.all([list('jobs'), list('pending_jobs')]);

    const belongsToRecruiter = j =>
      req.user.role === 'admin' ||
      j.recruiterId === req.user.id ||
      j.companyId === company.id;

    const live = allJobs.filter(j => j.status !== 'removed' && belongsToRecruiter(j));
    const pending = allPending.filter(belongsToRecruiter).map(j => ({ ...j, status: j.status || 'pending' }));

    const combined = [...pending, ...live].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    res.json({ jobs: combined });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/recruiter/jobs
router.post('/jobs', async (req, res) => {
  try {
    const job = req.body || {};
    if (!job.title?.trim() || !job.description?.trim()) {
      return res.status(400).json({ error: 'Job title and description are required.' });
    }

    const company = await resolveRecruiterCompany(req.user);
    const companyName = company.name;
    const mandatorySkills = Array.isArray(job.mandatorySkills)
      ? job.mandatorySkills.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    const optionalSkills = Array.isArray(job.optionalSkills)
      ? job.optionalSkills.map(s => String(s || '').trim()).filter(Boolean)
      : [];
    const mergedSkills = Array.from(
      new Set([
        ...mandatorySkills,
        ...optionalSkills,
        ...(Array.isArray(job.skills) ? job.skills.map(s => String(s || '').trim()).filter(Boolean) : [])
      ])
    );

    const salaryMin = Number(job.salaryMin) || 0;
    const salaryMax = Number(job.salaryMax) || 0;
    const workplaceType = String(job.workplaceType || 'hybrid').toLowerCase();
    const expText = job.experienceLevel || job.experience || '3+ Years';
    const screeningQuestions = Array.isArray(job.customScreeningQuestions)
      ? job.customScreeningQuestions
          .filter(q => q?.question?.trim())
          .map((q, idx) => ({
            id: q.id || `sq-${Date.now()}-${idx}`,
            question: q.question.trim(),
            type: q.type || 'text',
            required: Boolean(q.required)
          }))
      : [];

    const canPublishDirect =
      (Boolean(company.isVerified) || req.user.role === 'admin') &&
      job.submitForApproval !== true &&
      job.status !== 'pending';

    const now = new Date().toISOString();
    const record = {
      id: canPublishDirect ? `job-${Date.now()}` : `pending-${Date.now()}`,
      companyId: company.id,
      companySlug: job.companySlug || company.slug,
      recruiterId: req.user.id,
      title: job.title.trim(),
      company: companyName,
      logo: company.logoUrl || companyName.charAt(0).toUpperCase(),
      logoUrl: company.logoUrl || '',
      salary: job.salary || formatInrRange(salaryMin, salaryMax),
      salaryMin,
      salaryMax,
      mandatorySkills: mandatorySkills.length ? mandatorySkills : mergedSkills,
      optionalSkills,
      skills: mergedSkills,
      location: job.location?.trim() || company.location || 'Remote',
      workplaceType: ['hybrid', 'remote', 'onsite'].includes(workplaceType) ? workplaceType : 'hybrid',
      lat: job.lat !== undefined && job.lat !== '' ? Number(job.lat) : undefined,
      lng: job.lng !== undefined && job.lng !== '' ? Number(job.lng) : undefined,
      department: job.department?.trim() || 'Engineering',
      nicheCategory: job.nicheCategory?.trim() || job.department?.trim() || 'Engineering',
      experience: expText,
      experienceLevel: expText,
      experienceMinYears: Number(job.experienceMinYears ?? parseExpMinYears(expText)),
      sourceType: ['direct', 'aggregated', 'partner'].includes(job.sourceType) ? job.sourceType : 'direct',
      status: canPublishDirect ? 'active' : 'pending',
      isFlagged: false,
      applicantsCount: 0,
      aiMatch: 85,
      description: job.description.trim(),
      responsibilities: Array.isArray(job.responsibilities)
        ? job.responsibilities.map(r => String(r || '').trim()).filter(Boolean)
        : ['Lead feature delivery', 'Collaborate across engineering and product'],
      customScreeningQuestions: screeningQuestions,
      recruiter: {
        name: req.user.name,
        role: `Talent Acquisition at ${companyName}`,
        avatar: req.user.avatar,
        email: req.user.email
      },
      postedTime: 'Just now',
      createdAt: now
    };

    if (canPublishDirect) {
      await upsert('jobs', record.id, record);
      await indexJob(record).catch(() => {});
      await appendSystemLog('success', `Recruiter ${req.user.name} published ${record.title} (${companyName})`);
      return res.status(201).json({ job: record });
    }

    await upsert('pending_jobs', record.id, record);
    await appendSystemLog('info', `Recruiter ${req.user.name} submitted ${record.title} for approval`);
    return res.status(201).json({ pendingJob: record, job: record });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PATCH /api/recruiter/jobs/:id
router.patch('/jobs/:id', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    let collection = 'jobs';
    let existing = await getById('jobs', req.params.id);
    if (!existing) {
      collection = 'pending_jobs';
      existing = await getById('pending_jobs', req.params.id);
    }
    if (!existing) {
      return res.status(404).json({ error: 'Job posting not found' });
    }

    if (
      req.user.role !== 'admin' &&
      existing.recruiterId !== req.user.id &&
      existing.companyId !== company.id
    ) {
      return res.status(403).json({ error: 'You do not have permission to edit this job posting' });
    }

    const body = req.body || {};
    const patch = {};
    const updatable = [
      'title',
      'department',
      'nicheCategory',
      'location',
      'salary',
      'experience',
      'experienceLevel',
      'description',
      'responsibilities',
      'customScreeningQuestions',
      'sourceType',
      'status'
    ];
    for (const k of updatable) {
      if (k in body) patch[k] = body[k];
    }
    if ('workplaceType' in body) {
      const wp = String(body.workplaceType || '').toLowerCase();
      if (['hybrid', 'remote', 'onsite'].includes(wp)) patch.workplaceType = wp;
    }
    if ('salaryMin' in body) patch.salaryMin = Number(body.salaryMin) || 0;
    if ('salaryMax' in body) patch.salaryMax = Number(body.salaryMax) || 0;
    if (('salaryMin' in patch || 'salaryMax' in patch) && !('salary' in body)) {
      patch.salary = formatInrRange(
        patch.salaryMin ?? existing.salaryMin,
        patch.salaryMax ?? existing.salaryMax,
        existing.salary
      );
    }
    if ('lat' in body) patch.lat = body.lat === '' || body.lat === null ? undefined : Number(body.lat);
    if ('lng' in body) patch.lng = body.lng === '' || body.lng === null ? undefined : Number(body.lng);
    if ('mandatorySkills' in body || 'optionalSkills' in body || 'skills' in body) {
      const man = Array.isArray(body.mandatorySkills) ? body.mandatorySkills : existing.mandatorySkills || [];
      const opt = Array.isArray(body.optionalSkills) ? body.optionalSkills : existing.optionalSkills || [];
      const explicit = Array.isArray(body.skills) ? body.skills : [];
      patch.mandatorySkills = man;
      patch.optionalSkills = opt;
      patch.skills = Array.from(new Set([...man, ...opt, ...explicit]));
    }
    if (patch.experienceLevel || patch.experience) {
      patch.experience = patch.experienceLevel || patch.experience;
      patch.experienceMinYears = parseExpMinYears(patch.experience);
    }

    const updated = await update(collection, existing.id, patch);

    if (collection === 'jobs') {
      if (updated.status === 'closed' || updated.status === 'removed') {
        await removeJobFromIndex(updated.id).catch(() => {});
      } else {
        await indexJob(updated).catch(() => {});
      }
    }

    return res.json({ job: updated });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// DELETE /api/recruiter/jobs/:id
router.delete('/jobs/:id', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    let collection = 'jobs';
    let existing = await getById('jobs', req.params.id);
    if (!existing) {
      collection = 'pending_jobs';
      existing = await getById('pending_jobs', req.params.id);
    }
    if (!existing) {
      return res.status(404).json({ error: 'Job posting not found' });
    }
    if (
      req.user.role !== 'admin' &&
      existing.recruiterId !== req.user.id &&
      existing.companyId !== company.id
    ) {
      return res.status(403).json({ error: 'You do not have permission to delete this job posting' });
    }

    await remove(collection, existing.id);
    if (collection === 'jobs') {
      await removeJobFromIndex(existing.id).catch(() => {});
    }
    await appendSystemLog('info', `Recruiter ${req.user.name} deleted job posting ${existing.title}`);

    return res.json({ ok: true, deletedId: existing.id });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/recruiter/jobs/:id/recommended-candidates
router.get('/jobs/:id/recommended-candidates', async (req, res) => {
  try {
    const job =
      (await getById('jobs', req.params.id)) ||
      (await getById('pending_jobs', req.params.id));
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const company = await resolveRecruiterCompany(req.user);
    if (req.user.role !== 'admin' && (!company.isVerified || job.companyId !== company.id)) return res.status(403).json({ error: 'Verified employer and owned job required.' });
    const [profiles, users] = await Promise.all([list('candidate_profiles'), list('users')]);
    const userMap = new Map(users.map(u => [u.id, u]));

    const enrichedProfiles = profiles
      .filter(p => p.searchable !== false)
      .map(p => {
        const u = userMap.get(p.userId);
        if (u?.isBlocked) return null;
        return {
          ...p,
          name: u?.name || p.name,
          email: u?.email || p.email,
          avatar: u?.avatar || p.avatarUrl || p.avatar,
          verifiedBadges: u?.verifiedBadges || p.verifiedBadges || [],
          resumeUrl: u?.resumeUrl || p.resumeUrl || '',
          resumeBuilderData: u?.resumeBuilderData || p.resumeBuilderData
        };
      })
      .filter(Boolean);

    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const ranked = rankCandidatesForJob(job, enrichedProfiles, limit);

    res.json({
      jobId: job.id,
      candidates: ranked,
      recommended: ranked
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// ------------------------------------------------------------------
// Mini ATS & Passive Boolean Candidate Search
// ------------------------------------------------------------------

// GET /api/recruiter/candidates — ATS applicants
router.get('/candidates', async (req, res) => {
  try {
    const { jobId } = req.query || {};
    const company = await resolveRecruiterCompany(req.user);
    let candidates = (await list('candidates')).filter(c => req.user.role === 'admin' || c.companyId === company.id);
    if (jobId) {
      candidates = candidates.filter(c => c.jobId === jobId);
    }
    candidates.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ candidates });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/recruiter/candidates/search — Boolean search over passive candidate database
router.get('/candidates/search', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    if (req.user.role !== 'admin' && !company.isVerified) return res.status(403).json({ error: 'Verified employer required.' });
    const result = await searchCandidates(req.query || {});
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PATCH /api/recruiter/candidates/:id/stage — 8-stage pipeline + stageHistory + Email/SMS notification
router.patch('/candidates/:id/stage', async (req, res) => {
  try {
    const { stage, feedback = '' } = req.body || {};
    if (!VALID_STAGES.includes(stage)) {
      return res.status(400).json({
        error: `Invalid stage. Must be one of: ${VALID_STAGES.join(', ')}`
      });
    }

    const company = await resolveRecruiterCompany(req.user);
    const existing = await resolveOrPromoteCandidate(req.params.id, company);
    if (!existing) {
      return res.status(404).json({ error: 'Candidate not found' });
    }

    const previousStage = existing.stage || 'Applied';
    const now = new Date().toISOString();
    const history = Array.isArray(existing.stageHistory) ? [...existing.stageHistory] : [];
    if (previousStage !== stage || feedback) {
      history.push({
        stage,
        at: now,
        timestamp: now,
        updatedBy: req.user.name,
        ...(feedback ? { feedback: String(feedback).trim() } : {})
      });
    }

    const updated = await update('candidates', existing.id, {
      stage,
      stageHistory: history,
      ...(feedback ? { recruiterFeedback: String(feedback).trim() } : {})
    });

    // Keep candidate's applications collection entry synced in real time
    const apps = await list('applications');
    const matchingApp = apps.find(
      a =>
        a.candidateId === existing.id ||
        (existing.jobId && a.companyId === company.id && a.userId === existing.userId && a.jobId === existing.jobId)
    );
    if (matchingApp) {
      await update('applications', matchingApp.id, {
        stage,
        stageHistory: history,
        ...(feedback ? { recruiterFeedback: String(feedback).trim() } : {})
      });
    }

    if (previousStage !== stage) {
      const job = existing.jobId ? await getById('jobs', existing.jobId) : null;
      await sendStageUpdateNotification({
        candidate: updated,
        job,
        previousStage,
        newStage: stage,
        feedback: String(feedback || '').trim()
      }).catch(() => {});
    }

    return res.json({ candidate: updated });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/recruiter/candidates/:id/notes — private recruiter notes
router.post('/candidates/:id/notes', async (req, res) => {
  try {
    const noteBody = (req.body?.note || req.body?.text || '').trim();
    if (!noteBody) {
      return res.status(400).json({ error: 'Note text is required.' });
    }

    const company = await resolveRecruiterCompany(req.user);
    const existing = await resolveOrPromoteCandidate(req.params.id, company);
    if (!existing) {
      return res.status(404).json({ error: 'Candidate not found' });
    }

    const newNote = {
      id: `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      author: req.user.name,
      authorId: req.user.id,
      text: noteBody,
      note: noteBody,
      createdAt: new Date().toISOString()
    };

    const existingNotes = Array.isArray(existing.notes) ? existing.notes : [];
    const updated = await update('candidates', existing.id, {
      notes: [newNote, ...existingNotes]
    });

    return res.status(201).json({ note: newNote, candidate: updated });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/recruiter/candidates/:id/flag — flag suspicious candidate profile to Admin moderation
router.post('/candidates/:id/flag', async (req, res) => {
  try {
    const existingCand = await getById('candidates', req.params.id);
    const company = await resolveRecruiterCompany(req.user);
    if (existingCand && existingCand.companyId !== company.id) return res.status(404).json({ error: 'Candidate not found.' });
    const existingProfile =
      (await getById('candidate_profiles', req.params.id)) ||
      (existingCand?.userId ? await findOne('candidate_profiles', 'userId', existingCand.userId) : null);
    const targetUser =
      (existingCand?.userId && (await getById('users', existingCand.userId))) ||
      (existingProfile?.userId && (await getById('users', existingProfile.userId))) ||
      (await getById('users', req.params.id));

    if (!existingCand && (!company.isVerified || !existingProfile || existingProfile.searchable === false)) {
      return res.status(404).json({ error: 'Candidate profile not found' });
    }

    if (existingCand) {
      await update('candidates', existingCand.id, { isFlagged: true });
    }

    const { reason = 'Suspicious profile activity', details = '' } = req.body || {};
    const report = {
      id: `mod-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      targetType: 'candidate',
      targetId: targetUser?.id || existingProfile?.id || existingCand?.id || req.params.id,
      candidateId: existingCand?.id || null,
      userId: targetUser?.id || existingProfile?.userId || existingCand?.userId || null,
      targetTitle: existingCand?.name || existingProfile?.name || targetUser?.name || 'Candidate Profile',
      reason: String(reason).trim() || 'Suspicious profile',
      details: String(details).trim(),
      reporterId: req.user.id,
      reporterEmail: req.user.email,
      status: 'Pending',
      createdAt: new Date().toISOString()
    };

    await upsert('moderation_reports', report.id, report);
    await appendSystemLog(
      'warning',
      `Recruiter flagged candidate ${report.targetTitle} for moderation (${report.reason})`
    );

    return res.status(201).json({ ok: true, report });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// ------------------------------------------------------------------
// Interviews (WebRTC Room Generation & Notifications)
// ------------------------------------------------------------------

// GET /api/recruiter/interviews
router.get('/interviews', async (req, res) => {
  try {
    const company = await resolveRecruiterCompany(req.user);
    const all = await list('interviews');
    const interviews =
      req.user.role === 'admin'
        ? all
        : all.filter(
            i =>
              i.recruiterId === req.user.id ||
              (company?.id && i.companyId === company.id)
          );
    interviews.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ interviews });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/recruiter/interviews
router.post('/interviews', async (req, res) => {
  try {
    const {
      candidateId,
      candidateName,
      candidateEmail,
      jobId,
      role,
      date,
      time,
      mode = 'webrtc'
    } = req.body || {};

    if (!candidateName?.trim() || !role?.trim() || !date || !time) {
      return res.status(400).json({ error: 'candidateName, role, date, and time are required.' });
    }

    const company = await resolveRecruiterCompany(req.user);
    const candRecord = candidateId ? await resolveOrPromoteCandidate(candidateId, company) : null;
    if (candidateId && !candRecord) return res.status(404).json({ error: 'Candidate not found in this workspace.' });
    if (jobId && (await getById('jobs', jobId))?.companyId !== company.id) return res.status(403).json({ error: 'Job not in this workspace.' });
    const resolvedUserId = candRecord?.userId || null;
    const candUser = resolvedUserId ? await getById('users', resolvedUserId) : null;
    const resolvedEmail = candUser?.email || candRecord?.email || candidateEmail || '';

    const roomId = `jbfy-${crypto.randomBytes(16).toString('hex')}`;
    const newInterview = {
      id: `int-${Date.now()}`,
      roomId,
      candidateId: candRecord?.id || candidateId || null,
      candidateUserId: resolvedUserId,
      candidateName: candidateName.trim(),
      candidateEmail: resolvedEmail,
      recruiterId: req.user.id,
      companyId: company.id,
      company: company.name,
      jobId: jobId || candRecord?.jobId || null,
      role: role.trim(),
      date,
      time,
      mode: ['webrtc', 'onsite', 'phone'].includes(String(mode).toLowerCase())
        ? String(mode).toLowerCase()
        : 'webrtc',
      status: 'Upcoming',
      recordingUrl: null,
      createdAt: new Date().toISOString()
    };

    await upsert('interviews', newInterview.id, newInterview);
    await appendSystemLog(
      'info',
      `Scheduled ${newInterview.mode} interview with ${newInterview.candidateName} for ${newInterview.role} (Room ${roomId})`
    );

    await sendInterviewNotification({
      interview: newInterview,
      candidateEmail: resolvedEmail,
      recruiterEmail: req.user.email
    }).catch(() => {});

    return res.status(201).json({ interview: newInterview });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
