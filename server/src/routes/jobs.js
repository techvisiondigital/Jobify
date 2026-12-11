import express from 'express';
import { list, getById, findOne, upsert, update, appendSystemLog } from '../data/store.js';
import { attachUser, requireAuth } from '../middleware/auth.js';
import { searchJobs, indexJob } from '../services/searchService.js';
import { rankJobsForCandidate, scoreCandidateJobMatch } from '../services/matchingService.js';
import { sendEmail } from '../services/notificationService.js';

const router = express.Router();

function normalizeScreeningAnswers(rawAnswers) {
  if (!rawAnswers) return [];
  if (Array.isArray(rawAnswers)) {
    return rawAnswers.map((item, idx) => ({
      questionId: item.questionId || item.id || `q-${idx}`,
      question: item.question || item.label || `Question ${idx + 1}`,
      required: Boolean(item.required),
      answer: String(item.answer ?? item.response ?? '').trim()
    }));
  }
  if (typeof rawAnswers === 'object') {
    return Object.entries(rawAnswers).map(([key, value]) => ({
      questionId: key,
      question: key,
      required: false,
      answer: String(value ?? '').trim()
    }));
  }
  return [];
}

async function resolveCompanyForJob(job) {
  if (!job) return null;
  const companies = await list('companies');
  return (
    companies.find(
      c =>
        (job.companyId && c.id === job.companyId) ||
        (job.companySlug && c.slug?.toLowerCase() === job.companySlug.toLowerCase()) ||
        (job.company && c.name?.toLowerCase() === job.company.toLowerCase())
    ) || null
  );
}

async function resolveCandidateContext(user) {
  if (!user) {
    return {
      skills: ['React', 'JavaScript'],
      experienceYears: 2,
      workPreference: 'hybrid',
      verifiedBadges: []
    };
  }
  const profile =
    (await findOne('candidate_profiles', 'userId', user.id)) ||
    (await getById('candidate_profiles', `prof-${user.id}`));

  return {
    ...(profile || {}),
    skills: profile?.skills?.length ? profile.skills : user.resumeDetails?.skills || [],
    verifiedBadges: user.verifiedBadges || profile?.verifiedBadges || [],
    experienceYears: profile?.experienceYears ?? user.resumeDetails?.experienceYears ?? 2,
    workPreference: profile?.workPreference || user.workPreference || 'hybrid'
  };
}

