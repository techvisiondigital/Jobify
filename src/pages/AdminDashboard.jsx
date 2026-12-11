import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Users,
  Briefcase,
  IndianRupee,
  HardDrive,
  BarChart3,
  ShieldAlert,
  Terminal,
  RefreshCw,
  Trash2,
  Lock,
  Sparkles
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, setAuthToken } from '../lib/api';
import { AdminAnalyticsPanel } from '../components/admin/AdminAnalyticsPanel';
import { UserEntityPanel } from '../components/admin/UserEntityPanel';
import { ModerationQueuePanel } from '../components/admin/ModerationQueuePanel';
import { StorageCapacityPanel } from '../components/admin/StorageCapacityPanel';

export const AdminDashboard = () => {
  const {
    pendingJobs: contextPendingJobs,
    approveJob,
    rejectJob,
    verifiedCompanies: contextVerifiedCompanies,
    jobs: contextJobs,
    candidates: contextCandidates,
    setUserRole,
    setCurrentUser,
    isAuthenticated,
    currentUser
  } = useAppState();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('analytics'); // 'analytics' | 'entities' | 'moderation' | 'storage' | 'logs'
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [authNonce, setAuthNonce] = useState(0);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const data = await apiRequest('/admin/overview');
      setOverview(data);
    } catch (err) {
      setAuthError(err.message || 'Admin authorization required');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const canAccessAdmin = isAuthenticated && currentUser?.role === 'admin';
    if (!canAccessAdmin) {
      Promise.resolve().then(() => {
        if (!active) return;
        setAuthError('Admin authorization required');
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    apiRequest('/admin/overview')
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setAuthError(null);
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(err.message || 'Admin authorization required');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser?.role]);

  const handleActivateAdminDemo = async () => {
    setDemoLoading(true);
    try {
      let res;
      try {
        res = await apiRequest('/auth/demo', {
          method: 'POST',
          body: JSON.stringify({ role: 'admin' })
        });
      } catch {
        // Fallback for older auth route before demo endpoint lands
        res = await apiRequest('/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({
            role: 'admin',
            fallbackProfile: {
              name: 'Site Administrator',
              email: 'admin@jobify.io',
              avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
            }
          })
        });
      }

      if (res?.token) setAuthToken(res.token);
      if (res?.user && setCurrentUser) setCurrentUser(res.user);
      if (setUserRole) setUserRole('admin');
      setAuthNonce((n) => n + 1);
      addToast('Jobify Super Admin session activated', 'success');
      await fetchOverview();
    } catch (err) {
      addToast(err.message || 'Unable to activate admin session', 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleApproveJob = async (jobId, title) => {
    await approveJob(jobId);
    addToast(`Approved Job: ${title || jobId}! Added to live Jobify listings.`, 'success');
    await fetchOverview();
  };

  const handleRejectJob = async (jobId, title) => {
    await rejectJob(jobId);
    addToast(`Rejected Job: ${title || jobId}`, 'info');
    await fetchOverview();
  };

  const handleClearLogs = async () => {
    try {
      await apiRequest('/admin/logs', { method: 'DELETE' });
      setOverview((prev) => (prev ? { ...prev, systemLogs: [] } : prev));
      addToast('System audit logs cleared.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to clear logs', 'error');
    }
  };

  const pendingJobs = overview?.pendingJobs ?? contextPendingJobs ?? [];
  const companies = overview?.companies ?? [];
  const verifiedCompanies = overview?.verifiedCompanies ?? contextVerifiedCompanies ?? [];
  const systemLogs = overview?.systemLogs ?? [];
  const stats = overview?.stats || {};

  const totalCandidates = stats.totalCandidates ?? contextCandidates.length;
  const verifiedCount = stats.verifiedEmployers ?? verifiedCompanies.length;
  const liveJobsCount = stats.liveListings ?? contextJobs.length;
  const monthlyRevenue = overview?.revenue?.totalRevenue ?? stats.monthlyRevenue ?? stats.totalRevenue ?? 0;
  const pendingFlagsCount = stats.pendingModerationCount ?? overview?.moderationPendingCount ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-6 z-10 relative">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Jobify Super Admin Portal
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-brand-500" />
            Super Admin Command Console
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Verify corporate accounts, moderate flagged listings & profiles, track live financials/traffic, and monitor the 23 GB R2/S3 capacity plan.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={fetchOverview}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 hover:bg-slate-50 dark:hover:bg-navy-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Syncing...' : 'Refresh Live Data'}
          </button>
        </div>
      </div>

      {/* Auth Gate Banner (if backend rejects unauthenticated/non-admin token) */}
      {authError && (
        <div className="border border-amber-300/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Super Admin Session Required
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {authError}. Activate a verified Admin demo session or sign in with an administrator account to load users, moderation reports, and infrastructure telemetry.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              disabled={demoLoading}
              onClick={handleActivateAdminDemo}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
            >
              {demoLoading ? 'Signing in...' : 'Activate Admin Demo'}
            </button>
            <Link
              to="/auth"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            >
              Go to Auth
            </Link>
          </div>
        </div>
      )}

      {/* Top Live Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Talent Profiles',
            value: totalCandidates.toLocaleString('en-IN'),
            icon: Users,
            color: 'from-blue-500/15 to-indigo-500/15 text-blue-600 dark:text-blue-400'
          },
          {
            label: 'Verified Employers',
            value: verifiedCount.toLocaleString('en-IN'),
            icon: ShieldCheck,
            color: 'from-emerald-500/15 to-teal-500/15 text-emerald-600 dark:text-emerald-400'
          },
          {
            label: 'Live Job Listings',
            value: liveJobsCount.toLocaleString('en-IN'),
            icon: Briefcase,
            color: 'from-purple-500/15 to-pink-500/15 text-purple-600 dark:text-purple-400'
          },
          {
            label: 'Platform Revenue',
            value: `₹${Number(monthlyRevenue).toLocaleString('en-IN')}`,
            icon: IndianRupee,
            color: 'from-amber-500/15 to-orange-500/15 text-amber-600 dark:text-amber-400'
          }
        ].map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-2xl p-4 sm:p-5 shadow-sm flex items-center gap-4"
            >
              <div className={`p-3 rounded-2xl bg-gradient-to-tr ${stat.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xl font-extrabold text-slate-900 dark:text-white">{stat.value}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">
                  {stat.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Navigation Tabs */}
      <div className="border border-slate-200/80 dark:border-navy-800 bg-white/90 dark:bg-navy-900/80 rounded-2xl p-1.5 flex flex-wrap gap-1.5 shadow-sm">
        {[
          { id: 'analytics', label: 'Analytics & Revenue', icon: BarChart3 },
          { id: 'entities', label: 'Users, Companies & Tickets', icon: Users },
          {
            id: 'moderation',
            label: `Moderation Queue (${pendingJobs.length + pendingFlagsCount})`,
            icon: ShieldAlert
          },
          { id: 'storage', label: 'Storage & Infra Monitor', icon: HardDrive },
          { id: 'logs', label: `Audit Logs (${systemLogs.length})`, icon: Terminal }
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 sm:flex-initial px-4 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'analytics' && (
          <motion.div
            key="analytics"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <AdminAnalyticsPanel
              overview={overview}
              jobs={contextJobs}
              candidates={contextCandidates}
              companies={companies}
            />
          </motion.div>
        )}

        {activeTab === 'entities' && (
          <motion.div
            key="entities"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <UserEntityPanel
              key={`entities-${authNonce}`}
              companies={companies}
              verifiedCompanies={verifiedCompanies}
              onRefreshOverview={fetchOverview}
            />
          </motion.div>
        )}

        {activeTab === 'moderation' && (
          <motion.div
            key="moderation"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <ModerationQueuePanel
              key={`moderation-${authNonce}`}
              pendingJobs={pendingJobs}
              onApproveJob={handleApproveJob}
              onRejectJob={handleRejectJob}
              onRefreshOverview={fetchOverview}
            />
          </motion.div>
        )}

        {activeTab === 'storage' && (
          <motion.div
            key="storage"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <StorageCapacityPanel key={`storage-${authNonce}`} overview={overview} onRefreshOverview={fetchOverview} />
          </motion.div>
        )}

        {activeTab === 'logs' && (
          <motion.div
            key="logs"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-brand-500" />
                  Live Platform Audit Trail
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Real-time operational events logged by Jobify backend routes & storage services
                </p>
              </div>
              <button
                onClick={handleClearLogs}
                className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Logs
              </button>
            </div>

            <div className="h-80 font-mono text-xs p-4 bg-slate-950 text-slate-200 rounded-2xl overflow-y-auto flex flex-col gap-2 border border-slate-800">
              {systemLogs.length > 0 ? (
                systemLogs.map((log, idx) => (
                  <div key={log.id || idx} className="flex items-start gap-2.5">
                    <span className="text-indigo-400 font-semibold whitespace-nowrap">
                      [{log.time || (log.createdAt ? new Date(log.createdAt).toLocaleTimeString() : 'now')}]
                    </span>
                    <span
                      className={`font-bold uppercase text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap ${
                        log.status === 'success'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : log.status === 'warning'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-sky-500/20 text-sky-400'
                      }`}
                    >
                      {log.status || 'info'}
                    </span>
                    <span className="text-slate-200 break-words">{log.text || log.message}</span>
                  </div>
                ))
              ) : (
                <div className="text-center py-20 text-slate-500">
                  No system audit logs recorded yet.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
