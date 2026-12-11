import { Client } from '@elastic/elasticsearch';
import { list } from '../data/store.js';

const INDEX_PREFIX = (process.env.ELASTICSEARCH_INDEX_PREFIX || 'jobify').trim().toLowerCase();
const JOBS_INDEX = `${INDEX_PREFIX}_jobs`;
const CANDIDATES_INDEX = `${INDEX_PREFIX}_candidates`;

const CITY_COORDS = {
  delhi: { lat: 28.6139, lng: 77.209 },
  'new delhi': { lat: 28.6139, lng: 77.209 },
  ncr: { lat: 28.6139, lng: 77.209 },
  pune: { lat: 18.5204, lng: 73.8567 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  'san francisco': { lat: 37.7749, lng: -122.4194 },
  'new york': { lat: 40.7128, lng: -74.006 },
  'mountain view': { lat: 37.3861, lng: -122.0839 },
  'los gatos': { lat: 37.2358, lng: -121.9624 },
  'menlo park': { lat: 37.453, lng: -122.1817 }
};

const STOP_WORDS = new Set([
  'with',
  'in',
  'at',
  'for',
  'of',
  'the',
  'a',
  'an',
  'experience',
  'years',
  'year',
  'yrs',
  'yr',
  'developer',
  'engineer',
  'looking'
]);

let esClient = null;
let esChecked = false;
let esConnected = false;

function getEsClient() {
  const url = process.env.ELASTICSEARCH_URL?.trim();
  if (!url) return null;
  if (!esClient) {
    const opts = { node: url };
    if (process.env.ELASTICSEARCH_API_KEY?.trim()) {
      opts.auth = { apiKey: process.env.ELASTICSEARCH_API_KEY.trim() };
    }
    esClient = new Client(opts);
  }
  return esClient;
}

async function checkEsConnection() {
  const client = getEsClient();
  if (!client) {
    esConnected = false;
    return false;
  }
  if (esChecked && esConnected) return true;
  try {
    await client.ping({}, { requestTimeout: 2500 });
    esConnected = true;
    esChecked = true;
    return true;
  } catch {
    esConnected = false;
    esChecked = true;
    return false;
  }
}

export async function getSearchStatus() {
  const urlConfigured = Boolean(process.env.ELASTICSEARCH_URL?.trim());
  const connected = urlConfigured ? await checkEsConnection() : false;
  return {
    engine: connected ? 'elasticsearch' : 'local-indexed',
    connected,
    urlConfigured,
    indices: [JOBS_INDEX, CANDIDATES_INDEX]
  };
}

export async function ensureIndices() {
  const connected = await checkEsConnection();
  if (!connected) return false;
  const client = getEsClient();

  const definitions = [
    {
      index: JOBS_INDEX,
      mappings: {
        properties: {
          id: { type: 'keyword' },
          title: { type: 'text', fields: { keyword: { type: 'keyword' } } },
          company: { type: 'text', fields: { keyword: { type: 'keyword' } } },
          department: { type: 'keyword' },
          nicheCategory: { type: 'keyword' },
          workplaceType: { type: 'keyword' },
          sourceType: { type: 'keyword' },
          location: { type: 'text' },
          coordinates: { type: 'geo_point' },
          salaryMin: { type: 'integer' },
          salaryMax: { type: 'integer' },
          experienceMinYears: { type: 'integer' },
          skills: { type: 'text', fields: { keyword: { type: 'keyword' } } },
          mandatorySkills: { type: 'keyword' },
          optionalSkills: { type: 'keyword' },
          description: { type: 'text' },
          status: { type: 'keyword' },
          createdAt: { type: 'date' }
        }
      }
    },
    {
      index: CANDIDATES_INDEX,
      mappings: {
        properties: {
          id: { type: 'keyword' },
          userId: { type: 'keyword' },
          name: { type: 'text' },
          title: { type: 'text' },
          bio: { type: 'text' },
          skills: { type: 'text', fields: { keyword: { type: 'keyword' } } },
          verifiedBadges: { type: 'keyword' },
          location: { type: 'text' },
          coordinates: { type: 'geo_point' },
          workPreference: { type: 'keyword' },
          experienceYears: { type: 'float' },
          expectedSalary: { type: 'integer' },
          searchable: { type: 'boolean' },
          searchableText: { type: 'text' }
        }
      }
    }
  ];

  for (const def of definitions) {
    const exists = await client.indices.exists({ index: def.index });
    if (!exists) {
      await client.indices.create({ index: def.index, mappings: def.mappings });
    }
  }
  return true;
}

export async function indexJob(job) {
  if (!job?.id) return false;
  const connected = await checkEsConnection();
  if (!connected) return false;
  await ensureIndices();
  const doc = {
    ...job,
    coordinates:
      typeof job.lat === 'number' && typeof job.lng === 'number'
        ? { lat: job.lat, lon: job.lng }
        : undefined
  };
  await getEsClient().index({ index: JOBS_INDEX, id: job.id, document: doc, refresh: 'wait_for' });
  return true;
}

export async function removeJobFromIndex(jobId) {
  if (!jobId) return false;
  const connected = await checkEsConnection();
  if (!connected) return false;
  await getEsClient().delete({ index: JOBS_INDEX, id: jobId }).catch(() => {});
  return true;
}

function buildCandidateSearchText(profile) {
  const rb = profile.resumeBuilderData || {};
  const expText = Array.isArray(rb.experience)
    ? rb.experience.map(e => `${e.role || ''} ${e.company || ''} ${e.desc || ''}`).join(' ')
    : '';
  const eduText = Array.isArray(rb.education)
    ? rb.education.map(e => `${e.degree || ''} ${e.college || ''}`).join(' ')
    : '';
  return [
    profile.name,
    profile.title,
    profile.bio,
    profile.location || profile.preferredLocation,
    profile.workPreference,
    ...(profile.skills || []),
    ...(profile.verifiedBadges || []),
    expText,
    eduText
  ]
    .filter(Boolean)
    .join(' ');
}

export async function indexCandidate(candidate) {
  if (!candidate?.id) return false;
  const connected = await checkEsConnection();
  if (!connected) return false;
  await ensureIndices();
  const doc = {
    ...candidate,
    searchableText: buildCandidateSearchText(candidate),
    coordinates:
      typeof candidate.lat === 'number' && typeof candidate.lng === 'number'
        ? { lat: candidate.lat, lon: candidate.lng }
        : undefined
  };
  await getEsClient().index({
    index: CANDIDATES_INDEX,
    id: candidate.id,
    document: doc,
    refresh: 'wait_for'
  });
  return true;
}

export async function removeCandidateFromIndex(id) {
  if (!id) return false;
  const connected = await checkEsConnection();
  if (!connected) return false;
  await getEsClient().delete({ index: CANDIDATES_INDEX, id }).catch(() => {});
  return true;
}

export async function reindexAll() {
  const [jobs, profiles] = await Promise.all([list('jobs'), list('candidate_profiles')]);
  const activeJobs = jobs.filter(j => (j.status || 'active') === 'active');
  const connected = await checkEsConnection();

  if (connected) {
    await ensureIndices();
    const client = getEsClient();
    for (const job of activeJobs) {
      await indexJob(job);
    }
    for (const prof of profiles) {
      await indexCandidate(prof);
    }
    await client.indices.refresh({ index: `${JOBS_INDEX},${CANDIDATES_INDEX}` }).catch(() => {});
  }

  return {
    engine: connected ? 'elasticsearch' : 'local-indexed',
    indexedJobs: activeJobs.length,
    indexedCandidates: profiles.length
  };
}

// ------------------------------------------------------------------
// Geo & Numeric Helpers
// ------------------------------------------------------------------
function resolveCoords(locationText, lat, lng) {
  if (lat !== undefined && lng !== undefined && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))) {
    return { lat: Number(lat), lng: Number(lng) };
  }
  const clean = String(locationText || '').trim().toLowerCase();
  if (!clean) return null;
  for (const [city, coords] of Object.entries(CITY_COORDS)) {
    if (clean.includes(city)) return coords;
  }
  return null;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = deg => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function parseSalaryBounds(job) {
  if (typeof job.salaryMin === 'number' && job.salaryMin > 0) {
    return { min: job.salaryMin, max: Number(job.salaryMax || job.salaryMin) };
  }
  const matches = String(job.salary || '').match(/[\d,]+/g) || [];
  const nums = matches.map(m => parseInt(m.replace(/,/g, ''), 10)).filter(n => !Number.isNaN(n));
  if (nums.length === 0) return { min: 0, max: 0 };
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

function parseExperienceYears(val) {
  if (typeof val === 'number') return val;
  const match = String(val || '').match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

// ------------------------------------------------------------------
// Boolean Query AST Parser (AND / OR / NOT / "exact phrase" / (...))
// ------------------------------------------------------------------
function tokenizeBoolean(input) {
  const tokens = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: ch });
      i++;
      continue;
    }
    if (ch === '"') {
      i++;
      let phrase = '';
      while (i < input.length && input[i] !== '"') {
        phrase += input[i++];
      }
      if (input[i] === '"') i++;
      if (phrase.trim()) tokens.push({ type: 'TERM', value: phrase.trim().toLowerCase(), exact: true });
      continue;
    }
    let word = '';
    while (i < input.length && !/[\s()]/.test(input[i])) {
      word += input[i++];
    }
    if (word === 'AND' || word === 'OR' || word === 'NOT') {
      tokens.push({ type: word });
    } else if (word.startsWith('-') && word.length > 1) {
      tokens.push({ type: 'NOT' });
      tokens.push({ type: 'TERM', value: word.slice(1).toLowerCase(), exact: false });
    } else {
      tokens.push({ type: 'TERM', value: word.toLowerCase(), exact: false });
    }
  }
  return tokens;
}

