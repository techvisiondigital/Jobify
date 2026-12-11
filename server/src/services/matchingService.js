// Phase 2 AI-Powered Semantic Matching Engine
// Maps skill synonyms & related domains (e.g., React <-> Frontend, Java <-> JVM/Spring Boot)

const SEMANTIC_CLUSTERS = {
  frontend: ['react', 'next.js', 'nextjs', 'vue', 'angular', 'frontend', 'ui', 'javascript', 'typescript', 'tailwindcss', 'html/css', 'framer motion'],
  backend: ['node.js', 'nodejs', 'express', 'java', 'spring boot', 'jvm', 'go', 'golang', 'python', 'django', 'fastapi', 'rest apis', 'graphql', 'grpc', 'microservices'],
  database: ['postgresql', 'postgres', 'mysql', 'sql', 'mongodb', 'redis', 'elasticsearch', 'firestore'],
  cloud: ['aws', 'cloudflare r2', 's3', 'docker', 'kubernetes', 'k8s', 'ci/cd', 'terraform'],
  ai: ['pytorch', 'tensorflow', 'transformers', 'llms', 'ai', 'ml', 'machine learning', 'python', 'cuda'],
  design: ['figma', 'ui/ux', 'design systems', 'prototyping', 'framer motion', 'product design'],
  healthcare: ['clinical care', 'emr systems', 'emr', 'patient triage', 'telemedicine', 'icu care', 'critical care', 'medical coding', 'icd-10', 'clinical informatics', 'healthcare analytics']
};

function expandSkillWithSemantics(skill) {
  const s = String(skill || '').trim().toLowerCase();
  const related = new Set([s]);
  for (const [domain, members] of Object.entries(SEMANTIC_CLUSTERS)) {
    if (s === domain || members.some(m => s.includes(m) || m.includes(s))) {
      related.add(domain);
      members.forEach(m => related.add(m));
    }
  }
  return related;
}

function parseExp(val) {
  if (typeof val === 'number') return val;
  const m = String(val || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

function collectCandidateSkills(candidate = {}) {
  const direct = candidate.skills || candidate.resumeDetails?.skills;
  if (Array.isArray(direct) && direct.length > 0) {
    return direct.map(s => String(s).trim()).filter(Boolean);
  }
  const rbSkills = candidate.resumeBuilderData?.skills;
  if (rbSkills && typeof rbSkills === 'object') {
    return [
      ...(rbSkills.technical || []),
      ...(rbSkills.frameworks || []),
      ...(rbSkills.tools || []),
      ...(rbSkills.soft || [])
    ]
      .map(s => String(s).trim())
      .filter(Boolean);
  }
  return [];
}

export function scoreCandidateJobMatch(candidate = {}, job = {}) {
  const candSkills = collectCandidateSkills(candidate);
  const candLower = candSkills.map(s => s.toLowerCase());
  const candSemanticSet = new Set();
  candSkills.forEach(s => expandSkillWithSemantics(s).forEach(r => candSemanticSet.add(r)));

  const mandatory = (job.mandatorySkills?.length ? job.mandatorySkills : job.skills || []).map(s => String(s).trim());
  const optional = (job.optionalSkills || []).map(s => String(s).trim());

  const directMatches = [];
  const semanticMatches = [];
  const missingMandatorySkills = [];
  const missingOptionalSkills = [];

  for (const reqSkill of mandatory) {
    const rLow = reqSkill.toLowerCase();
    if (candLower.some(c => c === rLow || c.includes(rLow) || rLow.includes(c))) {
      directMatches.push(reqSkill);
    } else if (candSemanticSet.has(rLow)) {
      semanticMatches.push(reqSkill);
    } else {
      missingMandatorySkills.push(reqSkill);
    }
  }

  for (const optSkill of optional) {
    const oLow = optSkill.toLowerCase();
    if (candLower.some(c => c === oLow || c.includes(oLow) || oLow.includes(c))) {
      directMatches.push(optSkill);
    } else if (candSemanticSet.has(oLow)) {
      semanticMatches.push(optSkill);
    } else {
      missingOptionalSkills.push(optSkill);
    }
  }

  const mandatoryWeight = mandatory.length > 0
    ? ((directMatches.filter(s => mandatory.includes(s)).length * 1.0 +
        semanticMatches.filter(s => mandatory.includes(s)).length * 0.65) /
        mandatory.length) *
      60
    : 40;

  const optionalWeight = optional.length > 0
    ? ((directMatches.filter(s => optional.includes(s)).length * 1.0 +
        semanticMatches.filter(s => optional.includes(s)).length * 0.65) /
        optional.length) *
      15
    : 10;

  const candExp = parseExp(candidate.experienceYears ?? candidate.experience);
  const jobExp = parseExp(job.experienceMinYears ?? job.experience);
  const experienceFit =
    jobExp === 0 || candExp >= jobExp
      ? 15
      : Math.max(4, Math.round((candExp / Math.max(1, jobExp)) * 15));

  const candWp = String(candidate.workPreference || 'hybrid').toLowerCase();
  const jobWp = String(job.workplaceType || 'hybrid').toLowerCase();
  const workModeFit = candWp === jobWp || jobWp === 'remote' || candWp === 'hybrid' ? 10 : 5;

  const rawScore = Math.round(mandatoryWeight + optionalWeight + experienceFit + workModeFit);
  const score = Math.max(42, Math.min(99, rawScore));

  const reasons = [];
  if (directMatches.length > 0) {
    reasons.push(`Direct skill match on ${directMatches.slice(0, 4).join(', ')}`);
  }
  if (semanticMatches.length > 0) {
    reasons.push(`Semantic domain overlap with ${semanticMatches.slice(0, 3).join(', ')}`);
  }
  if (candExp >= jobExp && jobExp > 0) {
    reasons.push(`Meets ${jobExp}+ years experience requirement`);
  }
  if (Array.isArray(candidate.verifiedBadges) && candidate.verifiedBadges.length > 0) {
    reasons.push(`Holds ${candidate.verifiedBadges.length} Jobify Verified skill badge(s)`);
  }

  return {
    score,
    directMatches: [...new Set(directMatches)],
    semanticMatches: [...new Set(semanticMatches)],
    missingMandatorySkills,
    missingOptionalSkills,
    experienceFit,
    workModeFit,
    reasons
  };
}

export function rankJobsForCandidate(candidate, jobs = [], limit = 10) {
  return jobs
    .filter(j => (j.status || 'active') === 'active')
    .map(job => {
      const match = scoreCandidateJobMatch(candidate, job);
      return {
        ...job,
        aiMatch: match.score,
        matchBreakdown: match
      };
    })
    .sort((a, b) => b.aiMatch - a.aiMatch)
    .slice(0, limit);
}

export function rankCandidatesForJob(job, candidates = [], limit = 10) {
  return candidates
    .filter(c => c.searchable !== false)
    .map(cand => {
      const match = scoreCandidateJobMatch(cand, job);
      return {
        ...cand,
        aiMatch: match.score,
        matchBreakdown: match
      };
    })
    .sort((a, b) => b.aiMatch - a.aiMatch)
    .slice(0, limit);
}
