// Shared helpers, pipeline constants, and formatters for Jobify Employer Portal

export const PIPELINE_STAGES = [
  {
    id: 'Applied',
    label: 'Applied',
    coreEval: false,
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-navy-800 dark:text-slate-300',
    accentClass: 'bg-slate-400',
    columnClass: 'border-slate-200/80 dark:border-navy-800 bg-slate-100/60 dark:bg-navy-900/35'
  },
  {
    id: 'Viewed',
    label: 'Viewed',
    coreEval: false,
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
    accentClass: 'bg-sky-500',
    columnClass: 'border-slate-200/80 dark:border-navy-800 bg-slate-100/60 dark:bg-navy-900/35'
  },
  {
    id: 'Shortlisted',
    label: 'Shortlisted',
    coreEval: false,
    badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    accentClass: 'bg-indigo-500',
    columnClass: 'border-slate-200/80 dark:border-navy-800 bg-slate-100/60 dark:bg-navy-900/35'
  },
  {
    id: 'Screening',
    label: 'Screening',
    coreEval: true,
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    accentClass: 'bg-amber-500',
    columnClass: 'border-brand-300/70 dark:border-brand-500/30 bg-brand-50/40 dark:bg-brand-950/15'
  },
  {
    id: 'Technical',
    label: 'Technical',
    coreEval: true,
    badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    accentClass: 'bg-blue-600',
    columnClass: 'border-brand-300/70 dark:border-brand-500/30 bg-brand-50/40 dark:bg-brand-950/15'
  },
  {
    id: 'HR',
    label: 'HR',
    coreEval: true,
    badgeClass: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    accentClass: 'bg-cyan-600',
    columnClass: 'border-brand-300/70 dark:border-brand-500/30 bg-brand-50/40 dark:bg-brand-950/15'
  },
  {
    id: 'Offered',
    label: 'Offered',
    coreEval: true,
    badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    accentClass: 'bg-emerald-500',
    columnClass: 'border-emerald-300/70 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/15'
  },
  {
    id: 'Rejected',
    label: 'Rejected',
    coreEval: false,
    badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
    accentClass: 'bg-rose-500',
    columnClass: 'border-rose-200/70 dark:border-rose-900/40 bg-rose-50/30 dark:bg-rose-950/10'
  }
];

export const STAGE_NAMES = PIPELINE_STAGES.map(s => s.id);

/**
 * Normalize legacy or mixed-case pipeline stage strings to one of the 8 Jobify ATS stages.
 */
export function normalizePipelineStage(stage) {
  if (!stage) return 'Applied';
  const raw = String(stage).trim();
  const exact = STAGE_NAMES.find((s) => s.toLowerCase() === raw.toLowerCase());
  if (exact) return exact;
  if (raw.toLowerCase() === 'interviewing') return 'Technical';
  return 'Applied';
}

/**
 * Normalize workplace mode strings ('hybrid' / 'Hybrid') for select controls & badges.
 */
export function normalizeWorkplaceType(mode) {
  const key = String(mode || '').toLowerCase().trim();
  if (key === 'remote') return 'Remote';
  if (key === 'onsite' || key === 'on-site') return 'Onsite';
  return 'Hybrid';
}

export const NICHE_CATEGORIES = [
  'Engineering',
  'Healthcare',
  'Design',
  'AI & Data Science',
  'FinTech',
  'Product Management',
  'Operations & Logistics',
  'Sales & Growth'
];

export const WORKPLACE_TYPES = ['Hybrid', 'Remote', 'Onsite'];

export const EXPERIENCE_LEVELS = [
  '0-1 Years',
  '1-3 Years',
  '3-5 Years',
  '5-8 Years',
  '8+ Years'
];

/**
 * Resolve asset URL returned by backend storage (handles R2/S3/Firebase absolute URLs and local /uploads paths).
 */
export function resolveMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return apiBase ? `${apiBase}${cleanPath}` : cleanPath;
}

/**
 * Format storage provider key into a human-friendly badge label.
 */
export function formatProviderLabel(provider) {
  if (!provider) return 'Object Storage';
  const key = String(provider).toLowerCase();
  if (key.includes('r2') || key.includes('cloudflare')) return 'Cloudflare R2';
  if (key.includes('s3') || key.includes('aws')) return 'AWS S3';
  if (key.includes('firebase')) return 'Firebase Storage';
  if (key.includes('local') || key.includes('disk') || key.includes('render')) return 'Render / Local Disk';
  return provider;
}

/**
 * Format byte size cleanly (KB / MB).
 */
export function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Format structured min/max salary in INR with fallback to string.
 */
export function formatSalaryINR(salaryMin, salaryMax, fallback = '') {
  const min = Number(salaryMin);
  const max = Number(salaryMax);
  const fmt = new Intl.NumberFormat('en-IN');
  if (Number.isFinite(min) && min > 0 && Number.isFinite(max) && max > 0) {
    return `₹${fmt.format(min)} - ₹${fmt.format(max)}`;
  }
  if (Number.isFinite(min) && min > 0) return `From ₹${fmt.format(min)}`;
  if (Number.isFinite(max) && max > 0) return `Up to ₹${fmt.format(max)}`;
  return fallback || 'Competitive Compensation';
}

/**
 * Create a URL-safe slug from company name.
 */
export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'company';
}

/**
 * Normalize array or comma-separated text to clean string array.
 */
export function normalizeStringList(val) {
  if (Array.isArray(val)) return val.map(v => String(v).trim()).filter(Boolean);
  if (typeof val === 'string') return val.split(',').map(v => v.trim()).filter(Boolean);
  return [];
}

/**
 * Check if a resume URL points to a downloadable link vs bare legacy placeholder filename.
 */
export function isDownloadableResumeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/uploads') || url.startsWith('/api/assets/');
}

/**
 * Ensure external URLs have https:// prefix for safe anchor links.
 */
export function normalizeExternalUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}
