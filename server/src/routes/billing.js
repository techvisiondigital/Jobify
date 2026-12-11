import express from 'express';
import { list } from '../data/store.js';
import { requireAuth, sanitizeUser } from '../middleware/auth.js';

const router = express.Router();

const PLAN_CATALOG = {
  free: { code: 'free', name: 'Starter Free', priceInr: 0, monthlyCredits: 0 },
  starter: { code: 'starter', name: 'Starter Free', priceInr: 0, monthlyCredits: 0 },
  growth: { code: 'growth', name: 'Growth Pro', priceInr: 4999, monthlyCredits: 100 },
  enterprise: { code: 'enterprise', name: 'Enterprise Scale', priceInr: 14999, monthlyCredits: 500 },
  gold: { code: 'gold', name: 'Candidate Gold', priceInr: 499, monthlyCredits: 25 },
  platinum: { code: 'platinum', name: 'Candidate Platinum', priceInr: 999, monthlyCredits: 60 },
  diamond: { code: 'diamond', name: 'Candidate Diamond', priceInr: 1999, monthlyCredits: 150 }
};


async function resolveBillingContext(user) {
  let company = null;
  if (user.role === 'recruiter' || user.companyId) {
    const companies = await list('companies');
    company =
      (user.companyId && companies.find(c => c.id === user.companyId)) ||
      companies.find(c => c.ownerUserId === user.id) ||
      null;
  }
  return { user, company };
}

function buildOverview(user, company) {
  const planCode = company?.activePlan || user.subscriptionTier || 'starter';
  const isPromo =
    Boolean(company?.earlyPartnerClaimed) ||
    Boolean(user.earlyPartnerClaimed) ||
    String(planCode).startsWith('partner_free_');

  const planMeta = PLAN_CATALOG[planCode];
  const promoMonths = company?.promoMonths || user.promoMonths || (isPromo ? 12 : 0);
  const planName = isPromo
    ? `Early Partner Premium (${promoMonths} Mo Free)`
    : planMeta?.name || String(planCode);

  const credits = Number(company?.creditsBalance ?? user.creditsBalance ?? 0);

  return {
    plan: isPromo ? 'growth' : planCode,
    planCode,
    planName,
    status: isPromo ? 'promo_active' : 'active',
    credits,
    creditsBalance: credits,
    earlyPartnerClaimed: isPromo,
    promoMonths,
    promoExpiresAt: company?.promoExpiresAt || user.promoExpiresAt || null,
    renewsAt: company?.renewsAt || user.renewsAt || null,
    companyId: company?.id || null,
    companyName: company?.name || user.companyName || null
  };
}

// GET /api/billing/overview
router.get('/overview', requireAuth, async (req, res) => {
  try {
    const { user, company } = await resolveBillingContext(req.user);
    const overview = buildOverview(user, company);
    res.json({ overview, subscription: overview, user: sanitizeUser(user) });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// GET /api/billing/invoices
router.get('/invoices', requireAuth, async (req, res) => {
  try {
    const { user, company } = await resolveBillingContext(req.user);
    const all = await list('subscriptions_invoices');
    const invoices =
      user.role === 'admin'
        ? all
        : all.filter(
            inv =>
              inv.userId === user.id ||
              (company?.id && inv.companyId === company.id)
          );
    invoices.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    res.json({ invoices });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// Replace this guard only with a processor-backed, idempotent settlement flow.
router.use(['/subscribe', '/credits', '/promo/early-partner'], requireAuth, (_req, res) => {
  res.status(503).json({ error: 'Billing and promotional grants are not enabled.' });
});

export default router;
