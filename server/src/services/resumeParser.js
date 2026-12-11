import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { userError } from '../utils/errors.js';
import mammoth from 'mammoth';

// Lazy-load pdf-parse core module to avoid pdf-parse index.js self-test behavior
let pdfParseFn = null;
async function getPdfParser() {
  if (!pdfParseFn) {
    const mod = await import('pdf-parse/lib/pdf-parse.js');
    pdfParseFn = mod.default || mod;
  }
  return pdfParseFn;
}

const SKILL_DICTIONARY = {
  technical: [
    'JavaScript',
    'TypeScript',
    'Java',
    'Python',
    'Go',
    'C++',
    'SQL',
    'HTML/CSS',
    'PostgreSQL',
    'MongoDB',
    'Redis',
    'REST APIs',
    'GraphQL',
    'gRPC',
    'Microservices',
    'Clinical Care',
    'EMR Systems',
    'Patient Triage',
    'Telemedicine',
    'Medical Coding',
    'ICD-10',
    'Clinical Informatics',
    'Healthcare Analytics',
    'PyTorch',
    'Transformers',
    'LLMs',
    'CUDA'
  ],
  frameworks: [
    'React',
    'Next.js',
    'Vue',
    'Node.js',
    'Express',
    'Spring Boot',
    'Django',
    'FastAPI',
    'TailwindCSS',
    'Framer Motion'
  ],
  tools: [
    'Git',
    'Docker',
    'Kubernetes',
    'AWS',
    'Cloudflare R2',
    'Elasticsearch',
    'Firebase',
    'CI/CD',
    'Figma',
    'Design Systems',
    'Prototyping',
    'VS Code'
  ],
  soft: [
    'Problem Solving',
    'Team Leadership',
    'Written Communication',
    'Agile',
    'Stakeholder Management'
  ]
};

const ALL_KNOWN_SKILLS = [
  ...SKILL_DICTIONARY.technical,
  ...SKILL_DICTIONARY.frameworks,
  ...SKILL_DICTIONARY.tools,
  ...SKILL_DICTIONARY.soft
];

async function parseDocument(buffer, originalName = '') {
  const lower = originalName.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const pdfParse = await getPdfParser();
    const parsed = await pdfParse(buffer, { max: 40 });
    return parsed?.text || '';
  }
  if (lower.endsWith('.docx')) {
    const parsed = await mammoth.extractRawText({ buffer });
    return parsed?.value || '';
  }
  return buffer.toString('utf-8');
}

// A worker bounds JS heap and wall time, not native allocations or OS privileges.
// Default 8 s. Slow shared-CPU servers (for example Render's free plan) can raise it with RESUME_PARSE_TIMEOUT_MS.
const parseTimeoutMs = Math.min(60000, Math.max(2000, Number.parseInt(process.env.RESUME_PARSE_TIMEOUT_MS || '8000', 10) || 8000));
let activeParsers = 0;
export async function extractResumeText(buffer, originalName) {
  if (activeParsers >= 2) throw userError('Resume parser busy. Please retry.', 422);
  activeParsers++;
  let worker;
  let deadline;
  try {
    worker = new Worker(new URL(import.meta.url), {
      workerData: { buffer, originalName },
      resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16 }
    });
    return await new Promise((resolve, reject) => {
      deadline = setTimeout(() => reject(userError('Resume parsing timed out.', 422)), parseTimeoutMs);
      worker.once('message', result => result.ok ? resolve(result.text) : reject(userError('Unreadable document.', 422)));
      worker.once('error', () => reject(userError('Resume parser unavailable.', 422)));
      worker.once('exit', () => reject(userError('Resume parser stopped.', 422)));
    });
  } finally {
    clearTimeout(deadline);
    if (worker) await worker.terminate();
    activeParsers--;
  }
}

if (!isMainThread && workerData?.originalName) {
  parseDocument(Buffer.from(workerData.buffer), workerData.originalName)
    .then(text => parentPort.postMessage({ ok: true, text: String(text).slice(0, 100000) }))
    .catch(() => parentPort.postMessage({ ok: false }));
}

