import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  User, GraduationCap, Briefcase, Award, MapPin, CheckCircle2,
  Upload, Trash2, PlusCircle, ChevronLeft, ChevronRight, Save,
  Printer, ShieldCheck, ExternalLink, Sparkles, Mail, Phone, Link2, Eye, EyeOff, RefreshCw
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  resolveCloudAssetUrl,
  formatProviderLabel,
  formatFileSize,
  formatSalaryINR,
  normalizeProfileState,
  computeProfileCompletion
} from './candidateUtils';

const STEPS = [
  { id: 1, title: 'Personal & Photo', icon: User },
  { id: 2, title: 'Education', icon: GraduationCap },
  { id: 3, title: 'Experience', icon: Briefcase },
  { id: 4, title: 'Skills & Certs', icon: Award },
  { id: 5, title: 'Work Preferences', icon: MapPin },
  { id: 6, title: 'Review & Save', icon: CheckCircle2 }
];

const MAX_PHOTO_BYTES = 1 * 1024 * 1024; // 1 MB hard cap per Storage Plan (0.5 MB target)
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const joinSkills = (arr) => (Array.isArray(arr) ? arr.join(', ') : '');
const splitSkills = (str) =>
  String(str || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

export const ProfileBuilderWizard = ({
  profileData,
  resumeBuilderData,
  currentUser,
  onSaved,
  onPhotoUploaded
}) => {
  const { addToast } = useToast();
  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const initialNormalized = normalizeProfileState(profileData, resumeBuilderData, currentUser);
  const [form, setForm] = useState(initialNormalized);
  const [skillInputs, setSkillInputs] = useState({
    technical: joinSkills(initialNormalized.skills.technical),
    frameworks: joinSkills(initialNormalized.skills.frameworks),
    tools: joinSkills(initialNormalized.skills.tools),
    soft: joinSkills(initialNormalized.skills.soft)
  });

  const lastSyncSignatureRef = useRef('');

  // Fix stale useState bug: sync wizard whenever async /api/candidate/profile or resumeBuilderData updates
  useEffect(() => {
    const next = normalizeProfileState(profileData, resumeBuilderData, currentUser);
    const sig = JSON.stringify({
      personal: next.personal,
      education: next.education,
      experience: next.experience,
      skills: next.skills,
      certifications: next.certifications,
      achievements: next.achievements,
      workPreference: next.workPreference,
      expectedSalary: next.expectedSalary,
      preferredLocation: next.preferredLocation,
      locationRadiusKm: next.locationRadiusKm,
      searchable: next.searchable,
      avatarUrl: next.avatarUrl,
      verifiedBadges: next.verifiedBadges
    });

    if (sig !== lastSyncSignatureRef.current) {
      lastSyncSignatureRef.current = sig;
      Promise.resolve().then(() => {
        setForm(next);
        setSkillInputs({
          technical: joinSkills(next.skills.technical),
          frameworks: joinSkills(next.skills.frameworks),
          tools: joinSkills(next.skills.tools),
          soft: joinSkills(next.skills.soft)
        });
      });
    }
  }, [profileData, resumeBuilderData, currentUser]);

  const parsedSkills = {
    technical: splitSkills(skillInputs.technical),
    frameworks: splitSkills(skillInputs.frameworks),
    tools: splitSkills(skillInputs.tools),
    soft: splitSkills(skillInputs.soft)
  };

  const completionPct = computeProfileCompletion({ ...form, skills: parsedSkills }, currentUser);

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const extOk = /\.(jpg|jpeg|png|webp)$/i.test(file.name);
    if (!ALLOWED_PHOTO_TYPES.includes(file.type) && !extOk) {
      addToast('Profile photo must be a JPG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      addToast('Profile photo exceeds the 1 MB limit (0.5 MB target per Jobify Storage Plan).', 'error');
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiRequest('/resume/photo', {
        method: 'POST',
        body: fd
      });

      const uploadedUrl = res.avatarUrl || res.url || res.user?.avatar || '';
      const provider = res.storageProvider || res.provider || '';
      const sizeBytes = res.sizeBytes || file.size;

      setForm(prev => ({
        ...prev,
        avatarUrl: uploadedUrl || prev.avatarUrl,
        avatarStorageProvider: provider,
        avatarSizeBytes: sizeBytes
      }));

      onPhotoUploaded?.({
        avatarUrl: uploadedUrl,
        storageProvider: provider,
        sizeBytes
      });
      addToast(`Profile photo uploaded via ${formatProviderLabel(provider)}!`, 'success');
    } catch (err) {
      addToast(err.message || 'Profile photo upload failed.', 'error');
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const buildPersistPayload = () => {
    const cleanedEducation = (form.education || []).filter(
      ed => ed.degree?.trim() || ed.college?.trim() || ed.gradYear?.trim()
    );
    const cleanedExperience = (form.experience || []).filter(
      ex => ex.role?.trim() || ex.company?.trim() || ex.desc?.trim()
    );
    const cleanedCerts = (form.certifications || []).filter(c => c.name?.trim());
    const cleanedAchievements = (form.achievements || []).filter(a => a.name?.trim() || a.details?.trim());

    return {
      personal: form.personal,
      education: cleanedEducation,
      experience: cleanedExperience,
      skills: parsedSkills,
      certifications: cleanedCerts,
      achievements: cleanedAchievements,
      workPreference: form.workPreference,
      expectedSalary: form.expectedSalary === '' ? '' : Number(form.expectedSalary) || form.expectedSalary,
      preferredLocation: form.preferredLocation,
      locationRadiusKm: Number(form.locationRadiusKm) || 25,
      searchable: Boolean(form.searchable),
      avatar: form.avatarUrl || undefined
    };
  };

  const handleSaveAll = async (e) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    const payload = buildPersistPayload();
    try {
      const profileRes = await apiRequest('/candidate/profile', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      await onSaved?.(payload, profileRes, profileRes);
      addToast('Profile and resume builder synced to Jobify!', 'success');
    } catch (err) {
      addToast(err.message || 'Could not save profile changes.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const updateEducation = (idx, field, val) => {
    setForm(prev => ({
      ...prev,
      education: prev.education.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    }));
  };

  const addEducation = () => {
    setForm(prev => ({
      ...prev,
      education: [...prev.education, { degree: '', college: '', cgpa: '', gradYear: '' }]
    }));
  };

  const removeEducation = (idx) => {
    setForm(prev => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== idx)
    }));
  };

  const updateExperience = (idx, field, val) => {
    setForm(prev => ({
      ...prev,
      experience: prev.experience.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    }));
  };

  const addExperience = () => {
    setForm(prev => ({
      ...prev,
      experience: [...prev.experience, { role: '', company: '', duration: '', desc: '' }]
    }));
  };

  const removeExperience = (idx) => {
    setForm(prev => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx)
    }));
  };

  const addCertification = () => {
    setForm(prev => ({
      ...prev,
      certifications: [...prev.certifications, { name: '', issuer: '', year: '' }]
    }));
  };

  const updateCertification = (idx, field, val) => {
    setForm(prev => ({
      ...prev,
      certifications: prev.certifications.map((c, i) => (i === idx ? { ...c, [field]: val } : c))
    }));
  };

  const removeCertification = (idx) => {
    setForm(prev => ({
      ...prev,
      certifications: prev.certifications.filter((_, i) => i !== idx)
    }));
  };

  const addAchievement = () => {
    setForm(prev => ({
      ...prev,
      achievements: [...prev.achievements, { name: '', details: '' }]
    }));
  };

  const updateAchievement = (idx, field, val) => {
    setForm(prev => ({
      ...prev,
      achievements: prev.achievements.map((a, i) => (i === idx ? { ...a, [field]: val } : a))
    }));
  };

  const removeAchievement = (idx) => {
    setForm(prev => ({
      ...prev,
      achievements: prev.achievements.filter((_, i) => i !== idx)
    }));
  };

  const resolvedAvatar = resolveCloudAssetUrl(form.avatarUrl || currentUser?.avatar);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">
      {/* Left 7 cols: Step-by-Step Dynamic Profile Wizard */}
      <div className="lg:col-span-7 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-navy-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-500" />
              Dynamic Jobify Profile Builder
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Step {step} of {STEPS.length} • Auto-syncs with Resume Parsing & AI Matching
            </p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-brand-500/10 border border-brand-500/20">
            <span className="text-[11px] font-bold text-brand-600 dark:text-brand-400">
              {completionPct}% Complete
            </span>
          </div>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const passed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-2xl border text-center transition-all ${
                  active
                    ? 'bg-brand-600 text-white border-brand-600 shadow-md shadow-brand-500/20'
                    : passed
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-50 dark:bg-navy-950/50 border-slate-200 dark:border-navy-800 text-slate-500 dark:text-slate-400 hover:border-brand-500/40'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-bold leading-tight">{s.title}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSaveAll} className="flex flex-col gap-5">
          {/* STEP 1: PERSONAL INFO & PHOTO UPLOAD */}
          {step === 1 && (
            <div className="flex flex-col gap-5">
              {/* Profile Photo Upload Card */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/50 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative flex-shrink-0">
                  {resolvedAvatar ? (
                    <img
                      src={resolvedAvatar}
                      alt={form.personal.name || 'Candidate avatar'}
                      className="w-20 h-20 rounded-2xl object-cover border-2 border-brand-500 shadow"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-brand-500/10 border border-brand-500/30 flex items-center justify-center text-brand-500">
                      <User className="w-8 h-8" />
                    </div>
                  )}
                </div>

                <div className="flex-1 flex flex-col gap-1.5 w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                      Profile Photo (Object Storage)
                    </h4>
                    {form.avatarStorageProvider && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        {formatProviderLabel(form.avatarStorageProvider)}
                        {form.avatarSizeBytes ? ` • ${formatFileSize(form.avatarSizeBytes)}` : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recommended ≤ 0.5 MB (Max 1 MB) • JPG, PNG, or WebP. Only the cloud URL is persisted in DB.
                  </p>
                  {form.avatarUrl && (
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 bg-white dark:bg-navy-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-navy-800">
                      <span className="truncate font-mono">{form.avatarUrl}</span>
                      <a
                        href={resolvedAvatar}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand-500 hover:text-brand-600 flex-shrink-0"
                        title="Open photo URL"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                  <div className="mt-1">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer transition-all shadow-sm">
                      {isUploadingPhoto ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {isUploadingPhoto ? 'Uploading Photo...' : 'Upload Photo'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={handlePhotoChange}
                        className="hidden"
                        disabled={isUploadingPhoto}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Personal Details Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Full Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Vansh Karnwal"
                    value={form.personal.name}
                    onChange={(e) => setForm({ ...form, personal: { ...form.personal, name: e.target.value } })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Professional Headline</label>
                  <input
                    type="text"
                    placeholder="e.g. Fullstack Software Engineer"
                    value={form.personal.title}
                    onChange={(e) => setForm({ ...form, personal: { ...form.personal, title: e.target.value } })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Email</label>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={form.personal.email}
                    onChange={(e) => setForm({ ...form, personal: { ...form.personal, email: e.target.value } })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={form.personal.phone}
                    onChange={(e) => setForm({ ...form, personal: { ...form.personal, phone: e.target.value } })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">LinkedIn URL</label>
                  <input
                    type="text"
                    placeholder="linkedin.com/in/username"
                    value={form.personal.linkedin}
                    onChange={(e) => setForm({ ...form, personal: { ...form.personal, linkedin: e.target.value } })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">GitHub / Portfolio</label>
                  <input
                    type="text"
                    placeholder="github.com/username or yoursite.dev"
                    value={form.personal.portfolio}
                    onChange={(e) => setForm({ ...form, personal: { ...form.personal, portfolio: e.target.value } })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: EDUCATION[] */}
          {step === 2 && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs uppercase font-bold text-brand-500 tracking-wider">Education History</h4>
                  <p className="text-[11px] text-slate-500">Add degrees, bootcamps, or diplomas.</p>
                </div>
                <button
                  type="button"
                  onClick={addEducation}
                  className="px-3 py-1.5 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 text-xs font-bold flex items-center gap-1 hover:bg-brand-500/20"
                >
                  <PlusCircle className="w-3.5 h-3.5" /> Add Education
                </button>
              </div>

              {form.education.map((edu, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500">Entry #{idx + 1}</span>
                    {form.education.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeEducation(idx)}
                        className="text-rose-500 hover:text-rose-600 text-xs font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Degree / Program (e.g. B.Tech CSE)"
                      value={edu.degree}
                      onChange={(e) => updateEducation(idx, 'degree', e.target.value)}
                      className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      placeholder="University / Institution"
                      value={edu.college}
                      onChange={(e) => updateEducation(idx, 'college', e.target.value)}
                      className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      placeholder="CGPA / Percentage (e.g. 8.9/10)"
                      value={edu.cgpa}
                      onChange={(e) => updateEducation(idx, 'cgpa', e.target.value)}
                      className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      placeholder="Graduation Year (e.g. 2026)"
                      value={edu.gradYear}
                      onChange={(e) => updateEducation(idx, 'gradYear', e.target.value)}
                      className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 3: EXPERIENCE[] */}
          {step === 3 && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs uppercase font-bold text-brand-500 tracking-wider">Work & Internships</h4>
                  <p className="text-[11px] text-slate-500">Include full-time roles, internships, and freelance impact.</p>
                </div>
                <button
                  type="button"
                  onClick={addExperience}
                  className="px-3 py-1.5 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 text-xs font-bold flex items-center gap-1 hover:bg-brand-500/20"
                >
                  <PlusCircle className="w-3.5 h-3.5" /> Add Experience
                </button>
              </div>

              {form.experience.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-navy-800 text-center text-xs text-slate-500">
                  No work experience entries yet. Click "Add Experience" to add your roles or internships.
                </div>
              ) : (
                form.experience.map((exp, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">Role #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => removeExperience(idx)}
                        className="text-rose-500 hover:text-rose-600 text-xs font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="Role / Title"
                        value={exp.role}
                        onChange={(e) => updateExperience(idx, 'role', e.target.value)}
                        className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        placeholder="Company Name"
                        value={exp.company}
                        onChange={(e) => updateExperience(idx, 'company', e.target.value)}
                        className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        placeholder="Duration (e.g. Jan 2024 - Present)"
                        value={exp.duration}
                        onChange={(e) => updateExperience(idx, 'duration', e.target.value)}
                        className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Key achievements & quantifiable metrics..."
                      value={exp.desc}
                      onChange={(e) => updateExperience(idx, 'desc', e.target.value)}
                      className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100 resize-none"
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {/* STEP 4: SKILLS, CERTIFICATIONS & VERIFIED BADGES */}
          {step === 4 && (
            <div className="flex flex-col gap-5">
              {/* Earned Verified Skill Badges Banner */}
              <div className="p-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    Earned Verified Skill Badges ({form.verifiedBadges.length})
                  </h4>
                  {form.verifiedBadges.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {form.verifiedBadges.map((b, i) => {
                        const label = typeof b === 'string' ? b : b.badge || b.skill || b.name;
                        return (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold border border-emerald-500/25"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            {label.includes('Verified') ? label : `Verified: ${label}`}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pass timed Jobify skill assessments to unlock Verified badges visible to top recruiters.
                    </p>
                  )}
                </div>
                <Link
                  to="/skill-tests"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 flex-shrink-0 w-fit"
                >
                  Take Skill Tests
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Technical Skills (comma-separated)</label>
                  <input
                    type="text"
                    placeholder="Java, React, Python, SQL"
                    value={skillInputs.technical}
                    onChange={(e) => setSkillInputs({ ...skillInputs, technical: e.target.value })}
                    className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Frameworks & Libraries</label>
                  <input
                    type="text"
                    placeholder="Next.js, TailwindCSS, Node.js, Spring"
                    value={skillInputs.frameworks}
                    onChange={(e) => setSkillInputs({ ...skillInputs, frameworks: e.target.value })}
                    className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Tools & Platforms</label>
                  <input
                    type="text"
                    placeholder="Docker, AWS, Cloudflare R2, Git"
                    value={skillInputs.tools}
                    onChange={(e) => setSkillInputs({ ...skillInputs, tools: e.target.value })}
                    className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Soft Skills</label>
                  <input
                    type="text"
                    placeholder="Leadership, System Design, Communication"
                    value={skillInputs.soft}
                    onChange={(e) => setSkillInputs({ ...skillInputs, soft: e.target.value })}
                    className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Certifications */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs uppercase font-bold text-brand-500 tracking-wider">Certifications</h4>
                  <button
                    type="button"
                    onClick={addCertification}
                    className="text-xs font-bold text-brand-500 hover:underline flex items-center gap-1"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Add Certificate
                  </button>
                </div>
                {form.certifications.map((cert, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Certification Name"
                      value={cert.name}
                      onChange={(e) => updateCertification(idx, 'name', e.target.value)}
                      className="sm:col-span-5 p-2.5 glass-input text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Issuer (e.g. AWS)"
                      value={cert.issuer}
                      onChange={(e) => updateCertification(idx, 'issuer', e.target.value)}
                      className="sm:col-span-4 p-2.5 glass-input text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Year"
                      value={cert.year}
                      onChange={(e) => updateCertification(idx, 'year', e.target.value)}
                      className="sm:col-span-2 p-2.5 glass-input text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeCertification(idx)}
                      className="sm:col-span-1 p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg flex justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Achievements */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs uppercase font-bold text-brand-500 tracking-wider">Key Achievements</h4>
                  <button
                    type="button"
                    onClick={addAchievement}
                    className="text-xs font-bold text-brand-500 hover:underline flex items-center gap-1"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Add Achievement
                  </button>
                </div>
                {form.achievements.map((ach, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Title / Award"
                      value={ach.name}
                      onChange={(e) => updateAchievement(idx, 'name', e.target.value)}
                      className="sm:col-span-5 p-2.5 glass-input text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Impact details"
                      value={ach.details}
                      onChange={(e) => updateAchievement(idx, 'details', e.target.value)}
                      className="sm:col-span-6 p-2.5 glass-input text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeAchievement(idx)}
                      className="sm:col-span-1 p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg flex justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 5: WORK PREFERENCES & LOCATION */}
          {step === 5 && (
            <div className="flex flex-col gap-5">
              <div>
                <h4 className="text-xs uppercase font-bold text-brand-500 tracking-wider mb-2">
                  Preferred Work Mode
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { id: 'hybrid', label: 'Hybrid', desc: 'Mix of office & remote' },
                    { id: 'remote', label: 'Remote', desc: '100% distributed work' },
                    { id: 'onsite', label: 'On-site', desc: 'In-office collaboration' }
                  ].map(mode => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setForm({ ...form, workPreference: mode.id })}
                      className={`p-3.5 rounded-2xl border text-left transition-all ${
                        form.workPreference === mode.id
                          ? 'bg-brand-500/10 border-brand-500 text-brand-600 dark:text-brand-400'
                          : 'bg-slate-50/50 dark:bg-navy-950/30 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold">{mode.label}</p>
                      <p className="text-[10px] opacity-80 mt-0.5">{mode.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Preferred City / Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Pune, Bengaluru, Delhi"
                    value={form.preferredLocation}
                    onChange={(e) => setForm({ ...form, preferredLocation: e.target.value })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">Search Radius (km)</label>
                  <select
                    value={form.locationRadiusKm}
                    onChange={(e) => setForm({ ...form, locationRadiusKm: Number(e.target.value) })}
                    className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                  >
                    {[10, 25, 50, 100].map(km => (
                      <option key={km} value={km}>{km} km radius</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400">
                  Expected Annual Salary (INR ₹)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 1500000"
                  value={form.expectedSalary}
                  onChange={(e) => setForm({ ...form, expectedSalary: e.target.value })}
                  className="p-3 glass-input text-xs text-slate-800 dark:text-slate-100"
                />
                {Number(form.expectedSalary) > 0 && (
                  <p className="text-[11px] text-brand-500 font-semibold mt-0.5">
                    Formatted target: {formatSalaryINR(form.expectedSalary)} / year
                  </p>
                )}
              </div>

              {/* Searchable / Passive Recruiter Visibility Toggle */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-500 mt-0.5">
                    {form.searchable ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-slate-800 dark:text-white">
                      Passive Recruiter Visibility (Jobify Talent Pool)
                    </h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Allow verified employers to find your profile in Boolean Candidate Search and send interview invites.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, searchable: !form.searchable })}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex-shrink-0 ${
                    form.searchable
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-navy-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {form.searchable ? 'Visible' : 'Hidden'}
                </button>
              </div>
            </div>
          )}

          {/* STEP 6: REVIEW & SAVE */}
          {step === 6 && (
            <div className="flex flex-col gap-4">
              <div className="p-4 rounded-2xl border border-brand-500/20 bg-brand-500/5 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 dark:text-white">Profile Readiness Summary</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Review your details below and save to sync across Jobify search, AI matching, and recruiters.
                  </p>
                </div>
                <span className="text-lg font-extrabold text-brand-600 dark:text-brand-400">{completionPct}%</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Personal & Contact</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-1">{form.personal.name || 'Not set'}</p>
                  <p className="text-[11px] text-slate-500">{form.personal.email || 'No email'}</p>
                  <p className="text-[11px] text-slate-500">{form.personal.phone || 'No phone'}</p>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Work Preferences</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-1 capitalize">
                    {form.workPreference} • {form.preferredLocation || 'Any Location'} ({form.locationRadiusKm} km)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Expected: {form.expectedSalary ? formatSalaryINR(form.expectedSalary) : 'Flexible'}
                  </p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Recruiter Search: {form.searchable ? 'Discoverable' : 'Private'}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Education & Experience</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-1">
                    {form.education.filter(e => e.degree || e.college).length} Education • {form.experience.length} Experience
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {form.certifications.length} Certifications • {form.achievements.length} Achievements
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30">
                  <p className="text-[10px] uppercase font-bold text-slate-400">Skills & Verified Badges</p>
                  <p className="font-bold text-slate-800 dark:text-white mt-1">
                    {parsedSkills.technical.length + parsedSkills.frameworks.length} Core Skills
                  </p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    {form.verifiedBadges.length} Verified Skill Badges
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Wizard Navigation Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-navy-800">
            <button
              type="button"
              onClick={() => setStep(s => Math.max(1, s - 1))}
              disabled={step === 1}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-navy-800 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>

            <div className="flex items-center gap-2">
              {step < STEPS.length && (
                <button
                  type="button"
                  onClick={() => setStep(s => Math.min(STEPS.length, s + 1))}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-navy-800 text-white text-xs font-bold flex items-center gap-1 hover:opacity-90"
                >
                  Next Step <ChevronRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-md shadow-brand-500/20 flex items-center gap-1.5 disabled:opacity-60"
              >
                {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {isSaving ? 'Saving Profile...' : 'Save & Sync Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Right 5 cols: Live A4 Resume Sheet Preview */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
            Live Resume Preview
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 hover:bg-slate-50 text-[11px] font-bold text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-brand-500" /> Print / Save PDF
          </button>
        </div>

        <div
          id="resume-sheet"
          className="w-full border border-slate-200 dark:border-navy-800 bg-white text-slate-900 p-6 md:p-8 shadow-xl rounded-2xl flex flex-col gap-5 text-left font-serif min-h-[560px] overflow-y-auto no-scrollbar select-text"
        >
          <div className="text-center flex flex-col items-center gap-1 border-b pb-4 border-slate-200">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {form.personal.name || 'YOUR NAME'}
            </h2>
            {form.personal.title && (
              <p className="text-[11px] font-sans font-semibold text-brand-600">{form.personal.title}</p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-slate-600 font-sans">
              {form.personal.email && (
                <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> {form.personal.email}</span>
              )}
              {form.personal.phone && (
                <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {form.personal.phone}</span>
              )}
              {form.personal.portfolio && (
                <span className="flex items-center gap-1"><Link2 className="w-3 h-3" /> {form.personal.portfolio}</span>
              )}
              {form.preferredLocation && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {form.preferredLocation} ({form.workPreference})
                </span>
              )}
            </div>
          </div>

          {/* Education[] */}
          {form.education.some(e => e.degree || e.college) && (
            <div className="flex flex-col gap-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b pb-0.5 border-slate-200 font-sans">
                Education
              </h4>
              {form.education
                .filter(e => e.degree || e.college)
                .map((edu, i) => (
                  <div key={i} className="flex justify-between items-start text-[10.5px]">
                    <div>
                      <p className="font-bold">{edu.college || 'University'}</p>
                      <p className="italic text-slate-600">{edu.degree}</p>
                    </div>
                    <div className="text-right text-slate-500">
                      {edu.gradYear && <p className="font-bold">{edu.gradYear}</p>}
                      {edu.cgpa && <p>CGPA: {edu.cgpa}</p>}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* Skills */}
          <div className="flex flex-col gap-1.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b pb-0.5 border-slate-200 font-sans">
              Skills Matrix
            </h4>
            <div className="text-[10px] leading-relaxed flex flex-col gap-1 font-sans">
              {parsedSkills.technical.length > 0 && (
                <p><span className="font-bold">Technical:</span> {parsedSkills.technical.join(', ')}</p>
              )}
              {parsedSkills.frameworks.length > 0 && (
                <p><span className="font-bold">Frameworks:</span> {parsedSkills.frameworks.join(', ')}</p>
              )}
              {parsedSkills.tools.length > 0 && (
                <p><span className="font-bold">Tools:</span> {parsedSkills.tools.join(', ')}</p>
              )}
            </div>
          </div>

          {/* Experience[] */}
          {form.experience.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b pb-0.5 border-slate-200 font-sans">
                Experience
              </h4>
              {form.experience.map((exp, idx) => (
                <div key={idx} className="flex flex-col text-[10.5px]">
                  <div className="flex justify-between items-start gap-2">
                    <p className="font-bold">{exp.role || 'Role'}</p>
                    <span className="text-slate-500 font-semibold font-sans text-[10px]">{exp.duration}</span>
                  </div>
                  <p className="text-[10px] italic text-brand-600 font-sans font-bold">{exp.company}</p>
                  {exp.desc && <p className="text-[10px] text-slate-600 mt-1 leading-relaxed font-sans">{exp.desc}</p>}
                </div>
              ))}
            </div>
          )}

          {/* Certifications */}
          {form.certifications.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b pb-0.5 border-slate-200 font-sans">
                Certifications
              </h4>
              <ul className="list-disc pl-4 text-[10px] text-slate-700 flex flex-col gap-1 font-sans">
                {form.certifications.map((c, i) => (
                  <li key={i}>
                    <span className="font-bold">{c.name}</span>
                    {c.issuer ? ` — ${c.issuer}` : ''}
                    {c.year ? ` (${c.year})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Achievements */}
          {form.achievements.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b pb-0.5 border-slate-200 font-sans">
                Achievements
              </h4>
              <ul className="list-disc pl-4 text-[10px] text-slate-700 flex flex-col gap-1 font-sans">
                {form.achievements.map((ach, i) => (
                  <li key={i}>
                    <span className="font-bold">{ach.name}</span>
                    {ach.details ? `: ${ach.details}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
