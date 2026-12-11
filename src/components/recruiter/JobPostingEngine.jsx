import { useEffect, useState } from 'react';
import {
  Award,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ExternalLink,
  FileText,
  HelpCircle,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  XCircle
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import {
  EXPERIENCE_LEVELS,
  NICHE_CATEGORIES,
  WORKPLACE_TYPES,
  formatSalaryINR,
  isDownloadableResumeUrl,
  normalizeStringList,
  normalizeWorkplaceType,
  resolveMediaUrl
} from './recruiterUtils';

const createEmptyJobForm = (companyName = '') => ({
  title: '',
  department: 'Engineering',
  nicheCategory: 'Engineering',
  workplaceType: 'Hybrid',
  location: 'Pune, Maharashtra',
  salaryMin: 1200000,
  salaryMax: 1800000,
  experienceLevel: '3-5 Years',
  mandatorySkills: ['React', 'JavaScript'],
  optionalSkills: ['TypeScript', 'Docker'],
  responsibilities: [
    'Build scalable, accessible user-facing features with clean architecture.',
    'Collaborate closely with product, design, and backend teams.'
  ],
  customScreeningQuestions: [
    {
      id: `q-${Date.now()}`,
      question: 'How many years of production experience do you have with our core stack?',
      required: true,
      type: 'text'
    }
  ],
  description: '',
  company: companyName || 'Jobify Partner'
});

export const JobPostingEngine = ({
  companyData,
  jobsList,
  onJobsUpdated,
  onInviteCandidate,
  onShortlistCandidate
}) => {
  const { currentUser } = useAppState();
  const { addToast } = useToast();

  const resolvedCompanyName =
    companyData?.name ||
    currentUser?.companyName ||
    currentUser?.company ||
    (currentUser?.companySlug
      ? currentUser.companySlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : 'Jobify Partner');

  const [localJobs, setLocalJobs] = useState([]);
  const postedJobs = Array.isArray(jobsList) ? jobsList : localJobs;
  const setPostedJobs = (next) => {
    setLocalJobs(next);
    if (onJobsUpdated) onJobsUpdated(next);
  };

  const [loadingJobs, setLoadingJobs] = useState(false);
  const [editingJobId, setEditingJobId] = useState(null);
  const [form, setForm] = useState(() => createEmptyJobForm(resolvedCompanyName));
  const [submitting, setSubmitting] = useState(false);

  // Skill / responsibility inputs
  const [mandatoryInput, setMandatoryInput] = useState('');
  const [optionalInput, setOptionalInput] = useState('');
  const [respInput, setRespInput] = useState('');

  // AI Recommended Candidates drawer/panel state
  const [recJob, setRecJob] = useState(null);
  const [recCandidates, setRecCandidates] = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  const fetchRecruiterJobs = async () => {
    setLoadingJobs(true);
    try {
      const res = await apiRequest('/recruiter/jobs');
      const list = res?.jobs || res?.items || (Array.isArray(res) ? res : []);
      setPostedJobs(list);
    } catch {
      // Keep current state if endpoint fails offline
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiRequest('/recruiter/jobs')
      .then((res) => {
        if (cancelled) return;
        const list = res?.jobs || res?.items || (Array.isArray(res) ? res : []);
        setLocalJobs(list);
        if (onJobsUpdated) onJobsUpdated(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const addSkillChip = (field, rawValue, resetFn) => {
    const tokens = rawValue.split(',').map((t) => t.trim()).filter(Boolean);
    if (tokens.length === 0) return;
    setForm((prev) => {
      const existing = prev[field] || [];
      const merged = [...existing];
      tokens.forEach((token) => {
        if (!merged.some((s) => s.toLowerCase() === token.toLowerCase())) {
          merged.push(token);
        }
      });
      return { ...prev, [field]: merged };
    });
    resetFn('');
  };

  const removeSkillChip = (field, skill) => {
    setForm((prev) => ({
      ...prev,
      [field]: (prev[field] || []).filter((s) => s !== skill)
    }));
  };

  const addResponsibility = () => {
    const val = respInput.trim();
    if (!val) return;
    setForm((prev) => ({ ...prev, responsibilities: [...prev.responsibilities, val] }));
    setRespInput('');
  };

  const updateResponsibility = (idx, value) => {
    setForm((prev) => {
      const next = [...prev.responsibilities];
      next[idx] = value;
      return { ...prev, responsibilities: next };
    });
  };

  const removeResponsibility = (idx) => {
    setForm((prev) => ({
      ...prev,
      responsibilities: prev.responsibilities.filter((_, i) => i !== idx)
    }));
  };

  const addScreeningQuestion = () => {
    setForm((prev) => ({
      ...prev,
      customScreeningQuestions: [
        ...prev.customScreeningQuestions,
        {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          question: '',
          required: false,
          type: 'text'
        }
      ]
    }));
  };

  const updateScreeningQuestion = (id, patch) => {
    setForm((prev) => ({
      ...prev,
      customScreeningQuestions: prev.customScreeningQuestions.map((q) =>
        q.id === id ? { ...q, ...patch } : q
      )
    }));
  };

  const removeScreeningQuestion = (id) => {
    setForm((prev) => ({
      ...prev,
      customScreeningQuestions: prev.customScreeningQuestions.filter((q) => q.id !== id)
    }));
  };

  const startEditJob = (job) => {
    setEditingJobId(job.id);
    setForm({
      title: job.title || '',
      department: job.department || 'Engineering',
      nicheCategory: job.nicheCategory || job.department || 'Engineering',
      workplaceType: normalizeWorkplaceType(job.workplaceType),
      location: job.location || '',
      salaryMin: Number(job.salaryMin) || 1000000,
      salaryMax: Number(job.salaryMax) || 1600000,
      experienceLevel: job.experienceLevel || job.experience || '3-5 Years',
      mandatorySkills: normalizeStringList(
        job.mandatorySkills?.length ? job.mandatorySkills : job.skills
      ),
      optionalSkills: normalizeStringList(job.optionalSkills),
      responsibilities: Array.isArray(job.responsibilities) && job.responsibilities.length
        ? job.responsibilities
        : [''],
      customScreeningQuestions: Array.isArray(job.customScreeningQuestions)
        ? job.customScreeningQuestions.map((q, idx) => ({
            id: q.id || `q-edit-${idx}`,
            question: q.question || '',
            required: Boolean(q.required),
            type: q.type || 'text'
          }))
        : [],
      description: job.description || '',
      company: job.company || resolvedCompanyName
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingJobId(null);
    setForm(createEmptyJobForm(resolvedCompanyName));
  };

  const handleSubmitJob = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      addToast('Job role title and description are required.', 'error');
      return;
    }
    if (form.mandatorySkills.length === 0) {
      addToast('Please specify at least one mandatory skill.', 'error');
      return;
    }
    const minSal = Number(form.salaryMin) || 0;
    const maxSal = Number(form.salaryMax) || 0;
    if (minSal > 0 && maxSal > 0 && maxSal < minSal) {
      addToast('Maximum salary must be greater than or equal to minimum salary.', 'error');
      return;
    }

    const cleanedQuestions = form.customScreeningQuestions
      .filter((q) => q.question.trim())
      .map((q) => ({
        id: q.id,
        question: q.question.trim(),
        required: Boolean(q.required),
        type: q.type || 'text'
      }));

    const cleanedResponsibilities = form.responsibilities.map((r) => r.trim()).filter(Boolean);
    const mergedSkills = Array.from(new Set([...form.mandatorySkills, ...form.optionalSkills]));

    const recruiterName = currentUser?.name || 'Hiring Lead';
    const recruiterAvatar = currentUser?.avatar || '';

    const payload = {
      title: form.title.trim(),
      company: resolvedCompanyName,
      companySlug: companyData?.slug,
      logo: resolvedCompanyName.charAt(0).toUpperCase(),
      logoUrl: companyData?.logoUrl || '',
      department: form.department.trim(),
      nicheCategory: form.nicheCategory,
      workplaceType: form.workplaceType,
      location: form.location.trim(),
      salaryMin: minSal,
      salaryMax: maxSal,
      salary: formatSalaryINR(minSal, maxSal),
      experienceLevel: form.experienceLevel,
      experience: form.experienceLevel,
      mandatorySkills: form.mandatorySkills,
      optionalSkills: form.optionalSkills,
      skills: mergedSkills,
      responsibilities: cleanedResponsibilities,
      customScreeningQuestions: cleanedQuestions,
      description: form.description.trim(),
      recruiter: {
        name: recruiterName,
        role: `Talent Acquisition at ${resolvedCompanyName}`,
        avatar: recruiterAvatar,
        email: currentUser?.email || ''
      }
    };

    setSubmitting(true);
    try {
      if (editingJobId) {
        const res = await apiRequest(`/recruiter/jobs/${encodeURIComponent(editingJobId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        const updatedJob = res?.job || { ...payload, id: editingJobId };
        const nextList = postedJobs.map((j) => (j.id === editingJobId ? { ...j, ...updatedJob } : j));
        setPostedJobs(nextList);
        addToast(`Updated "${payload.title}" successfully!`, 'success');
        cancelEdit();
      } else {
        const res = await apiRequest('/recruiter/jobs', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        const createdJob = res?.job || res?.pendingJob || { ...payload, id: `job-${Date.now()}`, status: 'pending' };
        const nextList = [createdJob, ...postedJobs];
        setPostedJobs(nextList);
        addToast(
          createdJob.status === 'active'
            ? `"${payload.title}" published on Jobify!`
            : `"${payload.title}" submitted for Admin review!`,
          'success'
        );
        setForm(createEmptyJobForm(resolvedCompanyName));
      }
    } catch (err) {
      addToast(err.message || 'Unable to save job posting.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (job) => {
    const nextStatus = (job.status || 'active').toLowerCase() === 'closed' ? 'active' : 'closed';
    try {
      const res = await apiRequest(`/recruiter/jobs/${encodeURIComponent(job.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      const updated = res?.job || { ...job, status: nextStatus };
      const nextList = postedJobs.map((j) => (j.id === job.id ? { ...j, ...updated } : j));
      setPostedJobs(nextList);
      addToast(`Job marked as ${nextStatus}.`, 'info');
    } catch (err) {
      addToast(err.message || 'Failed to update job status.', 'error');
    }
  };

  const handleDeleteJob = async (job) => {
    try {
      await apiRequest(`/recruiter/jobs/${encodeURIComponent(job.id)}`, {
        method: 'DELETE'
      });
      const nextList = postedJobs.filter((j) => j.id !== job.id);
      setPostedJobs(nextList);
      if (editingJobId === job.id) cancelEdit();
      if (recJob?.id === job.id) setRecJob(null);
      addToast(`Deleted "${job.title}".`, 'info');
    } catch (err) {
      addToast(err.message || 'Failed to delete job.', 'error');
    }
  };

  const loadRecommendedCandidates = async (job) => {
    setRecJob(job);
    setLoadingRecs(true);
    setRecCandidates([]);
    try {
      const res = await apiRequest(`/recruiter/jobs/${encodeURIComponent(job.id)}/recommended-candidates`);
      setRecCandidates(
        res?.candidates || res?.recommended || res?.matches || (Array.isArray(res) ? res : [])
      );
    } catch (err) {
      addToast(err.message || 'Could not fetch AI recommended candidates.', 'error');
    } finally {
      setLoadingRecs(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start text-left">
      {/* Left: Job Posting Builder Form */}
      <div className="xl:col-span-7 border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-brand-500" />
              {editingJobId ? 'Edit Job Posting' : 'Job Posting Engine'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Posting as <span className="font-bold text-slate-700 dark:text-slate-200">{currentUser?.name || 'Authenticated Recruiter'}</span> for {resolvedCompanyName}.
            </p>
          </div>
          {editingJobId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-navy-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitJob} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Job Role / Title *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Senior Java + React Engineer"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
                required
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Department
              </label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                placeholder="e.g. Engineering"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Niche Category
              </label>
              <select
                value={form.nicheCategory}
                onChange={(e) => setForm((p) => ({ ...p, nicheCategory: e.target.value }))}
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              >
                {form.nicheCategory && !NICHE_CATEGORIES.includes(form.nicheCategory) && (
                  <option value={form.nicheCategory}>{form.nicheCategory}</option>
                )}
                {NICHE_CATEGORIES.map((niche) => (
                  <option key={niche} value={niche}>{niche}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Workplace Type
              </label>
              <select
                value={form.workplaceType}
                onChange={(e) => setForm((p) => ({ ...p, workplaceType: e.target.value }))}
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              >
                {WORKPLACE_TYPES.map((wt) => (
                  <option key={wt} value={wt}>{wt}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Experience Level
              </label>
              <select
                value={form.experienceLevel}
                onChange={(e) => setForm((p) => ({ ...p, experienceLevel: e.target.value }))}
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              >
                {form.experienceLevel && !EXPERIENCE_LEVELS.includes(form.experienceLevel) && (
                  <option value={form.experienceLevel}>{form.experienceLevel}</option>
                )}
                {EXPERIENCE_LEVELS.map((exp) => (
                  <option key={exp} value={exp}>{exp}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                City / Location *
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="e.g. Pune, India"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
                required
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Salary Min (INR/yr)
              </label>
              <input
                type="number"
                min="0"
                step="50000"
                value={form.salaryMin}
                onChange={(e) => setForm((p) => ({ ...p, salaryMin: e.target.value }))}
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Salary Max (INR/yr)
              </label>
              <input
                type="number"
                min="0"
                step="50000"
                value={form.salaryMax}
                onChange={(e) => setForm((p) => ({ ...p, salaryMax: e.target.value }))}
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              />
            </div>
          </div>

          {/* Mandatory vs Optional Skills */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200/70 dark:border-navy-800">
            <div className="flex flex-col gap-2">
              <label className="text-[10px] uppercase font-extrabold text-brand-600 dark:text-brand-400 tracking-wider">
                Mandatory Skills ({form.mandatorySkills.length}) *
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={mandatoryInput}
                  onChange={(e) => setMandatoryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkillChip('mandatorySkills', mandatoryInput, setMandatoryInput);
                    }
                  }}
                  placeholder="e.g. Java, React"
                  className="flex-1 px-3 py-2 bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl text-xs outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={() => addSkillChip('mandatorySkills', mandatoryInput, setMandatoryInput)}
                  className="px-3 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {form.mandatorySkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-500/10 text-brand-700 dark:text-brand-300 border border-brand-500/20 text-[11px] font-bold"
                  >
                    {skill}
                    <button type="button" onClick={() => removeSkillChip('mandatorySkills', skill)}>
                      <X className="w-3 h-3 hover:text-rose-500" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[10px] uppercase font-extrabold text-slate-600 dark:text-slate-300 tracking-wider">
                Optional / Good-to-Have Skills ({form.optionalSkills.length})
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={optionalInput}
                  onChange={(e) => setOptionalInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkillChip('optionalSkills', optionalInput, setOptionalInput);
                    }
                  }}
                  placeholder="e.g. GraphQL, AWS"
                  className="flex-1 px-3 py-2 bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl text-xs outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={() => addSkillChip('optionalSkills', optionalInput, setOptionalInput)}
                  className="px-3 py-2 rounded-xl bg-slate-700 dark:bg-navy-800 text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {form.optionalSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-navy-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold"
                  >
                    {skill}
                    <button type="button" onClick={() => removeSkillChip('optionalSkills', skill)}>
                      <X className="w-3 h-3 hover:text-rose-500" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
              Role Summary &amp; Expectations *
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Outline the team mission, architectural scope, and impact..."
              className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500 resize-y"
              required
            />
          </div>

          {/* Editable Responsibilities[] */}
          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-brand-500" />
              Key Responsibilities ({form.responsibilities.length})
            </label>
            <div className="space-y-2">
              {form.responsibilities.map((resp, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={resp}
                    onChange={(e) => updateResponsibility(idx, e.target.value)}
                    placeholder="Responsibility item..."
                    className="flex-1 px-3 py-2 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs outline-none focus:border-brand-500"
                  />
                  <button
                    type="button"
                    onClick={() => removeResponsibility(idx)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    title="Remove responsibility"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={respInput}
                  onChange={(e) => setRespInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addResponsibility();
                    }
                  }}
                  placeholder="Add another responsibility..."
                  className="flex-1 px-3 py-2 bg-white dark:bg-navy-950 border border-dashed border-slate-300 dark:border-navy-700 rounded-xl text-xs outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={addResponsibility}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 dark:bg-navy-800 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Custom Screening Questions Builder */}
          <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200/70 dark:border-navy-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] uppercase font-extrabold text-slate-700 dark:text-slate-200 tracking-wider flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-brand-500" />
                Custom Screening Questions ({form.customScreeningQuestions.length})
              </label>
              <button
                type="button"
                onClick={addScreeningQuestion}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 text-[11px] font-bold"
              >
                <Plus className="w-3 h-3" />
                Add Question
              </button>
            </div>

            {form.customScreeningQuestions.length === 0 ? (
              <p className="text-xs text-slate-400">No custom screening questions added. Applicants can apply directly with their profile.</p>
            ) : (
              <div className="space-y-2.5">
                {form.customScreeningQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Question #{idx + 1}</span>
                      <div className="flex items-center gap-3">
                        <select
                          value={q.type}
                          onChange={(e) => updateScreeningQuestion(q.id, { type: e.target.value })}
                          className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-700 text-[11px] font-semibold"
                        >
                          <option value="text">Short Text</option>
                          <option value="yes_no">Yes / No</option>
                          <option value="number">Numeric (Years/CTC)</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={q.required}
                            onChange={(e) => updateScreeningQuestion(q.id, { required: e.target.checked })}
                            className="accent-brand-600 rounded"
                          />
                          Required
                        </label>
                        <button
                          type="button"
                          onClick={() => removeScreeningQuestion(q.id)}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={q.question}
                      onChange={(e) => updateScreeningQuestion(q.id, { question: e.target.value })}
                      placeholder="Ask candidate about notice period, work authorization, or stack experience..."
                      className="w-full px-3 py-2 bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-lg text-xs outline-none focus:border-brand-500"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingJobId ? 'Save Job Updates' : 'Publish / Submit Opening to Jobify'}
          </button>
        </form>
      </div>

      {/* Right: Recruiter Posted Jobs + AI Recommended Candidates */}
      <div className="xl:col-span-5 flex flex-col gap-5">
        <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Your Posted Openings ({postedJobs.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Edit, close, delete, or view AI-matched candidates for each role.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchRecruiterJobs}
              className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-500"
              title="Refresh jobs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingJobs ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {postedJobs.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-navy-700 text-center text-xs text-slate-500">
              No posted jobs yet. Use the Job Posting Engine on the left to launch your first role.
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {postedJobs.map((job) => {
                const status = (job.status || 'active').toLowerCase();
                const statusBadge =
                  status === 'closed'
                    ? 'bg-slate-200 text-slate-600 dark:bg-navy-800 dark:text-slate-400'
                    : status === 'pending'
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : status === 'rejected'
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';

                return (
                  <div
                    key={job.id}
                    className="p-4 rounded-2xl bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200/80 dark:border-navy-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">{job.title}</h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{job.nicheCategory || job.department}</span>
                          <span>•</span>
                          <span className="capitalize">{job.workplaceType || 'Hybrid'}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" />
                            {job.location}
                          </span>
                        </p>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${statusBadge}`}>
                        {status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatSalaryINR(job.salaryMin, job.salaryMax, job.salary)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {job.applicantsCount ?? 0} applicants
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-navy-800">
                      <button
                        type="button"
                        onClick={() => loadRecommendedCandidates(job)}
                        className="px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        AI Recommended
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditJob(job)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(job)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        {status === 'closed' ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <XCircle className="w-3 h-3 text-amber-500" />}
                        {status === 'closed' ? 'Reopen' : 'Close'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteJob(job)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[10px] font-bold inline-flex items-center gap-1 ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* AI Recommended Candidates Results Panel */}
        {recJob && (
          <div className="border border-brand-300/70 dark:border-brand-500/30 bg-white/90 dark:bg-navy-900/70 backdrop-blur-xl rounded-3xl p-6 shadow-md space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-brand-500" />
                  AI Recommended Talent
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Semantic match ranking for <span className="font-bold text-slate-700 dark:text-slate-200">{recJob.title}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecJob(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingRecs ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
                Scoring candidates with semantic skill matcher...
              </div>
            ) : recCandidates.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No matching candidates found yet. Try adjusting mandatory skills or running Boolean Search.
              </p>
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {recCandidates.map((cand) => {
                  const score = cand.matchScore ?? cand.aiMatch ?? cand.atsScore ?? 0;
                  const badges = normalizeStringList(cand.verifiedBadges);
                  const resumeHref = resolveMediaUrl(cand.resumeUrl);
                  return (
                    <div
                      key={cand.id || cand.email}
                      className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200/80 dark:border-navy-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={
                              resolveMediaUrl(cand.avatar || cand.avatarUrl) ||
                              'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'
                            }
                            alt={cand.name}
                            className="w-9 h-9 rounded-full object-cover flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{cand.name}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {cand.title} • {cand.location || 'Remote'}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[11px] font-extrabold flex-shrink-0">
                          {score}% Match
                        </span>
                      </div>

                      {(cand.matchReason || cand.matchedSkills?.length > 0) && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {cand.matchReason || `Matches: ${(cand.matchedSkills || []).join(', ')}`}
                        </p>
                      )}

                      {badges.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {badges.map((badge) => (
                            <span
                              key={badge}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold"
                            >
                              <Award className="w-2.5 h-2.5" />
                              {badge}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isDownloadableResumeUrl(cand.resumeUrl) && (
                          <a
                            href={resumeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-navy-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-brand-500"
                          >
                            <FileText className="w-3 h-3" />
                            Resume
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        {onShortlistCandidate && (
                          <button
                            type="button"
                            onClick={() => onShortlistCandidate(cand, recJob)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"
                          >
                            <UserCheck className="w-3 h-3" />
                            Shortlist
                          </button>
                        )}
                        {onInviteCandidate && (
                          <button
                            type="button"
                            onClick={() => onInviteCandidate(cand, recJob.title)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold"
                          >
                            <UserPlus className="w-3 h-3" />
                            Invite
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
