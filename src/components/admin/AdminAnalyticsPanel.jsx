import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import {
  TrendingUp,
  Briefcase,
  IndianRupee,
  Activity,
  Users,
  Globe,
  CreditCard,
  Layers
} from 'lucide-react';

const CHART_COLORS = ['#3b6beb', '#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#ec4899'];

const formatInr = (value) => {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

export const AdminAnalyticsPanel = ({
  overview,
  jobs = [],
  candidates = [],
  companies = []
}) => {
  const stats = overview?.stats || {};
  const analytics = overview?.analytics || {};
  const revenue = overview?.revenue || analytics?.revenue || {};
  const traffic = overview?.traffic || analytics?.traffic || {};

  // Live sign-up trend from backend (no static mock array fallback)
  const signupTrend =
    overview?.signupTrend ||
    overview?.signupsTrend ||
    analytics?.signupTrend ||
    overview?.trends?.signups ||
    [];

  // Live revenue trend from backend
  const revenueTrend =
    overview?.revenueTrend ||
    revenue?.trend ||
    analytics?.revenueTrend ||
    overview?.trends?.revenue ||
    [];

  // Active job volume by niche / department (from backend or derived directly from live jobs array)
  const rawJobVolume =
    overview?.jobVolumeByNiche ||
    overview?.jobsByNiche ||
    analytics?.jobsByNiche ||
    overview?.trends?.jobs ||
    null;

  const jobVolumeData = useMemo(() => {
    if (Array.isArray(rawJobVolume) && rawJobVolume.length > 0) {
      return rawJobVolume.map((item) => ({
        name: item.name || item.niche || item.department || item.label || 'General',
        active: Number(item.active ?? item.count ?? item.jobs ?? 0),
        applications: Number(item.applications ?? 0)
      }));
    }
    const counts = {};
    jobs.forEach((job) => {
      const key = job.nicheCategory || job.department || 'General';
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([name, active]) => ({
      name,
      active,
      applications: 0
    }));
  }, [rawJobVolume, jobs]);

  // Subscription & credit revenue distribution (from live overview or live companies plans)
  const rawPlanBreakdown =
    revenue?.byPlan ||
    revenue?.tierDistribution ||
    overview?.subscriptionBreakdown ||
    analytics?.subscriptionBreakdown ||
    null;

  const planDistribution = useMemo(() => {
    if (Array.isArray(rawPlanBreakdown) && rawPlanBreakdown.length > 0) {
      return rawPlanBreakdown.map((entry, idx) => ({
        name: entry.name || entry.plan || entry.tier || `Tier ${idx + 1}`,
        value: Number(entry.count ?? entry.value ?? entry.subscribers ?? 0),
        revenue: Number(entry.revenue ?? entry.amount ?? 0),
        color: entry.color || CHART_COLORS[idx % CHART_COLORS.length]
      }));
    }
    if (Array.isArray(companies) && companies.length > 0) {
      const planCounts = {};
      companies.forEach((c) => {
        const plan = (c.activePlan || 'free').toUpperCase();
        planCounts[plan] = (planCounts[plan] || 0) + 1;
      });
      return Object.entries(planCounts).map(([name, value], idx) => ({
        name,
        value,
        revenue: 0,
        color: CHART_COLORS[idx % CHART_COLORS.length]
      }));
    }
    return [];
  }, [rawPlanBreakdown, companies]);

  // SourceType distribution (direct vs aggregated vs partner launch strategy)
  const sourceBreakdown = useMemo(() => {
    const map = { direct: 0, aggregated: 0, partner: 0 };
    jobs.forEach((j) => {
      const key = (j.sourceType || 'direct').toLowerCase();
      map[key] = (map[key] || 0) + 1;
    });
    return [
      { label: 'Direct Employer Postings', count: map.direct, color: 'bg-brand-500' },
      { label: 'Early Partner Exclusives', count: map.partner, color: 'bg-emerald-500' },
      { label: 'Aggregated / Seeded Roles', count: map.aggregated, color: 'bg-indigo-500' }
    ];
  }, [jobs]);

  const totalSignups =
    stats.totalUsers ??
    analytics.totalSignups ??
    stats.totalCandidates ??
    candidates.length;
  const activeJobsCount = stats.liveListings ?? stats.activeJobs ?? jobs.length;
  const totalRevenue =
    revenue.totalRevenue ?? stats.totalRevenue ?? revenue.mrr ?? stats.monthlyRevenue ?? 0;
  const creditsRevenue = revenue.creditsRevenue ?? stats.creditsRevenue ?? 0;
  const searchQueriesCount = traffic.searchQueries ?? stats.searchQueries ?? 0;
  const dailyTraffic = traffic.dailyVisits ?? traffic.pageViews ?? stats.dailyVisits ?? 0;
  const totalApplications = stats.totalApplications ?? candidates.length;

  return (
    <div className="flex flex-col gap-6">
      {/* Live KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Platform Accounts',
            value: totalSignups.toLocaleString('en-IN'),
            sub: `${stats.newSignupsToday ?? analytics.newSignupsWeek ?? 0} recent sign-ups`,
            icon: Users,
            accent: 'text-brand-600 dark:text-brand-400 bg-brand-500/10'
          },
          {
            label: 'Active Job Volume',
            value: activeJobsCount.toLocaleString('en-IN'),
            sub: `${stats.pendingJobsCount ?? overview?.pendingJobs?.length ?? 0} pending moderation`,
            icon: Briefcase,
            accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
          },
          {
            label: 'Subscription & Credit Revenue',
            value: formatInr(totalRevenue),
            sub: `Credits Top-ups: ${formatInr(creditsRevenue)}`,
            icon: IndianRupee,
            accent: 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
          },
          {
            label: 'Traffic & Search Throughput',
            value: dailyTraffic > 0 ? dailyTraffic.toLocaleString('en-IN') : `${totalApplications} Apps`,
            sub: `${searchQueriesCount.toLocaleString('en-IN')} search queries indexed`,
            icon: Activity,
            accent: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10'
          }
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-2xl p-5 shadow-sm flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{card.label}</p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.sub}</p>
              </div>
              <div className={`p-3 rounded-xl ${card.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 1: New Sign-Ups Trend & Revenue Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-brand-500" />
                Live Sign-Ups & Traffic Trend
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Real-time registrations from `/api/admin/overview` (candidates, recruiters, and traffic)
              </p>
            </div>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              Live Telemetry
            </span>
          </div>

          {signupTrend.length > 0 ? (
            <div className="h-64 w-full text-xs">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={signupTrend} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <defs>
                    <linearGradient id="jobifySignupCand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b6beb" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#3b6beb" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="jobifySignupRec" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.15} />
                  <XAxis
                    dataKey={signupTrend[0]?.label ? 'label' : signupTrend[0]?.month ? 'month' : 'date'}
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#0b0f19',
                      border: '1px solid #1b294e',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={signupTrend[0]?.candidates !== undefined ? 'candidates' : 'total'}
                    name="Candidates / Total"
                    stroke="#3b6beb"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#jobifySignupCand)"
                  />
                  {signupTrend[0]?.recruiters !== undefined && (
                    <Area
                      type="monotone"
                      dataKey="recruiters"
                      name="Recruiters"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#jobifySignupRec)"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 rounded-2xl border border-dashed border-slate-200 dark:border-navy-800 flex flex-col items-center justify-center text-center px-6">
              <Globe className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Awaiting live time-series trend from backend
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Currently tracking {totalSignups} registered accounts and {totalApplications} applications.
              </p>
            </div>
          )}
        </div>

        {/* Subscription & Credit Distribution */}
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-indigo-500" />
              Subscription & Plan Breakdown
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Live company subscriptions & early-partner promo plans
            </p>
          </div>

          {planDistribution.length > 0 ? (
            <>
              <div className="h-44 w-full relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={planDistribution}
                      innerRadius={48}
                      outerRadius={68}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {planDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: '#0b0f19',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#fff',
                        fontSize: '12px'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute text-center pointer-events-none">
                  <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {planDistribution.reduce((acc, p) => acc + p.value, 0)}
                  </p>
                  <p className="text-[9px] uppercase font-bold text-slate-400">Accounts</p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {planDistribution.map((entry) => (
                  <div key={entry.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                      {entry.name}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {entry.value} {entry.revenue > 0 ? `(${formatInr(entry.revenue)})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">No subscription records available yet.</div>
          )}
        </div>
      </div>

      {/* Row 2: Active Job Volume by Niche & Revenue/Source Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-500" />
              Active Job Volume by Niche & Department
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Live job distribution across micro-niches (Engineering, Healthcare, Design, Research)
            </p>
          </div>

          {jobVolumeData.length > 0 ? (
            <div className="h-56 w-full text-xs">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={jobVolumeData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.15} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#0b0f19',
                      border: '1px solid #1b294e',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                  />
                  <Bar dataKey="active" name="Active Jobs" fill="#3b6beb" radius={[6, 6, 0, 0]} />
                  {jobVolumeData.some((d) => d.applications > 0) && (
                    <Bar dataKey="applications" name="Applications" fill="#10b981" radius={[6, 6, 0, 0]} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 rounded-2xl border border-dashed border-slate-200 dark:border-navy-800 flex items-center justify-center text-xs text-slate-400">
              No active jobs found in catalog.
            </div>
          )}
        </div>

        {/* Revenue & Launch Strategy Sourcing Breakdown */}
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-amber-500" />
              Financial & Launch Source Mix
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Billing revenue & data-seeding liquidity metrics
            </p>
          </div>

          {revenueTrend.length > 0 ? (
            <div className="h-28 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrend} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                  <Area
                    type="monotone"
                    dataKey={revenueTrend[0]?.revenue !== undefined ? 'revenue' : 'amount'}
                    stroke="#f59e0b"
                    strokeWidth={2}
                    fill="#f59e0b"
                    fillOpacity={0.18}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#0b0f19',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '11px'
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-navy-950/50 border border-slate-200/70 dark:border-navy-800 flex flex-col gap-1">
              <span className="text-[10px] uppercase font-bold text-slate-400">Invoices Settled</span>
              <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                {formatInr(totalRevenue)}
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                {revenue.invoiceCount ?? stats.invoiceCount ?? 0} billing records • {revenue.promoCount ?? 0} partner promos
              </span>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Job Inventory by Source Type
            </p>
            {sourceBreakdown.map((item) => {
              const pct = activeJobsCount > 0 ? Math.round((item.count / activeJobsCount) * 100) : 0;
              return (
                <div key={item.label} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <span>{item.label}</span>
                    <span className="font-bold">{item.count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-navy-800 overflow-hidden">
                    <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
