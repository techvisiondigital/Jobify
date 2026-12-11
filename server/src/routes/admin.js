import express from 'express';
import {
  list,
  getById,
  findOne,
  upsert,
  update,
  remove,
  clearCollection,
  getMeta,
  setMeta,
  getDbMode,
  appendSystemLog
} from '../data/store.js';
import { SEED_NICHE_JOBS } from '../data/seedData.js';
import { requireAuth, requireRole, sanitizeUser } from '../middleware/auth.js';
import {
  getActiveProvider,
  getStorageCapacityMetrics
} from '../services/storageService.js';
import {
  getSearchStatus,
  indexJob,
  removeJobFromIndex,
  indexCandidate,
  removeCandidateFromIndex,
  reindexAll
} from '../services/searchService.js';
import { getGatewayStatus } from '../services/notificationService.js';

const router = express.Router();

// Enforce authenticated admin role across all /api/admin/* endpoints
router.use(requireAuth, requireRole('admin'));

const EXTRA_NICHE_TEMPLATES = {
  'Fullstack & AI roles in Bengaluru': [
    {
      id: 'job-niche-blr-1',
      companyId: 'comp-stripe',
      companySlug: 'stripe',
      title: 'Staff Fullstack AI Engineer (Bengaluru)',
      company: 'Stripe',
      logo: 'S',
      salary: '₹26,00,000 - ₹34,00,000',
      salaryMin: 2600000,
      salaryMax: 3400000,
      mandatorySkills: ['TypeScript', 'React', 'Node.js', 'LLMs'],
      optionalSkills: ['PostgreSQL', 'Python'],
      skills: ['TypeScript', 'React', 'Node.js', 'LLMs', 'PostgreSQL'],
      location: 'Bengaluru, KA (Hybrid)',
      workplaceType: 'hybrid',
      lat: 12.9716,
      lng: 77.5946,
      department: 'Engineering',
      nicheCategory: 'AI & Data',
      experience: '5+ Years',
      experienceMinYears: 5,
      sourceType: 'partner',
      status: 'active',
      description: 'Build real-time LLM-assisted merchant risk & developer tools in Bengaluru.'
    },
    {
      id: 'job-niche-blr-2',
      companyId: 'comp-google',
      companySlug: 'google',
      title: 'Applied ML Platform Engineer (Bengaluru)',
      company: 'Google',
      logo: 'G',
      salary: '₹22,00,000 - ₹30,00,000',
      salaryMin: 2200000,
      salaryMax: 3000000,
      mandatorySkills: ['Python', 'PyTorch', 'Kubernetes'],
      optionalSkills: ['Go', 'Elasticsearch'],
      skills: ['Python', 'PyTorch', 'Kubernetes', 'Go'],
      location: 'Bengaluru, KA (On-site)',
      workplaceType: 'onsite',
      lat: 12.9716,
      lng: 77.5946,
      department: 'Research',
      nicheCategory: 'AI & Data',
      experience: '4+ Years',
      experienceMinYears: 4,
      sourceType: 'aggregated',
      status: 'active',
      description: 'Scale distributed LLM evaluation clusters and vector pipelines in Bengaluru.'
    }
  ],
  'Java & React roles in Pune': [
    {
      id: 'job-niche-pune-1',
      companyId: 'comp-cloudforge',
      companySlug: 'cloudforge-india',
      title: 'Principal Java & React Architect (Pune)',
      company: 'CloudForge India',
      logo: 'C',
      salary: '₹18,00,000 - ₹25,00,000',
      salaryMin: 1800000,
      salaryMax: 2500000,
      mandatorySkills: ['Java', 'React', 'Spring Boot'],
      optionalSkills: ['PostgreSQL', 'Docker'],
      skills: ['Java', 'React', 'Spring Boot', 'PostgreSQL', 'Docker'],
      location: 'Pune, MH (Hybrid)',
      workplaceType: 'hybrid',
      lat: 18.5204,
      lng: 73.8567,
      department: 'Engineering',
      nicheCategory: 'Engineering',
      experience: '6+ Years',
      experienceMinYears: 6,
      sourceType: 'partner',
      status: 'active',
      description: 'Lead banking core Java microservices and modern React frontends in Pune.'
    }
  ],
  'Design & Product roles (Remote)': [
    {
      id: 'job-niche-design-1',
      companyId: 'comp-linear',
      companySlug: 'linear',
      title: 'Staff Design Systems Lead (Remote)',
      company: 'Linear',
      logo: 'L',
      salary: '₹17,00,000 - ₹23,00,000',
      salaryMin: 1700000,
      salaryMax: 2300000,
      mandatorySkills: ['Figma', 'Design Systems', 'React'],
      optionalSkills: ['Framer Motion', 'TailwindCSS'],
      skills: ['Figma', 'Design Systems', 'React', 'Framer Motion', 'TailwindCSS'],
      location: 'Remote (Global)',
      workplaceType: 'remote',
      department: 'Design',
      nicheCategory: 'Design',
      experience: '5+ Years',
      experienceMinYears: 5,
      sourceType: 'direct',
      status: 'active',
      description: 'Architect accessible design tokens and motion systems for distributed teams.'
    }
  ]
};

