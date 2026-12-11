import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Copy,
  Database,
  Edit3,
  ExternalLink,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Upload,
  Users,
  X
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import {
  formatBytes,
  formatProviderLabel,
  normalizeExternalUrl,
  normalizeStringList,
  resolveMediaUrl,
  slugify
} from './recruiterUtils';

const MAX_COMPANY_MEDIA_BYTES = 2 * 1024 * 1024; // 2 MB cap per Storage Plan (1.5 MB/company target)
const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
const COMPANY_SIZE_OPTIONS = [
  '1-50 employees',
  '51-200 employees',
  '201-1,000 employees',
  '1,001-10,000 employees',
  '10,000+ employees'
];

const EMPTY_COMPANY = {
  name: '',
  slug: '',
  tagline: '',
  industry: 'Technology & SaaS',
  size: '51-200 employees',
  website: '',
  location: '',
  culture: '',
  benefits: ['Health & Dental Insurance', 'Flexible Hybrid Schedule', 'Annual Learning Stipend'],
  logoUrl: '',
  bannerUrl: '',
  logoMeta: null,
  bannerMeta: null,
  isVerified: false
};

export const CompanyBrandingTab = ({ companyData, onCompanyUpdated }) => {
  const { verifiedCompanies, currentUser } = useAppState();
  const { addToast } = useToast();

  const buildFormFromCompany = (raw) => {
    if (!raw) return EMPTY_COMPANY;
    const name =
      raw.name ||
      raw.companyName ||
      currentUser?.companyName ||
      currentUser?.company ||
      (currentUser?.companySlug
        ? currentUser.companySlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Your Company');
    const logoProvider = raw.logoMeta?.provider || raw.logoProvider || raw.storageProvider;
    const bannerProvider = raw.bannerMeta?.provider || raw.bannerProvider || raw.storageProvider;
    return {
      ...EMPTY_COMPANY,
      ...raw,
      name,
      slug: raw.slug || slugify(name),
      benefits: normalizeStringList(raw.benefits),
      logoMeta:
        raw.logoMeta ||
        (raw.logoUrl && logoProvider ? { url: raw.logoUrl, provider: logoProvider } : null),
      bannerMeta:
        raw.bannerMeta ||
        (raw.bannerUrl && bannerProvider ? { url: raw.bannerUrl, provider: bannerProvider } : null),
      isVerified: Boolean(raw.isVerified || raw.verified || (verifiedCompanies || []).includes(name))
    };
  };

  const [form, setForm] = useState(() => buildFormFromCompany(companyData));
  const [slugLocked, setSlugLocked] = useState(() => Boolean(companyData?.slug));
  const [benefitInput, setBenefitInput] = useState('');
  const [loading, setLoading] = useState(() => !companyData);
  const [saving, setSaving] = useState(false);
  const [uploadingType, setUploadingType] = useState(null); // 'logo' | 'banner' | null
  const [copiedKey, setCopiedKey] = useState('');

  const hydrateForm = (raw) => {
    if (!raw) return;
    setForm(buildFormFromCompany(raw));
    if (raw.slug) setSlugLocked(true);
  };

  useEffect(() => {
    if (companyData) return;
    let cancelled = false;
    apiRequest('/recruiter/company')
      .then((res) => {
        if (cancelled) return;
        const comp = res?.company || res;
        hydrateForm(comp);
        if (onCompanyUpdated && comp) onCompanyUpdated(comp);
      })
      .catch(() => {
        if (!cancelled) {
          hydrateForm({
            name: currentUser?.companyName || currentUser?.company || 'Jobify Partner Studio',
            tagline: 'Building high-velocity teams with transparent hiring.',
            location: 'Bengaluru, India'
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFieldChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'name' && !slugLocked) {
        next.slug = slugify(value);
      }
      return next;
    });
  };

  const handleAddBenefit = (e) => {
    if (e) e.preventDefault();
    const cleaned = benefitInput.trim();
    if (!cleaned) return;
    if (form.benefits.some((b) => b.toLowerCase() === cleaned.toLowerCase())) {
      setBenefitInput('');
      return;
    }
    setForm((prev) => ({ ...prev, benefits: [...prev.benefits, cleaned] }));
    setBenefitInput('');
  };

  const handleRemoveBenefit = (target) => {
    setForm((prev) => ({
      ...prev,
      benefits: prev.benefits.filter((b) => b !== target)
    }));
  };

  const handleMediaUpload = async (type, file) => {
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      addToast('Please select a PNG, JPG, WebP, or SVG image.', 'error');
      return;
    }
    if (file.size > MAX_COMPANY_MEDIA_BYTES) {
      addToast(
        `File is ${formatBytes(file.size)}. Company ${type} must be <= 2 MB (1.5 MB/company target).`,
        'error'
      );
      return;
    }

    const formData = new FormData();
    formData.append('type', type);
    formData.append('file', file);

    setUploadingType(type);
    try {
      const res = await apiRequest('/recruiter/company/media', {
        method: 'POST',
        body: formData
      });
      const updatedCompany = res?.company || {};
      const returnedUrl =
        res?.url ||
        (type === 'logo' ? updatedCompany.logoUrl || res?.logoUrl : updatedCompany.bannerUrl || res?.bannerUrl);

      const meta = {
        url: returnedUrl,
        provider: res?.storageProvider || res?.provider || updatedCompany[`${type}Provider`] || 'r2',
        sizeBytes: res?.sizeBytes || file.size
      };

      setForm((prev) => ({
        ...prev,
        ...updatedCompany,
        logoUrl: type === 'logo' ? returnedUrl || prev.logoUrl : updatedCompany.logoUrl || prev.logoUrl,
        bannerUrl: type === 'banner' ? returnedUrl || prev.bannerUrl : updatedCompany.bannerUrl || prev.bannerUrl,
        logoMeta: type === 'logo' ? meta : prev.logoMeta,
        bannerMeta: type === 'banner' ? meta : prev.bannerMeta,
        benefits: updatedCompany.benefits ? normalizeStringList(updatedCompany.benefits) : prev.benefits
      }));

      if (onCompanyUpdated) {
        onCompanyUpdated({
          ...form,
          ...updatedCompany,
          [type === 'logo' ? 'logoUrl' : 'bannerUrl']: returnedUrl,
          [type === 'logo' ? 'logoMeta' : 'bannerMeta']: meta
        });
      }
      addToast(
        `Company ${type} uploaded to ${formatProviderLabel(meta.provider)} (${formatBytes(meta.sizeBytes)})!`,
        'success'
      );
    } catch (err) {
      addToast(err.message || `Failed to upload company ${type}.`, 'error');
    } finally {
      setUploadingType(null);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      addToast('Company name is required.', 'error');
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      tagline: form.tagline.trim(),
      industry: form.industry.trim(),
      size: form.size.trim(),
      website: form.website.trim(),
      location: form.location.trim(),
      culture: form.culture.trim(),
      benefits: form.benefits
    };

    try {
      const res = await apiRequest('/recruiter/company', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const updated = res?.company || { ...form, ...payload };
      hydrateForm(updated);
      if (onCompanyUpdated) onCompanyUpdated(updated);
      addToast('Company branding saved and synced to your public Jobify page!', 'success');
    } catch (err) {
      addToast(err.message || 'Could not persist company profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyToClipboard = (key, value) => {
    if (!value || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopiedKey(key);
        addToast('Storage URL copied to clipboard!', 'info');
        setTimeout(() => setCopiedKey(''), 1800);
      })
      .catch(() => {});
  };

  const activeSlug = slugify(form.slug || form.name || 'company');
  const isVerified = Boolean(
    form.isVerified || form.verified || (verifiedCompanies || []).includes(form.name)
  );
  const bannerPreview = resolveMediaUrl(form.bannerUrl);
  const logoPreview = resolveMediaUrl(form.logoUrl);

  if (loading) {
    return (
      <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-10 flex items-center justify-center gap-3 text-xs font-semibold text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
        Loading employer branding profile...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">
      {/* Left: Editor Form & Media Upload */}
      <div className="lg:col-span-7 border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 sm:p-7 shadow-sm flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-brand-500" />
              Employer Branding &amp; Public Page
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize how candidates see your company across Jobify job posts and your public directory page.
            </p>
          </div>
          <Link
            to={`/companies/${activeSlug}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-bold transition-colors"
          >
            View Public Page
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Cloud Object Storage Media Uploaders */}
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-navy-950/60 border border-slate-200/70 dark:border-navy-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-brand-500" />
              Brand Media (URL-Only Object Storage)
            </span>
            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400">
              Max 2 MB / file • 1.5 MB/company MVP plan
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Logo Uploader */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-white">Company Logo</span>
                {form.logoMeta?.provider && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    <Database className="w-2.5 h-2.5" />
                    {formatProviderLabel(form.logoMeta.provider)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-navy-700 bg-slate-50 dark:bg-navy-950 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {logoPreview ? (
                    <img src={logoPreview} alt="Company logo" className="w-full h-full object-contain p-1" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <label className="flex-1 cursor-pointer">
                  <div className="px-3 py-2 rounded-xl border border-dashed border-brand-400/70 hover:border-brand-500 bg-brand-500/5 text-center text-[11px] font-bold text-brand-600 dark:text-brand-400 flex items-center justify-center gap-1.5 transition-colors">
                    {uploadingType === 'logo' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Upload Logo
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg"
                    className="hidden"
                    disabled={uploadingType !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleMediaUpload('logo', file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {form.logoUrl && (
                <div className="flex items-center justify-between gap-2 text-[10px] bg-slate-50 dark:bg-navy-950 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-navy-800">
                  <a
                    href={logoPreview}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-brand-600 dark:text-brand-400 hover:underline font-medium"
                  >
                    {form.logoUrl}
                  </a>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('logo', form.logoUrl)}
                    className="text-slate-400 hover:text-slate-600 flex-shrink-0"
                    title="Copy storage URL"
                  >
                    {copiedKey === 'logo' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              )}
            </div>

            {/* Banner Uploader */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-white">Company Banner</span>
                {form.bannerMeta?.provider && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    <Database className="w-2.5 h-2.5" />
                    {formatProviderLabel(form.bannerMeta.provider)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="w-16 h-12 rounded-xl border border-slate-200 dark:border-navy-700 bg-slate-50 dark:bg-navy-950 flex items-center justify-center overflow-hidden flex-shrink-0">
                  {bannerPreview ? (
                    <img src={bannerPreview} alt="Company banner" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <label className="flex-1 cursor-pointer">
                  <div className="px-3 py-2 rounded-xl border border-dashed border-brand-400/70 hover:border-brand-500 bg-brand-500/5 text-center text-[11px] font-bold text-brand-600 dark:text-brand-400 flex items-center justify-center gap-1.5 transition-colors">
                    {uploadingType === 'banner' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Upload Banner
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg"
                    className="hidden"
                    disabled={uploadingType !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleMediaUpload('banner', file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {form.bannerUrl && (
                <div className="flex items-center justify-between gap-2 text-[10px] bg-slate-50 dark:bg-navy-950 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-navy-800">
                  <a
                    href={bannerPreview}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-brand-600 dark:text-brand-400 hover:underline font-medium"
                  >
                    {form.bannerUrl}
                  </a>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('banner', form.bannerUrl)}
                    className="text-slate-400 hover:text-slate-600 flex-shrink-0"
                    title="Copy storage URL"
                  >
                    {copiedKey === 'banner' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Profile Form */}
        <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Company Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => handleFieldChange('name', e.target.value)}
                placeholder="e.g. Stripe India"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
                required
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Public Page Slug (/companies/{activeSlug})
              </label>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => {
                  setSlugLocked(true);
                  handleFieldChange('slug', e.target.value);
                }}
                placeholder="e.g. stripe-india"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
              Tagline
            </label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => handleFieldChange('tagline', e.target.value)}
              placeholder="e.g. Financial infrastructure for the modern internet"
              className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Industry
              </label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => handleFieldChange('industry', e.target.value)}
                placeholder="e.g. FinTech / SaaS"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Company Size
              </label>
              <select
                value={form.size}
                onChange={(e) => handleFieldChange('size', e.target.value)}
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              >
                {form.size && !COMPANY_SIZE_OPTIONS.includes(form.size) && (
                  <option value={form.size}>{form.size}</option>
                )}
                {COMPANY_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                Headquarters / Location
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => handleFieldChange('location', e.target.value)}
                placeholder="e.g. Pune / Bengaluru"
                className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
              Company Website
            </label>
            <input
              type="text"
              value={form.website}
              onChange={(e) => handleFieldChange('website', e.target.value)}
              placeholder="https://company.com"
              className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
              Company Culture &amp; Engineering Values
            </label>
            <textarea
              rows={3}
              value={form.culture}
              onChange={(e) => handleFieldChange('culture', e.target.value)}
              placeholder="Describe how your teams collaborate, ship products, and mentor talent..."
              className="p-3 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500 resize-y"
            />
          </div>

          {/* Benefits[] Tag Builder */}
          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
              Employee Benefits ({form.benefits.length})
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={benefitInput}
                onChange={(e) => setBenefitInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddBenefit();
                  }
                }}
                placeholder="Add a benefit (e.g. ESOPs, Home Office Stipend)..."
                className="flex-1 p-2.5 bg-slate-50/70 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={handleAddBenefit}
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-navy-800 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {form.benefits.map((benefit) => (
                <span
                  key={benefit}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] font-semibold"
                >
                  {benefit}
                  <button
                    type="button"
                    onClick={() => handleRemoveBenefit(benefit)}
                    className="hover:text-rose-500 transition-colors"
                    aria-label={`Remove ${benefit}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-2 mt-1"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {saving ? 'Saving Profile...' : 'Save Company Branding Profile'}
          </button>
        </form>
      </div>

      {/* Right: Live Public Profile Preview Card */}
      <div className="lg:col-span-5 flex flex-col gap-4 sticky top-24">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-extrabold text-slate-500 dark:text-slate-400 tracking-wider">
            Live Public Page Preview
          </span>
          <Link
            to={`/companies/${activeSlug}`}
            className="text-[11px] font-bold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
          >
            /companies/{activeSlug}
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        <div className="border border-slate-200/80 dark:border-navy-800 bg-white dark:bg-navy-950 rounded-3xl overflow-hidden shadow-xl">
          <div className="h-32 w-full bg-gradient-to-br from-navy-900 via-brand-900 to-slate-900 relative overflow-hidden">
            {bannerPreview && (
              <img src={bannerPreview} alt="Banner preview" className="w-full h-full object-cover" />
            )}
          </div>

          <div className="p-6 space-y-5 -mt-8 relative">
            <div className="flex items-end justify-between gap-3">
              <div className="w-16 h-16 rounded-2xl border-4 border-white dark:border-navy-950 bg-white dark:bg-navy-900 shadow-md flex items-center justify-center overflow-hidden">
                {logoPreview ? (
                  <img src={logoPreview} alt="Logo preview" className="w-full h-full object-contain p-1" />
                ) : (
                  <span className="text-2xl font-black text-brand-600">
                    {(form.name || 'J').charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              {isVerified ? (
                <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified Partner
                </span>
              ) : (
                <span className="bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Pending Admin Verification
                </span>
              )}
            </div>

            <div className="space-y-1">
              <h4 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                {form.name || 'Company Name'}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {form.tagline || 'Add a compelling tagline to introduce your team.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400 pb-4 border-b border-slate-100 dark:border-navy-800">
              {form.industry && <span>{form.industry}</span>}
              {form.size && (
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3 text-brand-500" />
                  {form.size}
                </span>
              )}
              {form.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-brand-500" />
                  {form.location}
                </span>
              )}
              {form.website && (
                <a
                  href={normalizeExternalUrl(form.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <Globe className="w-3 h-3" />
                  {form.website}
                </a>
              )}
            </div>

            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Culture</span>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                {form.culture || 'Describe your mission, team culture, and engineering principles.'}
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Benefits</span>
              <div className="flex flex-wrap gap-1.5">
                {form.benefits.map((b) => (
                  <span
                    key={b}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-navy-900 text-slate-700 dark:text-slate-300 text-[10px] font-semibold"
                  >
                    {b}
                  </span>
                ))}
              </div>
            </div>

            <Link
              to={`/companies/${activeSlug}`}
              className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-navy-700 hover:border-brand-500 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              Open Full Public Company Page
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