function matchSkill(normalizedText, skill) {
  const token = skill.toLowerCase();
  if (token === 'html/css') return normalizedText.includes('html') || normalizedText.includes('css');
  if (token === 'rest apis') return normalizedText.includes('rest') || normalizedText.includes('api');
  if (token === 'tailwindcss') return normalizedText.includes('tailwind');
  if (token === 'go') return /\bgo(lang)?\b/i.test(normalizedText);
  if (token === 'java') return /\bjava\b/i.test(normalizedText);
  return normalizedText.includes(token);
}

function extractContact(text) {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const email = (text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || '';
  const phone = (text.match(/(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{4}/) || [])[0] || '';
  const linkedin = (text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i) || [])[0] || '';
  const github = (text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i) || [])[0] || '';
  const portfolio = (text.match(/https?:\/\/(?!(?:www\.)?(?:linkedin|github)\.com)[^\s)]+/i) || [])[0] || '';

  const nameCandidate = lines.find(
    l =>
      l.length >= 3 &&
      l.length <= 45 &&
      !l.includes('@') &&
      !/http|resume|curriculum|vitae|\d{4}/i.test(l)
  );

  const locationMatch = text.match(
    /\b(Bengaluru|Bangalore|Pune|Delhi|New Delhi|Mumbai|Hyderabad|Chennai|San Francisco|New York|Remote)\b/i
  );

  return {
    name: nameCandidate || '',
    email: email.toLowerCase(),
    phone: phone.trim(),
    location: locationMatch ? locationMatch[0] : '',
    linkedin,
    github,
    portfolio
  };
}

function extractSections(text) {
  const headings = ['summary', 'objective', 'experience', 'work history', 'education', 'skills', 'projects', 'certifications', 'achievements'];
  const lines = text.split(/\r?\n/);
  const sections = {};
  let active = 'summary';
  sections[active] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const lower = line.toLowerCase().replace(/[:\-_]+$/, '').trim();
    const matchedHeading = headings.find(h => lower === h || (lower.startsWith(h) && line.length < 35));
    if (matchedHeading) {
      active = matchedHeading === 'work history' ? 'experience' : matchedHeading === 'objective' ? 'summary' : matchedHeading;
      sections[active] = sections[active] || [];
    } else {
      sections[active] = sections[active] || [];
      sections[active].push(line);
    }
  }
  return sections;
}

function extractEducation(sectionLines = [], fullText = '') {
  const source = sectionLines.length > 0 ? sectionLines.join('\n') : fullText;
  const degreeMatch = source.match(
    /(B\.?Tech|M\.?Tech|B\.?S\.?|M\.?S\.?|B\.?E\.?|M\.?B\.?A\.?|MBBS|MD|Ph\.?D|Bachelor[^,\n]*|Master[^,\n]*)/i
  );
  const collegeMatch = source.match(/([A-Z][A-Za-z0-9 &.,'-]*(?:University|Institute|College|Academy|School)[A-Za-z0-9 &.,'-]*)/);
  const yearMatch = source.match(/\b(20\d{2}|19\d{2})\b/);
  const gpaMatch = source.match(/(?:CGPA|GPA)[:\s]*([\d.]+\s*(?:\/\s*[\d.]+)?)/i);

  if (!degreeMatch && !collegeMatch) return [];
  return [
    {
      degree: degreeMatch ? degreeMatch[0].trim() : 'Bachelor Degree',
      college: collegeMatch ? collegeMatch[0].trim() : '',
      cgpa: gpaMatch ? gpaMatch[1].trim() : '',
      gradYear: yearMatch ? yearMatch[1] : ''
    }
  ];
}

