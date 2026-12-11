import { PrivateDownload } from '../components/PrivateDownload';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Upload, CheckCircle2, AlertTriangle, Sparkles, RefreshCw,
  BarChart2, Trash2, Cloud, ExternalLink, ArrowRight, UserCheck
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import {
  formatProviderLabel,
  formatFileSize,
  normalizeEducation,
  normalizeExperience,
  normalizeSkills
} from '../components/candidate/candidateUtils';

const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB max, 1 MB recommended target per Storage Plan

export const ResumeAnalyzerPage = () => {
  const state = useAppState() || {};
  const { currentUser = {}, setCurrentUser = () => {}, refreshAll } = state;
  const { addToast } = useToast();

  const [isScanning, setIsScanning] = useState(false);
  const [fileName, setFileName] = useState('');
  const [scanStage, setScanStage] = useState('');
  const [parsedPreview, setParsedPreview] = useState(null);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      addToast('Please upload a PDF or DOCX file.', 'error');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_RESUME_BYTES) {
      addToast('Resume exceeds the 5 MB hard limit (1 MB recommended per Jobify Storage Plan).', 'error');
      e.target.value = '';
      return;
    }

    setFileName(file.name);
    triggerUpload(file);
    e.target.value = '';
  };

  const triggerUpload = async (file) => {
    setIsScanning(true);
    const stages = [
      'Uploading document to cloud object storage...',
      'Extracting structured sections (contact, education, experience)...',
      'Mapping technical competencies to Jobify matching indexes...',
      'Auto-populating Profile Builder & computing ATS Compatibility...'
    ];

    setScanStage(stages[0]);
    const timers = stages.slice(1).map((stageText, idx) =>
      setTimeout(() => setScanStage(stageText), (idx + 1) * 450)
    );

    try {
      const formData = new FormData();
      formData.append('resume', file);
      formData.append('fileName', file.name);

      const res = await apiRequest('/resume/upload', {
        method: 'POST',
        body: formData
      });

      const mergedDetails = {
        ...(res.resumeDetails || {}),
        fileName: res.resumeDetails?.fileName || file.name,
        resumeUrl: res.resumeUrl || res.resumeDetails?.resumeUrl,
        storageProvider: res.storageProvider || res.resumeDetails?.storageProvider,
        sizeBytes: res.sizeBytes || file.size
      };

      setCurrentUser(prev => ({
        ...prev,
        ...(res.user || {}),
        resumeUploaded: true,
        resumeUrl: res.resumeUrl || res.user?.resumeUrl || prev.resumeUrl,
        storageProvider: res.storageProvider || res.user?.storageProvider || prev.storageProvider,
        resumeSizeBytes: res.sizeBytes || file.size,
        resumeDetails: mergedDetails,
        resumeBuilderData: res.resumeBuilderData || res.user?.resumeBuilderData || prev.resumeBuilderData
      }));

      if (res.resumeBuilderData) {
        setParsedPreview(res.resumeBuilderData);
        if (typeof state.setResumeBuilderData === 'function') {
          state.setResumeBuilderData(res.resumeBuilderData);
        }
      }

      if (typeof refreshAll === 'function') {
        await refreshAll();
      }

      addToast('Resume stored in cloud object storage & profile auto-populated!', 'success');
    } catch (err) {
      addToast(err.message || 'Resume upload and parsing failed', 'error');
    } finally {
      timers.forEach(clearTimeout);
      setIsScanning(false);
    }
  };

  const clearResume = async () => {
    try {
      await apiRequest('/resume', { method: 'DELETE' });
      setCurrentUser(prev => ({
        ...prev,
        resumeUploaded: false,
        resumeUrl: '',
        storageProvider: '',
        resumeDetails: null
      }));
      setParsedPreview(null);
      setFileName('');
      if (typeof refreshAll === 'function') {
        await refreshAll();
      }
      addToast('Resume removed from cloud storage and profile.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to delete resume.', 'error');
    }
  };

  const resumeDetails = currentUser.resumeDetails;
  const atsScore = resumeDetails?.atsScore || 0;
  const resumeUrl = currentUser.resumeUrl || resumeDetails?.resumeUrl || '';
  const storageProvider = currentUser.storageProvider || resumeDetails?.storageProvider || '';
  const sizeBytes = currentUser.resumeSizeBytes || resumeDetails?.sizeBytes || 0;

  const autoBuilder = parsedPreview || currentUser.resumeBuilderData || state.resumeBuilderData;
  const parsedEdu = normalizeEducation(autoBuilder?.education);
  const parsedExp = normalizeExperience(autoBuilder?.experience);
  const parsedSkills = normalizeSkills(autoBuilder?.skills);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-8 z-10 relative">
      {/* Headings */}
      <div className="text-center flex flex-col items-center gap-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[11px] font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          Jobify AI Resume Parser & Object Storage
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight">
          AI Resume Analyzer & Auto-Fill
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl mt-0.5 leading-relaxed">
          Upload your PDF or DOCX resume to store it securely in Cloud Object Storage (URL-only in DB), inspect your ATS score, and auto-populate your Jobify Profile Builder.
        </p>
      </div>

      {/* Upload / Scanning / Results */}
      {isScanning ? (
        <div className="border border-brand-500/40 bg-white/80 dark:bg-navy-900/50 backdrop-blur-2xl rounded-3xl p-10 text-center flex flex-col items-center justify-center gap-6 min-h-[300px] relative overflow-hidden shadow-2xl">
          <div className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-brand-500 to-transparent animate-laser shadow-lg shadow-brand-500/60" />
          <RefreshCw className="w-10 h-10 text-brand-500 animate-spin" />
          <div className="flex flex-col gap-2 max-w-sm">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Parsing & Uploading Resume</h4>
            <p className="text-xs text-slate-500 font-semibold">{fileName}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 italic mt-2 border-t border-slate-200 dark:border-navy-800 pt-2">
              {scanStage}
            </p>
          </div>
        </div>
      ) : !currentUser.resumeUploaded || !resumeDetails ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-navy-800 hover:border-brand-500/70 bg-white/60 dark:bg-navy-900/40 backdrop-blur-xl rounded-3xl p-10 md:p-14 text-center flex flex-col items-center justify-center gap-4 cursor-pointer transition-all duration-300 relative group">
          <input
            type="file"
            accept=".pdf,.docx"
            onChange={handleFileUpload}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-navy-900 flex items-center justify-center text-slate-400 group-hover:scale-105 group-hover:text-brand-500 transition-all">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Drop your PDF or DOCX resume here
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
              Target ≤ 1 MB for optimal speed (Max 5 MB per Jobify Storage Plan). Stored via Cloud Object Storage — zero raw binary files stored in primary database.
            </p>
          </div>
          <span className="px-5 py-2.5 rounded-xl bg-brand-600 group-hover:bg-brand-700 text-white text-xs font-bold shadow-md shadow-brand-500/20 transition-all mt-2">
            Select Resume File
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Left Column: ATS Score & Cloud Storage Card */}
          <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col items-center text-center justify-between gap-5">
            <div className="w-full text-left flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">ATS Score Report</h4>
              {storageProvider && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <Cloud className="w-3 h-3" />
                  {formatProviderLabel(storageProvider)}
                </span>
              )}
            </div>

            <div className="flex flex-col items-center gap-3">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="72" cy="72" r="62" stroke="currentColor" className="text-slate-100 dark:text-navy-800" strokeWidth="6" fill="transparent" />
                  <circle
                    cx="72"
                    cy="72"
                    r="62"
                    stroke="currentColor"
                    className="text-brand-500"
                    strokeWidth="8"
                    fill="transparent"
                    strokeDasharray={2 * Math.PI * 62}
                    strokeDashoffset={2 * Math.PI * 62 * (1 - atsScore / 100)}
                  />
                </svg>
                <div className="absolute flex flex-col items-center leading-none">
                  <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{atsScore}</span>
                  <span className="text-[10px] text-slate-400 font-bold mt-1 uppercase">ATS Score</span>
                </div>
              </div>

              <div className="flex flex-col gap-1 w-full">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  {resumeDetails.fileName || fileName}
                </p>
                {sizeBytes > 0 && (
                  <p className="text-[10px] text-slate-500">
                    Size: {formatFileSize(sizeBytes)} (1 MB target • 5 MB cap)
                  </p>
                )}
              </div>
            </div>

            {/* Stored Cloud Object URL */}
            <div className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-navy-950/50 border border-slate-200 dark:border-navy-800 text-left flex flex-col gap-1.5">
              <span className="text-[10px] uppercase font-bold text-slate-400">
                Cloud Object URL (URL-Only DB Policy)
              </span>
              {resumeUrl ? (
                <PrivateDownload reference={resumeUrl}
                  className="text-[11px] font-mono text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 break-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{resumeUrl}</span>
                </PrivateDownload>
              ) : (
                <span className="text-[11px] text-slate-500">Stored via {formatProviderLabel(storageProvider)}</span>
              )}
            </div>

            <div className="w-full flex flex-col gap-2 border-t border-slate-100 dark:border-navy-800 pt-4">
              <label className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                <Upload className="w-3.5 h-3.5" />
                Upload Revised PDF / DOCX
                <input
                  type="file"
                  accept=".pdf,.docx"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={clearResume}
                className="w-full py-2.5 rounded-xl border border-rose-500/25 hover:bg-rose-500/10 text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1.5 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Cloud Resume
              </button>
            </div>
          </div>

          {/* Right 2 Columns: Parsed Profile Auto-Fill & Keywords */}
          <div className="md:col-span-2 flex flex-col gap-6 w-full text-left">
            {/* Auto-Populated Profile Builder Summary */}
            <div className="border border-emerald-500/30 bg-emerald-500/5 rounded-3xl p-6 shadow-sm flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-500" />
                    Profile Builder Auto-Populated
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Parsed contact, education, experience, and skills have been synced to your Jobify profile.
                  </p>
                </div>
                <Link
                  to="/candidate-dashboard?tab=builder"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  Open Profile Builder <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {autoBuilder && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-white/80 dark:bg-navy-900/60 border border-slate-200 dark:border-navy-800">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Contact Extracted</p>
                    <p className="font-bold text-slate-800 dark:text-white mt-1 truncate">
                      {autoBuilder.personal?.name || currentUser.name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {autoBuilder.personal?.email || currentUser.email}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/80 dark:bg-navy-900/60 border border-slate-200 dark:border-navy-800">
                    <p className="text-[10px] uppercase font-bold text-slate-400">History Parsed</p>
                    <p className="font-bold text-slate-800 dark:text-white mt-1">
                      {parsedEdu.length} Education • {parsedExp.length} Experience
                    </p>
                    <p className="text-[11px] text-slate-500">Ready to review in Wizard</p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/80 dark:bg-navy-900/60 border border-slate-200 dark:border-navy-800">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Skills Synced</p>
                    <p className="font-bold text-slate-800 dark:text-white mt-1">
                      {parsedSkills.technical.length + parsedSkills.frameworks.length} Skills Mapped
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {[...parsedSkills.technical, ...parsedSkills.frameworks].slice(0, 3).join(', ') || 'See below'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Keyword Coverage */}
            <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col gap-5">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-brand-500" />
                Keyword Coverage & Extraction
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2 p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40">
                  <p className="text-[10px] uppercase font-bold text-emerald-500 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Keywords Extracted ({(resumeDetails.skills || []).length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {(resumeDetails.skills || []).map(s => (
                      <span
                        key={s}
                        className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2 p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40">
                  <p className="text-[10px] uppercase font-bold text-rose-500 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Missing High-Value Keywords ({(resumeDetails.missingKeywords || []).length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {(resumeDetails.missingKeywords || []).map(s => (
                      <span
                        key={s}
                        className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Recommendations */}
            <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 shadow-sm flex flex-col gap-4">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Improvement Recommendations
              </h4>
              <div className="flex flex-col gap-3">
                {(resumeDetails.improvements || []).map((tip, i) => (
                  <div
                    key={i}
                    className="flex gap-2.5 p-3 rounded-2xl border border-slate-200 dark:border-navy-800 bg-slate-50/60 dark:bg-navy-950/40 text-xs text-slate-600 dark:text-slate-300 leading-relaxed items-start"
                  >
                    <div className="w-5 h-5 rounded-full bg-brand-500/10 text-brand-600 flex items-center justify-center font-extrabold text-[10px] flex-shrink-0 mt-0.5">
                      {i + 1}
                    </div>
                    {tip}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
