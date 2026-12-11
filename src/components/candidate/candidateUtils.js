export function resolveCloudAssetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const apiUrl = import.meta.env.VITE_API_URL || '';
  if (apiUrl.startsWith('http://') || apiUrl.startsWith('https://')) {
    try {
      const origin = new URL(apiUrl).origin;
      return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function formatProviderLabel(provider) {
  if (!provider) return 'Cloud Object Storage';
  const normalized = String(provider).toLowerCase();
  if (normalized.includes('r2') || normalized.includes('cloudflare')) return 'Cloudflare R2';
  if (normalized.includes('s3') || normalized.includes('aws')) return 'AWS S3';
  if (normalized.includes('firebase')) return 'Firebase Storage';
  if (normalized.includes('render') || normalized.includes('local')) return 'Render Local';
  return provider;
}

export function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatSalaryINR(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `₹${num.toLocaleString('en-IN')}`;
}

export function extractSalaryRange(job) {
  if (!job) return { min: 0, max: 0, display: '' };
  const explicitMin = Number(job.salaryMin);
  const explicitMax = Number(job.salaryMax);
  if (Number.isFinite(explicitMin) && explicitMin > 0) {
    const maxVal = Number.isFinite(explicitMax) && explicitMax >= explicitMin ? explicitMax : explicitMin;
    const display = job.salary || (maxVal > explicitMin
      ? `${formatSalaryINR(explicitMin)} - ${formatSalaryINR(maxVal)}`
      : formatSalaryINR(explicitMin));
    return { min: explicitMin, max: maxVal, display };
  }
  const matches = String(job.salary || '').match(/[\d,]+/g) || [];
  const nums = matches
    .map(m => parseInt(m.replace(/,/g, ''), 10))
    .filter(n => Number.isFinite(n) && n > 0);
  const min = nums[0] || 0;
  const max = nums[1] || min;
  return { min, max, display: job.salary || (min ? formatSalaryINR(min) : 'Competitive') };
}

export function slugifyCompany(name) {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeEducation(edu) {
  if (Array.isArray(edu)) {
    return edu
      .filter(Boolean)
      .map(item => ({
        degree: item.degree || '',
        college: item.college || item.institution || '',
        cgpa: item.cgpa || item.grade || '',
        gradYear: item.gradYear || item.year || ''
      }));
  }
  if (edu && typeof edu === 'object' && (edu.degree || edu.college || edu.institution)) {
    return [{
      degree: edu.degree || '',
      college: edu.college || edu.institution || '',
      cgpa: edu.cgpa || edu.grade || '',
      gradYear: edu.gradYear || edu.year || ''
    }];
  }
  return [];
}

export function normalizeExperience(exp) {
  if (!Array.isArray(exp)) return [];
  return exp
    .filter(Boolean)
    .map(item => ({
      role: item.role || item.title || '',
      company: item.company || '',
      duration: item.duration || '',
      desc: item.desc || item.description || ''
    }));
}

export function normalizeSkills(skills) {
  if (Array.isArray(skills)) {
    return {
      technical: skills.filter(Boolean),
      frameworks: [],
      tools: [],
      soft: []
    };
  }
  if (skills && typeof skills === 'object') {
    return {
      technical: Array.isArray(skills.technical) ? skills.technical.filter(Boolean) : [],
      frameworks: Array.isArray(skills.frameworks) ? skills.frameworks.filter(Boolean) : [],
      tools: Array.isArray(skills.tools) ? skills.tools.filter(Boolean) : [],
      soft: Array.isArray(skills.soft) ? skills.soft.filter(Boolean) : []
    };
  }
  return { technical: [], frameworks: [], tools: [], soft: [] };
}

export function normalizeCertifications(certs) {
  if (!Array.isArray(certs)) return [];
  return certs.filter(Boolean).map(c =>
    typeof c === 'string'
      ? { name: c, issuer: '', year: '' }
      : { name: c.name || '', issuer: c.issuer || '', year: c.year || '' }
  );
}

export function normalizeAchievements(achs) {
  if (!Array.isArray(achs)) return [];
  return achs.filter(Boolean).map(a =>
    typeof a === 'string'
      ? { name: a, details: '' }
      : { name: a.name || '', details: a.details || '' }
  );
}

export function normalizeProfileState(profileSource, builderSource, currentUser) {
  const p = profileSource?.profile || profileSource || {};
  const b = builderSource || {};
  const rb = profileSource?.resumeBuilderData || p.resumeBuilderData || b;
  const u = currentUser || {};

  const personalSrc = p.personal || rb.personal || b.personal || {};
  const rawSkills =
    p.skills && !Array.isArray(p.skills)
      ? p.skills
      : rb.skills || b.skills || p.skills;
  const skills = normalizeSkills(rawSkills);
  const education = normalizeEducation(
    Array.isArray(p.education) ? p.education : (rb.education ?? b.education)
  );
  const experience = normalizeExperience(
    Array.isArray(p.experience) ? p.experience : (rb.experience ?? b.experience)
  );
  const certifications = normalizeCertifications(p.certifications ?? rb.certifications ?? b.certifications);
  const achievements = normalizeAchievements(p.achievements ?? rb.achievements ?? b.achievements);

  return {
    personal: {
      name: personalSrc.name || p.name || u.name || '',
      email: personalSrc.email || p.email || u.email || '',
      phone: personalSrc.phone || p.phone || u.phone || '',
      title: personalSrc.title || p.title || u.title || '',
      linkedin: personalSrc.linkedin || '',
      github: personalSrc.github || '',
      portfolio: personalSrc.portfolio || '',
      summary: personalSrc.summary || p.summary || ''
    },
    education: education.length > 0 ? education : [{ degree: '', college: '', cgpa: '', gradYear: '' }],
    experience,
    skills,
    certifications,
    achievements,
    workPreference: p.workPreference || b.workPreference || b.preferences?.workPreference || 'hybrid',
    expectedSalary: p.expectedSalary ?? b.expectedSalary ?? b.preferences?.expectedSalary ?? '',
    preferredLocation: p.preferredLocation || b.preferredLocation || b.preferences?.preferredLocation || '',
    locationRadiusKm: Number(p.locationRadiusKm ?? b.locationRadiusKm ?? b.preferences?.locationRadiusKm ?? 25) || 25,
    searchable:
      p.searchable !== undefined
        ? Boolean(p.searchable)
        : b.searchable !== undefined
          ? Boolean(b.searchable)
          : b.preferences?.searchable !== undefined
            ? Boolean(b.preferences.searchable)
            : true,
    avatarUrl: p.avatar || p.avatarUrl || u.avatar || '',
    avatarStorageProvider: p.avatarStorageProvider || u.avatarStorageProvider || '',
    avatarSizeBytes: p.avatarSizeBytes || u.avatarSizeBytes || 0,
    verifiedBadges: Array.isArray(p.verifiedBadges)
      ? p.verifiedBadges
      : Array.isArray(u.verifiedBadges)
        ? u.verifiedBadges
        : Array.isArray(p.verifiedSkills)
          ? p.verifiedSkills
          : []
  };
}

export function computeProfileCompletion(state, currentUser) {
  if (!state) return 20;
  let score = 15;
  if (state.personal?.name && state.personal?.email) score += 15;
  if (state.avatarUrl) score += 10;
  if (currentUser?.resumeUploaded || currentUser?.resumeUrl || currentUser?.resumeDetails) score += 15;
  if ((state.education || []).some(e => e.degree && e.college)) score += 10;
  if ((state.experience || []).length > 0) score += 15;
  const totalSkills = (state.skills?.technical?.length || 0) + (state.skills?.frameworks?.length || 0);
  if (totalSkills > 0) score += 10;
  if (state.preferredLocation && state.workPreference) score += 10;
  return Math.min(score, 100);
}
