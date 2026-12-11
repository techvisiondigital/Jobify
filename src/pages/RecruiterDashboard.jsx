import { PrivateDownload } from '../components/PrivateDownload';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Kanban,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Video
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { MiniATSBoard } from '../components/recruiter/MiniATSBoard';
import { JobPostingEngine } from '../components/recruiter/JobPostingEngine';
import { CandidateBooleanSearch } from '../components/recruiter/CandidateBooleanSearch';
import { CompanyBrandingTab } from '../components/recruiter/CompanyBrandingTab';
import { BillingSubscriptionsTab } from '../components/recruiter/BillingSubscriptionsTab';
import { slugify } from '../components/recruiter/recruiterUtils';

const TABS = [
  { id: 'pipeline', label: 'Mini ATS Board', icon: Kanban },
  { id: 'postjob', label: 'Jobs & Posting', icon: Briefcase },
  { id: 'search', label: 'Boolean Search', icon: Search },
  { id: 'schedule', label: 'Interviews', icon: Video },
  { id: 'branding', label: 'Company Branding', icon: Building2 },
  { id: 'billing', label: 'Billing & Credits', icon: CreditCard }
];

export const RecruiterDashboard = () => {
  const {
    currentUser,
    userRole,
    isAuthenticated,
    loginAsDemo,
    candidates: contextCandidates,
    interviews: contextInterviews,
    verifiedCompanies
  } = useAppState();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('pipeline');
  const [authBlocked, setAuthBlocked] = useState(false);
  const [activatingDemo, setActivatingDemo] = useState(false);

  const [recruiterCandidates, setRecruiterCandidates] = useState(null);
  const [jobsList, setJobsList] = useState([]);
  const [recruiterInterviews, setRecruiterInterviews] = useState(null);
  const [companyData, setCompanyData] = useState(null);

  const candidatesList = useMemo(
    () => recruiterCandidates ?? contextCandidates ?? [],
    [recruiterCandidates, contextCandidates]
  );
  const interviewsList = useMemo(
    () => recruiterInterviews ?? contextInterviews ?? [],
    [recruiterInterviews, contextInterviews]
  );

  // Interview scheduler form state
  const [intCandidateId, setIntCandidateId] = useState('');
  const [intCandName, setIntCandName] = useState('');
  const [intRole, setIntRole] = useState('');
  const [intDate, setIntDate] = useState('');
  const [intTime, setIntTime] = useState('');
  const [intMode, setIntMode] = useState('webrtc');
  const [scheduling, setScheduling] = useState(false);

  useEffect(() => {
    document.title = 'Employer Portal | Jobify';
    return () => {
      document.title = 'Jobify - Smart Career & Recruitment Platform';
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const canAccessRecruiter =
      isAuthenticated && (currentUser?.role === 'recruiter' || currentUser?.role === 'admin');
    if (!canAccessRecruiter) {
      Promise.resolve().then(() => {
        if (!cancelled) setAuthBlocked(true);
      });
      return () => {
        cancelled = true;
      };
    }

    const hydrateRecruiterPortal = async () => {
      let sawAuthError = false;
      const trackErr = (err) => {
        const msg = String(err?.message || '');
        if (/401|403|unauthorized|forbidden|sign in|authentication/i.test(msg)) {
          sawAuthError = true;
        }
        return null;
      };
      const [compRes, candRes, jobsRes, intRes] = await Promise.all([
        apiRequest('/recruiter/company').catch(trackErr),
        apiRequest('/recruiter/candidates').catch(trackErr),
        apiRequest('/recruiter/jobs').catch(trackErr),
        apiRequest('/recruiter/interviews').catch(trackErr)
      ]);
      if (cancelled) return;
      setAuthBlocked(sawAuthError);
      if (compRes?.company || compRes?.name) setCompanyData(compRes.company || compRes);
      if (Array.isArray(candRes?.candidates)) setRecruiterCandidates(candRes.candidates);
      const loadedJobs = jobsRes?.jobs || jobsRes?.items || (Array.isArray(jobsRes) ? jobsRes : null);
      if (Array.isArray(loadedJobs)) setJobsList(loadedJobs);
      if (Array.isArray(intRes?.interviews)) setRecruiterInterviews(intRes.interviews);
    };
    hydrateRecruiterPortal();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentUser?.id, currentUser?.role]);

  const handleCandidateUpdated = (updatedCand) => {
    if (!updatedCand?.id) return;
    setRecruiterCandidates((prev) => {
      const base = prev ?? contextCandidates ?? [];
      const exists = base.some((c) => c.id === updatedCand.id);
      if (exists) {
        return base.map((c) => (c.id === updatedCand.id ? { ...c, ...updatedCand } : c));
      }
      return [updatedCand, ...base];
    });
  };

  const handleInterviewScheduled = (newInt) => {
    if (!newInt) return;
    setRecruiterInterviews((prev) => {
      const base = prev ?? contextInterviews ?? [];
      return [newInt, ...base.filter((i) => i.id !== newInt.id)];
    });
  };

  const handleShortlistFromExternal = async (cand, job) => {
    try {
      const res = await apiRequest(`/recruiter/candidates/${encodeURIComponent(cand.id)}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          stage: 'Shortlisted',
          ...(job?.id ? { jobId: job.id } : {}),
          ...(job?.title ? { appliedFor: job.title } : {}),
          candidateData: {
            name: cand.name,
            email: cand.email,
            title: cand.title,
            skills: cand.skills,
            resumeUrl: cand.resumeUrl,
            verifiedBadges: cand.verifiedBadges,
            atsScore: cand.atsScore ?? cand.matchScore
          }
        })
      });
      handleCandidateUpdated(
        res?.candidate || {
          ...cand,
          stage: 'Shortlisted',
          appliedFor: cand.appliedFor || job?.title || 'Sourced Talent'
        }
      );
      addToast(`${cand.name} added to Shortlisted pipeline!`, 'success');
      return true;
    } catch (err) {
      const msg = String(err?.message || '');
      if (/401|403|unauthorized|forbidden/i.test(msg)) {
        addToast(msg || 'Sign in as a Recruiter to shortlist candidates.', 'error');
        return false;
      }
      handleCandidateUpdated({
        ...cand,
        stage: 'Shortlisted',
        appliedFor: cand.appliedFor || job?.title || 'Sourced Talent'
      });
      addToast(`${cand.name} marked as Shortlisted.`, 'info');
      return true;
    }
  };

  const handleQuickInvite = (cand, defaultRole = '') => {
    setIntCandidateId(cand.id || '');
    setIntCandName(cand.name || '');
    setIntRole(defaultRole || cand.title || cand.appliedFor || '');
    setActiveTab('schedule');
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!intCandName.trim() || !intRole.trim() || !intDate || !intTime) {
      addToast('Please fill candidate, role, date, and time.', 'error');
      return;
    }
    const selectedCandidate = candidatesList.find(
      (c) => (intCandidateId && c.id === intCandidateId) || c.name === intCandName.trim()
    );
    setScheduling(true);
    try {
      const res = await apiRequest('/recruiter/interviews', {
        method: 'POST',
        body: JSON.stringify({
          candidateId: intCandidateId || undefined,
          candidateName: intCandName.trim(),
          candidateEmail: selectedCandidate?.email || undefined,
          role: intRole.trim(),
          date: intDate,
          time: intTime,
          mode: intMode
        })
      });
      const created = res?.interview || res;
      handleInterviewScheduled(created);
      addToast(
        created?.roomId
          ? `WebRTC interview room created (/interviews/${created.roomId})!`
          : `Interview scheduled with ${intCandName}!`,
        'success'
      );
      setIntCandidateId('');
      setIntCandName('');
      setIntRole('');
      setIntDate('');
      setIntTime('');
    } catch (err) {
      addToast(err.message || 'Could not schedule interview.', 'error');
    } finally {
      setScheduling(false);
    }
  };

  // Real live KPI computations (zero hardcoded values)
  const kpiStats = useMemo(() => {
    const total = candidatesList.length;
    const inEvaluation = candidatesList.filter((c) =>
      ['Screening', 'Technical', 'HR'].includes(c.stage)
    ).length;
    const offersExtended = candidatesList.filter((c) => c.stage === 'Offered').length;

    const scored = candidatesList
      .map((c) => Number(c.atsScore ?? c.aiMatch))
      .filter((n) => Number.isFinite(n) && n > 0);
    const avgMatch =
      scored.length > 0
        ? `${Math.round(scored.reduce((acc, n) => acc + n, 0) / scored.length)}%`
        : '—';

    return [
      {
        label: 'Total Applicants',
        value: total,
        icon: Users,
        color: 'bg-brand-500/10 text-brand-600 dark:text-brand-400'
      },
      {
        label: 'In Evaluation (Screen/Tech/HR)',
        value: inEvaluation,
        icon: Sparkles,
        color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
      },
      {
        label: 'Offers Extended',
        value: offersExtended,
        icon: CheckCircle2,
        color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
      },
      {
        label: 'Avg AI Match Score',
        value: avgMatch,
        icon: Briefcase,
        color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
      }
    ];
  }, [candidatesList]);

  const activeCompanyName =
    companyData?.name ||
    currentUser?.companyName ||
    currentUser?.company ||
    (currentUser?.companySlug
      ? currentUser.companySlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Your Company');
  const activeCompanySlug = companyData?.slug || currentUser?.companySlug || slugify(activeCompanyName);
  const isVerified = Boolean(
    companyData?.isVerified || companyData?.verified || (verifiedCompanies || []).includes(activeCompanyName)
  );
  const needsRecruiterAuth =
    authBlocked ||
    !isAuthenticated ||
    (currentUser?.role !== 'recruiter' &&
      currentUser?.role !== 'admin' &&
      userRole !== 'recruiter' &&
      userRole !== 'admin');

  const handleActivateDemoRecruiter = async () => {
    if (!loginAsDemo) return;
    setActivatingDemo(true);
    try {
      await loginAsDemo('recruiter');
      setAuthBlocked(false);
      addToast('Signed in to Jobify Demo Recruiter session!', 'success');
    } catch (err) {
      addToast(err.message || 'Could not start demo recruiter session.', 'error');
    } finally {
      setActivatingDemo(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-7 z-10 relative">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 text-left">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Jobify Employer Portal
            </h1>
            {isVerified && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold border border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Partner
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as <span className="font-bold text-slate-700 dark:text-slate-200">{currentUser?.name || 'Recruiter'}</span> •{' '}
            <Link
              to={`/companies/${activeCompanySlug}`}
              className="text-brand-600 dark:text-brand-400 font-bold hover:underline inline-flex items-center gap-1"
            >
              {activeCompanyName} Public Page
              <ExternalLink className="w-3 h-3" />
            </Link>
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="border border-slate-200 dark:border-navy-800 bg-white/90 dark:bg-navy-900/80 rounded-2xl p-1 flex flex-wrap gap-1 w-full lg:w-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 lg:flex-initial px-3.5 py-2 text-xs font-bold rounded-xl transition-all inline-flex items-center justify-center gap-1.5 ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recruiter Session Prompt if unauthenticated or non-recruiter role */}
      {needsRecruiterAuth && (
        <div className="border border-brand-300/70 dark:border-brand-500/30 bg-brand-50/70 dark:bg-brand-950/20 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                Employer Session Required for Live Persistence
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Activate a one-click Demo Recruiter session or sign in with your employer account to persist branding, jobs, ATS stages, and billing.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              disabled={activatingDemo}
              onClick={handleActivateDemoRecruiter}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {activatingDemo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Demo Recruiter Access
            </button>
            <Link
              to="/auth"
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Sign In
            </Link>
          </div>
        </div>
      )}

      {/* Live Computed KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {kpiStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex items-center gap-4 text-left"
            >
              <div className={`p-3 rounded-2xl ${stat.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xl font-black text-slate-900 dark:text-white leading-tight">
                  {stat.value}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider truncate">
                  {stat.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Workspace Tab */}
      {activeTab === 'pipeline' && (
        <MiniATSBoard
          candidatesList={candidatesList}
          jobsList={jobsList}
          onCandidateUpdated={handleCandidateUpdated}
          onInterviewScheduled={handleInterviewScheduled}
        />
      )}

      {activeTab === 'postjob' && (
        <JobPostingEngine
          key={`jobs-${currentUser?.id || 'anon'}-${currentUser?.role || 'guest'}`}
          companyData={companyData}
          jobsList={jobsList}
          onJobsUpdated={setJobsList}
          onShortlistCandidate={handleShortlistFromExternal}
          onInviteCandidate={handleQuickInvite}
        />
      )}

      {activeTab === 'search' && (
        <CandidateBooleanSearch
          key={`search-${currentUser?.id || 'anon'}-${currentUser?.role || 'guest'}`}
          onShortlistCandidate={handleShortlistFromExternal}
          onInterviewScheduled={handleInterviewScheduled}
        />
      )}

      {activeTab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">
          <div className="lg:col-span-5 border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-500" />
                Schedule WebRTC / Live Interview
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Generates an instant <code className="font-mono text-brand-600 dark:text-brand-400">/interviews/:roomId</code> video room and notifies the candidate.
              </p>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  Candidate Name
                </label>
                <select
                  value={intCandName}
                  onChange={(e) => {
                    const selected = candidatesList.find((c) => c.name === e.target.value);
                    setIntCandName(e.target.value);
                    setIntCandidateId(selected?.id || '');
                    if (selected?.appliedFor || selected?.title) {
                      setIntRole(selected.appliedFor || selected.title);
                    }
                  }}
                  className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs outline-none focus:border-brand-500"
                  required
                >
                  <option value="">Select Candidate...</option>
                  {candidatesList.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.appliedFor || c.title})
                    </option>
                  ))}
                  {intCandName && !candidatesList.some((c) => c.name === intCandName) && (
                    <option value={intCandName}>{intCandName}</option>
                  )}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  Role / Interview Round
                </label>
                <input
                  type="text"
                  value={intRole}
                  onChange={(e) => setIntRole(e.target.value)}
                  placeholder="e.g. Senior React Engineer — Technical Round"
                  className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs outline-none focus:border-brand-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Date</label>
                  <input
                    type="date"
                    value={intDate}
                    onChange={(e) => setIntDate(e.target.value)}
                    className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs outline-none focus:border-brand-500"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Time</label>
                  <input
                    type="time"
                    value={intTime}
                    onChange={(e) => setIntTime(e.target.value)}
                    className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs outline-none focus:border-brand-500"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  Interview Mode
                </label>
                <select
                  value={intMode}
                  onChange={(e) => setIntMode(e.target.value)}
                  className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs outline-none focus:border-brand-500"
                >
                  <option value="webrtc">Jobify In-Platform WebRTC Video Room</option>
                  <option value="phone">Phone Call</option>
                  <option value="onsite">On-site Office Interview</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={scheduling}
                className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                {scheduling && <Loader2 className="w-4 h-4 animate-spin" />}
                Schedule Interview &amp; Notify Candidate
              </button>
            </form>
          </div>

          {/* Upcoming Interviews List */}
          <div className="lg:col-span-7 border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Scheduled Interviews ({interviewsList.length})
              </h3>
              <span className="text-[11px] font-semibold text-slate-500">WebRTC Room Enabled</span>
            </div>

            {interviewsList.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-navy-700 text-center text-xs text-slate-500">
                No interviews scheduled yet.
              </div>
            ) : (
              <div className="space-y-3">
                {interviewsList.map((item) => {
                  const roomTarget = item.roomId || item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200/80 dark:border-navy-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {item.candidateName}
                          </h4>
                          <span className="px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[10px] font-bold uppercase">
                            {item.mode || 'webrtc'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">{item.role}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.date} at {item.time} • Status: {item.status || 'Upcoming'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {item.recordingUrl && (
                          <PrivateDownload reference={item.recordingUrl}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-brand-500"
                          >
                            Recording
                            <ExternalLink className="w-3 h-3" />
                          </PrivateDownload>
                        )}
                        {roomTarget && (
                          <Link
                            to={`/interviews/${roomTarget}`}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex-shrink-0"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Join Video Room
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'branding' && (
        <CompanyBrandingTab
          key={companyData?.id || companyData?.slug || (companyData ? 'loaded' : 'pending')}
          companyData={companyData}
          onCompanyUpdated={setCompanyData}
        />
      )}

      {activeTab === 'billing' && (
        <BillingSubscriptionsTab
          key={`billing-${currentUser?.id || 'anon'}-${currentUser?.role || 'guest'}`}
        />
      )}
    </div>
  );
};

export default RecruiterDashboard;
