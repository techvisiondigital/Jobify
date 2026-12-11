import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Flag,
  ShieldAlert,
  Trash2,
  UserX,
  RefreshCw,
  AlertCircle,
  Briefcase,
  UserCheck
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

export const ModerationQueuePanel = ({
  pendingJobs = [],
  onApproveJob,
  onRejectJob,
  onRefreshOverview
}) => {
  const { addToast } = useToast();

  const [queueTab, setQueueTab] = useState('all'); // 'all' | 'approvals' | 'flags'
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('pending'); // 'pending' | 'all' | 'resolved'
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  const fetchModerationQueue = useCallback(async (showSpinner = true) => {
    if (showSpinner) setReportsLoading(true);
    setReportsError(null);
    try {
      const data = await apiRequest('/admin/moderation');
      setReports(Array.isArray(data) ? data : (data.reports || data.items || data.moderationQueue || []));
    } catch (err) {
      setReportsError(err.message || 'Unable to load moderation queue');
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/admin/moderation')
      .then((data) => {
        if (!active) return;
        setReports(Array.isArray(data) ? data : (data.reports || data.items || data.moderationQueue || []));
        setReportsError(null);
      })
      .catch((err) => {
        if (!active) return;
        setReportsError(err.message || 'Unable to load moderation queue');
      })
      .finally(() => {
        if (active) setReportsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleApprove = async (job) => {
    setBusyId(`job-${job.id}`);
    try {
      if (onApproveJob) {
        await onApproveJob(job.id, job.title);
      } else {
        await apiRequest(`/admin/jobs/${encodeURIComponent(job.id)}/approve`, { method: 'POST' });
        addToast(`Approved live listing: ${job.title}`, 'success');
      }
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Failed to approve job', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (job) => {
    setBusyId(`job-${job.id}`);
    try {
      if (onRejectJob) {
        await onRejectJob(job.id, job.title);
      } else {
        await apiRequest(`/admin/jobs/${encodeURIComponent(job.id)}/reject`, { method: 'POST' });
        addToast(`Rejected job submission: ${job.title}`, 'info');
      }
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Failed to reject job', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (report, action) => {
    setBusyId(`report-${report.id}`);
    try {
      const note = notes[report.id] || '';
      const res = await apiRequest(`/admin/moderation/${encodeURIComponent(report.id)}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ action, note })
      });
      const updated = res.report || {
        ...report,
        status: action === 'dismiss' ? 'dismissed' : 'resolved',
        resolutionAction: action,
        resolutionNote: note
      };
      setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, ...updated } : r)));
      const label =
        action === 'remove_job'
          ? 'Removed flagged job listing'
          : action === 'suspend_user'
            ? 'Suspended flagged account'
            : 'Dismissed moderation report';
      addToast(label, action === 'dismiss' ? 'info' : 'success');
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Failed to resolve moderation report', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pendingReports = reports.filter(
    (r) => !r.status || r.status.toLowerCase() === 'pending' || r.status.toLowerCase() === 'open'
  );

  const visibleReports = reports.filter((r) => {
    const s = (r.status || 'pending').toLowerCase();
    const isPending = s === 'pending' || s === 'open';
    if (statusFilter === 'pending') return isPending;
    if (statusFilter === 'resolved') return !isPending;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* Top Bar */}
      <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-500" />
            Content Moderation & Job Approval Queue
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Inspect incoming recruiter job postings and resolve flagged listings or suspicious candidate/recruiter profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${pendingJobs.length + pendingReports.length})` },
            { id: 'approvals', label: `Pending Jobs (${pendingJobs.length})` },
            { id: 'flags', label: `Flagged Reports (${pendingReports.length})` }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setQueueTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                queueTab === tab.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-navy-950/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-navy-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            onClick={() => {
              fetchModerationQueue();
              if (onRefreshOverview) onRefreshOverview();
            }}
            className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-600 dark:text-slate-300"
            title="Refresh moderation queue"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pending Job Approvals */}
      {(queueTab === 'all' || queueTab === 'approvals') && (
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-brand-500" />
              Pending Recruiter Job Approvals ({pendingJobs.length})
            </h4>
          </div>

          {pendingJobs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {pendingJobs.map((job) => {
                const busy = busyId === `job-${job.id}`;
                const skills = job.mandatorySkills || job.skills || [];
                return (
                  <div
                    key={job.id}
                    className="border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/40 rounded-2xl p-5 flex flex-col gap-3.5 relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-brand-500 to-indigo-500" />
                    <div className="flex justify-between items-start gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-extrabold text-base">
                          {job.logo || (job.company || 'J').charAt(0)}
                        </div>
                        <div>
                          <h5 className="text-xs font-bold text-slate-900 dark:text-white">{job.title}</h5>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {job.company} • {job.location}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-navy-800 text-slate-600 dark:text-slate-300">
                        {job.experience || 'Experienced'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {job.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {job.workplaceType && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                          {job.workplaceType}
                        </span>
                      )}
                      {job.nicheCategory && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          {job.nicheCategory}
                        </span>
                      )}
                      {skills.slice(0, 5).map((skill) => (
                        <span
                          key={skill}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-navy-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-navy-800"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-navy-800">
                      <div className="flex items-center gap-2 min-w-0">
                        {job.recruiter?.avatar && (
                          <img
                            src={job.recruiter.avatar}
                            alt={job.recruiter.name || 'Recruiter'}
                            className="w-6 h-6 rounded-full object-cover"
                          />
                        )}
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                          {job.recruiter?.name || 'Employer Submission'}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          disabled={busy}
                          onClick={() => handleReject(job)}
                          className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => handleApprove(job)}
                          className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {busy ? 'Processing...' : 'Approve Live'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-2xl flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              <p className="text-xs font-bold text-slate-800 dark:text-white">No pending job postings awaiting approval</p>
            </div>
          )}
        </div>
      )}

      {/* Flagged Jobs & Suspicious Profiles Queue */}
      {(queueTab === 'all' || queueTab === 'flags') && (
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-rose-500" />
              Flagged Jobs & Suspicious Profiles ({visibleReports.length})
            </h4>

            <div className="flex gap-1.5">
              {[
                { id: 'pending', label: 'Pending Review' },
                { id: 'resolved', label: 'Resolved' },
                { id: 'all', label: 'All Reports' }
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                    statusFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-navy-950/60 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {reportsError ? (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {reportsError}
              </span>
              <button onClick={fetchModerationQueue} className="font-bold underline">
                Retry
              </button>
            </div>
          ) : reportsLoading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading flagged moderation queue...</div>
          ) : visibleReports.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-2xl flex flex-col items-center gap-2">
              <UserCheck className="w-8 h-8 text-emerald-500" />
              <p className="text-xs font-bold text-slate-800 dark:text-white">
                Moderation queue clear for this filter
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {visibleReports.map((report) => {
                const busy = busyId === `report-${report.id}`;
                const s = (report.status || 'pending').toLowerCase();
                const isPending = s === 'pending' || s === 'open';
                const targetIsJob = report.targetType === 'job';

                return (
                  <div
                    key={report.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/60 dark:bg-navy-950/40 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full ${
                            targetIsJob
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {targetIsJob ? 'Flagged Job Posting' : 'Suspicious Profile'}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {report.targetTitle || report.targetName || `Target #${report.targetId}`}
                        </span>
                        {report.targetCompany && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            • {report.targetCompany}
                          </span>
                        )}
                      </div>

                      <span
                        className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full ${
                          isPending
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {report.resolutionAction || report.status || 'Pending'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-navy-900/60 p-3 rounded-xl border border-slate-200/70 dark:border-navy-800/70">
                      <p className="font-bold text-slate-900 dark:text-white mb-0.5">
                        Reason: {report.reason || 'Policy violation / suspicious activity'}
                      </p>
                      {report.details && <p className="text-slate-600 dark:text-slate-400">{report.details}</p>}
                      <p className="text-[10px] text-slate-400 mt-1.5">
                        Reported by: {report.reporterEmail || report.reporterName || report.reporterId || 'Platform User'}
                        {report.createdAt ? ` • ${new Date(report.createdAt).toLocaleString()}` : ''}
                      </p>
                    </div>

                    {isPending ? (
                      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center pt-1">
                        <input
                          type="text"
                          placeholder="Moderation note (optional)..."
                          value={notes[report.id] || ''}
                          onChange={(e) => setNotes((prev) => ({ ...prev, [report.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-slate-800 dark:text-slate-200"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            disabled={busy}
                            onClick={() => handleResolveReport(report, 'dismiss')}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-navy-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800 text-[11px] font-bold disabled:opacity-50"
                          >
                            Dismiss
                          </button>
                          {targetIsJob && (
                            <button
                              disabled={busy}
                              onClick={() => handleResolveReport(report, 'remove_job')}
                              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove Job
                            </button>
                          )}
                          <button
                            disabled={busy}
                            onClick={() => handleResolveReport(report, 'suspend_user')}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            Suspend User
                          </button>
                        </div>
                      </div>
                    ) : (
                      (report.adminNote || report.resolutionNote) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                          Admin Note: {report.adminNote || report.resolutionNote}
                        </p>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
