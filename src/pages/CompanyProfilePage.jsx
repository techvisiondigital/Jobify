import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Globe,
  HeartHandshake,
  Layers,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppState } from '../context/AppStateContext';
import {
  formatSalaryINR,
  normalizeExternalUrl,
  normalizeStringList,
  resolveMediaUrl,
  slugify
} from '../components/recruiter/recruiterUtils';

/**
 * Public Employer Branding Page rendered at `/companies/:slug`.
 * Loads public branding details, culture, benefits, media URLs, and active jobs.
 */
export const CompanyProfilePage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { jobs: contextJobs, verifiedCompanies } = useAppState();

  const [company, setCompany] = useState(null);
  const [companyJobs, setCompanyJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadCompany = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const res = await apiRequest(`/companies/${encodeURIComponent(slug)}`);
        if (cancelled) return;
        const loadedCompany = res.company || res;
        if (loadedCompany && loadedCompany.name) {
          setCompany(loadedCompany);
          setCompanyJobs(Array.isArray(res.jobs) ? res.jobs : []);
        } else {
          setNotFound(true);
        }
      } catch {
        if (cancelled) return;
        // Graceful fallback against local jobs if API is offline or seeded only in memory
        const targetSlug = slugify(slug);
        const matchingJobs = (contextJobs || []).filter(
          (j) =>
            j.companySlug === targetSlug ||
            slugify(j.company) === targetSlug ||
            String(j.companyId || '') === String(slug)
        );
        if (matchingJobs.length > 0) {
          const sample = matchingJobs[0];
          setCompany({
            name: sample.company,
            slug: targetSlug,
            tagline: `${sample.company} is hiring on Jobify`,
            industry: sample.nicheCategory || sample.department || 'Technology',
            size: 'Growing Team',
            location: sample.location || 'Remote / Hybrid',
            website: `${targetSlug}.com`,
            culture: `${sample.company} builds high-impact products with collaborative, transparent engineering and product teams.`,
            benefits: ['Flexible Work Modes', 'Health & Wellness Coverage', 'Learning & Growth Stipend'],
            isVerified: (verifiedCompanies || []).includes(sample.company)
          });
          setCompanyJobs(matchingJobs);
        } else {
          setNotFound(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadCompany();
    return () => {
      cancelled = true;
    };
  }, [slug, contextJobs, verifiedCompanies]);

  useEffect(() => {
    if (company?.name) {
      document.title = `${company.name} — Careers & Culture | Jobify`;
    } else {
      document.title = 'Company Profile | Jobify';
    }
    return () => {
      document.title = 'Jobify - Smart Career & Recruitment Platform';
    };
  }, [company?.name]);

  const activeJobs = useMemo(
    () => (companyJobs || []).filter((j) => (j.status || 'active').toLowerCase() !== 'closed'),
    [companyJobs]
  );

  const benefitsList = useMemo(
    () => normalizeStringList(company?.benefits),
    [company?.benefits]
  );

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
        <div className="animate-pulse space-y-6">
          <div className="h-56 rounded-3xl bg-slate-200 dark:bg-navy-800" />
          <div className="h-28 rounded-3xl bg-slate-200 dark:bg-navy-800" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-44 rounded-3xl bg-slate-200 dark:bg-navy-800" />
            <div className="h-44 rounded-3xl bg-slate-200 dark:bg-navy-800" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !company) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center flex flex-col items-center gap-5">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-navy-800 flex items-center justify-center text-slate-400">
          <Building2 className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Employer Profile Not Found
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
            We couldn&apos;t locate a company profile for <span className="font-semibold text-slate-700 dark:text-slate-200">&ldquo;{slug}&rdquo;</span> on Jobify.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/jobs')}
            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-colors"
          >
            Browse Open Jobs
          </button>
          <Link
            to="/"
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-navy-900 transition-colors"
          >
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  const bannerSrc = resolveMediaUrl(company.bannerUrl);
  const logoSrc = resolveMediaUrl(company.logoUrl);
  const websiteHref = normalizeExternalUrl(company.website);
  const isVerified = Boolean(
    company.isVerified || company.verified || (verifiedCompanies || []).includes(company.name)
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-8">
      {/* Top navigation strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span>Jobify Employer Directory</span>
          <span>/</span>
          <span className="text-slate-800 dark:text-slate-200 font-bold">{company.name}</span>
        </div>
      </div>

      {/* Hero Banner & Profile Header */}
      <div className="border border-slate-200/80 dark:border-navy-800 bg-white/85 dark:bg-navy-900/60 backdrop-blur-xl rounded-3xl overflow-hidden shadow-sm">
        <div className="relative h-48 sm:h-64 w-full bg-slate-900 overflow-hidden">
          {bannerSrc ? (
            <img
              src={bannerSrc}
              alt={`${company.name} banner`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-navy-900 via-brand-900 to-slate-900 flex items-end justify-end p-6">
              <div className="text-white/10 font-black text-5xl sm:text-7xl tracking-tight select-none">
                {company.name}
              </div>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
        </div>

        <div className="px-6 sm:px-8 pb-8 relative">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="-mt-10 sm:-mt-12 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-4 border-white dark:border-navy-900 bg-white dark:bg-navy-950 shadow-lg flex items-center justify-center overflow-hidden flex-shrink-0">
                {logoSrc ? (
                  <img
                    src={logoSrc}
                    alt={`${company.name} logo`}
                    className="w-full h-full object-contain p-1.5"
                  />
                ) : (
                  <span className="text-3xl font-black text-brand-600 dark:text-brand-400">
                    {company.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="pt-2 sm:pt-3 space-y-1.5 text-left">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    {company.name}
                  </h1>
                  {isVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-bold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verified Partner
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
                      Registered Employer
                    </span>
                  )}
                </div>

                {company.tagline && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 font-medium max-w-2xl">
                    {company.tagline}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
                  {company.industry && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Layers className="w-3.5 h-3.5 text-brand-500" />
                      {company.industry}
                    </span>
                  )}
                  {company.size && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Users className="w-3.5 h-3.5 text-brand-500" />
                      {company.size}
                    </span>
                  )}
                  {company.location && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-brand-500" />
                      {company.location}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {websiteHref && (
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-brand-500 transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-brand-500" />
                  Visit Website
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
              <a
                href="#open-positions"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <Briefcase className="w-3.5 h-3.5" />
                {activeJobs.length} Open {activeJobs.length === 1 ? 'Role' : 'Roles'}
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Culture & Benefits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 border border-slate-200/80 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 sm:p-7 shadow-sm text-left space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Life &amp; Culture at {company.name}
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {company.culture || company.description || `${company.name} fosters an inclusive, high-ownership workplace where builders solve real customer problems.`}
          </p>
        </div>

        <div className="lg:col-span-5 border border-slate-200/80 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 sm:p-7 shadow-sm text-left space-y-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <HeartHandshake className="w-4 h-4" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Employee Benefits &amp; Perks
            </h2>
          </div>
          {benefitsList.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {benefitsList.map((benefit, idx) => (
                <div
                  key={`${benefit}-${idx}`}
                  className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-navy-950/60 border border-slate-200/60 dark:border-navy-800/70"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{benefit}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Benefits information will be shared during interviews.
            </p>
          )}
        </div>
      </div>

      {/* Active Job Listings */}
      <section id="open-positions" className="space-y-4 text-left">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Open Positions at {company.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any opening to view full role requirements, screening questions, and apply on Jobify.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-xs font-bold">
            {activeJobs.length} Active {activeJobs.length === 1 ? 'Listing' : 'Listings'}
          </span>
        </div>

        {activeJobs.length === 0 ? (
          <div className="border border-dashed border-slate-300 dark:border-navy-700 rounded-3xl p-10 text-center bg-white/50 dark:bg-navy-900/30">
            <Briefcase className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              No open roles right now
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Check back soon or browse similar employers on the Jobify job board.
            </p>
            <Link
              to="/jobs"
              className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 transition-colors"
            >
              Explore All Jobs
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {activeJobs.map((job) => {
              const mandatory = normalizeStringList(
                job.mandatorySkills?.length ? job.mandatorySkills : job.skills
              );
              const optional = normalizeStringList(job.optionalSkills);
              const salaryText = formatSalaryINR(job.salaryMin, job.salaryMax, job.salary);
              return (
                <Link
                  key={job.id}
                  to={`/jobs/${job.id}`}
                  className="group border border-slate-200/80 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 hover:border-brand-500/60 dark:hover:border-brand-400/50 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                          {job.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {job.nicheCategory || job.department || 'General'}
                          </span>
                          <span>•</span>
                          <span className="capitalize">{job.workplaceType || 'Hybrid'}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {job.location}
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex-shrink-0">
                        {job.experienceLevel || job.experience || 'Open'}
                      </span>
                    </div>

                    <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                      {salaryText}
                    </p>

                    {job.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {job.description}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {mandatory.slice(0, 4).map((skill) => (
                        <span
                          key={`m-${skill}`}
                          className="px-2.5 py-0.5 rounded-lg bg-brand-500/10 text-brand-700 dark:text-brand-300 text-[10px] font-bold"
                        >
                          {skill}
                        </span>
                      ))}
                      {optional.slice(0, 2).map((skill) => (
                        <span
                          key={`o-${skill}`}
                          className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold"
                        >
                          +{skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-navy-800 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {job.postedTime || 'Recently posted'}
                      </span>
                      {(job.sourceType === 'partner' || job.sourceType === 'aggregated') && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold capitalize">
                          {job.sourceType}
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 font-bold text-brand-600 dark:text-brand-400 group-hover:translate-x-0.5 transition-transform">
                      View Role &amp; Apply
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default CompanyProfilePage;