// GET /api/jobs — searchJobs with query, geo-radius, salary brackets, experience, workplaceType, niche, sourceType, sortBy, pagination
router.get('/', async (req, res) => {
  try {
    const result = await searchJobs(req.query || {});
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/jobs/recommended — AI Semantic Matching (placed before /:id)
router.get('/recommended', attachUser, async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const allJobs = await list('jobs');
    const activeJobs = allJobs.filter(j => (j.status || 'active') === 'active' && !j.isFlagged);
    const candidateCtx = await resolveCandidateContext(req.user);
    const ranked = rankJobsForCandidate(candidateCtx, activeJobs, limit);

    res.json({
      jobs: ranked,
      personalized: Boolean(req.user)
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/jobs/:id — return { job, company }
router.get('/:id', attachUser, async (req, res) => {
  try {
    const job = await getById('jobs', req.params.id);
    if (!job || job.status === 'removed') {
      return res.status(404).json({ error: 'Job not found' });
    }

    const company = await resolveCompanyForJob(job);
    let enrichedJob = job;
    if (req.user) {
      const candCtx = await resolveCandidateContext(req.user);
      const matchBreakdown = scoreCandidateJobMatch(candCtx, job);
      enrichedJob = {
        ...job,
        aiMatch: matchBreakdown.score,
        matchBreakdown
      };
    }

    res.json({ job: enrichedJob, company });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/jobs/:id/apply — validate required customScreeningQuestions, attach cloud resumeUrl, create application & candidate record
router.post('/:id/apply', requireAuth, async (req, res) => {
  try {
    const job = await getById('jobs', req.params.id);
    if (!job || job.status === 'removed') {
      return res.status(404).json({ error: 'Job not found' });
    }
    if (job.status === 'closed') {
      return res.status(400).json({ error: 'This job posting is closed and no longer accepting applications.' });
    }

    const user = req.user;
    const appliedJobIds = Array.isArray(user.appliedJobIds) ? user.appliedJobIds : [];
    const existingApps = await list('applications');
    const duplicateApp = existingApps.find(a => a.userId === user.id && a.jobId === job.id);

    if (appliedJobIds.includes(job.id) || duplicateApp) {
      return res.json({
        alreadyApplied: true,
        appliedJobIds: appliedJobIds.includes(job.id) ? appliedJobIds : [...appliedJobIds, job.id],
        application: duplicateApp || null
      });
    }

    // Validate required custom screening questions
    const screeningQuestions = Array.isArray(job.customScreeningQuestions)
      ? job.customScreeningQuestions
      : [];
    const submittedAnswers = normalizeScreeningAnswers(req.body?.screeningAnswers);

    const validatedAnswers = screeningQuestions.map((q, idx) => {
      const qId = q.id || `q-${idx}`;
      const match = submittedAnswers.find(
        a =>
          a.questionId === qId ||
          (q.question && a.question?.toLowerCase() === q.question.toLowerCase())
      );
      return {
        questionId: qId,
        question: q.question || q.label || `Question ${idx + 1}`,
        required: Boolean(q.required),
        answer: match?.answer || ''
      };
    });

    const missingRequired = validatedAnswers.find(a => a.required && !a.answer);
    if (missingRequired) {
      return res.status(400).json({
        error: `Please answer required screening question: "${missingRequired.question}"`
      });
    }

    const finalAnswers =
      validatedAnswers.length > 0 ? validatedAnswers : submittedAnswers;

    const candCtx = await resolveCandidateContext(user);
    const match = scoreCandidateJobMatch(candCtx, job);
    const resumeUrl =
      user.resumeUrl || user.resumeDetails?.resumeUrl || candCtx.resumeUrl || '';

    const now = new Date().toISOString();
    const stageHistory = [{ stage: 'Applied', at: now, timestamp: now }];

    const newCandidate = {
      id: `cand-${user.id}-${Date.now()}`,
      userId: user.id,
      jobId: job.id,
      companyId: job.companyId || null,
      name: user.name,
      title: candCtx.title || user.title || 'Candidate',
      avatar: user.avatar,
      atsScore: user.resumeDetails?.atsScore || match.score,
      aiMatch: match.score,
      matchBreakdown: match,
      skills: candCtx.skills?.length ? candCtx.skills : ['React', 'JavaScript'],
      verifiedBadges: user.verifiedBadges || [],
      appliedFor: job.title,
      stage: 'Applied',
      experience: candCtx.experience || `${candCtx.experienceYears || 2} Years`,
      email: user.email,
      phone: user.phone || '',
      resumeUrl,
      screeningAnswers: finalAnswers,
      notes: [],
      stageHistory,
      createdAt: now
    };

    const newApplication = {
      id: `app-${user.id}-${Date.now()}`,
      jobId: job.id,
      candidateId: newCandidate.id,
      userId: user.id,
      companyId: job.companyId || null,
      jobTitle: job.title,
      companyName: job.company,
      stage: 'Applied',
      atsScore: newCandidate.atsScore,
      resumeUrl,
      screeningAnswers: finalAnswers,
      recruiterFeedback: '',
      stageHistory,
      createdAt: now
    };

    const updatedApplied = [...appliedJobIds, job.id];
    await Promise.all([
      update('users', user.id, { appliedJobIds: updatedApplied }),
      upsert('candidates', newCandidate.id, newCandidate),
      upsert('applications', newApplication.id, newApplication)
    ]);

    const updatedJob = await update('jobs', job.id, {
      applicantsCount: Number(job.applicantsCount || 0) + 1
    });
    if (updatedJob) {
      await indexJob(updatedJob).catch(() => {});
    }

    await appendSystemLog('info', `${user.name} applied for ${job.title} at ${job.company}`);
    if (user.email) {
      await sendEmail({
        to: user.email,
        subject: `Jobify Application Confirmed: ${job.title} at ${job.company}`,
        text: `Hi ${user.name}, your application for ${job.title} at ${job.company} has been submitted with stage Applied.`,
        templateType: 'application_submitted',
        meta: { jobId: job.id, applicationId: newApplication.id }
      }).catch(() => {});
    }

    return res.status(201).json({
      alreadyApplied: false,
      appliedJobIds: updatedApplied,
      application: newApplication,
      candidate: newCandidate
    });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/jobs/:id/save — toggle job bookmark
router.post('/:id/save', requireAuth, async (req, res) => {
  try {
    const jobId = req.params.id;
    const user = req.user;
    const currentSaved = Array.isArray(user.savedJobIds) ? user.savedJobIds : [];
    const exists = currentSaved.includes(jobId);
    const savedJobIds = exists
      ? currentSaved.filter(id => id !== jobId)
      : [...currentSaved, jobId];

    await update('users', user.id, { savedJobIds });
    res.json({ saved: !exists, savedJobIds });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/jobs/:id/flag — submit job report to Admin Moderation Queue
router.post('/:id/flag', attachUser, async (req, res) => {
  try {
    const job = await getById('jobs', req.params.id);
    if (!job || job.status === 'removed') {
      return res.status(404).json({ error: 'Job not found' });
    }

    const { reason = 'Suspicious or inaccurate listing', details = '' } = req.body || {};
    const report = {
      id: `mod-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      targetType: 'job',
      targetId: job.id,
      targetTitle: job.title,
      company: job.company,
      reason: String(reason).trim() || 'Reported job listing',
      details: String(details).trim(),
      reporterId: req.user?.id || 'anonymous',
      reporterEmail: req.user?.email || '',
      status: 'Pending',
      createdAt: new Date().toISOString()
    };

    await upsert('moderation_reports', report.id, report);
    await update('jobs', job.id, { flagsCount: Number(job.flagsCount || 0) + 1 });
    await appendSystemLog('warning', `Job flagged for moderation: ${job.title} (${report.reason})`);

    return res.status(201).json({ ok: true, report });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
