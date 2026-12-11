import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  CreditCard,
  Crown,
  Gift,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';

const SUBSCRIPTION_PLANS = [
  {
    id: 'starter',
    name: 'Starter Free',
    priceLabel: '₹0 / month',
    priceInr: 0,
    desc: 'Essential job posting & basic ATS for emerging hiring teams.',
    features: [
      'Up to 3 active job postings',
      '8-stage Kanban Mini ATS',
      'Standard applicant profile view'
    ]
  },
  {
    id: 'growth',
    name: 'Growth Pro',
    priceLabel: '₹4,999 / month',
    priceInr: 4999,
    recommended: true,
    desc: 'Full passive talent search, AI matching, and WebRTC interviewing.',
    features: [
      'Unlimited active job postings',
      'Boolean Candidate Search (Elasticsearch)',
      'AI Recommended Candidates & WebRTC rooms',
      '100 monthly Premium Credits included'
    ]
  },
  {
    id: 'enterprise',
    name: 'Enterprise Scale',
    priceLabel: '₹14,999 / month',
    priceInr: 14999,
    desc: 'Multi-recruiter seats, priority verification, and custom SLA.',
    features: [
      'Everything in Growth Pro',
      '500 monthly Premium Credits',
      'Priority Employer Verification badge',
      'Dedicated Resend/SMS digest throughput'
    ]
  }
];

const CREDIT_PACKS = [
  { id: 'pack-50', credits: 50, amount: 2499, label: '+50 Credits' },
  { id: 'pack-200', credits: 200, amount: 7999, label: '+200 Credits' },
  { id: 'pack-500', credits: 500, amount: 16999, label: '+500 Credits' }
];

const formatInr = (num) => {
  const n = Number(num);
  if (!Number.isFinite(n)) return '₹0';
  return `₹${new Intl.NumberFormat('en-IN').format(n)}`;
};

