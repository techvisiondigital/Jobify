import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Search, MapPin, DollarSign, Star, Briefcase, Bookmark,
  BookmarkCheck, Sparkles, Compass, Building2, RefreshCw, SlidersHorizontal, X
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { extractSalaryRange, slugifyCompany } from '../components/candidate/candidateUtils';

const NICHES = ['All', 'Engineering', 'Healthcare', 'Design', 'AI & Data', 'Research', 'Finance', 'Operations'];
const WORKPLACES = ['All', 'Remote', 'Hybrid', 'Onsite'];
const EXPERIENCES = ['All', '1-2 Years', '3+ Years', '5+ Years', '7+ Years'];
const SOURCE_TYPES = [
  { id: 'All', label: 'All Sources' },
  { id: 'direct', label: 'Direct Employer' },
  { id: 'partner', label: 'Launch Partner' },
  { id: 'aggregated', label: 'Curated / Aggregated' }
];
const SALARY_BRACKETS = [
  { id: 'all', label: 'Any Salary', min: '', max: '' },
  { id: '0-10l', label: 'Up to ₹10,00,000', min: '', max: '1000000' },
  { id: '10l-15l', label: '₹10,00,000 - ₹15,00,000', min: '1000000', max: '1500000' },
  { id: '15l-22l', label: '₹15,00,000 - ₹22,00,000', min: '1500000', max: '2200000' },
  { id: '22l+', label: '₹22,00,000+', min: '2200000', max: '' }
];

