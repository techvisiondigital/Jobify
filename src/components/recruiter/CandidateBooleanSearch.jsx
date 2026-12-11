import { PrivateDownload } from '../PrivateDownload';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  Filter,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Video,
  X
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import {
  formatProviderLabel,
  formatSalaryINR,
  isDownloadableResumeUrl,
  normalizeStringList,
  resolveMediaUrl
} from './recruiterUtils';

const BOOLEAN_CHIPS = [
  '"Java" AND "React" AND Pune',
  '("Python" OR "Go") NOT Intern',
  '"Design Systems" AND Figma',
  'React AND TypeScript NOT Junior'
];

const extractHighlightTerms = (query) => {
  if (!query) return [];
  return query
    .replace(/[()"]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['AND', 'OR', 'NOT'].includes(w.toUpperCase()) && w.length > 1)
    .slice(0, 6);
};

export const CandidateBooleanSearch = ({
  onShortlistCandidate,
  onInterviewScheduled
}) => {
  const { addToast } = useToast();

  const [query, setQuery] = useState('');
  const [experienceMin, setExperienceMin] = useState('');
  const [location, setLocation] = useState('');
  const [workPreference, setWorkPreference] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [searchEngine, setSearchEngine] = useState('Boolean Index');
  const [loading, setLoading] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Side-by-side comparison state (max 2)
  const [compareIds, setCompareIds] = useState([]);

  // Quick invite modal state
  const [inviteTarget, setInviteTarget] = useState(null);
  const [inviteRole, setInviteRole] = useState('');
  const [inviteDate, setInviteDate] = useState('');
  const [inviteTime, setInviteTime] = useState('');
  const [inviting, setInviting] = useState(false);
  const [invitedRoomPath, setInvitedRoomPath] = useState('');

  const buildSearchEndpoint = (overrides = {}) => {
    const activeQ = overrides.q !== undefined ? overrides.q : query;
    const activeExp = overrides.experienceMin !== undefined ? overrides.experienceMin : experienceMin;
    const activeLoc = overrides.location !== undefined ? overrides.location : location;
    const activeWork = overrides.workPreference !== undefined ? overrides.workPreference : workPreference;
    const activeVerified = overrides.verifiedOnly !== undefined ? overrides.verifiedOnly : verifiedOnly;

    const params = new URLSearchParams();
    if (activeQ.trim()) params.set('q', activeQ.trim());
    if (activeExp) params.set('experienceMin', activeExp);
    if (activeLoc.trim()) params.set('location', activeLoc.trim());
    if (activeWork) params.set('workPreference', activeWork);
    if (activeVerified) params.set('verifiedOnly', 'true');
    const qs = params.toString();
    return qs ? `/recruiter/candidates/search?${qs}` : '/recruiter/candidates/search';
  };

  const applySearchResult = (res) => {
    const list = res?.candidates || res?.results || (Array.isArray(res) ? res : []);
    setResults(list);
    setTotalCount(res?.total ?? list.length);
    if (res?.searchEngine) setSearchEngine(res.searchEngine);
    setCompareIds((prev) => prev.filter((id) => list.some((c) => c.id === id)));
    setSearchError('');
    setHasSearched(true);
  };

  const runSearch = async (overrideQuery, overrides = {}) => {
    const mergedOverrides =
      overrideQuery !== undefined ? { ...overrides, q: overrideQuery } : overrides;
    setLoading(true);
    setSearchError('');
    try {
      const res = await apiRequest(buildSearchEndpoint(mergedOverrides));
      applySearchResult(res);
    } catch (err) {
      setHasSearched(true);
      setSearchError(err.message || 'Boolean search failed.');
      addToast(err.message || 'Boolean search failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiRequest('/recruiter/candidates/search')
      .then((res) => {
        if (!cancelled) applySearchResult(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setSearchError(err?.message || '');
          setHasSearched(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleResetFilters = () => {
    setQuery('');
    setExperienceMin('');
    setLocation('');
    setWorkPreference('');
    setVerifiedOnly(false);
    runSearch('', {
      q: '',
      experienceMin: '',
      location: '',
      workPreference: '',
      verifiedOnly: false
    });
  };

  const handleChipClick = (chip) => {
    setQuery(chip);
    runSearch(chip);
  };

  const toggleCompare = (candId) => {
    setCompareIds((prev) => {
      if (prev.includes(candId)) return prev.filter((id) => id !== candId);
      if (prev.length >= 2) {
        addToast('You can compare up to 2 candidates side-by-side.', 'info');
        return prev;
      }
      return [...prev, candId];
    });
  };

  const handleShortlist = async (cand) => {
    if (onShortlistCandidate) {
      const ok = await onShortlistCandidate(cand);
      if (ok === false) return;
    } else {
      try {
        await apiRequest(`/recruiter/candidates/${encodeURIComponent(cand.id)}/stage`, {
          method: 'PATCH',
          body: JSON.stringify({ stage: 'Shortlisted' })
        });
        addToast(`${cand.name} shortlisted!`, 'success');
      } catch (err) {
        addToast(err.message || 'Could not shortlist candidate.', 'error');
        return;
      }
    }
    setResults((prev) =>
      prev.map((c) => (c.id === cand.id ? { ...c, stage: 'Shortlisted' } : c))
    );
  };

  const openInviteModal = (cand) => {
    setInviteTarget(cand);
    setInviteRole(cand.title || 'Technical Screening');
    setInviteDate('');
    setInviteTime('');
    setInvitedRoomPath('');
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteTarget || !inviteRole.trim() || !inviteDate || !inviteTime) return;
    setInviting(true);
    try {
      const res = await apiRequest('/recruiter/interviews', {
        method: 'POST',
        body: JSON.stringify({
          candidateId: inviteTarget.id,
          candidateName: inviteTarget.name,
          candidateEmail: inviteTarget.email,
          role: inviteRole.trim(),
          date: inviteDate,
          time: inviteTime,
          mode: 'webrtc'
        })
      });
      const interview = res?.interview || res;
      if (onInterviewScheduled && interview) onInterviewScheduled(interview);
      const roomId = interview?.roomId || interview?.id;
      const roomPath = roomId ? `/interviews/${roomId}` : '';
      setInvitedRoomPath(roomPath);
      addToast(`Interview invite & WebRTC link sent to ${inviteTarget.name}!`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to schedule interview.', 'error');
    } finally {
      setInviting(false);
    }
  };

  const queryTerms = extractHighlightTerms(query);

  return (
    <div className="flex flex-col gap-6 text-left">
      {/* Search Console */}
      <div className="border border-slate-200/70 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-brand-500" />
              Passive Candidate Database — Boolean Search
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Query the entire passive talent pool using <code className="font-mono text-brand-600 dark:text-brand-400">AND</code>,{' '}
              <code className="font-mono text-brand-600 dark:text-brand-400">OR</code>,{' '}
              <code className="font-mono text-brand-600 dark:text-brand-400">NOT</code>, quotes <code className="font-mono">&quot;...&quot;</code>, and parentheses.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[11px] font-bold">
            <Database className="w-3.5 h-3.5" />
            {searchEngine}
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='e.g. "Java" AND "React" AND Pune  or  ("Python" OR "Go") NOT Intern'
                className="w-full pl-10 pr-4 py-3 bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Run Boolean Search
            </button>
          </div>

          {/* Syntax Helper Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Try queries:
              </span>
              {BOOLEAN_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleChipClick(chip)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-navy-800 hover:bg-brand-500/15 hover:text-brand-600 dark:hover:text-brand-300 text-[11px] font-mono text-slate-600 dark:text-slate-300 transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
            {(query || experienceMin || location || workPreference || verifiedOnly) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-bold text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Clear Filters
              </button>
            )}
          </div>

          {/* Facet Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-navy-800">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Filter className="w-3 h-3" /> Min Experience
              </label>
              <select
                value={experienceMin}
                onChange={(e) => {
                  const val = e.target.value;
                  setExperienceMin(val);
                  runSearch(undefined, { experienceMin: val });
                }}
                className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
              >
                <option value="">Any Experience</option>
                <option value="1">1+ Years</option>
                <option value="3">3+ Years</option>
                <option value="5">5+ Years</option>
                <option value="8">8+ Years</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                Location / City
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Pune, Delhi, Bengaluru"
                className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                Work Mode Preference
              </label>
              <select
                value={workPreference}
                onChange={(e) => {
                  const val = e.target.value;
                  setWorkPreference(val);
                  runSearch(undefined, { workPreference: val });
                }}
                className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
              >
                <option value="">All Work Modes</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">Onsite</option>
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setVerifiedOnly(checked);
                    runSearch(undefined, { verifiedOnly: checked });
                  }}
                  className="accent-brand-600 rounded"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Verified Skills Only
                </span>
              </label>
            </div>
          </div>
        </form>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
          {loading
            ? 'Querying passive candidate database...'
            : `${totalCount} matching candidate${totalCount === 1 ? '' : 's'} found`}
        </p>
        {compareIds.length > 0 && (
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
          >
            Clear Comparison ({compareIds.length}/2)
          </button>
        )}
      </div>

      {/* Side-by-Side Comparison View (when 2 candidates selected) */}
      {compareIds.length === 2 && (
        <div className="border border-brand-300/70 dark:border-brand-500/30 bg-brand-50/40 dark:bg-brand-950/15 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-brand-500" />
              Side-by-Side Candidate Comparison
            </h4>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-bold text-slate-500 hover:text-slate-700"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {compareIds.map((id) => {
              const cand = results.find((c) => c.id === id);
              if (!cand) return null;
              return (
                <div
                  key={id}
                  className="p-4 rounded-2xl bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={
                        resolveMediaUrl(cand.avatar || cand.avatarUrl) ||
                        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'
                      }
                      alt={cand.name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">{cand.name}</p>
                      <p className="text-[11px] text-slate-500">{cand.title}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-navy-900">
                      <span className="text-slate-400">Experience</span>
                      <p className="font-bold text-slate-800 dark:text-white">{cand.experience || 'N/A'}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-navy-900">
                      <span className="text-slate-400">Work Mode</span>
                      <p className="font-bold capitalize text-slate-800 dark:text-white">{cand.workPreference || 'Flexible'}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {normalizeStringList(cand.skills).map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-800 text-[10px] font-semibold">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Candidate Result Cards */}
      {!loading && searchError && results.length === 0 ? (
        <div className="border border-amber-300/70 dark:border-amber-500/30 rounded-3xl p-8 text-center bg-amber-500/5 space-y-2">
          <Search className="w-7 h-7 text-amber-500 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Recruiter Authorization Required or Search Unavailable
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">{searchError}</p>
        </div>
      ) : !loading && hasSearched && results.length === 0 ? (
        <div className="border border-dashed border-slate-300 dark:border-navy-700 rounded-3xl p-10 text-center bg-white/50 dark:bg-navy-900/30 space-y-2">
          <Search className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No passive candidates matched this boolean expression
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try relaxing `NOT` exclusions, broadening `OR` terms, or clearing location/verified filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {results.map((cand) => {
            const badges = normalizeStringList(cand.verifiedBadges);
            const skills = normalizeStringList(cand.skills);
            const snippets = Array.isArray(cand.matchSnippets) && cand.matchSnippets.length > 0
              ? cand.matchSnippets
              : queryTerms.length > 0
                ? [
                    `Matched skills/keywords: ${skills
                      .filter((s) => queryTerms.some((t) => s.toLowerCase().includes(t.toLowerCase())))
                      .join(', ') || cand.title}`
                  ]
                : [];
            const isCompared = compareIds.includes(cand.id);
            const isShortlisted = cand.stage === 'Shortlisted';

            return (
              <div
                key={cand.id || cand.email}
                className="border border-slate-200/80 dark:border-navy-800 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={
                          resolveMediaUrl(cand.avatar || cand.avatarUrl) ||
                          'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120'
                        }
                        alt={cand.name}
                        className="w-11 h-11 rounded-2xl object-cover flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {cand.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {cand.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-brand-500" />
                            {cand.location || 'Remote'}
                          </span>
                          <span>•</span>
                          <span>{cand.experience || `${cand.experienceYears || 0} Years`}</span>
                          {cand.workPreference && (
                            <>
                              <span>•</span>
                              <span className="capitalize font-semibold text-slate-700 dark:text-slate-300">
                                {cand.workPreference}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 cursor-pointer flex-shrink-0">
                      <input
                        type="checkbox"
                        checked={isCompared}
                        onChange={() => toggleCompare(cand.id)}
                        className="accent-brand-600 rounded"
                      />
                      Compare
                    </label>
                  </div>

                  {/* Expected Salary / Passive indicator */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {cand.expectedSalary && (
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-300 font-semibold">
                        Expected: {formatSalaryINR(cand.expectedSalary, null)}
                      </span>
                    )}
                    {cand.searchable !== false && (
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
                        Open to Sourcing
                      </span>
                    )}
                    {cand.atsScore && (
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold">
                        {cand.atsScore}% Profile Score
                      </span>
                    )}
                  </div>

                  {/* Match Snippets */}
                  {snippets.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                      {snippets.map((snippet, idx) => (
                        <p key={idx} className="leading-relaxed">
                          <span className="font-bold text-amber-700 dark:text-amber-400">Match: </span>
                          {snippet}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Verified Badges & Skills */}
                  <div className="flex flex-wrap gap-1.5">
                    {badges.map((b) => (
                      <span
                        key={b}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold"
                      >
                        <Award className="w-3 h-3" />
                        {b}
                      </span>
                    ))}
                    {skills.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-navy-800 flex flex-wrap items-center gap-2">
                  {isDownloadableResumeUrl(cand.resumeUrl) && (
                    <PrivateDownload reference={cand.resumeUrl}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-navy-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-brand-500"
                    >
                      <FileText className="w-3.5 h-3.5 text-brand-500" />
                      Resume
                      {(cand.resumeStorageProvider || cand.resumeProvider) && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          {formatProviderLabel(cand.resumeStorageProvider || cand.resumeProvider)}
                        </span>
                      )}
                      <ExternalLink className="w-3 h-3" />
                    </PrivateDownload>
                  )}

                  <button
                    type="button"
                    onClick={() => handleShortlist(cand)}
                    disabled={isShortlisted}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                      isShortlisted
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {isShortlisted ? <CheckCircle2 className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    {isShortlisted ? 'Shortlisted' : 'Shortlist'}
                  </button>

                  <button
                    type="button"
                    onClick={() => openInviteModal(cand)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold ml-auto"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Invite to Interview
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Interview Invite Modal */}
      {inviteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-brand-500" />
                  Invite {inviteTarget.name} to Interview
                </h4>
                <p className="text-[11px] text-slate-500">
                  Creates a Jobify WebRTC interview room and sends Email/SMS invite.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendInvite} className="space-y-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Role / Round</label>
                <input
                  type="text"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Date</label>
                  <input
                    type="date"
                    value={inviteDate}
                    onChange={(e) => setInviteDate(e.target.value)}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Time</label>
                  <input
                    type="time"
                    value={inviteTime}
                    onChange={(e) => setInviteTime(e.target.value)}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-xs outline-none focus:border-brand-500"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={inviting}
                className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                {inviting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Send Invite &amp; Create WebRTC Room
              </button>
            </form>

            {invitedRoomPath && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-xs">
                <Link to={invitedRoomPath} className="font-bold text-emerald-700 dark:text-emerald-300 hover:underline flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Open {invitedRoomPath}
                </Link>
                <button
                  type="button"
                  onClick={() => setInviteTarget(null)}
                  className="text-[11px] font-bold text-slate-500"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
