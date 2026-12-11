import { PrivateDownload } from '../PrivateDownload';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import {
  AlertTriangle,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Flag,
  HelpCircle,
  Loader2,
  Mail,
  MapPin,
  MessageSquarePlus,
  Search,
  Sparkles,
  UserCheck,
  Video,
  X
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import {
  PIPELINE_STAGES,
  STAGE_NAMES,
  formatProviderLabel,
  isDownloadableResumeUrl,
  normalizePipelineStage,
  normalizeStringList,
  resolveMediaUrl
} from './recruiterUtils';

const normalizeScreeningAnswers = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => ({
      question: item.question || item.prompt || `Screening Question #${idx + 1}`,
      answer: item.answer ?? item.response ?? ''
    }));
  }
  if (typeof raw === 'object') {
    return Object.entries(raw).map(([question, answer]) => ({
      question,
      answer: String(answer ?? '')
    }));
  }
  return [];
};

export const MiniATSBoard = ({
  candidatesList,
  jobsList,
  onCandidateUpdated,
  onInterviewScheduled
}) => {
  const { currentUser } = useAppState();
  const { addToast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [dragCandidateId, setDragCandidateId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);

  // Selected candidate drawer state
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [stageFeedback, setStageFeedback] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);

  // Private recruiter note state
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Inline WebRTC interview scheduler inside drawer
  const [intRole, setIntRole] = useState('');
  const [intDate, setIntDate] = useState('');
  const [intTime, setIntTime] = useState('');
  const [intMode, setIntMode] = useState('webrtc');
  const [schedulingInt, setSchedulingInt] = useState(false);
  const [createdRoomLink, setCreatedRoomLink] = useState('');
  const [copiedRoom, setCopiedRoom] = useState(false);

  // Flag suspicious profile state
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagReason, setFlagReason] = useState('Fake Credentials');
  const [flagDetails, setFlagDetails] = useState('');
  const [submittingFlag, setSubmittingFlag] = useState(false);

  const candidates = useMemo(
    () => (Array.isArray(candidatesList) ? candidatesList : []),
    [candidatesList]
  );

  const uniqueRoles = useMemo(() => {
    const roles = new Set();
    candidates.forEach((c) => {
      if (c.appliedFor) roles.add(c.appliedFor);
    });
    return Array.from(roles);
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return candidates.filter((c) => {
      if (roleFilter !== 'ALL' && c.appliedFor !== roleFilter) return false;
      if (!q) return true;
      const haystack = [
        c.name,
        c.title,
        c.email,
        c.appliedFor,
        ...(normalizeStringList(c.skills))
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [candidates, roleFilter, searchTerm]);

  // Live analytics computed directly from candidates & jobs
  const stageChartData = useMemo(() => {
    return PIPELINE_STAGES.map((stage) => ({
      name: stage.id,
      count: filteredCandidates.filter((c) => normalizePipelineStage(c.stage) === stage.id).length,
      coreEval: stage.coreEval
    }));
  }, [filteredCandidates]);

  const skillChartData = useMemo(() => {
    const counts = {};
    filteredCandidates.forEach((c) => {
      normalizeStringList(c.skills).forEach((skill) => {
        counts[skill] = (counts[skill] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, volume]) => ({ name, volume }));
  }, [filteredCandidates]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedCandidateId) || null,
    [candidates, selectedCandidateId]
  );

  const openDrawer = (cand) => {
    setSelectedCandidateId(cand.id);
    setStageFeedback('');
    setNoteText('');
    setIntRole(cand.appliedFor || cand.title || '');
    setCreatedRoomLink('');
    setShowFlagForm(false);
    setFlagDetails('');

    // Auto-mark Applied -> Viewed when opened if currently Applied (non-blocking)
    if (normalizePipelineStage(cand.stage) === 'Applied') {
      moveCandidateStage(cand, 'Viewed', '', true);
    }
  };

  const moveCandidateStage = async (cand, newStage, feedback = '', silent = false) => {
    const prevStage = normalizePipelineStage(cand?.stage);
    if (!cand || !STAGE_NAMES.includes(newStage) || prevStage === newStage) return;

    // Optimistic update
    onCandidateUpdated({ ...cand, stage: newStage });
    if (!silent) setUpdatingStage(true);

    try {
      const res = await apiRequest(`/recruiter/candidates/${encodeURIComponent(cand.id)}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({
          stage: newStage,
          ...(feedback.trim() ? { feedback: feedback.trim() } : {})
        })
      });
      if (res?.candidate) {
        onCandidateUpdated(res.candidate);
      }
      if (!silent) {
        addToast(
          feedback.trim()
            ? `${cand.name} moved to ${newStage} (Email/SMS feedback queued).`
            : `${cand.name} moved to ${newStage}.`,
          'success'
        );
        setStageFeedback('');
      }
    } catch (err) {
      // Revert optimistic update on failure
      onCandidateUpdated({ ...cand, stage: prevStage });
      if (!silent) {
        addToast(err.message || 'Could not update candidate stage.', 'error');
      }
    } finally {
      if (!silent) setUpdatingStage(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!selectedCandidate || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const res = await apiRequest(
        `/recruiter/candidates/${encodeURIComponent(selectedCandidate.id)}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: noteText.trim(),
            text: noteText.trim(),
            author: currentUser?.name || 'Recruiter'
          })
        }
      );
      if (res?.candidate) {
        onCandidateUpdated(res.candidate);
      } else {
        const nextNote = res?.note || {
          id: `note-${Date.now()}`,
          text: noteText.trim(),
          note: noteText.trim(),
          author: currentUser?.name || 'Recruiter',
          createdAt: new Date().toISOString()
        };
        const existingNotes = Array.isArray(selectedCandidate.notes) ? selectedCandidate.notes : [];
        onCandidateUpdated({ ...selectedCandidate, notes: [nextNote, ...existingNotes] });
      }
      setNoteText('');
      addToast('Private recruiter note saved.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save private note.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleScheduleInterview = async (e) => {
    e.preventDefault();
    if (!selectedCandidate || !intRole.trim() || !intDate || !intTime) {
      addToast('Please select date, time, and role for the interview.', 'error');
      return;
    }
    setSchedulingInt(true);
    try {
      const res = await apiRequest('/recruiter/interviews', {
        method: 'POST',
        body: JSON.stringify({
          candidateId: selectedCandidate.id,
          candidateName: selectedCandidate.name,
          candidateEmail: selectedCandidate.email,
          role: intRole.trim(),
          date: intDate,
          time: intTime,
          mode: intMode
        })
      });
      const interview = res?.interview || res;
      if (onInterviewScheduled && interview) {
        onInterviewScheduled(interview);
      }
      const roomId = interview?.roomId || interview?.id;
      const roomPath = roomId ? `/interviews/${roomId}` : '';
      setCreatedRoomLink(roomPath);
      addToast(
        roomPath
          ? `Interview scheduled! WebRTC room ready at ${roomPath}`
          : `Interview scheduled with ${selectedCandidate.name}!`,
        'success'
      );
    } catch (err) {
      addToast(err.message || 'Failed to schedule interview.', 'error');
    } finally {
      setSchedulingInt(false);
    }
  };

  const handleFlagCandidate = async (e) => {
    e.preventDefault();
    if (!selectedCandidate) return;
    setSubmittingFlag(true);
    try {
      await apiRequest(
        `/recruiter/candidates/${encodeURIComponent(selectedCandidate.id)}/flag`,
        {
          method: 'POST',
          body: JSON.stringify({
            reason: flagReason,
            details: flagDetails.trim()
          })
        }
      );
      onCandidateUpdated({ ...selectedCandidate, isFlagged: true });
      setShowFlagForm(false);
      setFlagDetails('');
      addToast('Profile flagged for Super Admin moderation review.', 'info');
    } catch (err) {
      addToast(err.message || 'Could not submit moderation flag.', 'error');
    } finally {
      setSubmittingFlag(false);
    }
  };

  const computeMatchBreakdown = (cand) => {
    if (cand.matchBreakdown) return cand.matchBreakdown;
    const candSkills = normalizeStringList(cand.skills).map((s) => s.toLowerCase());
    const matchedJob = (jobsList || []).find(
      (j) => j.id === cand.jobId || (j.title || '').toLowerCase() === (cand.appliedFor || '').toLowerCase()
    );
    if (!matchedJob) {
      return {
        mandatoryMatched: normalizeStringList(cand.skills).slice(0, 4),
        mandatoryMissing: [],
        optionalMatched: []
      };
    }
    const mandatory = normalizeStringList(
      matchedJob.mandatorySkills?.length ? matchedJob.mandatorySkills : matchedJob.skills
    );
    const optional = normalizeStringList(matchedJob.optionalSkills);
    return {
      mandatoryMatched: mandatory.filter((s) => candSkills.includes(s.toLowerCase())),
      mandatoryMissing: mandatory.filter((s) => !candSkills.includes(s.toLowerCase())),
      optionalMatched: optional.filter((s) => candSkills.includes(s.toLowerCase()))
    };
  };

  return (
    <div className="flex flex-col gap-6 text-left">
      {/* Filter & Core Evaluation Legend Bar */}
      <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter pipeline by candidate, email, or skill..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:border-brand-500"
          >
            <option value="ALL">All Applied Roles ({candidates.length})</option>
            {uniqueRoles.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-bold text-slate-500 dark:text-slate-400">Core Evaluation Track:</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-500/10 text-brand-700 dark:text-brand-300 border border-brand-500/20 font-bold">
            Screening → Technical → HR → Offered
          </span>
        </div>
      </div>

      {/* 8-Column Kanban Board */}
      <div className="overflow-x-auto pb-3">
        <div className="flex gap-4 min-w-max items-start">
          {PIPELINE_STAGES.map((stage, stageIdx) => {
            const colCandidates = filteredCandidates.filter(
              (c) => normalizePipelineStage(c.stage) === stage.id
            );
            const isDropTarget = dragOverStage === stage.id;

            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage.id);
                }}
                onDragLeave={() => setDragOverStage(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  const droppedId = e.dataTransfer.getData('text/plain') || dragCandidateId;
                  const target = candidates.find((c) => c.id === droppedId);
                  if (target && normalizePipelineStage(target.stage) !== stage.id) {
                    moveCandidateStage(target, stage.id);
                  }
                  setDragCandidateId(null);
                }}
                className={`w-[265px] flex-shrink-0 rounded-2xl border p-3.5 flex flex-col gap-3 transition-all ${
                  stage.columnClass
                } ${isDropTarget ? 'ring-2 ring-brand-500 scale-[1.01]' : ''}`}
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/70 dark:border-navy-800">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${stage.accentClass}`} />
                    <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                      {stage.label}
                    </span>
                    {stage.coreEval && (
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-600 dark:text-brand-400">
                        Core
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold bg-white/90 dark:bg-navy-900 px-2 py-0.5 rounded-full text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-navy-700">
                    {colCandidates.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5 min-h-[200px]">
                  {colCandidates.length === 0 ? (
                    <div className="flex-1 rounded-xl border border-dashed border-slate-300/70 dark:border-navy-700/70 flex items-center justify-center p-4 text-center text-[11px] text-slate-400">
                      Drop candidate here
                    </div>
                  ) : (
                    colCandidates.map((cand) => {
                      const badges = normalizeStringList(cand.verifiedBadges);
                      const score = cand.atsScore ?? cand.aiMatch ?? 0;
                      return (
                        <div
                          key={cand.id}
                          draggable
                          onDragStart={(e) => {
                            setDragCandidateId(cand.id);
                            e.dataTransfer.setData('text/plain', cand.id);
                          }}
                          onDragEnd={() => {
                            setDragCandidateId(null);
                            setDragOverStage(null);
                          }}
                          className="border border-slate-200/90 dark:border-navy-800 bg-white dark:bg-navy-950 p-3.5 rounded-xl shadow-sm hover:border-brand-400 dark:hover:border-brand-500/50 transition-all flex flex-col gap-2.5 cursor-grab active:cursor-grabbing group"
                        >
                          <div
                            onClick={() => openDrawer(cand)}
                            className="flex items-start gap-2.5 cursor-pointer"
                          >
                            <img
                              src={
                                resolveMediaUrl(cand.avatar || cand.avatarUrl) ||
                                'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'
                              }
                              alt={cand.name}
                              className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <h5 className="text-xs font-extrabold text-slate-900 dark:text-white truncate group-hover:text-brand-600 dark:group-hover:text-brand-400">
                                  {cand.name}
                                </h5>
                                {cand.isFlagged && (
                                  <Flag className="w-3 h-3 text-rose-500 flex-shrink-0" />
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {cand.title}
                              </p>
                            </div>
                          </div>

                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            Role:{' '}
                            <span className="font-bold text-slate-700 dark:text-slate-200">
                              {cand.appliedFor || 'General Pool'}
                            </span>
                          </div>

                          {badges.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {badges.slice(0, 2).map((b) => (
                                <span
                                  key={b}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold"
                                >
                                  <Award className="w-2.5 h-2.5" />
                                  {b}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-100 dark:border-navy-800">
                            <span className="text-[10px] font-extrabold text-brand-600 dark:text-brand-400">
                              {score}% AI Match
                            </span>

                            <div className="flex items-center gap-1">
                              {stageIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => moveCandidateStage(cand, STAGE_NAMES[stageIdx - 1])}
                                  className="p-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 text-slate-600 dark:text-slate-300"
                                  title={`Move back to ${STAGE_NAMES[stageIdx - 1]}`}
                                >
                                  <ChevronLeft className="w-3 h-3" />
                                </button>
                              )}
                              {stageIdx < STAGE_NAMES.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => moveCandidateStage(cand, STAGE_NAMES[stageIdx + 1])}
                                  className="p-1 rounded bg-slate-100 dark:bg-navy-800 hover:bg-brand-500/15 hover:text-brand-600 text-slate-600 dark:text-slate-300"
                                  title={`Advance to ${STAGE_NAMES[stageIdx + 1]}`}
                                >
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDrawer(cand)}
                                className="px-2 py-0.5 rounded bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 text-[10px] font-bold"
                              >
                                Details
                              </button>
                            </div>
                          </div>

                          <select
                            value={normalizePipelineStage(cand.stage)}
                            onChange={(e) => moveCandidateStage(cand, e.target.value)}
                            className="w-full px-2 py-1 rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 outline-none focus:border-brand-500"
                          >
                            {STAGE_NAMES.map((sName) => (
                              <option key={sName} value={sName}>
                                Stage: {sName}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Pipeline Funnel & Skill Distribution Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm space-y-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Live Pipeline Stage Breakdown
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Computed from {filteredCandidates.length} active applicant records (Core evaluation highlighted).
            </p>
          </div>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stageChartData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: '#0b0f19',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '11px'
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {stageChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.coreEval ? '#3b6beb' : entry.name === 'Rejected' ? '#f43f5e' : '#64748b'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm space-y-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Applicant Skill Distribution (Live)
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Top competencies aggregated directly from current ATS applicants.
            </p>
          </div>
          {skillChartData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              No candidate skill data available for current filter.
            </div>
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={skillChartData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: '#0b0f19',
                      border: 'none',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '11px'
                    }}
                  />
                  <Bar dataKey="volume" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Candidate Detail Drawer */}
      {selectedCandidate && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-white dark:bg-navy-950 h-full overflow-y-auto shadow-2xl border-l border-slate-200 dark:border-navy-800 p-6 flex flex-col gap-6">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-navy-800">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={
                    resolveMediaUrl(selectedCandidate.avatar || selectedCandidate.avatarUrl) ||
                    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'
                  }
                  alt={selectedCandidate.name}
                  className="w-12 h-12 rounded-2xl object-cover flex-shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {selectedCandidate.name}
                    </h3>
                    {selectedCandidate.isFlagged && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 text-[10px] font-bold">
                        Flagged
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedCandidate.title} • {selectedCandidate.experience || 'Experience N/A'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                    {selectedCandidate.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        {selectedCandidate.email}
                      </span>
                    )}
                    {selectedCandidate.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {selectedCandidate.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCandidateId(null)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Stage & Email/SMS Notification Updater */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-navy-900/70 border border-slate-200 dark:border-navy-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  ATS Pipeline Stage &amp; Notification
                </span>
                <span className="text-[11px] font-bold text-brand-600 dark:text-brand-400">
                  Applied for: {selectedCandidate.appliedFor || 'Role'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STAGE_NAMES.map((sName) => {
                  const active = normalizePipelineStage(selectedCandidate.stage) === sName;
                  return (
                    <button
                      key={sName}
                      type="button"
                      disabled={updatingStage}
                      onClick={() => moveCandidateStage(selectedCandidate, sName, stageFeedback)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-brand-600 text-white'
                          : 'bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300 hover:border-brand-500'
                      }`}
                    >
                      {sName}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={stageFeedback}
                onChange={(e) => setStageFeedback(e.target.value)}
                placeholder="Optional feedback included in Email/SMS stage update notification..."
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
              />
              {Array.isArray(selectedCandidate.stageHistory) && selectedCandidate.stageHistory.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {selectedCandidate.stageHistory.map((item, idx) => (
                    <span
                      key={`${item.stage}-${idx}`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-navy-950 border border-slate-200/80 dark:border-navy-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      {item.stage}
                      {item.at ? ` (${new Date(item.at).toLocaleDateString()})` : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Cloud Resume URL */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-brand-500" />
                  Cloud Resume Document
                </span>
                {selectedCandidate.resumeStorageProvider && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    <Database className="w-2.5 h-2.5" />
                    {formatProviderLabel(selectedCandidate.resumeStorageProvider)}
                  </span>
                )}
              </div>
              {isDownloadableResumeUrl(selectedCandidate.resumeUrl) ? (
                <PrivateDownload reference={selectedCandidate.resumeUrl}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-bold transition-colors"
                >
                  Download / View Resume
                  <ExternalLink className="w-3.5 h-3.5" />
                </PrivateDownload>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  File reference: <span className="font-mono font-semibold">{selectedCandidate.resumeUrl || 'No cloud resume uploaded yet'}</span>
                </p>
              )}
            </div>

            {/* AI Match Breakdown */}
            {(() => {
              const breakdown = computeMatchBreakdown(selectedCandidate);
              const score = selectedCandidate.atsScore ?? selectedCandidate.aiMatch ?? 0;
              return (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-brand-500" />
                      AI Semantic Match Breakdown
                    </span>
                    <span className="text-sm font-extrabold text-brand-600 dark:text-brand-400">
                      {score}% Overall
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-navy-900 overflow-hidden">
                    <div
                      className="h-full bg-brand-600 rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                    />
                  </div>
                  {breakdown.reason && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{breakdown.reason}</p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
                      <p className="font-bold text-emerald-700 dark:text-emerald-400 mb-1">Matched Skills</p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {[...(breakdown.mandatoryMatched || []), ...(breakdown.optionalMatched || [])].join(', ') || 'General alignment'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/15">
                      <p className="font-bold text-amber-700 dark:text-amber-400 mb-1">Missing / Upskill</p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {(breakdown.mandatoryMissing || []).join(', ') || 'All mandatory requirements met'}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Verified Skill Badges & Skills */}
            <div className="space-y-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-emerald-500" />
                Verified Skill Badges &amp; Core Stack
              </span>
              <div className="flex flex-wrap gap-1.5">
                {normalizeStringList(selectedCandidate.verifiedBadges).map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] font-bold"
                  >
                    <UserCheck className="w-3 h-3" />
                    {badge}
                  </span>
                ))}
                {normalizeStringList(selectedCandidate.skills).map((skill) => (
                  <span
                    key={skill}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-navy-900 text-slate-700 dark:text-slate-300 text-[11px] font-semibold"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {/* Screening Question Answers */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 space-y-2.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-brand-500" />
                Screening Question Answers
              </span>
              {(() => {
                const answers = normalizeScreeningAnswers(selectedCandidate.screeningAnswers);
                if (answers.length === 0) {
                  return (
                    <p className="text-xs text-slate-400">
                      No custom screening answers submitted with this application.
                    </p>
                  );
                }
                return (
                  <div className="space-y-2">
                    {answers.map((qa, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-navy-900 text-xs space-y-1">
                        <p className="font-bold text-slate-800 dark:text-slate-200">{qa.question}</p>
                        <p className="text-slate-600 dark:text-slate-400">{qa.answer || '—'}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Private Recruiter Notes */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 space-y-3">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <MessageSquarePlus className="w-3.5 h-3.5 text-brand-500" />
                Private Recruiter Notes
              </span>

              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add confidential hiring team note..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                />
                <button
                  type="submit"
                  disabled={savingNote || !noteText.trim()}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-brand-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingNote ? 'Saving...' : 'Save Note'}
                </button>
              </form>

              {Array.isArray(selectedCandidate.notes) && selectedCandidate.notes.length > 0 && (
                <div className="space-y-2 max-h-36 overflow-y-auto">
                  {selectedCandidate.notes.map((n, idx) => (
                    <div
                      key={n.id || idx}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-navy-900/70 text-xs flex flex-col gap-0.5"
                    >
                      <p className="text-slate-700 dark:text-slate-200">{n.note || n.text}</p>
                      <span className="text-[10px] text-slate-400">
                        {n.author || 'Recruiter'} • {n.createdAt ? new Date(n.createdAt).toLocaleDateString() : 'Just now'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Schedule WebRTC Interview */}
            <div className="p-4 rounded-2xl bg-brand-50/50 dark:bg-brand-950/20 border border-brand-200/70 dark:border-brand-500/30 space-y-3">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-700 dark:text-brand-300 flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5" />
                Schedule WebRTC / Live Interview
              </span>

              <form onSubmit={handleScheduleInterview} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={intRole}
                  onChange={(e) => setIntRole(e.target.value)}
                  placeholder="Interview Round / Role"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                  required
                />
                <input
                  type="date"
                  value={intDate}
                  onChange={(e) => setIntDate(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                  required
                />
                <input
                  type="time"
                  value={intTime}
                  onChange={(e) => setIntTime(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                  required
                />
                <select
                  value={intMode}
                  onChange={(e) => setIntMode(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                >
                  <option value="webrtc">Jobify WebRTC Video Room</option>
                  <option value="phone">Phone Screening</option>
                  <option value="onsite">On-site Interview</option>
                </select>
                <button
                  type="submit"
                  disabled={schedulingInt}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {schedulingInt && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Generate Room &amp; Invite
                </button>
              </form>

              {createdRoomLink && (
                <div className="p-3 rounded-xl bg-white dark:bg-navy-950 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
                  <Link
                    to={createdRoomLink}
                    className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline truncate flex items-center gap-1"
                  >
                    <Video className="w-3.5 h-3.5 flex-shrink-0" />
                    Join {createdRoomLink}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.origin + createdRoomLink);
                      setCopiedRoom(true);
                      setTimeout(() => setCopiedRoom(false), 1600);
                    }}
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-white flex-shrink-0"
                    title="Copy interview link"
                  >
                    {copiedRoom ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>

            {/* Flag Suspicious Profile */}
            <div className="pt-2 border-t border-slate-200 dark:border-navy-800">
              {!showFlagForm ? (
                <button
                  type="button"
                  onClick={() => setShowFlagForm(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Flag Suspicious Profile for Admin Moderation
                </button>
              ) : (
                <form
                  onSubmit={handleFlagCandidate}
                  className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                      <Flag className="w-3.5 h-3.5" />
                      Report Suspicious Profile
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFlagForm(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                  <select
                    value={flagReason}
                    onChange={(e) => setFlagReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-rose-200 dark:border-rose-900/50 text-xs"
                  >
                    <option value="Fake Credentials">Fake Credentials / Fabricated Resume</option>
                    <option value="Spam / Bot Application">Spam or Automated Bot Account</option>
                    <option value="Identity Impersonation">Identity Impersonation</option>
                    <option value="Inappropriate Content">Inappropriate Content</option>
                  </select>
                  <textarea
                    rows={2}
                    value={flagDetails}
                    onChange={(e) => setFlagDetails(e.target.value)}
                    placeholder="Provide context for the Super Admin moderation queue..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-navy-950 border border-rose-200 dark:border-rose-900/50 text-xs resize-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingFlag}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                  >
                    {submittingFlag ? 'Submitting...' : 'Submit Flag to Admin'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