export const BillingSubscriptionsTab = () => {
  const { addToast } = useToast();
  const appState = useAppState();
  const refreshAll = appState?.refreshAll;

  const [overview, setOverview] = useState({
    plan: 'starter',
    planName: 'Starter Free',
    status: 'active',
    credits: 0,
    earlyPartnerClaimed: false,
    promoMonths: 0,
    renewsAt: null
  });
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [promoDuration, setPromoDuration] = useState(12);

  const fetchBillingData = async () => {
    const [ovRes, invRes] = await Promise.all([
      apiRequest('/billing/overview'),
      apiRequest('/billing/invoices')
    ]);
    return { ovRes, invRes };
  };

  const applyBillingPayload = (ovRes, invRes) => {
    const ov = ovRes?.overview || ovRes?.subscription || ovRes;
    if (ov) {
      const planVal = ov.plan || ov.tier || ov.activePlan || 'starter';
      setOverview((prev) => ({
        ...prev,
        ...ov,
        plan: planVal,
        planName: ov.planName || ov.activePlanName || planVal || prev.planName,
        credits: ov.credits ?? ov.premiumCredits ?? ov.creditsBalance ?? prev.credits,
        renewsAt: ov.renewsAt || ov.promoExpiresAt || prev.renewsAt,
        earlyPartnerClaimed: Boolean(
          ov.earlyPartnerClaimed ??
            ov.promoClaimed ??
            ov.earlyPartnerPromo?.claimed ??
            (String(planVal).toLowerCase().includes('partner') || Boolean(ov.promoExpiresAt))
        )
      }));
    }
    if (invRes !== undefined && invRes !== null) {
      const invList = invRes?.invoices || invRes?.items || (Array.isArray(invRes) ? invRes : []);
      setInvoices(invList);
    }
  };

  const refreshBillingSilent = async () => {
    try {
      const { ovRes, invRes } = await fetchBillingData();
      applyBillingPayload(ovRes, invRes);
    } catch {
      // ignore silent refresh error
    }
  };

  const loadBilling = async () => {
    setLoading(true);
    try {
      const { ovRes, invRes } = await fetchBillingData();
      applyBillingPayload(ovRes, invRes);
    } catch (err) {
      addToast(err.message || 'Could not load billing overview.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchBillingData()
      .then(({ ovRes, invRes }) => {
        if (!cancelled) applyBillingPayload(ovRes, invRes);
      })
      .catch((err) => {
        if (!cancelled) addToast(err.message || 'Could not load billing overview.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubscribe = async (plan) => {
    setBusyAction(`plan-${plan.id}`);
    try {
      const res = await apiRequest('/billing/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          planId: plan.id,
          plan: plan.id,
          tier: plan.id,
          amount: plan.priceInr
        })
      });
      if (res?.overview || res?.subscription) {
        const updated = res.overview || res.subscription;
        setOverview((prev) => ({ ...prev, ...updated, plan: plan.id, planName: plan.name }));
      } else {
        setOverview((prev) => ({
          ...prev,
          ...(res || {}),
          plan: plan.id,
          planName: plan.name,
          status: 'active'
        }));
      }
      if (res?.invoice) {
        setInvoices((prev) => [res.invoice, ...prev]);
      } else {
        refreshBillingSilent();
      }
      refreshAll?.();
      addToast(`Switched subscription to ${plan.name}!`, 'success');
    } catch (err) {
      addToast(err.message || 'Plan update failed.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleTopUpCredits = async (pack) => {
    setBusyAction(pack.id);
    try {
      const res = await apiRequest('/billing/credits', {
        method: 'POST',
        body: JSON.stringify({
          packId: pack.id,
          credits: pack.credits,
          amount: pack.amount
        })
      });
      const nextCredits =
        res?.credits ?? res?.overview?.credits ?? overview.credits + pack.credits;
      setOverview((prev) => ({ ...prev, credits: nextCredits }));
      if (res?.invoice) {
        setInvoices((prev) => [res.invoice, ...prev]);
      } else {
        refreshBillingSilent();
      }
      refreshAll?.();
      addToast(`Added ${pack.credits} Premium Credits to your account!`, 'success');
    } catch (err) {
      addToast(err.message || 'Could not top up credits.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleClaimEarlyPartner = async () => {
    setBusyAction('promo');
    try {
      const res = await apiRequest('/billing/promo/early-partner', {
        method: 'POST',
        body: JSON.stringify({ months: promoDuration, durationMonths: promoDuration })
      });
      setOverview((prev) => ({
        ...prev,
        ...(res?.overview || {}),
        plan: res?.overview?.plan || 'growth',
        planName: res?.overview?.planName || `Early Partner Premium (${promoDuration} Mo Free)`,
        earlyPartnerClaimed: true,
        promoMonths: promoDuration,
        credits: res?.overview?.credits ?? res?.credits ?? prev.credits,
        renewsAt: res?.overview?.renewsAt || res?.overview?.promoExpiresAt || prev.renewsAt
      }));
      if (res?.invoice) {
        setInvoices((prev) => [res.invoice, ...prev]);
      } else {
        refreshBillingSilent();
      }
      refreshAll?.();
      addToast(
        `Early Partner Launch Promo activated: ${promoDuration} months free Premium Access!`,
        'success'
      );
    } catch (err) {
      addToast(err.message || 'Promo activation failed.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  if (loading) {
    return (
      <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-10 flex items-center justify-center gap-3 text-xs font-semibold text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
        Loading Jobify subscription &amp; billing details...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-left">
      {/* Top Summary Strip: Active Plan + Credits Balance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">
                Active Subscription
              </span>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-brand-500" />
                {overview.planName || overview.plan}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Status:{' '}
                <span className="font-bold text-emerald-600 dark:text-emerald-400 capitalize">
                  {overview.status || 'active'}
                </span>
                {overview.renewsAt && (
                  <>
                    {' '}• Valid until{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {new Date(overview.renewsAt).toLocaleDateString()}
                    </span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={loadBilling}
              className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800"
              title="Refresh billing status"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-navy-800 text-[11px]">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Jobify Employer Billing
            </span>
            {overview.earlyPartnerClaimed && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold">
                <Gift className="w-3.5 h-3.5" />
                Early Partner Promo Active
              </span>
            )}
          </div>
        </div>

        {/* Premium Credits Balance & Top-Up */}
        <div className="lg:col-span-5 border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">
                Premium Credits Balance
              </span>
              <p className="text-3xl font-black text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                <Coins className="w-6 h-6 text-amber-500" />
                {overview.credits ?? 0}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Used for passive candidate unlocks, SMS alerts &amp; featured job boosts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {CREDIT_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleTopUpCredits(pack)}
                className="flex-1 min-w-[115px] px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-700 bg-slate-50 dark:bg-navy-950 hover:border-brand-500 text-left transition-colors disabled:opacity-50"
              >
                <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1">
                  {busyAction === pack.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Zap className="w-3 h-3 text-amber-500" />
                  )}
                  {pack.label}
                </div>
                <div className="text-[10px] font-semibold text-slate-500">{formatInr(pack.amount)}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Early Partner Launch Promo Banner (6-12 Months Free Premium Access) */}
      <div className="border border-brand-300/80 dark:border-brand-500/30 bg-gradient-to-r from-brand-50 via-white to-emerald-50/70 dark:from-navy-900 dark:via-navy-950 dark:to-emerald-950/20 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            Launch Strategy Partner Offer
          </div>
          <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
            Early Partner Launch Promo: 6–12 Months Free Premium Access
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Seed your open roles on Jobify during our launch window and unlock Growth Pro capabilities, Boolean passive talent search, and a ₹0 promo invoice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
          {!overview.earlyPartnerClaimed && (
            <select
              value={promoDuration}
              onChange={(e) => setPromoDuration(Number(e.target.value))}
              className="px-3 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-xs font-bold"
            >
              <option value={6}>6 Months Free</option>
              <option value={12}>12 Months Free</option>
            </select>
          )}
          <button
            type="button"
            disabled={overview.earlyPartnerClaimed || Boolean(busyAction)}
            onClick={handleClaimEarlyPartner}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors ${
              overview.earlyPartnerClaimed
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                : 'bg-brand-600 hover:bg-brand-700 text-white shadow-sm'
            }`}
          >
            {busyAction === 'promo' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Gift className="w-3.5 h-3.5" />
            )}
            {overview.earlyPartnerClaimed ? 'Early Partner Promo Claimed' : 'Claim Free Access'}
          </button>
        </div>
      </div>

      {/* Plan Upgrade Grid */}
      <div className="space-y-3">
        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-brand-500" />
          Recruiter Subscription Plans
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const normalizedPlan = String(overview.plan || '').toLowerCase();
            const isCurrent =
              normalizedPlan === plan.id ||
              (plan.id === 'starter' && normalizedPlan === 'free') ||
              String(overview.planName || '').toLowerCase().includes(plan.id);
            return (
              <div
                key={plan.id}
                className={`border rounded-3xl p-6 flex flex-col justify-between gap-5 ${
                  plan.recommended
                    ? 'border-brand-500 bg-white dark:bg-navy-900 shadow-md'
                    : 'border-slate-200/80 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {plan.name}
                    </h5>
                    {plan.recommended && (
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[10px] font-bold">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xl font-black text-slate-900 dark:text-white">
                    {plan.priceLabel}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{plan.desc}</p>

                  <ul className="space-y-2 pt-2 border-t border-slate-100 dark:border-navy-800">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || Boolean(busyAction)}
                  onClick={() => handleSubscribe(plan)}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                    isCurrent
                      ? 'bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 cursor-default'
                      : 'bg-brand-600 hover:bg-brand-700 text-white'
                  }`}
                >
                  {busyAction === `plan-${plan.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isCurrent ? 'Current Active Plan' : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Invoice History Table */}
      <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-4 h-4 text-brand-500" />
              Invoice &amp; Transaction History ({invoices.length})
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Subscription renewals, credit top-ups, and ₹0 partner promo receipts.
            </p>
          </div>
        </div>

        {invoices.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-navy-700 text-center text-xs text-slate-500">
            No invoices recorded yet. Claim the Early Partner Promo or top up credits to generate your first receipt.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-navy-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3 px-3">Invoice ID</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => {
                  const amount = Number(inv.amount ?? inv.amountInr ?? 0);
                  const status = inv.status || 'Paid';
                  return (
                    <tr
                      key={inv.id || inv.invoiceNumber}
                      className="border-b border-slate-100 dark:border-navy-800/60 text-xs hover:bg-slate-50/70 dark:hover:bg-navy-950/30"
                    >
                      <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {inv.invoiceNumber || inv.id}
                      </td>
                      <td className="py-3 px-3 text-slate-500 dark:text-slate-400">
                        {inv.date || (inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : '—')}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">
                        {inv.description || inv.planName || 'Jobify Employer Billing'}
                      </td>
                      <td className="py-3 px-3 font-extrabold text-slate-900 dark:text-white">
                        {formatInr(amount)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                            amount === 0
                              ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400'
                              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {String(status).replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
