import express from 'express';
import { list } from '../data/store.js';

const router = express.Router();

function toSlug(val = '') {
  return String(val)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * GET /api/companies
 * Lists verified and active companies for public discovery & branding directory.
 */
router.get('/', async (req, res) => {
  try {
    const includeUnverified = req.query.includeUnverified === 'true';
    const [companies, jobs] = await Promise.all([
      list('companies'),
      list('jobs')
    ]);
    const activeJobs = jobs.filter(j => j.status !== 'closed' && j.status !== 'removed' && !j.isFlagged);

    const formatted = companies
      .filter(c => c.status !== 'inactive')
      .map(c => {
        const isVerified = Boolean(c.isVerified);
        const companyJobs = activeJobs.filter(
          j =>
            j.companyId === c.id
        );
        return {
          ...c,
          slug: c.slug || toSlug(c.name),
          isVerified,
          verified: isVerified,
          benefits: Array.isArray(c.benefits) ? c.benefits : [],
          activeJobsCount: companyJobs.length
        };
      })
      .filter(c => includeUnverified || c.isVerified);

    res.json({ companies: formatted });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

/**
 * GET /api/companies/:slugOrId
 * Public Employer Branding Page returning { company, jobs }.
 */
router.get('/:slugOrId', async (req, res) => {
  try {
    const key = decodeURIComponent(req.params.slugOrId || '').trim().toLowerCase();
    const keySlug = toSlug(key);
    const [companies, allJobs] = await Promise.all([
      list('companies'),
      list('jobs')
    ]);

    const company = companies.find(
      c =>
        c.id?.toLowerCase() === key ||
        c.slug?.toLowerCase() === key ||
        c.slug?.toLowerCase() === keySlug
    );

    if (!company) {
      return res.status(404).json({ error: 'Company profile not found' });
    }
    const isVerified =
      Boolean(company.isVerified);

    const jobs = allJobs
      .filter(
        j =>
          j.status !== 'closed' &&
          j.status !== 'removed' &&
          !j.isFlagged &&
          j.companyId === company.id
      )
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    res.json({
      company: {
        ...company,
        slug: company.slug || toSlug(company.name),
        isVerified,
        verified: isVerified,
        benefits: Array.isArray(company.benefits) ? company.benefits : [],
        activeJobsCount: jobs.length
      },
      jobs
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