export const JobListingPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const state = useAppState() || {};
  const { jobs: contextJobs = [], appliedJobIds = [], savedJobIds = [], applyToJob, toggleSaveJob } = state;
  const { addToast } = useToast();

  const [viewMode, setViewMode] = useState('all'); // 'all' | 'recommended'
  const [q, setQ] = useState(() => searchParams.get('q') || '');
  const [location, setLocation] = useState(() => searchParams.get('location') || '');
  const [radiusKm, setRadiusKm] = useState(50);
  const [coords, setCoords] = useState(null);
  const [salaryBracket, setSalaryBracket] = useState('all');
  const [customSalaryMin, setCustomSalaryMin] = useState('');
  const [customSalaryMax, setCustomSalaryMax] = useState('');
  const [selectedExp, setSelectedExp] = useState('All');
  const [selectedWorkplace, setSelectedWorkplace] = useState('All');
  const [selectedNiche, setSelectedNiche] = useState(() => searchParams.get('niche') || 'All');
  const [selectedSource, setSelectedSource] = useState('All');
  const [sortBy, setSortBy] = useState('relevance'); // 'relevance' | 'newest' | 'salary_desc' | 'salary_asc'

  const [apiJobs, setApiJobs] = useState(null);
  const [totalJobs, setTotalJobs] = useState(0);
  const [searchEngine, setSearchEngine] = useState('');
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [loading, setLoading] = useState(false);

  const activeBracket = SALARY_BRACKETS.find(b => b.id === salaryBracket) || SALARY_BRACKETS[0];
  const effectiveSalaryMin = customSalaryMin || activeBracket.min;
  const effectiveSalaryMax = customSalaryMax || activeBracket.max;

  const fetchFilteredJobs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (location.trim()) params.set('location', location.trim());
      if (location.trim() || coords) params.set('radiusKm', String(radiusKm));
      if (coords?.lat && coords?.lng) {
        params.set('lat', String(coords.lat));
        params.set('lng', String(coords.lng));
      }
      if (effectiveSalaryMin) params.set('salaryMin', effectiveSalaryMin);
      if (effectiveSalaryMax) params.set('salaryMax', effectiveSalaryMax);
      if (selectedExp !== 'All') params.set('experience', selectedExp);
      if (selectedWorkplace !== 'All') params.set('workplaceType', selectedWorkplace);
      if (selectedNiche !== 'All') params.set('niche', selectedNiche);
      if (selectedSource !== 'All') params.set('sourceType', selectedSource);
      params.set('sortBy', sortBy);

      const res = await apiRequest(`/jobs?${params.toString()}`);
      if (Array.isArray(res?.jobs)) {
        setApiJobs(res.jobs);
        setTotalJobs(res.total ?? res.jobs.length);
        setSearchEngine(res.searchEngine || 'indexed');
      }
    } catch {
      setApiJobs(null);
    } finally {
      setLoading(false);
    }
  }, [
    q,
    location,
    radiusKm,
    coords,
    effectiveSalaryMin,
    effectiveSalaryMax,
    selectedExp,
    selectedWorkplace,
    selectedNiche,
    selectedSource,
    sortBy
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchFilteredJobs();
    }, 220);
    return () => clearTimeout(timer);
  }, [fetchFilteredJobs]);

  useEffect(() => {
    apiRequest('/jobs/recommended')
      .then(res => {
        if (Array.isArray(res?.jobs)) {
          setRecommendedJobs(res.jobs);
        }
      })
      .catch(() => {});
  }, []);

  // Client fallback filtering when backend is offline
  const fallbackFilteredJobs = useMemo(() => {
    const queryLower = q.trim().toLowerCase();
    return contextJobs
      .filter(job => {
        const allSkills = [...(job.mandatorySkills || []), ...(job.optionalSkills || []), ...(job.skills || [])];
        const matchesQ =
          !queryLower ||
          job.title?.toLowerCase().includes(queryLower) ||
          job.company?.toLowerCase().includes(queryLower) ||
          job.location?.toLowerCase().includes(queryLower) ||
          allSkills.some(s => s.toLowerCase().includes(queryLower));

        const matchesLoc =
          !location.trim() ||
          job.location?.toLowerCase().includes(location.trim().toLowerCase()) ||
          job.workplaceType?.toLowerCase() === 'remote';

        const matchesNiche =
          selectedNiche === 'All' ||
          (job.nicheCategory || job.department) === selectedNiche;

        const matchesWp =
          selectedWorkplace === 'All' ||
          (job.workplaceType || '').toLowerCase() === selectedWorkplace.toLowerCase() ||
          (job.location || '').toLowerCase().includes(selectedWorkplace.toLowerCase());

        const matchesExp = selectedExp === 'All' || job.experience === selectedExp;
        const matchesSource = selectedSource === 'All' || (job.sourceType || 'direct') === selectedSource;

        const { min: sMin, max: sMax } = extractSalaryRange(job);
        const matchesMin = !effectiveSalaryMin || sMax === 0 || sMax >= Number(effectiveSalaryMin);
        const matchesMax = !effectiveSalaryMax || sMin === 0 || sMin <= Number(effectiveSalaryMax);

        return matchesQ && matchesLoc && matchesNiche && matchesWp && matchesExp && matchesSource && matchesMin && matchesMax;
      })
      .sort((a, b) => {
        if (sortBy === 'relevance') return (b.aiMatch || 0) - (a.aiMatch || 0);
        if (sortBy === 'newest') return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        if (sortBy === 'salary_desc') return extractSalaryRange(b).max - extractSalaryRange(a).max;
        if (sortBy === 'salary_asc') return extractSalaryRange(a).min - extractSalaryRange(b).min;
        return 0;
      });
  }, [
    contextJobs,
    q,
    location,
    selectedNiche,
    selectedWorkplace,
    selectedExp,
    selectedSource,
    effectiveSalaryMin,
    effectiveSalaryMax,
    sortBy
  ]);

  const baseAllJobs = apiJobs !== null ? apiJobs : fallbackFilteredJobs;
  const displayedRecommended =
    recommendedJobs.length > 0
      ? recommendedJobs
      : contextJobs.slice().sort((a, b) => (b.aiMatch || 0) - (a.aiMatch || 0));

  const displayedJobs = viewMode === 'recommended' ? displayedRecommended : baseAllJobs;

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      addToast('Geolocation is not supported in this browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (!location.trim()) setLocation('Near Me');
        addToast(`Filtering within ${radiusKm} km of your current GPS coordinates.`, 'success');
      },
      () => {
        addToast('Unable to access GPS location. Enter a city manually.', 'info');
      }
    );
  };

  const handleResetFilters = () => {
    setQ('');
    setLocation('');
    setRadiusKm(50);
    setCoords(null);
    setSalaryBracket('all');
    setCustomSalaryMin('');
    setCustomSalaryMax('');
    setSelectedExp('All');
    setSelectedWorkplace('All');
    setSelectedNiche('All');
    setSelectedSource('All');
    setSortBy('relevance');
  };

  const handleApply = async (e, job) => {
    e.stopPropagation();
    if (appliedJobIds.includes(job.id)) {
      addToast('You have already applied to this role.', 'info');
      return;
    }
    if (Array.isArray(job.customScreeningQuestions) && job.customScreeningQuestions.length > 0) {
      navigate(`/jobs/${job.id}?apply=true`);
      return;
    }
    try {
      await applyToJob(job.id, []);
      addToast(`Successfully applied to ${job.title}!`, 'success');
    } catch (err) {
      addToast(err.message || 'Could not submit application.', 'error');
    }
  };

  const handleBookmark = (e, jobId) => {
    e.stopPropagation();
    toggleSaveJob(jobId);
    const saved = savedJobIds.includes(jobId);
    addToast(saved ? 'Removed from saved jobs' : 'Job bookmarked successfully!', 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-6">
      {/* Top Search & Mode Bar */}
      <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder='Exact keyword, role, or boolean e.g. "Java" AND "React"'
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full glass-input pl-11 pr-4 py-3 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative flex-1 sm:w-44">
              <MapPin className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="City (e.g. Delhi, Pune)"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  if (!e.target.value) setCoords(null);
                }}
                className="w-full glass-input pl-9 pr-3 py-3 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>

            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="p-3 glass-input text-xs font-semibold text-slate-700 dark:text-slate-200"
              title="Search radius"
            >
              {[10, 25, 50, 100].map(km => (
                <option key={km} value={km}>{km} km</option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleUseMyLocation}
              className="p-3 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1"
              title="Use my GPS coordinates"
            >
              <Compass className="w-4 h-4 text-brand-500" />
              <span className="hidden xl:inline">Near Me</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="p-3 glass-input text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="relevance">Sort: Relevance & Match</option>
              <option value="newest">Sort: Newest First</option>
              <option value="salary_desc">Sort: Highest Salary</option>
              <option value="salary_asc">Sort: Lowest Salary</option>
            </select>
          </div>
        </div>

        {/* View Toggle & Engine Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-navy-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                viewMode === 'all'
                  ? 'bg-brand-600 text-white shadow'
                  : 'bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300'
              }`}
            >
              All Jobs ({apiJobs !== null ? totalJobs : baseAllJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('recommended')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                viewMode === 'recommended'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Recommended ({displayedRecommended.length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-500" />}
            {searchEngine && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 font-semibold">
                Engine: {searchEngine}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* AI Recommended Strip (when browsing All Jobs) */}
      {viewMode === 'all' && displayedRecommended.length > 0 && (
        <div className="border border-emerald-500/25 bg-emerald-500/5 rounded-3xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              AI Recommended Jobs For Your Profile
            </h3>
            <button
              type="button"
              onClick={() => setViewMode('recommended')}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              View All Recommendations
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {displayedRecommended.slice(0, 3).map(job => {
              const score = job.matchScore ?? job.aiMatch ?? 85;
              return (
                <div
                  key={`rec-${job.id}`}
                  onClick={() => navigate(`/jobs/${job.id}`)}
                  className="p-3.5 rounded-2xl bg-white/80 dark:bg-navy-900/70 border border-slate-200 dark:border-navy-800 hover:border-emerald-500/50 cursor-pointer flex flex-col justify-between gap-2 transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{job.title}</h4>
                      <p className="text-[11px] text-slate-500 truncate">{job.company} • {job.location}</p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex-shrink-0">
                      {score}%
                    </span>
                  </div>
                  {job.matchReason && (
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 line-clamp-2">{job.matchReason}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content: Sidebar + Listings */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {viewMode === 'all' && (
          <aside className="w-full lg:w-72 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col gap-5 flex-shrink-0">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-navy-800 pb-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-brand-500" />
                Jobify Smart Filters
              </h4>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-bold text-brand-500 hover:underline flex items-center gap-0.5"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            </div>

            {/* Micro-Niche / Category */}
            <div className="flex flex-col gap-2">
              <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Micro-Niche / Domain</h5>
              <div className="flex flex-wrap gap-1.5">
                {NICHES.map(niche => (
                  <button
                    key={niche}
                    type="button"
                    onClick={() => setSelectedNiche(niche)}
                    className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-xl border transition-all ${
                      selectedNiche === niche
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'bg-slate-50 dark:bg-navy-950/40 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300 hover:border-brand-500/40'
                    }`}
                  >
                    {niche}
                  </button>
                ))}
              </div>
            </div>

            {/* Salary Brackets */}
            <div className="flex flex-col gap-2">
              <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Salary Bracket (INR)</h5>
              <select
                value={salaryBracket}
                onChange={(e) => {
                  setSalaryBracket(e.target.value);
                  setCustomSalaryMin('');
                  setCustomSalaryMax('');
                }}
                className="p-2.5 glass-input text-xs text-slate-700 dark:text-slate-200"
              >
                {SALARY_BRACKETS.map(b => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <input
                  type="number"
                  placeholder="Min ₹"
                  value={customSalaryMin}
                  onChange={(e) => setCustomSalaryMin(e.target.value)}
                  className="p-2 glass-input text-[11px]"
                />
                <input
                  type="number"
                  placeholder="Max ₹"
                  value={customSalaryMax}
                  onChange={(e) => setCustomSalaryMax(e.target.value)}
                  className="p-2 glass-input text-[11px]"
                />
              </div>
            </div>

            {/* Workplace Mode */}
            <div className="flex flex-col gap-2">
              <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Workplace Type</h5>
              <div className="grid grid-cols-2 gap-1.5">
                {WORKPLACES.map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSelectedWorkplace(mode)}
                    className={`text-xs font-semibold px-3 py-2 rounded-xl border transition-all ${
                      selectedWorkplace === mode
                        ? 'bg-brand-500/10 border-brand-500 text-brand-600 dark:text-brand-400'
                        : 'border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Experience */}
            <div className="flex flex-col gap-2">
              <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Experience Level</h5>
              <select
                value={selectedExp}
                onChange={(e) => setSelectedExp(e.target.value)}
                className="p-2.5 glass-input text-xs text-slate-700 dark:text-slate-200"
              >
                {EXPERIENCES.map(exp => (
                  <option key={exp} value={exp}>{exp === 'All' ? 'All Experiences' : exp}</option>
                ))}
              </select>
            </div>

            {/* Source Type */}
            <div className="flex flex-col gap-2">
              <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Listing Source</h5>
              <select
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="p-2.5 glass-input text-xs text-slate-700 dark:text-slate-200"
              >
                {SOURCE_TYPES.map(src => (
                  <option key={src.id} value={src.id}>{src.label}</option>
                ))}
              </select>
            </div>
          </aside>
        )}

        {/* Listings Content */}
        <div className="flex-1 flex flex-col gap-4 w-full">
          <div className="flex justify-between items-center px-1">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              {viewMode === 'recommended' ? 'Showing AI Recommended roles' : 'Showing'}{' '}
              <span className="text-slate-900 dark:text-white font-bold">{displayedJobs.length}</span> matching positions
            </p>
          </div>

          {displayedJobs.length > 0 ? (
            <div className="grid grid-cols-1 gap-4">
              {displayedJobs.map(job => {
                const applied = appliedJobIds.includes(job.id);
                const saved = savedJobIds.includes(job.id);
                const salaryInfo = extractSalaryRange(job);
                const score = job.matchScore ?? job.aiMatch ?? 80;
                const companySlug = job.companySlug || slugifyCompany(job.company);
                const mandatory = Array.isArray(job.mandatorySkills) && job.mandatorySkills.length > 0
                  ? job.mandatorySkills
                  : job.skills || [];

                return (
                  <div
                    key={job.id}
                    onClick={() => navigate(`/jobs/${job.id}`)}
                    className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 hover:bg-white dark:hover:bg-navy-900 backdrop-blur-xl rounded-3xl p-5 md:p-6 shadow-sm flex flex-col gap-4 md:flex-row md:items-center justify-between hover:border-brand-500/40 cursor-pointer transition-all group"
                  >
                    <div className="flex gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-navy-950 flex items-center justify-center font-extrabold text-lg text-brand-500 border border-slate-200 dark:border-navy-800 flex-shrink-0">
                        {job.logo || job.company?.charAt(0)}
                      </div>
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-brand-500 transition-colors">
                            {job.title}
                          </h4>
                          {job.nicheCategory && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                              {job.nicheCategory}
                            </span>
                          )}
                          {job.sourceType && job.sourceType !== 'direct' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-500 capitalize">
                              {job.sourceType}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/companies/${companySlug}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-bold text-slate-700 dark:text-slate-200 hover:text-brand-500 hover:underline inline-flex items-center gap-1"
                          >
                            <Building2 className="w-3 h-3" />
                            {job.company}
                          </Link>
                          <span>•</span>
                          <span>{job.location}</span>
                          {job.workplaceType && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-navy-950 text-slate-500">
                              {job.workplaceType}
                            </span>
                          )}
                        </p>
                        {job.matchReason && (
                          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                            {job.matchReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 md:gap-6">
                      <div className="flex flex-wrap gap-1.5 max-w-[230px]">
                        {mandatory.slice(0, 4).map(skill => (
                          <span
                            key={skill}
                            className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-800"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-4 justify-between w-full md:w-auto">
                        <div className="flex flex-col items-start md:items-end">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-0.5">
                            <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                            {salaryInfo.display}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold mt-0.5">{job.experience}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold border border-emerald-500/20">
                            <Star className="w-3 h-3 fill-current" />
                            {score}%
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleBookmark(e, job.id)}
                            className={`p-2.5 rounded-xl border transition-colors ${
                              saved
                                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                : 'border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-400'
                            }`}
                          >
                            {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleApply(e, job)}
                            className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-all ${
                              applied
                                ? 'bg-slate-100 dark:bg-navy-800 text-slate-400 border border-slate-200 dark:border-navy-700 cursor-default'
                                : 'bg-brand-600 hover:bg-brand-700 text-white shadow-brand-500/10'
                            }`}
                            disabled={applied}
                          >
                            {applied ? 'Applied' : 'Apply'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="border border-slate-200/70 dark:border-navy-800 bg-white/60 dark:bg-navy-900/30 rounded-3xl p-12 text-center flex flex-col items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-navy-800 flex items-center justify-center text-slate-400">
                <Briefcase className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">No matching jobs found</h4>
                <p className="text-xs text-slate-500 max-w-xs mx-auto mt-1">
                  Try widening your location radius, switching salary brackets, or resetting filters.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                Reset All Filters
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
