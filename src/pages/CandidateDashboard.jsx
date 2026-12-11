import { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';
import {
  Briefcase, FileCode, CheckCircle, Clock, Calendar, Sparkles,
  ChevronRight, Star, Award, Map, Trophy, Plus, AlertCircle,
  ShieldCheck, Video, FileText, ExternalLink, Upload, Bell, MapPin
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { TRENDING_SKILLS, ROADMAPS, CERTIFICATIONS } from '../data/mockData';
import { ProfileBuilderWizard } from '../components/candidate/ProfileBuilderWizard';
import { JobAlertsManager } from '../components/candidate/JobAlertsManager';
import { ApplicationTracker } from '../components/candidate/ApplicationTracker';
import {
  resolveCloudAssetUrl,
  formatProviderLabel,
  formatSalaryINR,
  normalizeProfileState,
  computeProfileCompletion
} from '../components/candidate/candidateUtils';

async function fetchCandidatePortalData(isAuthenticated) {
  if (!isAuthenticated) {
    return { profRes: null, appsRes: null, intsRes: null, recRes: null };
  }
  const [profRes, appsRes, intsRes, recRes] = await Promise.all([
    apiRequest('/candidate/profile').catch(() => null),
    apiRequest('/candidate/applications').catch(() => null),
    apiRequest('/candidate/interviews').catch(() => null),
    apiRequest('/jobs/recommended').catch(() => null)
  ]);
  return { profRes, appsRes, intsRes, recRes };
}

export const CandidateDashboard = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useToast();
  const state = useAppState() || {};
  const {
    currentUser = {},
    setCurrentUser = () => {},
    isAuthenticated = false,
    loginAsDemo,
    appliedJobIds = [],
    jobs = [],
    interviews: contextInterviews = [],
    resumeBuilderData = {},
    saveResumeBuilderData = () => {},
    refreshAll
  } = state;

  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'interviews' || tabParam === 'saves'
      ? 'tracker'
      : ['overview', 'builder', 'tracker', 'alerts', 'ats', 'upskill'].includes(tabParam)
        ? tabParam
        : 'overview';
  const trackerFilter =
    tabParam === 'interviews' ? 'interviews' : tabParam === 'saves' ? 'saved' : 'applications';

  const [profileData, setProfileData] = useState(null);
  const [applications, setApplications] = useState([]);
  const [interviews, setInterviews] = useState(contextInterviews);
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [selectedTrack, setSelectedTrack] = useState('frontend');

  const loadCandidateData = async () => {
    const { profRes, appsRes, intsRes, recRes } = await fetchCandidatePortalData(isAuthenticated);
    if (profRes) setProfileData(profRes);
    if (appsRes?.applications) setApplications(appsRes.applications);
    if (intsRes?.interviews) setInterviews(intsRes.interviews);
    if (recRes?.jobs) {
      setRecommendedJobs(recRes.jobs.slice(0, 4));
    }
  };

  useEffect(() => {
    let active = true;
    fetchCandidatePortalData(isAuthenticated).then(({ profRes, appsRes, intsRes, recRes }) => {
      if (!active) return;
      if (profRes) setProfileData(profRes);
      if (appsRes?.applications) setApplications(appsRes.applications);
      if (intsRes?.interviews) setInterviews(intsRes.interviews);
      if (recRes?.jobs) {
        setRecommendedJobs(recRes.jobs.slice(0, 4));
      }
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser?.id]);

  const normalizedProfile = normalizeProfileState(profileData, resumeBuilderData, currentUser);
  const completionPct =
    profileData?.profileCompletionPct ||
    profileData?.profile?.profileCompletionPct ||
    computeProfileCompletion(normalizedProfile, currentUser);

  const resumeDetails = currentUser.resumeDetails || profileData?.resumeDetails;
  const atsScore = resumeDetails?.atsScore ?? 82;
  const cloudResumeUrl = currentUser.resumeUrl || resumeDetails?.resumeUrl || profileData?.resumeUrl || '';
  const resumeProvider = currentUser.storageProvider || resumeDetails?.storageProvider || profileData?.storageProvider || '';

  const fallbackRecommended = jobs
    .slice()
    .sort((a, b) => (b.aiMatch || 0) - (a.aiMatch || 0))
    .slice(0, 3);
  const displayedRecommended = recommendedJobs.length > 0 ? recommendedJobs : fallbackRecommended;

  const activeApplicationCount = applications.length > 0 ? applications.length : appliedJobIds.length;
  const displayedInterviews = interviews.length > 0 ? interviews : contextInterviews;

  // Build application timeline chart dynamically from applications or sensible baseline
  const chartData = (() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    const counts = months.map((name, idx) => ({ name, applications: idx === 5 ? activeApplicationCount : 0 }));
    if (applications.length > 0) {
      const map = {};
      applications.forEach(app => {
        const rawDate = app.appliedAt || app.createdAt;
        if (!rawDate) {
          map.Recent = (map.Recent || 0) + 1;
          return;
        }
        const dt = new Date(rawDate);
        const m = Number.isNaN(dt.getTime()) ? 'Recent' : dt.toLocaleString('en-US', { month: 'short' });
        map[m] = (map[m] || 0) + 1;
      });
      const entries = Object.entries(map).map(([name, count]) => ({ name, applications: count }));
      if (entries.length >= 2) return entries;
    }
    return counts.map((c, idx) => ({
      name: c.name,
      applications: idx === counts.length - 1 ? activeApplicationCount : Math.max(0, Math.round((activeApplicationCount * (idx + 1)) / 6))
    }));
  })();

  const handleTabChange = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const handleProfileSaved = async (payload, profileRes, builderRes) => {
    setProfileData(profileRes?.profile || profileRes || payload);
    if (builderRes?.user || profileRes?.user) {
      setCurrentUser(prev => ({ ...prev, ...(profileRes?.user || builderRes?.user) }));
    } else {
      setCurrentUser(prev => ({
        ...prev,
        name: payload.personal?.name || prev.name,
        title: payload.personal?.title || prev.title,
        email: payload.personal?.email || prev.email,
        avatar: payload.avatar || prev.avatar
      }));
    }
    if (typeof refreshAll === 'function') {
      await refreshAll();
    }
    await loadCandidateData();
  };

  const handlePhotoUploaded = async ({ avatarUrl, storageProvider, sizeBytes }) => {
    setCurrentUser(prev => ({
      ...prev,
      avatar: avatarUrl || prev.avatar,
      avatarStorageProvider: storageProvider,
      avatarSizeBytes: sizeBytes
    }));
    if (typeof refreshAll === 'function') {
      await refreshAll();
    }
    await loadCandidateData();
  };

  const handleQuickAddKeyword = (word) => {
    const existingTech = normalizedProfile.skills.technical || [];
    const nextTech = existingTech.some(s => s.toLowerCase() === word.toLowerCase())
      ? existingTech
      : [...existingTech, word];
    const updatedBuilder = {
      ...normalizedProfile,
      skills: {
        ...normalizedProfile.skills,
        technical: nextTech
      }
    };
    setProfileData(prev => ({ ...(prev || {}), ...updatedBuilder }));
    saveResumeBuilderData(updatedBuilder);
    handleTabChange('builder');
    addToast(`Added '${word}' to your Profile Builder skills. Save to sync ATS score!`, 'info');
  };

  const allSkillsLower = [
    ...normalizedProfile.skills.technical,
    ...normalizedProfile.skills.frameworks,
    ...(resumeDetails?.skills || [])
  ].map(s => s.toLowerCase());

  const resolvedAvatar = resolveCloudAssetUrl(normalizedProfile.avatarUrl || currentUser.avatar);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-8 z-10 relative">
      {!isAuthenticated && (
        <div className="border border-brand-500/30 bg-brand-500/5 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-700 dark:text-slate-200 font-medium">
            Sign in as a Candidate to save your Profile Builder, upload photos/resumes, create Job Alerts, and track live applications.
          </p>
          <div className="flex items-center gap-2">
            {typeof loginAsDemo === 'function' && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await loginAsDemo('candidate');
                    addToast('Signed in with Jobify Demo Candidate account!', 'success');
                  } catch (err) {
                    addToast(err.message || 'Demo sign-in failed.', 'error');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
              >
                One-Click Candidate Demo
              </button>
            )}
            <Link
              to="/auth"
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-800 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Sign In
            </Link>
          </div>
        </div>
      )}

      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div className="text-left">
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Jobify Candidate Portal</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Build your dynamic profile, manage automated job alerts, and track real-time interview pipelines.
          </p>
        </div>

        <div className="border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 rounded-2xl p-1 flex flex-wrap gap-1 w-full lg:w-auto">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'builder', label: 'Profile Builder' },
            { id: 'tracker', label: `Applications (${activeApplicationCount})` },
            { id: 'alerts', label: 'Job Alerts' },
            { id: 'ats', label: 'ATS Match' },
            { id: 'upskill', label: 'Upskilling' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex-1 lg:flex-initial px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${
                activeTab === tab.id
                  ? 'bg-brand-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-navy-800/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Tab Panels */}
      <AnimatePresence mode="wait">
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="flex flex-col lg:flex-row gap-8 items-start"
          >
            {/* Left Sidebar */}
            <aside className="w-full lg:w-72 flex flex-col gap-6 flex-shrink-0">
              {/* Profile Card */}
              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col items-center text-center">
                <img
                  src={resolvedAvatar}
                  alt={normalizedProfile.personal.name || currentUser.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-brand-500 shadow-lg mb-3"
                />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  {normalizedProfile.personal.name || currentUser.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {normalizedProfile.personal.title || currentUser.title}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 capitalize">
                    {normalizedProfile.workPreference || 'hybrid'}
                  </span>
                  {normalizedProfile.preferredLocation && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300 flex items-center gap-0.5">
                      <MapPin className="w-3 h-3" /> {normalizedProfile.preferredLocation}
                    </span>
                  )}
                </div>

                <div className="h-px bg-slate-100 dark:bg-navy-800 w-full my-4" />

                <div className="flex flex-col gap-2 w-full text-left">
                  <div className="flex justify-between items-center text-[10.5px] font-bold text-slate-500 uppercase tracking-wider">
                    <span>Profile Complete</span>
                    <span className="text-brand-500 font-extrabold">{completionPct}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 dark:bg-navy-800 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-500 rounded-full transition-all" style={{ width: `${completionPct}%` }} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleTabChange('builder')}
                  className="mt-4 w-full py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all"
                >
                  Edit Profile Wizard
                </button>
              </div>

              {/* Cloud Resume Object Storage Card */}
              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm text-left flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs uppercase font-extrabold text-slate-400 tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-500" />
                    Cloud Resume
                  </h4>
                  {resumeProvider && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      {formatProviderLabel(resumeProvider)}
                    </span>
                  )}
                </div>

                {cloudResumeUrl ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                      {resumeDetails?.fileName || 'Uploaded Resume'}
                    </p>
                    <a
                      href={resolveCloudAssetUrl(cloudResumeUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 truncate"
                    >
                      <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{cloudResumeUrl}</span>
                    </a>
                    <Link
                      to="/analyzer"
                      className="w-full py-2 rounded-xl border border-slate-200 dark:border-navy-800 text-center text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 mt-1"
                    >
                      Open Resume Analyzer
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs text-slate-500">
                      Upload a PDF or DOCX resume to auto-populate your Jobify profile and unlock AI matching.
                    </p>
                    <Link
                      to="/analyzer"
                      className="w-full py-2 rounded-xl bg-slate-900 dark:bg-navy-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload & Parse Resume
                    </Link>
                  </div>
                )}
              </div>

              {/* Earned Verified Skill Badges Card */}
              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm text-left flex flex-col gap-3">
                <h4 className="text-xs uppercase font-extrabold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  Verified Skill Badges
                </h4>

                {normalizedProfile.verifiedBadges.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {normalizedProfile.verifiedBadges.map((badge, idx) => {
                      const label = typeof badge === 'string' ? badge : badge.badge || badge.skill || badge.name;
                      return (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold border border-emerald-500/20"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {label}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Complete timed coding, language, or cognitive assessments to earn Verified badges.
                  </p>
                )}

                <Link
                  to="/skill-tests"
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Take Skill Verification Tests
                </Link>
              </div>
            </aside>

            {/* Main Overview Column */}
            <div className="flex-1 flex flex-col gap-6 w-full text-left">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex items-center gap-4">
                  <div className="p-3.5 rounded-2xl bg-brand-500/10 text-brand-600">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-white">{activeApplicationCount}</p>
                    <p className="text-[10px] text-slate-500 uppercase font-semibold">Active Applications</p>
                  </div>
                </div>

                <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex items-center gap-4">
                  <div className="p-3.5 rounded-2xl bg-indigo-500/10 text-indigo-500">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-white">{displayedInterviews.length}</p>
                    <p className="text-[10px] text-slate-500 uppercase font-semibold">Scheduled Interviews</p>
                  </div>
                </div>

                <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex items-center gap-4">
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 text-emerald-500">
                    <CheckCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xl font-extrabold text-slate-900 dark:text-white">{atsScore}%</p>
                    <p className="text-[10px] text-slate-500 uppercase font-semibold">ATS Match Score</p>
                  </div>
                </div>
              </div>

              {/* Activity Chart + Interview Calendar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Application Activity</h4>
                      <p className="text-[11px] text-slate-500">Monthly job submissions & tracker progress</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTabChange('alerts')}
                      className="px-3 py-1.5 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Bell className="w-3.5 h-3.5" /> Manage Alerts
                    </button>
                  </div>
                  <div className="h-44 w-full text-xs font-semibold">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorApps" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b6beb" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#3b6beb" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={{ background: '#0b0f19', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '11px' }} />
                        <Area type="monotone" dataKey="applications" stroke="#3b6beb" strokeWidth={2} fillOpacity={1} fill="url(#colorApps)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Interview Calendar */}
                <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    Upcoming Interviews
                  </h4>

                  <div className="flex flex-col gap-3 flex-grow overflow-y-auto max-h-[175px] no-scrollbar">
                    {displayedInterviews.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center">No upcoming interviews yet.</p>
                    ) : (
                      displayedInterviews.map(int => (
                        <div key={int.id} className="p-3 rounded-xl border border-slate-100 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 text-xs">
                          <div className="flex justify-between items-start gap-2 font-bold text-slate-800 dark:text-white">
                            <span className="truncate">{int.role || int.jobTitle}</span>
                            <span className="text-[9px] text-brand-500 bg-brand-500/10 px-1.5 py-0.5 rounded flex-shrink-0">
                              {int.status || 'Upcoming'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {int.date} {int.time ? `• ${int.time}` : ''}
                          </p>
                          {int.roomId && (
                            <Link
                              to={`/interviews/${int.roomId}`}
                              className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                              <Video className="w-3 h-3" /> Join Video Interview
                            </Link>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleTabChange('tracker')}
                    className="w-full py-2 rounded-xl bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 text-xs font-bold text-center text-slate-700 dark:text-slate-200"
                  >
                    Open Application Tracker
                  </button>
                </div>
              </div>

              {/* AI Recommended Opportunities */}
              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
                <div className="flex justify-between items-center">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    AI Recommended Jobs
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-brand-500/10 text-brand-600 dark:text-brand-400">
                      Jobify Matching
                    </span>
                  </h4>
                  <Link to="/jobs" className="text-xs font-bold text-brand-500 hover:underline flex items-center gap-0.5">
                    Explore All <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="flex flex-col gap-3">
                  {displayedRecommended.map(job => {
                    const score = job.matchScore ?? job.aiMatch ?? 85;
                    return (
                      <div
                        key={job.id}
                        onClick={() => navigate(`/jobs/${job.id}`)}
                        className="border border-slate-200/70 dark:border-navy-800 bg-white/60 dark:bg-navy-950/40 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-brand-500/40 cursor-pointer transition-all"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-navy-900 flex items-center justify-center font-bold text-sm text-brand-500 flex-shrink-0">
                            {job.logo || job.company?.charAt(0)}
                          </div>
                          <div>
                            <h5 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{job.title}</h5>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {job.company} • {job.location}
                            </p>
                            {job.matchReason && (
                              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
                                {job.matchReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 flex-wrap">
                          <div className="flex gap-1 flex-wrap">
                            {(job.mandatorySkills || job.skills || []).slice(0, 3).map(s => (
                              <span key={s} className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-300">
                                {s}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {job.salary || (job.salaryMin ? formatSalaryINR(job.salaryMin) : '')}
                            </span>
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-500/15">
                              <Star className="w-3 h-3 fill-current" /> {score}% Match
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* DYNAMIC PROFILE BUILDER WIZARD TAB */}
        {activeTab === 'builder' && (
          <motion.div
            key="builder"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <ProfileBuilderWizard
              profileData={profileData}
              resumeBuilderData={resumeBuilderData}
              currentUser={currentUser}
              onSaved={handleProfileSaved}
              onPhotoUploaded={handlePhotoUploaded}
            />
          </motion.div>
        )}

        {/* REAL-TIME APPLICATION TRACKER TAB */}
        {activeTab === 'tracker' && (
          <motion.div
            key="tracker"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <ApplicationTracker key={trackerFilter} initialFilter={trackerFilter} />
          </motion.div>
        )}

        {/* AUTOMATED JOB ALERTS TAB */}
        {activeTab === 'alerts' && (
          <motion.div
            key="alerts"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <JobAlertsManager />
          </motion.div>
        )}

        {/* ATS MATCH TAB */}
        {activeTab === 'ats' && (
          <motion.div
            key="ats"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start text-left"
          >
            <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col justify-between items-center text-center gap-6">
              <div className="w-full text-left">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  ATS Scorecard Breakdown
                  <Sparkles className="w-4 h-4 text-brand-500" />
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">Synced with your cloud resume & profile skills</p>
              </div>

              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="72" cy="72" r="62" stroke="currentColor" className="text-slate-100 dark:text-navy-800" strokeWidth="8" fill="transparent" />
                  <circle
                    cx="72"
                    cy="72"
                    r="62"
                    stroke="currentColor"
                    className="text-brand-500"
                    strokeWidth="10"
                    fill="transparent"
                    strokeDasharray={2 * Math.PI * 62}
                    strokeDashoffset={2 * Math.PI * 62 * (1 - atsScore / 100)}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">{atsScore}%</span>
                  <p className="text-[9px] uppercase font-bold text-slate-400 tracking-wider mt-0.5">Compatibility</p>
                </div>
              </div>

              <Link
                to="/analyzer"
                className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <FileCode className="w-4 h-4" />
                Upload / Re-analyze Resume
              </Link>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-6">
              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col gap-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-500" />
                    Technical Keyword Gap Analysis
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    High-impact keywords identified by Jobify AI across active employer openings
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
                  {(resumeDetails?.missingKeywords?.length > 0
                    ? resumeDetails.missingKeywords.map(word => ({
                        word,
                        desc: `Frequently requested in Jobify hiring pipelines for ${normalizedProfile.personal.title || 'your target role'}.`,
                        exists: allSkillsLower.includes(word.toLowerCase())
                      }))
                    : [
                        { word: 'TypeScript', desc: 'Requested across senior frontend and fullstack postings.', exists: allSkillsLower.includes('typescript') },
                        { word: 'Next.js', desc: 'Key SSR/React framework skill for modern product teams.', exists: allSkillsLower.includes('next.js') },
                        { word: 'Docker', desc: 'Standard containerization skill for cloud-native engineering roles.', exists: allSkillsLower.includes('docker') }
                      ]
                  ).map(kw => (
                    <div
                      key={kw.word}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                        kw.exists
                          ? 'border-emerald-500/30 bg-emerald-500/5'
                          : 'border-rose-500/30 bg-rose-500/5'
                      }`}
                    >
                      <div>
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{kw.word}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              kw.exists ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'
                            }`}
                          >
                            {kw.exists ? 'Found' : 'Missing'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{kw.desc}</p>
                      </div>

                      {!kw.exists && (
                        <button
                          type="button"
                          onClick={() => handleQuickAddKeyword(kw.word)}
                          className="px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-navy-950 text-white text-[11px] font-bold flex items-center gap-1 max-w-fit"
                        >
                          <Plus className="w-3.5 h-3.5 text-brand-400" /> Add to Profile
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* UPSKILLING TAB */}
        {activeTab === 'upskill' && (
          <motion.div
            key="upskill"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left"
          >
            <div className="lg:col-span-8 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col gap-6">
              <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-100 dark:border-navy-800 pb-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Map className="w-4 h-4 text-indigo-500" />
                    Jobify AI Career Roadmaps
                  </h4>
                  <p className="text-xs text-slate-500">Step-by-step skill progression guides</p>
                </div>

                <div className="border border-slate-200 dark:border-navy-800 p-0.5 rounded-xl flex gap-1 bg-slate-50 dark:bg-navy-950">
                  <button
                    type="button"
                    onClick={() => setSelectedTrack('frontend')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      selectedTrack === 'frontend' ? 'bg-brand-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Frontend Dev
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTrack('ai')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                      selectedTrack === 'ai' ? 'bg-brand-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    AI Engineer
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-5">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {ROADMAPS[selectedTrack].title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">{ROADMAPS[selectedTrack].description}</p>
                </div>

                <div className="relative pl-6 border-l-2 border-slate-200 dark:border-navy-800 flex flex-col gap-5 ml-2">
                  {ROADMAPS[selectedTrack].steps.map((step, idx) => (
                    <div key={step.id} className="relative">
                      <span
                        className={`absolute left-0 transform -translate-x-[31px] top-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center font-bold text-[8px] bg-white dark:bg-navy-900 ${
                          step.completed ? 'border-brand-500 text-brand-500' : 'border-slate-300 text-slate-400 dark:border-navy-700'
                        }`}
                      >
                        {step.completed ? '✓' : idx + 1}
                      </span>
                      <div className="flex justify-between items-center">
                        <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">{step.title}</h5>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            step.completed ? 'bg-emerald-500/10 text-emerald-500' : 'bg-slate-100 dark:bg-navy-800 text-slate-400'
                          }`}
                        >
                          {step.completed ? 'Completed' : 'Upcoming'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{step.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-6 w-full">
              <div className="border border-emerald-500/30 bg-emerald-500/5 rounded-3xl p-5 flex flex-col gap-3">
                <h4 className="text-xs uppercase font-extrabold text-emerald-600 dark:text-emerald-400 tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Skill Verification Tests
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Take timed Coding, Language, and Cognitive quizzes to earn Verified Skill Badges on your Jobify profile.
                </p>
                <Link
                  to="/skill-tests"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center"
                >
                  Start Assessment
                </Link>
              </div>

              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
                <h4 className="text-xs uppercase font-extrabold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-500" />
                  Trending Skills
                </h4>
                <div className="flex flex-col gap-3">
                  {TRENDING_SKILLS.slice(0, 4).map(skill => (
                    <div key={skill.id} className="flex justify-between items-center border-b border-slate-100 dark:border-navy-800 pb-2.5 last:border-0">
                      <div>
                        <h5 className="text-xs font-bold text-slate-800 dark:text-white">{skill.name}</h5>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] font-bold text-slate-400">
                          <span className="text-emerald-500">+{skill.growth}%</span>
                          <span>Avg: {skill.salary}</span>
                        </div>
                      </div>
                      <span className="text-[10px] font-extrabold uppercase text-slate-500 bg-slate-100 dark:bg-navy-800 px-2 py-0.5 rounded">
                        {skill.demand}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-3">
                <h4 className="text-xs uppercase font-extrabold text-slate-400 tracking-wider flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-brand-500" />
                  Recommended Certs
                </h4>
                {CERTIFICATIONS.slice(0, 2).map(cert => (
                  <div key={cert.id} className="p-3 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30">
                    <span className="text-[10px] font-bold text-brand-500">{cert.provider}</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-white mt-0.5">{cert.name}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{cert.duration} • {cert.level}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