function parseBooleanExpression(rawQuery) {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return { ast: null, hasExplicitBoolean: false, extractedExpYears: null };

  const hasExplicitBoolean = /\b(AND|OR|NOT)\b|"|\(|\)|(?:^|\s)-\w/.test(trimmed);
  let extractedExpYears = null;

  let tokens = tokenizeBoolean(trimmed);
  if (!hasExplicitBoolean) {
    // Handle natural query phrases like "Java developer with React and 5 years experience in Pune"
    const expMatch = trimmed.match(/(\d+)\s*\+?\s*(?:years?|yrs?)/i);
    if (expMatch) {
      extractedExpYears = parseInt(expMatch[1], 10);
    }
    tokens = tokens.filter(t => {
      if (t.type !== 'TERM') return true;
      if (STOP_WORDS.has(t.value)) return false;
      if (/^\d+\+?$/.test(t.value) && extractedExpYears !== null) return false;
      return true;
    });
  }

  if (tokens.length === 0) return { ast: null, hasExplicitBoolean, extractedExpYears };

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === 'OR') {
      consume();
      const right = parseAnd();
      if (left && right) left = { op: 'OR', left, right };
    }
    return left;
  }

  function parseAnd() {
    let left = parseNot();
    while (peek() && peek().type !== 'OR' && peek().type !== ')') {
      if (peek().type === 'AND') consume();
      const right = parseNot();
      if (left && right) left = { op: 'AND', left, right };
      else break;
    }
    return left;
  }

  function parseNot() {
    if (peek()?.type === 'NOT') {
      consume();
      const child = parsePrimary();
      return child ? { op: 'NOT', child } : null;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === '(') {
      consume();
      const inner = parseOr();
      if (peek()?.type === ')') consume();
      return inner;
    }
    if (tok.type === 'TERM') {
      consume();
      return { op: 'TERM', value: tok.value, exact: tok.exact };
    }
    consume();
    return null;
  }

  return { ast: parseOr(), hasExplicitBoolean, extractedExpYears };
}