function extractExperience(sectionLines = [], fullText = '') {
  const lines = sectionLines.length > 0 ? sectionLines : fullText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const entries = [];
  const roleRegex = /\b(Engineer|Developer|Architect|Designer|Manager|Lead|Physician|Analyst|Consultant|Intern|Specialist)\b/i;
  const dateRegex = /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\s*[-–to]+\s*(?:Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4})|\d{4}\s*[-–]\s*(?:Present|\d{4}))/i;

  for (let i = 0; i < lines.length && entries.length < 4; i++) {
    const line = lines[i];
    if (roleRegex.test(line) && line.length < 110) {
      const durationMatch = line.match(dateRegex) || (lines[i + 1] || '').match(dateRegex);
      const parts = line.split(/\s+at\s+|\s*\|\s*|\s*[-–]\s*/i);
      entries.push({
        role: (parts[0] || line).trim().slice(0, 70),
        company: (parts[1] && !dateRegex.test(parts[1]) ? parts[1] : 'Organization').trim().slice(0, 60),
        duration: durationMatch ? durationMatch[0] : '2024 - Present',
        desc: lines.slice(i + 1, i + 3).join(' ').slice(0, 240)
      });
    }
  }
  return entries;
}

export function analyzeResumeText(text = '', fileName = 'resume.pdf') {
  const normalized = text.toLowerCase();

  const skillGroups = {
    technical: SKILL_DICTIONARY.technical.filter(s => matchSkill(normalized, s)),
    frameworks: SKILL_DICTIONARY.frameworks.filter(s => matchSkill(normalized, s)),
    tools: SKILL_DICTIONARY.tools.filter(s => matchSkill(normalized, s)),
    soft: SKILL_DICTIONARY.soft.filter(s => matchSkill(normalized, s))
  };

  const foundAll = ALL_KNOWN_SKILLS.filter(s => matchSkill(normalized, s));
  const skills = foundAll.length > 0 ? foundAll.slice(0, 15) : ['JavaScript', 'HTML/CSS', 'Git'];
  const missingKeywords = ['TypeScript', 'React', 'PostgreSQL', 'Docker', 'AWS', 'CI/CD']
    .filter(s => !skills.includes(s))
    .slice(0, 5);

  const contact = extractContact(text);
  const sections = extractSections(text);
  const education = extractEducation(sections.education, text);
  const experience = extractExperience(sections.experience, text);

  const expYearsMatch = text.match(/(\d+)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i);
  const experienceYears = expYearsMatch ? parseInt(expYearsMatch[1], 10) : Math.max(0, experience.length * 2);

  const hasMetrics = /\d+%|\$\d+|₹\d+|\d+x|\d+\+/.test(text);
  const hasLinks = /(github\.com|linkedin\.com|http)/i.test(text);
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

  let atsScore = 58 + Math.min(skills.length * 3, 28);
  if (hasMetrics) atsScore += 6;
  if (hasLinks) atsScore += 4;
  if (wordCount >= 180) atsScore += 4;
  atsScore = Math.max(55, Math.min(98, atsScore));

  const improvements = [];
  if (!hasMetrics) {
    improvements.push(
      "Include quantifiable metrics in experience descriptions (e.g., 'Improved performance by 35%' or 'Reduced load time by 400ms')."
    );
  }
  if (missingKeywords.length > 0) {
    improvements.push(
      `Consider adding verified experience with ${missingKeywords.slice(0, 3).join(', ')} to improve match scores.`
    );
  }
  if (!hasLinks) {
    improvements.push('Add clickable GitHub, LinkedIn, or portfolio links at the top of your resume.');
  }
  if (wordCount < 150) {
    improvements.push('Expand project descriptions with concrete technical architecture and impact bullets (250–600 words).');
  }
  if (improvements.length === 0) {
    improvements.push('Strong keyword density and measurable impact. Formatting is ATS-ready.');
  }

  const summary = (sections.summary || []).slice(0, 3).join(' ').slice(0, 320);

  return {
    fileName,
    atsScore,
    wordCount,
    skills,
    keywords: skills,
    skillGroups,
    missingKeywords,
    improvements,
    contact,
    summary,
    education,
    experience,
    experienceYears,
    sections: Object.fromEntries(
      Object.entries(sections).map(([k, v]) => [k, v.slice(0, 10)])
    )
  };
}
