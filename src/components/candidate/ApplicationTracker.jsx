import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase, Video, Clock, CheckCircle2, XCircle, MessageSquare,
  Calendar, RefreshCw, ChevronDown, ChevronUp, Bookmark, Trash2, ExternalLink
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { slugifyCompany, extractSalaryRange } from './candidateUtils';

const PIPELINE_STAGES = [
  'Applied',
  'Viewed',
  'Shortlisted',
  'Screening',
  'Technical',
  'HR',
  'Offered'
];

const formatTimestamp = (ts) => {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return String(ts);
  }
};

export const ApplicationTracker = ({ initialFilter = 'applications' }) => {
  const { addToast } = useToast();
  const state = useAppState() || {};
  const { jobs = [], appliedJobIds = [], savedJobIds = [], toggleSaveJob = () => {}, applyToJob = () => {} } = state;

  const [view, setView] = useState(initialFilter); // 'applications' | 'interviews' | 'saved'
  const [applications, setApplications] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedAppId, setExpandedAppId] = useState(null);

  const fetchTrackingData = useCallback(async () => {
    const [appsRes, intsRes] = await Promise.all([
      apiRequest('/candidate/applications').catch(() => null),
      apiRequest('/candidate/interviews').catch(() => null)
    ]);

    const fetchedApps = Array.isArray(appsRes?.applications)
      ? appsRes.applications
      : Array.isArray(appsRes)
        ? appsRes
        : [];
    const fetchedInts = Array.isArray(intsRes?.interviews)
      ? intsRes.interviews
      : Array.isArray(intsRes)
        ? intsRes
        : [];

    if (fetchedApps.length === 0 && appliedJobIds.length > 0) {
      const fallbackApps = jobs
        .filter(j => appliedJobIds.includes(j.id))
        .map(j => ({
          id: `local-app-${j.id}`,
          jobId: j.id,
          job: j,
          stage: 'Applied',
          stageHistory: [{ stage: 'Applied', timestamp: '' }],
          recruiterFeedback: '',
          screeningAnswers: []
        }));
      return { apps: fallbackApps, ints: fetchedInts.length > 0 ? fetchedInts : state.interviews || [] };
    }
    return { apps: fetchedApps, ints: fetchedInts.length > 0 ? fetchedInts : state.interviews || [] };
  }, [appliedJobIds, jobs, state.interviews]);

  const loadTrackingData = async () => {
    setLoading(true);
    try {
      const data = await fetchTrackingData();
      setApplications(data.apps);
      setInterviews(data.ints);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchTrackingData()
      .then(data => {
        if (!active) return;
        setApplications(data.apps);
        setInterviews(data.ints);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchTrackingData]);

  const savedJobs = jobs.filter(j => savedJobIds.includes(j.id));

  const findInterviewForApp = (app) => {
    return interviews.find(
      int =>
        (app.interviewId && int.id === app.interviewId) ||
        (app.jobId && int.jobId === app.jobId) ||
        (app.job?.title && int.role === app.job.title) ||
        (app.jobTitle && int.role === app.jobTitle)
    );
  };

  return (
    <div className="flex flex-col gap-6 text-left">
      {/* Header & Sub-navigation */}
      <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-brand-500" />
            Real-Time Application & Interview Tracker
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track live ATS stages from Applied through Technical, HR & Offer, plus join scheduled WebRTC interviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'applications', label: `Applications (${applications.length})` },
            { id: 'interviews', label: `Video Interviews (${interviews.length})` },
            { id: 'saved', label: `Saved Jobs (${savedJobs.length})` }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                view === tab.id
                  ? 'bg-brand-600 text-white shadow'
                  : 'bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-navy-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={loadTrackingData}
            className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800 text-slate-500"
            title="Refresh application status"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* APPLICATIONS PIPELINE LIST */}
      {view === 'applications' && (
        <div className="flex flex-col gap-4">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500 border border-slate-200 dark:border-navy-800 rounded-3xl bg-white/60 dark:bg-navy-900/40">
              Syncing live application stages...
            </div>
          ) : applications.length === 0 ? (
            <div className="p-12 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-3xl bg-white/50 dark:bg-navy-900/30 flex flex-col items-center gap-3">
              <Briefcase className="w-8 h-8 text-slate-400" />
              <p className="text-sm font-bold text-slate-800 dark:text-white">No applications submitted yet</p>
              <p className="text-xs text-slate-500 max-w-sm">
                Explore curated openings on Jobify to apply with your cloud resume and track every stage in real time.
              </p>
              <Link
                to="/jobs"
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
              >
                Browse Jobs
              </Link>
            </div>
          ) : (
            applications.map(app => {
              const job = app.job || jobs.find(j => j.id === app.jobId) || {};
              const companyObj = app.company || {};
              const companyName = companyObj.name || app.companyName || job.company || 'Employer';
              const companySlug = companyObj.slug || app.companySlug || job.companySlug || slugifyCompany(companyName);
              const title = job.title || app.jobTitle || app.appliedFor || 'Open Role';
              const stage = app.stage || 'Applied';
              const isRejected = stage === 'Rejected';
              const currentIdx = PIPELINE_STAGES.indexOf(stage);
              const history = Array.isArray(app.stageHistory) ? app.stageHistory : [];
              const linkedInterview = app.interview || findInterviewForApp(app);
              const interviewRoomId = app.interviewRoomId || linkedInterview?.roomId;
              const isExpanded = expandedAppId === app.id;
              const salaryInfo = extractSalaryRange(job);

              const answersArray = Array.isArray(app.screeningAnswers)
                ? app.screeningAnswers
                : app.screeningAnswers && typeof app.screeningAnswers === 'object'
                  ? Object.entries(app.screeningAnswers).map(([q, a]) => ({ question: q, answer: a }))
                  : [];

              return (
                <div
                  key={app.id}
                  className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 md:p-6 shadow-sm flex flex-col gap-5"
                >
                  {/* Top Summary Row */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 flex items-center justify-center font-extrabold text-lg text-brand-500 flex-shrink-0">
                        {job.logo || companyName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            to={`/jobs/${app.jobId || job.id || ''}`}
                            className="text-sm font-bold text-slate-900 dark:text-white hover:text-brand-500"
                          >
                            {title}
                          </Link>
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                              isRejected
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                : stage === 'Offered'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                                  : 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20'
                            }`}
                          >
                            {stage}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                          <Link
                            to={`/companies/${companySlug}`}
                            className="font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-500 hover:underline"
                          >
                            {companyName}
                          </Link>
                          {job.location && <span>• {job.location}</span>}
                          {salaryInfo.display && <span>• {salaryInfo.display}</span>}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Applied {formatTimestamp(app.appliedAt || app.createdAt || history[0]?.timestamp)}
                          {app.updatedAt ? ` • Last updated ${formatTimestamp(app.updatedAt)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {interviewRoomId && (
                        <Link
                          to={`/interviews/${interviewRoomId}`}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
                        >
                          <Video className="w-3.5 h-3.5" />
                          Join Video Interview
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedAppId(isExpanded ? null : app.id)}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-1"
                      >
                        {isExpanded ? 'Hide Details' : 'Details & History'}
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Visual Pipeline Stepper */}
                  <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {PIPELINE_STAGES.map((st, idx) => {
                        const completed = !isRejected && currentIdx >= idx;
                        const active = !isRejected && stage === st;
                        const stageEntry = history.find(h => h.stage === st);
                        return (
                          <div
                            key={st}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                                : completed
                                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-50/70 dark:bg-navy-950/40 border-slate-200/70 dark:border-navy-800 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-bold">{st}</span>
                              {completed && <CheckCircle2 className="w-3 h-3 flex-shrink-0" />}
                            </div>
                            <p className={`text-[9px] mt-0.5 truncate ${active ? 'text-blue-100' : 'opacity-75'}`}>
                              {stageEntry?.timestamp || stageEntry?.updatedAt
                                ? formatTimestamp(stageEntry.timestamp || stageEntry.updatedAt)
                                : completed
                                  ? 'Reached'
                                  : 'Pending'}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {isRejected && (
                      <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2 font-semibold">
                        <XCircle className="w-4 h-4 flex-shrink-0" />
                        Application marked as Rejected
                        {history.find(h => h.stage === 'Rejected')?.timestamp &&
                          ` on ${formatTimestamp(history.find(h => h.stage === 'Rejected').timestamp)}`}
                      </div>
                    )}
                  </div>

                  {/* Recruiter Feedback Highlight */}
                  {(app.recruiterFeedback || app.feedback) && (
                    <div className="p-3.5 rounded-2xl bg-brand-500/5 border border-brand-500/20 flex items-start gap-2.5">
                      <MessageSquare className="w-4 h-4 text-brand-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[10px] uppercase font-bold text-brand-600 dark:text-brand-400">
                          Recruiter Feedback
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5">
                          {app.recruiterFeedback || app.feedback}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Expanded Stage History & Screening Answers */}
                  {isExpanded && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-navy-800">
                      <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-navy-950/40 border border-slate-200/70 dark:border-navy-800">
                        <h5 className="text-[11px] uppercase font-bold text-slate-500 mb-2.5 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-brand-500" />
                          Stage Timeline & Timestamps
                        </h5>
                        {history.length > 0 ? (
                          <ul className="flex flex-col gap-2">
                            {history.map((h, i) => (
                              <li key={i} className="text-xs flex items-start justify-between gap-2 border-b border-slate-200/50 dark:border-navy-800/50 pb-1.5 last:border-0">
                                <div>
                                  <span className="font-bold text-slate-800 dark:text-white">{h.stage}</span>
                                  {h.note && <p className="text-[11px] text-slate-500">{h.note}</p>}
                                </div>
                                <span className="text-[10px] text-slate-400 flex-shrink-0">
                                  {formatTimestamp(h.timestamp || h.updatedAt)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-slate-500">Submitted at {formatTimestamp(app.appliedAt || app.createdAt)}</p>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-navy-950/40 border border-slate-200/70 dark:border-navy-800">
                        <h5 className="text-[11px] uppercase font-bold text-slate-500 mb-2.5">
                          Submitted Screening Answers
                        </h5>
                        {answersArray.length > 0 ? (
                          <div className="flex flex-col gap-2.5">
                            {answersArray.map((item, idx) => (
                              <div key={idx} className="text-xs">
                                <p className="font-semibold text-slate-700 dark:text-slate-200">
                                  {item.question || `Question ${idx + 1}`}
                                </p>
                                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                                  {String(item.answer || '—')}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">No custom screening questions were required for this role.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SCHEDULED VIDEO INTERVIEWS */}
      {view === 'interviews' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {interviews.length === 0 ? (
            <div className="md:col-span-2 p-12 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-3xl">
              <Video className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800 dark:text-white">No scheduled interviews yet</p>
              <p className="text-xs text-slate-500 mt-1">
                When recruiters schedule an interview, your WebRTC room link will appear right here.
              </p>
            </div>
          ) : (
            interviews.map(int => (
              <div
                key={int.id}
                className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400">
                      {int.mode || 'WebRTC Video'} • {int.status || 'Upcoming'}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-2">
                      {int.role || int.jobTitle || 'Technical Interview'}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {int.company ? `${int.company} • ` : ''}
                      Interviewer: {int.recruiterName || int.interviewerName || int.candidateName || 'Hiring Team'}
                    </p>
                  </div>
                  <Calendar className="w-5 h-5 text-brand-500 flex-shrink-0" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-navy-800">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {int.date} {int.time ? `at ${int.time}` : ''}
                  </div>
                  {int.roomId ? (
                    <Link
                      to={`/interviews/${int.roomId}`}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Join Video Interview
                    </Link>
                  ) : (
                    <span className="text-[11px] text-slate-400 font-semibold">Room pending</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SAVED JOBS */}
      {view === 'saved' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {savedJobs.length === 0 ? (
            <div className="md:col-span-2 p-12 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-3xl">
              <Bookmark className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800 dark:text-white">No saved openings</p>
              <p className="text-xs text-slate-500 mt-1">Bookmark roles from the Jobify Jobs Board to review them later.</p>
            </div>
          ) : (
            savedJobs.map(job => {
              const applied = appliedJobIds.includes(job.id);
              const salaryInfo = extractSalaryRange(job);
              const hasQuestions = Array.isArray(job.customScreeningQuestions) && job.customScreeningQuestions.length > 0;
              return (
                <div
                  key={job.id}
                  className="p-5 rounded-3xl border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-navy-950 flex items-center justify-center font-bold text-brand-500 flex-shrink-0">
                      {job.logo || job.company?.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="text-xs font-bold text-slate-900 dark:text-white hover:text-brand-500 truncate block"
                      >
                        {job.title}
                      </Link>
                      <p className="text-[11px] text-slate-500 truncate">
                        {job.company} • {salaryInfo.display}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        toggleSaveJob(job.id);
                        addToast(`Removed ${job.title} from saved jobs.`, 'info');
                      }}
                      className="p-2 rounded-xl border border-rose-500/20 hover:bg-rose-500/10 text-rose-500"
                      title="Remove saved job"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {applied ? (
                      <span className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-navy-800 text-slate-400 text-[11px] font-bold">
                        Applied
                      </span>
                    ) : hasQuestions ? (
                      <Link
                        to={`/jobs/${job.id}`}
                        className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        Apply <ExternalLink className="w-3 h-3" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await applyToJob(job.id, []);
                            addToast(`Applied to ${job.title}!`, 'success');
                            await loadTrackingData();
                          } catch (err) {
                            addToast(err.message || 'Could not apply to job.', 'error');
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold"
                      >
                        Apply Now
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
