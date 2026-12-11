import { useState, useEffect, useCallback } from 'react';
import {
  HardDrive,
  Database,
  Search,
  Mail,
  MessageSquare,
  Cloud,
  CheckCircle2,
  RefreshCw,
  Sprout,
  ShieldCheck,
  Server,
  AlertCircle
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

const MVP_TARGETS = {
  companies: 200,
  seekers: 15000,
  jobs: 2000,
  totalStorageGb: 23.0,
  breakdown: [
    {
      key: 'resumes',
      label: 'Resumes (PDF/DOCX)',
      unitSize: '1.0 MB / resume',
      targetVolume: '15,000',
      targetGb: 15.0,
      maxAllowed: '5 MB cap (1 MB target)'
    },
    {
      key: 'photos',
      label: 'Candidate Profile Photos',
      unitSize: '0.5 MB / photo',
      targetVolume: '15,000',
      targetGb: 7.5,
      maxAllowed: '1 MB cap (0.5 MB target)'
    },
    {
      key: 'companyMedia',
      label: 'Company Logos & Banners',
      unitSize: '1.5 MB / company',
      targetVolume: '200',
      targetGb: 0.3,
      maxAllowed: '2 MB cap (1.5 MB target)'
    },
    {
      key: 'dbText',
      label: 'Database Text (Profiles & Jobs)',
      unitSize: '20 KB / record',
      targetVolume: '17,000 entities',
      targetGb: 0.2,
      maxAllowed: 'URL-only metadata (zero binaries)'
    }
  ]
};

const STORAGE_PROVIDERS = [
  {
    id: 'r2',
    name: 'Cloudflare R2',
    rate: '₹1.25 / GB / mo',
    monthly23Gb: '≈ ₹28.75 / mo',
    egress: 'Zero Egress Fees',
    recommended: true,
    notes: 'S3-compatible object API via @aws-sdk/client-s3. Best unit economics for recruiter resume downloads.'
  },
  {
    id: 's3',
    name: 'AWS S3',
    rate: '₹2.09 / GB / mo',
    monthly23Gb: '≈ ₹48.00 / mo',
    egress: '+ Data Egress Fees',
    recommended: false,
    notes: 'Standard object storage; incurs additional egress fees when recruiters actively download resumes.'
  },
  {
    id: 'firebase',
    name: 'Firebase / Render Storage',
    rate: 'Managed / Local Disk',
    monthly23Gb: 'Free tier / Disk quota',
    egress: 'Tier-based / Local proxy',
    recommended: false,
    notes: 'Firebase Storage bucket or Render persistent `/uploads` local disk fallback for dev/MVP environments.'
  }
];

const formatMbOrGb = (bytes) => {
  const num = Number(bytes) || 0;
  if (num >= 1024 * 1024 * 1024) return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${num} B`;
};

export const StorageCapacityPanel = ({ overview, onRefreshOverview }) => {
  const { addToast } = useToast();

  const [notificationsData, setNotificationsData] = useState(null);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState(null);

  const [reindexing, setReindexing] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedNiche, setSeedNiche] = useState('Healthcare roles in Delhi');

  const fetchNotifications = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const data = await apiRequest('/admin/notifications');
      setNotificationsData(data);
    } catch (err) {
      setNotifError(err.message || 'Unable to load notification gateway status');
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/admin/notifications')
      .then((data) => {
        if (!active) return;
        setNotificationsData(data);
        setNotifError(null);
      })
      .catch((err) => {
        if (!active) return;
        setNotifError(err.message || 'Unable to load notification gateway status');
      })
      .finally(() => {
        if (active) setNotifLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const storageCapacity = overview?.storageCapacity || {};
  const infrastructure = overview?.infrastructure || {};
  const stats = overview?.stats || {};

  const activeProviderRaw = (
    storageCapacity.activeProvider ||
    infrastructure.storageProvider ||
    'local'
  ).toLowerCase();

  const liveCounts = {
    companies: storageCapacity.entities?.companies ?? stats.totalCompanies ?? overview?.companies?.length ?? 0,
    seekers: storageCapacity.entities?.seekers ?? storageCapacity.entities?.candidates ?? stats.totalCandidates ?? 0,
    jobs: storageCapacity.entities?.jobs ?? stats.liveListings ?? 0
  };

  const categories = storageCapacity.categories || storageCapacity.breakdown || {};
  const totalBytesUsed = Number(storageCapacity.totalBytes ?? 0);
  const totalGbUsed = Number(
    storageCapacity.totalGb ?? (totalBytesUsed / (1024 * 1024 * 1024)).toFixed(4)
  );
  const budgetPct = Math.min(100, Math.max(0.5, (totalGbUsed / MVP_TARGETS.totalStorageGb) * 100));

  const zeroBinaryEnforced =
    storageCapacity.zeroBinaryInDb !== false && infrastructure.zeroBinaryInDb !== false;

  const dbMode = infrastructure.dbMode || 'local-json';
  const searchEngine = infrastructure.searchEngine || {};
  const gateways = notificationsData?.gateways || infrastructure.notificationGateways || {};
  const outbox = notificationsData?.outbox || notificationsData?.logs || [];

  const handleReindexSearch = async () => {
    setReindexing(true);
    try {
      const res = await apiRequest('/admin/search/reindex', { method: 'POST' });
      addToast(
        `Search engine reindexed (${res.jobsIndexed ?? res.indexedJobs ?? 'all'} jobs, ${res.candidatesIndexed ?? res.indexedCandidates ?? 'all'} candidates)`,
        'success'
      );
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Search reindex failed', 'error');
    } finally {
      setReindexing(false);
    }
  };

  const handleSeedNiche = async () => {
    setSeeding(true);
    try {
      const res = await apiRequest('/admin/seed-niche', {
        method: 'POST',
        body: JSON.stringify({ niche: seedNiche })
      });
      addToast(
        res.message || `Seeded micro-niche data for "${seedNiche}" (${res.jobsAdded ?? res.added ?? 'new'} jobs)`,
        'success'
      );
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Micro-niche seeding failed', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. MVP Launch Targets vs Live Usage */}
      <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-brand-500" />
              Storage & Infrastructure Capacity Monitor
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              MVP Resource Allocation Plan: 200 Companies • 15,000 Job Seekers • 2,000 Active Jobs • ~23.00 GB Budget
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-[11px] font-bold px-3 py-1 rounded-full inline-flex items-center gap-1.5 ${
                zeroBinaryEnforced
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {zeroBinaryEnforced ? 'Zero-Binary-in-DB Enforced (URL-Only)' : 'Check Binary Storage Policy'}
            </span>
            <button
              onClick={() => {
                if (onRefreshOverview) onRefreshOverview();
                fetchNotifications();
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Telemetry
            </button>
          </div>
        </div>

        {/* Entity Targets Progress */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { label: 'Active Companies', current: liveCounts.companies, target: MVP_TARGETS.companies, unit: 'companies' },
            { label: 'Job Seeker Profiles', current: liveCounts.seekers, target: MVP_TARGETS.seekers, unit: 'seekers' },
            { label: 'Active Job Postings', current: liveCounts.jobs, target: MVP_TARGETS.jobs, unit: 'jobs' },
            {
              label: 'Total Object + DB Storage',
              current: totalGbUsed,
              target: MVP_TARGETS.totalStorageGb,
              unit: 'GB',
              display: `${formatMbOrGb(totalBytesUsed)} / 23.00 GB`
            }
          ].map((metric) => {
            const pct = Math.min(100, Math.round((metric.current / metric.target) * 100));
            return (
              <div
                key={metric.label}
                className="p-4 rounded-2xl border border-slate-200/80 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex flex-col gap-2"
              >
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{metric.label}</span>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {metric.display || metric.current.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    / {metric.target.toLocaleString('en-IN')} {metric.unit}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-navy-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-brand-600 to-indigo-500 rounded-full transition-all"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-brand-600 dark:text-brand-400">
                  {pct}% of MVP launch budget
                </span>
              </div>
            );
          })}
        </div>

        {/* 23.00 GB Storage Allocation Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-navy-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="p-3">Data Category</th>
                <th className="p-3">Planned Unit Size</th>
                <th className="p-3">MVP Target Volume</th>
                <th className="p-3">MVP Budget</th>
                <th className="p-3">Live Stored Objects</th>
                <th className="p-3">Enforced Policy</th>
              </tr>
            </thead>
            <tbody>
              {MVP_TARGETS.breakdown.map((row) => {
                const liveCat = categories[row.key] || {};
                const liveCount = liveCat.count ?? liveCat.files ?? 0;
                const liveBytes = liveCat.bytes ?? liveCat.sizeBytes ?? 0;
                return (
                  <tr
                    key={row.key}
                    className="border-b border-slate-100 dark:border-navy-800/60 text-xs hover:bg-slate-50/70 dark:hover:bg-navy-950/30"
                  >
                    <td className="p-3 font-bold text-slate-900 dark:text-white">{row.label}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-300">{row.unitSize}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-300">{row.targetVolume}</td>
                    <td className="p-3 font-bold text-brand-600 dark:text-brand-400">
                      ~{row.targetGb.toFixed(2)} GB
                    </td>
                    <td className="p-3 font-semibold text-slate-800 dark:text-slate-200">
                      {liveCount} items ({formatMbOrGb(liveBytes)})
                    </td>
                    <td className="p-3 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      {row.maxAllowed}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between flex-wrap gap-2 bg-slate-50 dark:bg-navy-950/50 px-4 py-2.5 rounded-xl border border-slate-200/70 dark:border-navy-800">
          <span>
            Total MVP Initial Capacity Budget: <strong className="text-slate-900 dark:text-white">~23.00 GB</strong> (Active usage: {budgetPct.toFixed(2)}%)
          </span>
          <span>Standard managed PostgreSQL (10–20 GB block storage) holds first 100,000 profiles without upgrade.</span>
        </div>
      </div>

      {/* 2. Storage Provider Comparison (Cloudflare R2 vs AWS S3 vs Firebase / Render) */}
      <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-500" />
            Object Storage Cost & Active Provider Comparison (23 GB MVP)
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Active Backend Provider:{' '}
            <strong className="uppercase text-brand-600 dark:text-brand-400">{activeProviderRaw}</strong>
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STORAGE_PROVIDERS.map((provider) => {
            const isActive =
              activeProviderRaw.includes(provider.id) ||
              (provider.id === 'firebase' && (activeProviderRaw.includes('local') || activeProviderRaw.includes('render')));
            return (
              <div
                key={provider.id}
                className={`p-5 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${
                  isActive
                    ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/20 ring-2 ring-brand-500/15'
                    : 'border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/40'
                }`}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">{provider.name}</h5>
                    <div className="flex gap-1.5">
                      {provider.recommended && (
                        <span className="text-[9.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          Recommended
                        </span>
                      )}
                      {isActive && (
                        <span className="text-[9.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-brand-600 text-white">
                          Active
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-extrabold text-slate-900 dark:text-white">{provider.monthly23Gb}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">({provider.rate})</span>
                  </div>
                  <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{provider.egress}</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{provider.notes}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Main DB, Elasticsearch Reindex, Micro-Niche Seeding & Notification Gateways */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Infrastructure & Operations Card */}
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-5">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Server className="w-4 h-4 text-indigo-500" />
            Database, Elasticsearch & Launch Strategy Operations
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex flex-col gap-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Database className="w-3.5 h-3.5 text-brand-500" /> Primary Database
              </span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white uppercase">
                {dbMode === 'postgres' ? 'PostgreSQL (Primary SQL)' : dbMode === 'firestore' ? 'Firebase Firestore' : 'Local JSON Store'}
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                Connected • URL-only pointers
              </span>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex flex-col gap-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Search className="w-3.5 h-3.5 text-emerald-500" /> Search Engine
              </span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                {searchEngine.mode === 'elasticsearch' || searchEngine.connected
                  ? 'Elasticsearch Cluster'
                  : 'Indexed Local Boolean Engine'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {searchEngine.jobsIndexed ?? liveCounts.jobs} jobs • {searchEngine.candidatesIndexed ?? liveCounts.seekers} profiles
              </span>
            </div>
          </div>

          {/* One-click Reindex Search Engine */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/60 dark:bg-navy-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">Elasticsearch Index Synchronization</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Rebuild job & passive candidate boolean search indices (`jobify_jobs` & `jobify_candidates`).
              </p>
            </div>
            <button
              disabled={reindexing}
              onClick={handleReindexSearch}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} />
              {reindexing ? 'Reindexing...' : 'Reindex Search Engine'}
            </button>
          </div>

          {/* Micro-Niche Data Seeding */}
          <div className="p-4 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/15 flex flex-col gap-3">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Launch Strategy: Micro-Niche Data Seeding
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Seed curated niche jobs & corporate listings to build dense two-sided marketplace liquidity.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={seedNiche}
                onChange={(e) => setSeedNiche(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-slate-800 dark:text-slate-100"
              >
                <option value="Healthcare roles in Delhi">Healthcare roles in Delhi</option>
                <option value="Fullstack & AI roles in Bengaluru">Fullstack & AI roles in Bengaluru</option>
                <option value="Java & React roles in Pune">Java & React roles in Pune</option>
                <option value="Design & Product roles (Remote)">Design & Product roles (Remote)</option>
              </select>
              <button
                disabled={seeding}
                onClick={handleSeedNiche}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Sprout className="w-3.5 h-3.5" />
                {seeding ? 'Seeding...' : 'Seed Niche Data'}
              </button>
            </div>
          </div>
        </div>

        {/* Notification Gateways & Live Outbox */}
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-500" />
                Resend & Twilio Notification Gateways
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                OTP verification, job alert digests, ATS updates & WebRTC interview invites
              </p>
            </div>
            <button
              onClick={fetchNotifications}
              className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-600 dark:text-slate-300"
              title="Refresh notification outbox"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${notifLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-sky-500" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Resend Email</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {gateways.email?.provider || 'Resend'} ({gateways.email?.mode || 'outbox-ready'})
                  </p>
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 text-indigo-500" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Twilio SMS</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {gateways.sms?.provider || 'Twilio'} ({gateways.sms?.mode || 'outbox-ready'})
                  </p>
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
          </div>

          {notifError ? (
            <div className="p-3.5 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {notifError}
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <span>Live Notification Outbox Log</span>
                <span>{outbox.length} recent dispatches</span>
              </div>
              <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-950 text-slate-200 p-3 font-mono text-[11px] flex flex-col gap-2">
                {outbox.length > 0 ? (
                  outbox.slice(0, 20).map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="flex flex-col gap-0.5 pb-2 border-b border-slate-800/80 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              item.channel === 'sms'
                                ? 'bg-indigo-500/20 text-indigo-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {item.channel || 'email'}
                          </span>
                          <span className="text-emerald-400 font-semibold">{item.type || item.template || 'alert'}</span>
                          <span className="text-slate-400">→ {item.to || item.recipient}</span>
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {item.createdAt ? new Date(item.createdAt).toLocaleTimeString() : 'just now'}
                        </span>
                      </div>
                      <p className="text-slate-300 truncate">{item.subject || item.message || item.preview}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 text-center py-8">
                    Outbox empty. Trigger OTP, job alert digest, or interview invite to see live dispatches.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