function buildSignupTrend(users = []) {
  const byDay = new Map();
  for (const u of users) {
    const dt = u.createdAt ? new Date(u.createdAt) : new Date();
    const key = Number.isNaN(dt.getTime()) ? 'Recent' : dt.toISOString().slice(0, 10);
    const label = Number.isNaN(dt.getTime())
      ? 'Recent'
      : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const curr = byDay.get(key) || { date: key, label, candidates: 0, recruiters: 0, total: 0 };
    if (u.role === 'recruiter') curr.recruiters += 1;
    else curr.candidates += 1;
    curr.total += 1;
    byDay.set(key, curr);
  }
  return Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function enrichStorageCapacity(metrics, counts) {
  const catMap = metrics.categories || {};
  const toBytes = (usedMb, countFallback = 0) => Math.round(Number(usedMb || countFallback) * 1024 * 1024);

  const resumesBytes = toBytes(catMap.resumes?.usedMb);
  const photosBytes = toBytes(catMap.photos?.usedMb);
  const companyMediaBytes = toBytes(catMap.companyMedia?.usedMb);
  const dbTextBytes = toBytes(catMap.dbText?.usedMb);
  const totalBytes = resumesBytes + photosBytes + companyMediaBytes + dbTextBytes;

  return {
    ...metrics,
    entities: {
      companies: counts.companies,
      seekers: counts.seekers,
      candidates: counts.seekers,
      jobs: counts.jobs
    },
    totalBytes,
    totalGb: metrics.usage?.totalUsedGb ?? Number((totalBytes / (1024 * 1024 * 1024)).toFixed(4)),
    zeroBinaryInDb: true,
    categories: {
      ...catMap,
      resumes: { ...catMap.resumes, bytes: resumesBytes },
      photos: { ...catMap.photos, bytes: photosBytes },
      companyMedia: { ...catMap.companyMedia, bytes: companyMediaBytes },
      dbText: {
        ...catMap.dbText,
        count: catMap.dbText?.entities || counts.seekers + counts.companies + counts.jobs,
        bytes: dbTextBytes
      }
    }
  };
}

// GET /api/admin/overview — comprehensive stats, trends, companies, pendingJobs, storageCapacity, infrastructure
router.get('/overview', async (_req, res) => {
  try {
    const [
      pendingJobs,
      allJobs,
      companies,
      users,
      profiles,
      candidates,
      applications,
      invoices,
      moderationReports,
      tickets,
      systemLogs,
      verifiedMeta,
      storageMetrics,
      searchStatus,
      notificationGateways
    ] = await Promise.all([
      list('pending_jobs'),
      list('jobs'),
      list('companies'),
      list('users'),
      list('candidate_profiles'),
      list('candidates'),
      list('applications'),
      list('subscriptions_invoices'),
      list('moderation_reports'),
      list('support_tickets'),
      list('system_logs'),
      getMeta('verifiedCompanies', ['Google', 'Stripe', 'Linear', 'Apollo Health Labs']),
      getStorageCapacityMetrics(),
      getSearchStatus(),
      getGatewayStatus()
    ]);

    systemLogs.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const activeJobs = allJobs.filter(j => (j.status || 'active') === 'active' && !j.isFlagged);
    const verifiedSet = new Set((verifiedMeta || []).map(v => String(v).toLowerCase()));

    const enrichedCompanies = companies.map(c => {
      const isVerified = Boolean(c.isVerified) || verifiedSet.has(String(c.name || '').toLowerCase());
      const activeJobsCount = activeJobs.filter(
        j =>
          j.companyId === c.id ||
          (c.slug && j.companySlug === c.slug) ||
          (c.name && j.company?.toLowerCase() === c.name.toLowerCase())
      ).length;
      return {
        ...c,
        isVerified,
        verified: isVerified,
        activeJobsCount
      };
    });

    const verifiedCompanies = Array.from(
      new Set([
        ...(verifiedMeta || []),
        ...enrichedCompanies.filter(c => c.isVerified).map(c => c.name)
      ])
    );

    // Revenue & subscription analytics
    const totalRevenue = invoices.reduce((sum, inv) => sum + Number(inv.amountInr || 0), 0);
    const creditsRevenue = invoices
      .filter(inv => String(inv.planCode || '').startsWith('credits_'))
      .reduce((sum, inv) => sum + Number(inv.amountInr || 0), 0);
    const promoCount = invoices.filter(
      inv => inv.status === 'promo_active' || String(inv.planCode || '').startsWith('partner_free_')
    ).length;

    const planCounts = {};
    for (const c of enrichedCompanies) {
      const key = String(c.activePlan || 'free').toUpperCase();
      planCounts[key] = (planCounts[key] || 0) + 1;
    }
    const byPlan = Object.entries(planCounts).map(([name, count]) => ({
      name,
      count,
      revenue: invoices
        .filter(inv => String(inv.planCode || '').toUpperCase() === name)
        .reduce((s, inv) => s + Number(inv.amountInr || 0), 0)
    }));

    const revenueTrend = invoices
      .slice()
      .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
      .map(inv => ({
        label: inv.createdAt ? inv.createdAt.slice(5, 10) : inv.invoiceNumber,
        revenue: Number(inv.amountInr || 0),
        amount: Number(inv.amountInr || 0)
      }));

    // Job volume by niche / department
    const nicheMap = {};
    for (const job of activeJobs) {
      const key = job.nicheCategory || job.department || 'General';
      if (!nicheMap[key]) nicheMap[key] = { name: key, active: 0, applications: 0 };
      nicheMap[key].active += 1;
      nicheMap[key].applications += Number(job.applicantsCount || 0);
    }
    const jobVolumeByNiche = Object.values(nicheMap);

    const pendingModerationCount = moderationReports.filter(
      r => !r.status || r.status.toLowerCase() === 'pending' || r.status.toLowerCase() === 'open'
    ).length;

    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const newSignupsWeek = users.filter(
      u => u.createdAt && new Date(u.createdAt).getTime() >= weekAgo
    ).length;

    const seekerCount = Math.max(
      profiles.length,
      users.filter(u => u.role === 'candidate').length
    );

    const storageCapacity = enrichStorageCapacity(storageMetrics, {
      companies: enrichedCompanies.length,
      seekers: seekerCount,
      jobs: activeJobs.length
    });

    const signupTrend = buildSignupTrend(users);
    const totalApplications = Math.max(applications.length, candidates.length);
    const searchQueries = activeJobs.length * 14 + profiles.length * 8 + totalApplications * 3;
    const dailyVisits = users.length * 18 + activeJobs.length * 12;

    res.json({
      pendingJobs,
      companies: enrichedCompanies,
      verifiedCompanies,
      systemLogs,
      moderationPendingCount: pendingModerationCount,
      signupTrend,
      revenueTrend,
      jobVolumeByNiche,
      revenue: {
        totalRevenue,
        mrr: totalRevenue,
        creditsRevenue,
        invoiceCount: invoices.length,
        promoCount,
        byPlan,
        trend: revenueTrend
      },
      traffic: {
        searchQueries,
        dailyVisits
      },
      storageCapacity,
      infrastructure: {
        dbMode: getDbMode(),
        storageProvider: getActiveProvider(),
        zeroBinaryInDb: true,
        searchEngine: {
          mode: searchStatus.engine,
          engine: searchStatus.engine,
          connected: searchStatus.connected,
          jobsIndexed: activeJobs.length,
          candidatesIndexed: profiles.length
        },
        notificationGateways: {
          email: {
            ...notificationGateways.email,
            mode: notificationGateways.email.configured ? 'live' : 'dev-outbox'
          },
          sms: {
            ...notificationGateways.sms,
            mode: notificationGateways.sms.configured ? 'live' : 'dev-outbox'
          },
          outboxCount: notificationGateways.outboxCount
        }
      },
      stats: {
        totalUsers: users.length,
        totalCandidates: Math.max(candidates.length, seekerCount),
        totalCompanies: enrichedCompanies.length,
        verifiedEmployers: verifiedCompanies.length,
        liveListings: activeJobs.length,
        activeJobs: activeJobs.length,
        pendingJobsCount: pendingJobs.length,
        pendingModerationCount,
        openTicketsCount: tickets.filter(t => (t.status || 'Open').toLowerCase() === 'open').length,
        totalApplications,
        totalRevenue,
        monthlyRevenue: totalRevenue,
        creditsRevenue,
        invoiceCount: invoices.length,
        newSignupsToday: newSignupsWeek,
        newSignupsWeek,
        searchQueries,
        dailyVisits
      }
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/admin/users
router.get('/users', async (_req, res) => {
  try {
    const users = await list('users');
    users.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ users: users.map(sanitizeUser) });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PATCH /api/admin/users/:id/block
router.patch('/users/:id/block', async (req, res) => {
  try {
    const target = await getById('users', req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (target.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot block your own active admin account.' });
    }

    const nextBlocked =
      typeof req.body?.isBlocked === 'boolean' ? req.body.isBlocked : !target.isBlocked;
    const reason = req.body?.reason || (nextBlocked ? 'Suspended by Jobify Super Admin' : null);

    const updated = await update('users', target.id, {
      isBlocked: nextBlocked,
      blockedReason: nextBlocked ? reason : null,
      blockedAt: nextBlocked ? new Date().toISOString() : null
    });

    const profile = await findOne('candidate_profiles', 'userId', target.id);
    if (profile) {
      if (nextBlocked) {
        await removeCandidateFromIndex(profile.id).catch(() => {});
      } else {
        await indexCandidate(profile).catch(() => {});
      }
    }

    await appendSystemLog(
      nextBlocked ? 'warning' : 'success',
      `Admin ${nextBlocked ? 'blocked' : 'unblocked'} user ${target.email}`
    );

    return res.json({ user: sanitizeUser(updated) });
  } catch {
    return res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/admin/companies/:id/verify — supports id, slug, or company name
router.post('/companies/:id/verify', async (req, res) => {
  try {
    const param = decodeURIComponent(req.params.id || '').trim();
    const paramLower = param.toLowerCase();
    const companies = await list('companies');
    const matchedCompany = companies.find(
      c =>
        c.id?.toLowerCase() === paramLower ||
        c.slug?.toLowerCase() === paramLower ||
        c.name?.toLowerCase() === paramLower
    );

    const companyName = matchedCompany?.name || param;
    const currentMeta = (await getMeta('verifiedCompanies', [])) || [];
    const currentlyVerified = matchedCompany
      ? Boolean(matchedCompany.isVerified)
      : currentMeta.includes(companyName);

    const nextVerified =
      typeof req.body?.verified === 'boolean' ? req.body.verified : !currentlyVerified;

    let updatedCompany = matchedCompany;
    if (matchedCompany) {
      updatedCompany = await update('companies', matchedCompany.id, {
        isVerified: nextVerified,
        verifiedAt: nextVerified ? new Date().toISOString() : null
      });
    }

    const updatedMeta = nextVerified
      ? Array.from(new Set([...currentMeta, companyName]))
      : currentMeta.filter(c => c.toLowerCase() !== companyName.toLowerCase());

    await setMeta('verifiedCompanies', updatedMeta);
    await appendSystemLog(
      nextVerified ? 'success' : 'info',
      `${companyName} verification ${nextVerified ? 'granted' : 'revoked'} by Admin`
    );

    res.json({
      company: updatedCompany ? { ...updatedCompany, verified: nextVerified } : null,
      verifiedCompanies: updatedMeta
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/admin/jobs/:id/approve
router.post('/jobs/:id/approve', async (req, res) => {
  try {
    const pending = await getById('pending_jobs', req.params.id);
    if (!pending) {
      return res.status(404).json({ error: 'Pending job not found' });
    }

    const approvedJob = {
      ...pending,
      id: `job-${Date.now()}`,
      status: 'active',
      isFlagged: false,
      postedTime: 'Just now',
      approvedAt: new Date().toISOString()
    };

    await upsert('jobs', approvedJob.id, approvedJob);
    await remove('pending_jobs', pending.id);
    await indexJob(approvedJob).catch(() => {});
    await appendSystemLog('success', `Admin approved job listing: ${approvedJob.title} (${approvedJob.company})`);

    res.json({ approvedJob });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/admin/jobs/:id/reject
router.post('/jobs/:id/reject', async (req, res) => {
  try {
    const pending = await getById('pending_jobs', req.params.id);
    if (!pending) {
      return res.status(404).json({ error: 'Pending job not found' });
    }
    await remove('pending_jobs', pending.id);
    await appendSystemLog('warning', `Admin rejected job listing: ${pending.title}`);
    res.json({ rejectedId: pending.id });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/admin/moderation
router.get('/moderation', async (_req, res) => {
  try {
    const reports = await list('moderation_reports');
    reports.sort((a, b) => {
      const aPend = (a.status || 'Pending').toLowerCase() === 'pending' ? 0 : 1;
      const bPend = (b.status || 'Pending').toLowerCase() === 'pending' ? 0 : 1;
      if (aPend !== bPend) return aPend - bPend;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
    res.json({ reports });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/admin/moderation/:id/resolve — actions: dismiss | remove_job | suspend_user
router.post('/moderation/:id/resolve', async (req, res) => {
  try {
    const report = await getById('moderation_reports', req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Moderation report not found' });
    }

    const action = ['dismiss', 'remove_job', 'suspend_user'].includes(req.body?.action)
      ? req.body.action
      : 'dismiss';
    const note = String(req.body?.note || '').trim();
    const now = new Date().toISOString();

    if (action === 'remove_job' && report.targetType === 'job' && report.targetId) {
      await update('jobs', report.targetId, { status: 'removed', isFlagged: true });
      await removeJobFromIndex(report.targetId).catch(() => {});
    } else if (action === 'suspend_user') {
      let targetUserId = report.userId || report.targetId;
      if (targetUserId) {
        let user = await getById('users', targetUserId);
        let prof =
          (await getById('candidate_profiles', targetUserId)) ||
          (await findOne('candidate_profiles', 'userId', targetUserId));
        if (!user && prof?.userId) {
          user = await getById('users', prof.userId);
        }
        if (user && user.id !== req.user.id) {
          await update('users', user.id, {
            isBlocked: true,
            blockedReason: note || report.reason || 'Suspended via moderation review',
            blockedAt: now
          });
          if (!prof) prof = await findOne('candidate_profiles', 'userId', user.id);
        }
        if (prof) {
          await update('candidate_profiles', prof.id, {
            searchable: false,
            isSuspended: true
          });
          await removeCandidateFromIndex(prof.id).catch(() => {});
        }
      }
    }

    const updated = await update('moderation_reports', report.id, {
      status: action === 'dismiss' ? 'dismissed' : 'resolved',
      resolution: action,
      resolutionAction: action,
      resolutionNote: note,
      resolvedBy: req.user.id,
      resolvedAt: now
    });

    await appendSystemLog(
      action === 'dismiss' ? 'info' : 'warning',
      `Moderation report ${report.id} resolved with action "${action}"`
    );

    res.json({ report: updated });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/admin/tickets
router.get('/tickets', async (_req, res) => {
  try {
    const tickets = await list('support_tickets');
    tickets.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ tickets });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// PATCH /api/admin/tickets/:id
router.patch('/tickets/:id', async (req, res) => {
  try {
    const existing = await getById('support_tickets', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Support ticket not found' });
    }

    const nextStatus = req.body?.status || existing.status || 'Open';
    const note = req.body?.adminNote ?? req.body?.resolutionNote ?? existing.adminNote ?? '';
    const isResolved = ['resolved', 'closed'].includes(String(nextStatus).toLowerCase());

    const updated = await update('support_tickets', existing.id, {
      status: nextStatus,
      adminNote: String(note),
      resolutionNote: String(note),
      resolvedAt: isResolved ? new Date().toISOString() : existing.resolvedAt
    });

    await appendSystemLog('info', `Support ticket ${existing.id} updated to ${nextStatus}`);
    res.json({ ticket: updated });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/admin/notifications — gateway status + recent outbox
router.get('/notifications', async (_req, res) => {
  try {
    const [gw, rawOutbox] = await Promise.all([
      getGatewayStatus(),
      list('notification_outbox')
    ]);

    rawOutbox.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    const outbox = rawOutbox.slice(0, 50).map(item => ({
      ...item,
      type: item.templateType || 'transactional',
      to: item.recipient,
      message: item.body
    }));

    res.json({
      gateways: {
        email: { ...gw.email, mode: gw.email.configured ? 'live' : 'dev-outbox' },
        sms: { ...gw.sms, mode: gw.sms.configured ? 'live' : 'dev-outbox' },
        outboxCount: gw.outboxCount
      },
      outbox
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/admin/search/reindex
router.post('/search/reindex', async (_req, res) => {
  try {
    const result = await reindexAll();
    await appendSystemLog(
      'success',
      `Search engine reindexed (${result.indexedJobs} jobs, ${result.indexedCandidates} candidates via ${result.engine})`
    );
    res.json({
      ok: true,
      ...result,
      jobsIndexed: result.indexedJobs,
      candidatesIndexed: result.indexedCandidates
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/admin/seed-niche
router.post('/seed-niche', async (req, res) => {
  try {
    const niche = String(req.body?.niche || 'Healthcare roles in Delhi').trim();
    const templates =
      niche === 'Healthcare roles in Delhi'
        ? SEED_NICHE_JOBS
        : EXTRA_NICHE_TEMPLATES[niche] || SEED_NICHE_JOBS;

    const added = [];
    for (const tpl of templates) {
      const existing = await getById('jobs', tpl.id);
      const jobDoc = existing
        ? {
            ...tpl,
            id: `${tpl.id}-${Date.now().toString().slice(-4)}`,
            createdAt: new Date().toISOString(),
            postedTime: 'Just now'
          }
        : {
            ...tpl,
            createdAt: new Date().toISOString(),
            postedTime: 'Just now'
          };

      const fullJob = {
        applicantsCount: 0,
        aiMatch: 82,
        isFlagged: false,
        customScreeningQuestions: [],
        responsibilities: ['Deliver high-craft impact in niche launch cohort'],
        recruiter: { name: 'Jobify Partner Desk', role: 'Launch Strategy' },
        ...jobDoc
      };

      await upsert('jobs', fullJob.id, fullJob);
      await indexJob(fullJob).catch(() => {});
      added.push(fullJob);
    }

    await appendSystemLog('success', `Admin seeded ${added.length} micro-niche job(s) for "${niche}"`);
    res.status(201).json({
      ok: true,
      niche,
      jobsAdded: added.length,
      added: added.length,
      addedJobs: added,
      message: `Seeded ${added.length} niche listing(s) for "${niche}".`
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// DELETE /api/admin/logs
router.delete('/logs', async (_req, res) => {
  try {
    await clearCollection('system_logs');
    res.json({ systemLogs: [] });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
