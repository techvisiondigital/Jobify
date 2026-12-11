import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  MapPin, DollarSign, Sparkles, Star, ChevronLeft, UserCheck, Mail,
  CheckCircle2, Building2, Flag, ShieldCheck, X, FileText, Send
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { extractSalaryRange, slugifyCompany } from '../components/candidate/candidateUtils';

const FLAG_REASONS = [
  'Spam or Fake Job Posting',
  'Misleading Salary or Role Requirements',
  'Requests Upfront Payment / Scam',
  'Expired or Duplicate Listing',
  'Inappropriate or Discriminatory Content'
];

export const JobDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const state = useAppState() || {};
  const {
    jobs = [],
    appliedJobIds = [],
    savedJobIds = [],
    currentUser = {},
    applyToJob,
    toggleSaveJob
  } = state;
  const { addToast } = useToast();

  const [fetchedJob, setFetchedJob] = useState(null);
  const [companyInfo, setCompanyInfo] = useState(null);
  const [showApplyModal, setShowApplyModal] = useState(() => searchParams.get('apply') === 'true');
  const [screeningAnswers, setScreeningAnswers] = useState({});
  const [submittingApply, setSubmittingApply] = useState(false);

  const [showFlagModal, setShowFlagModal] = useState(false);
  const [flagReason, setFlagReason] = useState(FLAG_REASONS[0]);
  const [flagDetails, setFlagDetails] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest(`/jobs/${id}`)
      .then(res => {
        if (!active) return;
        if (res?.job) setFetchedJob(res.job);
        if (res?.company) setCompanyInfo(res.company);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);

  const job = useMemo(() => {
    return fetchedJob || jobs.find(j => j.id === id) || jobs[0];
  }, [fetchedJob, jobs, id]);

  if (!job) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Job listing not found.</p>
        <button
          type="button"
          onClick={() => navigate('/jobs')}
          className="mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
        >
          Back to Jobify Jobs
        </button>
      </div>
    );
  }

  const applied = appliedJobIds.includes(job.id);
  const saved = savedJobIds.includes(job.id);
  const salaryInfo = extractSalaryRange(job);
  const companyName = companyInfo?.name || job.company || 'Employer';
  const companySlug = companyInfo?.slug || job.companySlug || slugifyCompany(companyName);
  const screeningQuestions = Array.isArray(job.customScreeningQuestions) ? job.customScreeningQuestions : [];

  const mandatorySkills =
    Array.isArray(job.mandatorySkills) && job.mandatorySkills.length > 0
      ? job.mandatorySkills
      : job.skills || [];
  const optionalSkills = Array.isArray(job.optionalSkills) ? job.optionalSkills : [];

  const candidateSkillsLower = (currentUser?.resumeDetails?.skills || []).map(s => s.toLowerCase());
  const missingMandatory = mandatorySkills.filter(s => !candidateSkillsLower.includes(s.toLowerCase()));

  const submitApplication = async (answersPayload = []) => {
    setSubmittingApply(true);
    try {
      await applyToJob(job.id, answersPayload);
      setShowApplyModal(false);
      addToast(`Application submitted for ${job.title} at ${companyName}!`, 'success');
    } catch (err) {
      addToast(err.message || 'Could not submit application.', 'error');
    } finally {
      setSubmittingApply(false);
    }
  };

  const handleApplyClick = () => {
    if (applied) {
      addToast('You have already applied to this role.', 'info');
      return;
    }
    if (screeningQuestions.length > 0) {
      setShowApplyModal(true);
    } else {
      submitApplication([]);
    }
  };

  const handleScreeningSubmit = (e) => {
    e.preventDefault();
    const formatted = screeningQuestions.map((q, idx) => {
      const key = q.id || `q-${idx}`;
      const questionText = q.question || q.label || `Question ${idx + 1}`;
      return {
        questionId: key,
        question: questionText,
        required: Boolean(q.required),
        answer: String(screeningAnswers[key] || '').trim()
      };
    });

    const missingRequired = formatted.find(item => item.required && !item.answer);
    if (missingRequired) {
      addToast(`Please answer the required question: "${missingRequired.question}"`, 'error');
      return;
    }

    submitApplication(formatted);
  };

  const handleBookmark = () => {
    toggleSaveJob(job.id);
    addToast(saved ? 'Removed from saved jobs' : 'Job bookmarked successfully!', 'success');
  };

  const handleFlagSubmit = async (e) => {
    e.preventDefault();
    setSubmittingFlag(true);
    try {
      await apiRequest(`/jobs/${job.id}/flag`, {
        method: 'POST',
        body: JSON.stringify({
          reason: flagReason,
          details: flagDetails.trim()
        })
      });
      setShowFlagModal(false);
      setFlagDetails('');
      addToast('Job flagged for the Jobify Moderation Queue. Thank you!', 'success');
    } catch (err) {
      addToast(err.message || 'Could not flag job.', 'error');
    } finally {
      setSubmittingFlag(false);
    }
  };

  const similarJobs = jobs.filter(j => j.id !== job.id).slice(0, 2);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/jobs')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-500 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Jobify Jobs Board
        </button>

        <button
          type="button"
          onClick={() => setShowFlagModal(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/25 text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition-colors"
        >
          <Flag className="w-3.5 h-3.5" />
          Flag Job
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Main Left Column */}
        <div className="flex-1 flex flex-col gap-6 w-full">
          {/* Header Banner */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 md:p-8 shadow-sm flex flex-col md:flex-row items-start justify-between gap-6">
            <div className="flex gap-4">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-navy-950 flex items-center justify-center font-extrabold text-2xl text-brand-500 border border-slate-200 dark:border-navy-800 flex-shrink-0">
                {job.logo || companyName.charAt(0)}
              </div>
              <div className="flex flex-col gap-1.5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                  {job.title}
                </h2>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-bold flex flex-wrap items-center gap-2">
                  <Link
                    to={`/companies/${companySlug}`}
                    className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    {companyName}
                    {companyInfo?.isVerified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />}
                  </Link>
                  <span className="text-slate-300">•</span>
                  <span className="font-semibold text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> {job.location}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {job.workplaceType && (
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 capitalize">
                      {job.workplaceType}
                    </span>
                  )}
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300">
                    {job.experience}
                  </span>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300">
                    {job.nicheCategory || job.department}
                  </span>
                  {job.postedTime && (
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400">
                      {job.postedTime}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={handleBookmark}
                className={`p-3 rounded-xl border transition-colors flex items-center justify-center ${
                  saved
                    ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                    : 'border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-400'
                }`}
              >
                <Star className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleApplyClick}
                disabled={applied || submittingApply}
                className={`flex-1 md:flex-initial px-6 py-3 rounded-xl text-xs font-bold shadow-md transition-all ${
                  applied
                    ? 'bg-slate-100 dark:bg-navy-800 text-slate-400 border border-slate-200 dark:border-navy-700 shadow-none cursor-default'
                    : 'bg-brand-600 hover:bg-brand-700 text-white shadow-brand-500/20'
                }`}
              >
                {applied
                  ? 'Applied'
                  : screeningQuestions.length > 0
                    ? `Apply (${screeningQuestions.length} Questions)`
                    : 'Apply Instantly'}
              </button>
            </div>
          </div>

          {/* Description, Responsibilities, Mandatory vs Optional Skills */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 md:p-8 shadow-sm flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Role Description
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{job.description}</p>
            </div>

            <div className="h-px bg-slate-100 dark:bg-navy-800 w-full" />

            {Array.isArray(job.responsibilities) && job.responsibilities.length > 0 && (
              <>
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Key Responsibilities
                  </h3>
                  <ul className="flex flex-col gap-2.5">
                    {job.responsibilities.map((resp, i) => (
                      <li key={i} className="flex gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed items-start">
                        <CheckCircle2 className="w-4 h-4 text-brand-500 flex-shrink-0 mt-0.5" />
                        {resp}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="h-px bg-slate-100 dark:bg-navy-800 w-full" />
              </>
            )}

            {/* Mandatory Skills vs Optional Skills */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-3">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  Mandatory Skills
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400">
                    Required
                  </span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {mandatorySkills.map(s => (
                    <span
                      key={s}
                      className="text-xs font-bold px-3 py-1 rounded-xl bg-brand-500/10 text-brand-700 dark:text-brand-300 border border-brand-500/20"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  Optional Skills
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-500">
                    Nice to Have
                  </span>
                </h3>
                {optionalSkills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {optionalSkills.map(s => (
                      <span
                        key={s}
                        className="text-xs font-semibold px-3 py-1 rounded-xl bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-800"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No additional optional skills specified.</p>
                )}
              </div>
            </div>
          </div>

          {/* Company Branding Link & Recruiter Panel */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-navy-800">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  About {companyName}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {companyInfo?.tagline || `Explore ${companyName}'s culture, benefits, and open roles on Jobify.`}
                </p>
              </div>
              <Link
                to={`/companies/${companySlug}`}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-navy-800 text-white text-xs font-bold hover:opacity-90 flex items-center gap-1.5"
              >
                <Building2 className="w-3.5 h-3.5" />
                View Company Page
              </Link>
            </div>

            {job.recruiter && (
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <img
                    src={job.recruiter.avatar}
                    alt={job.recruiter.name}
                    className="w-11 h-11 rounded-full object-cover"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                      {job.recruiter.name}
                      <UserCheck className="w-3.5 h-3.5 text-brand-500" />
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{job.recruiter.role}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => addToast(`Intro message sent to ${job.recruiter.name} at ${companyName}!`, 'success')}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 text-xs font-semibold"
                >
                  <Mail className="w-3.5 h-3.5 text-brand-500" />
                  Message Recruiter
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Sticky Sidebar */}
        <aside className="w-full lg:w-80 flex flex-col gap-6 flex-shrink-0 lg:sticky lg:top-24">
          {/* AI Match Gauge Card */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col items-center text-center gap-4">
            <div className="w-full text-left">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                Jobify AI Match Score
                <Sparkles className="w-3.5 h-3.5 text-brand-500" />
              </h4>
            </div>

            <div className="relative w-28 h-28 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90">
                <circle cx="56" cy="56" r="48" stroke="currentColor" className="text-slate-100 dark:text-navy-800" strokeWidth="6" fill="transparent" />
                <circle
                  cx="56"
                  cy="56"
                  r="48"
                  stroke="currentColor"
                  className="text-brand-500"
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * 48}
                  strokeDashoffset={2 * Math.PI * 48 * (1 - (job.matchScore ?? job.aiMatch ?? 82) / 100)}
                />
              </svg>
              <span className="absolute text-xl font-extrabold text-slate-900 dark:text-white">
                {job.matchScore ?? job.aiMatch ?? 82}%
              </span>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {companyName} Role Alignment
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {job.matchReason ||
                  (missingMandatory.length > 0
                    ? `Your profile aligns with ${companyName}'s required parameters. Strengthening ${missingMandatory.slice(0, 2).join(', ')} can boost your match score further.`
                    : `Your skills align strongly with ${companyName}'s required parameters for ${job.title}.`)}
              </p>
            </div>
          </div>

          {/* Position Overview */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Position Overview
            </h4>

            <div className="flex flex-col gap-3 text-xs">
              <div className="flex justify-between font-semibold">
                <span className="text-slate-400">Compensation:</span>
                <span className="text-slate-800 dark:text-slate-200 flex items-center gap-0.5">
                  <DollarSign className="w-3.5 h-3.5 text-slate-400" /> {salaryInfo.display}
                </span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="text-slate-400">Experience:</span>
                <span className="text-slate-800 dark:text-slate-200">{job.experience}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className="text-slate-400">Domain / Niche:</span>
                <span className="text-slate-800 dark:text-slate-200">{job.nicheCategory || job.department}</span>
              </div>
              {screeningQuestions.length > 0 && (
                <div className="flex justify-between font-semibold">
                  <span className="text-slate-400">Screening:</span>
                  <span className="text-brand-600 dark:text-brand-400">
                    {screeningQuestions.length} Custom Question{screeningQuestions.length > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Alternative Jobs */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Similar Openings
            </h4>
            <div className="flex flex-col gap-3">
              {similarJobs.map(sj => (
                <Link
                  key={sj.id}
                  to={`/jobs/${sj.id}`}
                  className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100/70 dark:hover:bg-navy-950/50 transition-colors group"
                >
                  <div className="w-8 h-8 rounded bg-slate-100 dark:bg-navy-950 flex items-center justify-center font-extrabold text-xs text-brand-500 flex-shrink-0">
                    {sj.logo || sj.company?.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate group-hover:text-brand-500 transition-colors">
                      {sj.title}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{sj.company} • {sj.location}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Custom Screening Questions Modal */}
      {showApplyModal && !applied && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 p-6 shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Apply to {job.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {companyName} • Answer screening questions to complete your application.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-navy-950/50 border border-slate-200 dark:border-navy-800 flex items-center gap-2.5 text-xs">
              <FileText className="w-4 h-4 text-brand-500 flex-shrink-0" />
              <span className="text-slate-600 dark:text-slate-300 truncate">
                Attached Resume:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {currentUser?.resumeDetails?.fileName || currentUser?.resumeUrl || 'Jobify Profile Resume'}
                </strong>
              </span>
            </div>

            <form onSubmit={handleScreeningSubmit} className="flex flex-col gap-4">
              {screeningQuestions.map((q, idx) => {
                const key = q.id || `q-${idx}`;
                const val = screeningAnswers[key] || '';
                const label = q.question || q.label || `Question ${idx + 1}`;
                const qType = (q.type || 'text').toLowerCase();

                return (
                  <div key={key} className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {idx + 1}. {label}
                      {q.required && <span className="text-rose-500 ml-1">*</span>}
                    </label>
                    {qType === 'boolean' || qType === 'yes_no' ? (
                      <select
                        value={val}
                        onChange={(e) => setScreeningAnswers({ ...screeningAnswers, [key]: e.target.value })}
                        required={Boolean(q.required)}
                        className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="">Select Yes / No</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    ) : qType === 'number' ? (
                      <input
                        type="number"
                        value={val}
                        onChange={(e) => setScreeningAnswers({ ...screeningAnswers, [key]: e.target.value })}
                        required={Boolean(q.required)}
                        placeholder="Enter a number"
                        className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                      />
                    ) : (
                      <textarea
                        rows={2}
                        value={val}
                        onChange={(e) => setScreeningAnswers({ ...screeningAnswers, [key]: e.target.value })}
                        required={Boolean(q.required)}
                        placeholder="Write your response..."
                        className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100 resize-none"
                      />
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-navy-800">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-navy-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingApply}
                  className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submittingApply ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Flag Job Modal */}
      {showFlagModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Flag className="w-4 h-4 text-rose-500" />
                  Report Job Listing
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send this listing to the Jobify Admin Moderation Queue for review.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFlagModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFlagSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400">Reason</label>
                <select
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                >
                  {FLAG_REASONS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400">Additional Details (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Describe why this posting looks suspicious or inaccurate..."
                  value={flagDetails}
                  onChange={(e) => setFlagDetails(e.target.value)}
                  className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFlagModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-navy-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingFlag}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                >
                  {submittingFlag ? 'Reporting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