function evalBooleanAst(ast, haystackLower) {
  if (!ast) return true;
  switch (ast.op) {
    case 'AND':
      return evalBooleanAst(ast.left, haystackLower) && evalBooleanAst(ast.right, haystackLower);
    case 'OR':
      return evalBooleanAst(ast.left, haystackLower) || evalBooleanAst(ast.right, haystackLower);
    case 'NOT':
      return !evalBooleanAst(ast.child, haystackLower);
    case 'TERM':
      if (ast.exact) {
        const escaped = ast.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|\\W)${escaped}($|\\W)`, 'i').test(haystackLower);
      }
      return haystackLower.includes(ast.value);
    default:
      return true;
  }
}

function buildFacets(items, fields) {
  const facets = {};
  for (const field of fields) {
    const counts = {};
    for (const item of items) {
      const val = item[field];
      if (Array.isArray(val)) {
        for (const v of val) {
          if (v) counts[v] = (counts[v] || 0) + 1;
        }
      } else if (val) {
        counts[val] = (counts[val] || 0) + 1;
      }
    }
    facets[field] = Object.entries(counts)
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  }
  return facets;
}

/**
 * Multi-faceted Job Search (Elasticsearch with local indexed AST + geo-radius fallback).
 */
export async function searchJobs(params = {}) {
  const {
    q = '',
    search = '',
    location = '',
    radiusKm,
    lat,
    lng,
    salaryMin,
    salaryMax,
    experience = 'All',
    workplaceType = 'All',
    workplace = 'All',
    niche = 'All',
    nicheCategory,
    department = 'All',
    sourceType = 'All',
    skills = [],
    sortBy = 'match',
    page = 1,
    limit = 20
  } = params;

  const queryText = (q || search || '').trim();
  const effectiveWorkplace = workplaceType !== 'All' ? workplaceType : workplace;
  const effectiveNiche = nicheCategory && nicheCategory !== 'All' ? nicheCategory : niche;
  const parsedRadius = radiusKm ? Number(radiusKm) : null;
  const originCoords = resolveCoords(location, lat, lng);

  const status = await getSearchStatus();
  let jobs = (await list('jobs')).filter(j => (j.status || 'active') === 'active' && !j.isFlagged);

  // If Elasticsearch is connected, run primary query against ES to narrow & score IDs
  let esMatchedScores = null;
  if (status.connected) {
    try {
      const must = [{ term: { status: 'active' } }];
      const filter = [];
      if (queryText) {
        must.push({
          simple_query_string: {
            query: queryText,
            fields: ['title^3', 'company^2', 'skills^2', 'description', 'location'],
            default_operator: 'and'
          }
        });
      }
      if (department !== 'All') filter.push({ term: { department } });
      if (effectiveNiche !== 'All') filter.push({ term: { nicheCategory: effectiveNiche } });
      if (effectiveWorkplace !== 'All') filter.push({ term: { workplaceType: effectiveWorkplace.toLowerCase() } });
      if (sourceType !== 'All') filter.push({ term: { sourceType } });
      if (salaryMin) filter.push({ range: { salaryMax: { gte: Number(salaryMin) } } });
      if (salaryMax) filter.push({ range: { salaryMin: { lte: Number(salaryMax) } } });
      if (parsedRadius && originCoords) {
        filter.push({
          geo_distance: {
            distance: `${parsedRadius}km`,
            coordinates: { lat: originCoords.lat, lon: originCoords.lng }
          }
        });
      }

      const esRes = await getEsClient().search({
        index: JOBS_INDEX,
        size: 500,
        query: { bool: { must, filter } }
      });
      esMatchedScores = new Map(
        esRes.hits.hits.map(h => [h._id, h._score || 1])
      );
    } catch {
      esMatchedScores = null;
    }
  }

  const { ast } = parseBooleanExpression(queryText);

  jobs = jobs.filter(job => {
    if (esMatchedScores && !esMatchedScores.has(job.id)) return false;

    if (!esMatchedScores && ast) {
      const hay = [
        job.title,
        job.company,
        job.location,
        job.department,
        job.nicheCategory,
        job.description,
        ...(job.skills || []),
        ...(job.mandatorySkills || []),
        ...(job.optionalSkills || [])
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!evalBooleanAst(ast, hay)) return false;
    }

    if (department !== 'All' && (job.department || '').toLowerCase() !== department.toLowerCase()) return false;
    if (
      effectiveNiche !== 'All' &&
      (job.nicheCategory || job.department || '').toLowerCase() !== effectiveNiche.toLowerCase()
    ) {
      return false;
    }
    if (sourceType !== 'All' && (job.sourceType || 'direct').toLowerCase() !== sourceType.toLowerCase()) {
      return false;
    }

    if (effectiveWorkplace !== 'All') {
      const targetWp = effectiveWorkplace.toLowerCase();
      const wpMatch =
        (job.workplaceType || '').toLowerCase() === targetWp ||
        (job.location || '').toLowerCase().includes(targetWp);
      if (!wpMatch) return false;
    }

    if (experience !== 'All') {
      const minExp = parseExperienceYears(job.experienceMinYears ?? job.experience);
      if (experience === '0-2' || experience === '1-2 Years') {
        if (minExp > 2) return false;
      } else if (experience === '3-5' || experience === '3+ Years') {
        if (minExp < 3) return false;
      } else if (experience === '5+' || experience === '5+ Years') {
        if (minExp < 5) return false;
      } else if (job.experience !== experience && !String(job.experience).includes(experience)) {
        return false;
      }
    }

    const { min: jMin, max: jMax } = parseSalaryBounds(job);
    if (salaryMin && jMax > 0 && jMax < Number(salaryMin)) return false;
    if (salaryMax && jMin > 0 && jMin > Number(salaryMax)) return false;

    if (location && location.trim()) {
      const locLower = location.trim().toLowerCase();
      if (parsedRadius && originCoords && typeof job.lat === 'number' && typeof job.lng === 'number') {
        const dist = haversineKm(originCoords.lat, originCoords.lng, job.lat, job.lng);
        if (dist > parsedRadius && !(job.workplaceType === 'remote')) return false;
      } else if (!(job.location || '').toLowerCase().includes(locLower)) {
        return false;
      }
    }

    const reqSkills = Array.isArray(skills)
      ? skills
      : String(skills || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
    if (reqSkills.length > 0) {
      const jobSkillsLower = (job.skills || []).map(s => s.toLowerCase());
      const hasAll = reqSkills.every(rs => jobSkillsLower.some(js => js.includes(rs.toLowerCase())));
      if (!hasAll) return false;
    }

    return true;
  });

  if (sortBy === 'salary' || sortBy === 'salary_desc') {
    jobs.sort((a, b) => parseSalaryBounds(b).max - parseSalaryBounds(a).max);
  } else if (sortBy === 'salary_asc') {
    jobs.sort((a, b) => parseSalaryBounds(a).min - parseSalaryBounds(b).min);
  } else if (sortBy === 'newest') {
    jobs.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  } else {
    jobs.sort((a, b) => (b.aiMatch || 0) - (a.aiMatch || 0));
  }

  const facets = buildFacets(jobs, ['department', 'workplaceType', 'nicheCategory', 'sourceType', 'skills']);
  const total = jobs.length;
  const pageNum = Math.max(1, Number(page) || 1);
  const pageLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const paged = jobs.slice((pageNum - 1) * pageLimit, pageNum * pageLimit);

  return {
    jobs: paged,
    total,
    page: pageNum,
    limit: pageLimit,
    facets,
    searchEngine: esMatchedScores ? 'elasticsearch' : 'local-indexed'
  };
}

/**
 * Boolean Passive Candidate Search (AND / OR / NOT / "quotes" / experience / location radius).
 */
export async function searchCandidates(params = {}) {
  const {
    q = '',
    experienceMin,
    experienceMax,
    location = '',
    radiusKm,
    lat,
    lng,
    workPreference = 'All',
    verifiedOnly = false,
    skills = [],
    page = 1,
    limit = 20
  } = params;

  const status = await getSearchStatus();
  const [profiles, users] = await Promise.all([list('candidate_profiles'), list('users')]);
  const userMap = new Map(users.map(u => [u.id, u]));

  let candidates = profiles
    .filter(p => p.searchable !== false)
    .map(p => {
      const u = userMap.get(p.userId);
      if (u?.isBlocked) return null;
      return {
        ...p,
        name: u?.name || p.name,
        avatar: u?.avatar || p.avatarUrl || p.avatar,
        verifiedBadges: u?.verifiedBadges || p.verifiedBadges || [],
        resumeUrl: u?.resumeUrl || p.resumeUrl
      };
    })
    .filter(Boolean);

  const queryText = String(q || '').trim();
  const { ast, hasExplicitBoolean, extractedExpYears } = parseBooleanExpression(queryText);
  const effectiveExpMin =
    experienceMin !== undefined && experienceMin !== ''
      ? Number(experienceMin)
      : extractedExpYears;

  let esMatched = null;
  if (status.connected && queryText) {
    try {
      const esRes = await getEsClient().search({
        index: CANDIDATES_INDEX,
        size: 500,
        query: {
          bool: {
            must: [
              {
                query_string: {
                  query: queryText,
                  fields: ['name^2', 'title^2', 'skills^3', 'searchableText', 'location'],
                  default_operator: 'AND'
                }
              }
            ],
            filter: [{ term: { searchable: true } }]
          }
        }
      });
      esMatched = new Set(esRes.hits.hits.map(h => h._id));
    } catch {
      esMatched = null;
    }
  }

  const originCoords = resolveCoords(location, lat, lng);
  const parsedRadius = radiusKm ? Number(radiusKm) : null;

  candidates = candidates.filter(cand => {
    if (esMatched && !esMatched.has(cand.id)) return false;

    if (!esMatched && ast) {
      const hay = buildCandidateSearchText(cand).toLowerCase();
      if (!evalBooleanAst(ast, hay)) return false;
    }

    const expYears = Number(cand.experienceYears ?? parseExperienceYears(cand.experience));
    if (effectiveExpMin !== null && effectiveExpMin !== undefined && !Number.isNaN(effectiveExpMin)) {
      if (expYears < effectiveExpMin) return false;
    }
    if (experienceMax !== undefined && experienceMax !== '' && !Number.isNaN(Number(experienceMax))) {
      if (expYears > Number(experienceMax)) return false;
    }

    if (workPreference && workPreference !== 'All') {
      if ((cand.workPreference || '').toLowerCase() !== workPreference.toLowerCase()) return false;
    }

    if (verifiedOnly === true || verifiedOnly === 'true') {
      if (!Array.isArray(cand.verifiedBadges) || cand.verifiedBadges.length === 0) return false;
    }

    if (location && location.trim()) {
      const locLower = location.trim().toLowerCase();
      if (parsedRadius && originCoords && typeof cand.lat === 'number' && typeof cand.lng === 'number') {
        const dist = haversineKm(originCoords.lat, originCoords.lng, cand.lat, cand.lng);
        if (dist > parsedRadius) return false;
      } else if (!(cand.location || cand.preferredLocation || '').toLowerCase().includes(locLower)) {
        return false;
      }
    }

    const reqSkills = Array.isArray(skills)
      ? skills
      : String(skills || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
    if (reqSkills.length > 0) {
      const cSkills = (cand.skills || []).map(s => s.toLowerCase());
      if (!reqSkills.every(rs => cSkills.some(cs => cs.includes(rs.toLowerCase())))) return false;
    }

    return true;
  });

  candidates.sort((a, b) => (b.atsScore || 0) - (a.atsScore || 0));

  const facets = buildFacets(candidates, ['workPreference', 'location', 'skills', 'verifiedBadges']);
  const total = candidates.length;
  const pageNum = Math.max(1, Number(page) || 1);
  const pageLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const paged = candidates.slice((pageNum - 1) * pageLimit, pageNum * pageLimit);

  return {
    candidates: paged,
    total,
    page: pageNum,
    limit: pageLimit,
    facets,
    parsedQuery: { raw: queryText, hasExplicitBoolean, extractedExpYears },
    searchEngine: esMatched ? 'elasticsearch' : 'local-indexed'
  };
}
