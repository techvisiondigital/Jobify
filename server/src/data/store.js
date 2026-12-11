import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { demoMode, production } from '../config/security.js';
import {
  initPostgres,
  isPostgresActive,
  pgList,
  pgGetById,
  pgFindOne,
  pgUpsert,
  pgUpdate,
  pgRemove,
  pgClearCollection,
  pgGetMeta,
  pgSetMeta
} from '../db/postgres.js';
import {
  SEED_JOBS,
  SEED_PENDING_JOBS,
  SEED_OPPORTUNITIES,
  SEED_FEED_POSTS,
  SEED_CANDIDATES,
  SEED_CANDIDATE_PROFILES,
  SEED_APPLICATIONS,
  SEED_COMPANIES,
  SEED_JOB_ALERTS,
  SEED_INTERVIEWS,
  SEED_SKILL_ASSESSMENTS,
  SEED_INVOICES,
  SEED_SUPPORT_TICKETS,
  SEED_MODERATION_REPORTS,
  SEED_STORAGE_OBJECTS,
  SEED_SYSTEM_LOGS,
  SEED_VERIFIED_COMPANIES,
  DEFAULT_RESUME_BUILDER
} from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DB_PATH = process.env.LOCAL_DB_PATH || path.join(__dirname, 'local-db.json');

/**
 * Canonical snake_case mapping so callers using either camelCase or snake_case hit the same store bucket.
 */
const COLLECTION_ALIASES = {
  users: 'users',
  candidateProfiles: 'candidate_profiles',
  candidate_profiles: 'candidate_profiles',
  companies: 'companies',
  jobs: 'jobs',
  pendingJobs: 'pending_jobs',
  pending_jobs: 'pending_jobs',
  applications: 'applications',
  candidates: 'candidates',
  jobAlerts: 'job_alerts',
  job_alerts: 'job_alerts',
  alerts: 'job_alerts',
  interviews: 'interviews',
  interviewSignals: 'interview_signals',
  interview_signals: 'interview_signals',
  storageObjects: 'storage_objects',
  storage_objects: 'storage_objects',
  subscriptionsInvoices: 'subscriptions_invoices',
  subscriptions_invoices: 'subscriptions_invoices',
  invoices: 'subscriptions_invoices',
  contacts: 'support_tickets',
  tickets: 'support_tickets',
  supportTickets: 'support_tickets',
  support_tickets: 'support_tickets',
  moderation: 'moderation_reports',
  moderationReports: 'moderation_reports',
  moderation_reports: 'moderation_reports',
  otpVerifications: 'otp_verifications',
  otp_verifications: 'otp_verifications',
  notificationOutbox: 'notification_outbox',
  notification_outbox: 'notification_outbox',
  assessments: 'skill_assessments',
  skillAssessments: 'skill_assessments',
  skill_assessments: 'skill_assessments',
  assessmentAttempts: 'assessment_attempts',
  assessment_attempts: 'assessment_attempts',
  opportunities: 'opportunities',
  feedPosts: 'feed_posts',
  feed_posts: 'feed_posts',
  systemLogs: 'system_logs',
  system_logs: 'system_logs',
  newsletterSubscribers: 'newsletter_subscribers',
  newsletter_subscribers: 'newsletter_subscribers'
};

function resolveCollection(name) {
  return COLLECTION_ALIASES[name] || name;
}

function emptyLocalDb() {
  return {
    users: [],
    candidate_profiles: [],
    companies: [],
    jobs: [],
    pending_jobs: [],
    applications: [],
    candidates: [],
    job_alerts: [],
    interviews: [],
    interview_signals: [],
    storage_objects: [],
    subscriptions_invoices: [],
    support_tickets: [],
    moderation_reports: [],
    otp_verifications: [],
    notification_outbox: [],
    skill_assessments: [],
    assessment_attempts: [],
    opportunities: [],
    feed_posts: [],
    system_logs: [],
    newsletter_subscribers: [],
    meta: {}
  };
}

let dbInitPromise = null;
let localWriteQueue = Promise.resolve();

async function ensureDbReady() {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const pg = await initPostgres();
      if (!pg.isPostgresEnabled) {
        if (production) throw new Error('Production requires a working PostgreSQL database.');
      }
    })();
  }
  await dbInitPromise;
}

function withLocalLock(fn) {
  const run = localWriteQueue.then(fn, fn);
  localWriteQueue = run.catch(() => {});
  return run;
}

async function loadLocalDb() {
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    return emptyLocalDb();
  }
  try {
    const raw = await fsp.readFile(LOCAL_DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return { ...emptyLocalDb(), ...parsed };
  } catch {
    throw new Error('Local database is unreadable; restore a backup before continuing.');
  }
}

async function saveLocalDb(data) {
  await fsp.mkdir(path.dirname(LOCAL_DB_PATH), { recursive: true });
  const payload = JSON.stringify(data, null, 2);
  const tmpPath = `${LOCAL_DB_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await fsp.writeFile(tmpPath, payload, 'utf-8');
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await fsp.rename(tmpPath, LOCAL_DB_PATH);
      return;
    } catch (err) {
      if ((err?.code === 'EPERM' || err?.code === 'EBUSY') && attempt < 4) {
        await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)));
        continue;
      }
      if (err?.code === 'EPERM' || err?.code === 'EBUSY') {
        await fsp.writeFile(LOCAL_DB_PATH, payload, 'utf-8');
        await fsp.unlink(tmpPath).catch(() => {});
        return;
      }
      await fsp.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }
}

export function getDbMode() {
  if (isPostgresActive()) return 'postgres';
  return 'local-json';
}

export function getStorageMode() {
  return getDbMode();
}

// Hot public lists are cached briefly in PostgreSQL mode so each page view does not
// transfer whole tables from Neon. Writes through this module invalidate immediately;
// the TTL bounds staleness if more than one backend instance is running.
const CACHED_COLLECTIONS = new Set(['jobs', 'companies', 'opportunities', 'feed_posts', 'skill_assessments']);
const LIST_CACHE_TTL_MS = 30000;
const listCache = new Map();

function invalidate(col) {
  listCache.delete(col);
}

export async function list(collectionName) {
  await ensureDbReady();
  const col = resolveCollection(collectionName);

  if (isPostgresActive()) {
    if (!CACHED_COLLECTIONS.has(col)) return pgList(col);
    const cached = listCache.get(col);
    if (cached && cached.until > Date.now()) return structuredClone(cached.rows);
    const rows = await pgList(col);
    listCache.set(col, { rows, until: Date.now() + LIST_CACHE_TTL_MS });
    return structuredClone(rows);
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    return [...(store[col] || [])];
  });
}

export async function getById(collectionName, id) {
  if (!id) return null;
  await ensureDbReady();
  const col = resolveCollection(collectionName);

  if (isPostgresActive()) {
    return pgGetById(col, id);
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    return (store[col] || []).find(item => item.id === id) || null;
  });
}

export async function findOne(collectionName, field, value) {
  await ensureDbReady();
  const col = resolveCollection(collectionName);

  if (isPostgresActive()) {
    return pgFindOne(col, field, value);
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    return (store[col] || []).find(item => item[field] === value) || null;
  });
}

export async function query(collectionName, filterOrPredicate) {
  const items = await list(collectionName);
  if (!filterOrPredicate) return items;
  if (typeof filterOrPredicate === 'function') {
    return items.filter(filterOrPredicate);
  }
  if (typeof filterOrPredicate === 'object') {
    const entries = Object.entries(filterOrPredicate).filter(([, v]) => v !== undefined);
    return items.filter(item =>
      entries.every(([k, v]) => {
        if (Array.isArray(item[k])) return item[k].includes(v);
        return item[k] === v;
      })
    );
  }
  return items;
}

export async function upsert(collectionName, id, data) {
  await ensureDbReady();
  const col = resolveCollection(collectionName);
  const payload = { ...data, id };

  invalidate(col);
  if (isPostgresActive()) {
    const result = await pgUpsert(col, id, payload);
    invalidate(col); // also after the write, so a concurrent read cannot re-cache stale rows
    return result;
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    const arr = store[col] || [];
    const idx = arr.findIndex(item => item.id === id);
    if (idx >= 0) {
      arr[idx] = { ...arr[idx], ...payload };
    } else {
      arr.unshift(payload);
    }
    store[col] = arr;
    await saveLocalDb(store);
    return idx >= 0 ? arr[idx] : payload;
  });
}

export async function update(collectionName, id, partial) {
  await ensureDbReady();
  const col = resolveCollection(collectionName);

  invalidate(col);
  if (isPostgresActive()) {
    const result = await pgUpdate(col, id, partial);
    invalidate(col); // also after the write, so a concurrent read cannot re-cache stale rows
    return result;
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    const arr = store[col] || [];
    const idx = arr.findIndex(item => item.id === id);
    if (idx < 0) return null;
    arr[idx] = { ...arr[idx], ...partial, updatedAt: new Date().toISOString() };
    store[col] = arr;
    await saveLocalDb(store);
    return arr[idx];
  });
}

export async function remove(collectionName, id) {
  await ensureDbReady();
  const col = resolveCollection(collectionName);

  invalidate(col);
  if (isPostgresActive()) {
    const result = await pgRemove(col, id);
    invalidate(col); // also after the write, so a concurrent read cannot re-cache stale rows
    return result;
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    const arr = store[col] || [];
    store[col] = arr.filter(item => item.id !== id);
    await saveLocalDb(store);
    return true;
  });
}

export async function clearCollection(collectionName) {
  await ensureDbReady();
  const col = resolveCollection(collectionName);

  invalidate(col);
  if (isPostgresActive()) {
    const result = await pgClearCollection(col);
    invalidate(col); // also after the write, so a concurrent read cannot re-cache stale rows
    return result;
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    store[col] = [];
    await saveLocalDb(store);
    return true;
  });
}

export async function getMeta(key, fallback = null) {
  await ensureDbReady();

  if (isPostgresActive()) {
    return pgGetMeta(key, fallback);
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    return store.meta && key in store.meta ? store.meta[key] : fallback;
  });
}

export async function setMeta(key, value) {
  await ensureDbReady();

  if (isPostgresActive()) {
    return pgSetMeta(key, value);
  }
  return withLocalLock(async () => {
    const store = await loadLocalDb();
    store.meta = store.meta || {};
    store.meta[key] = value;
    await saveLocalDb(store);
    return value;
  });
}

export async function appendSystemLog(status, text) {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  const log = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    time,
    status,
    text,
    createdAt: now.toISOString()
  };
  await upsert('system_logs', log.id, log);
  return log;
}

/**
 * Seeds initial Jobify platform collections once if empty or not yet upgraded to Jobify v2 schema.
 */
export async function ensureSeeded() {
  await ensureDbReady();
  if (!demoMode) return;
  if (getDbMode() !== 'local-json') throw new Error('Demo mode requires an isolated local database.');
  const seededVersion = await getMeta('seededVersion', null);
  if (seededVersion === 'jobify-v2') return;

  const seedMap = {
    companies: SEED_COMPANIES,
    jobs: SEED_JOBS,
    pending_jobs: SEED_PENDING_JOBS,
    opportunities: SEED_OPPORTUNITIES,
    feed_posts: SEED_FEED_POSTS,
    candidate_profiles: SEED_CANDIDATE_PROFILES,
    candidates: SEED_CANDIDATES,
    applications: SEED_APPLICATIONS,
    job_alerts: SEED_JOB_ALERTS,
    interviews: SEED_INTERVIEWS,
    skill_assessments: SEED_SKILL_ASSESSMENTS,
    subscriptions_invoices: SEED_INVOICES,
    support_tickets: SEED_SUPPORT_TICKETS,
    moderation_reports: SEED_MODERATION_REPORTS,
    storage_objects: SEED_STORAGE_OBJECTS,
    system_logs: SEED_SYSTEM_LOGS
  };

  for (const [col, items] of Object.entries(seedMap)) {
    const existing = await list(col);
    if (existing.length === 0) {
      for (const item of [...items].reverse()) {
        await upsert(col, item.id, item);
      }
    }
  }

  const demoPassHash = await bcrypt.hash('Jobify@2026', 10);
  const defaultUsers = [
    {
      id: 'demo-candidate',
      name: 'Vansh Karnwal',
      title: 'Fullstack Software Architect',
      email: 'vansh.karnwal@gmail.com',
      phone: '+919876543210',
      passwordHash: demoPassHash,
      role: 'candidate',
      emailVerified: true,
      phoneVerified: true,
      isBlocked: false,
      avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
      subscriptionTier: 'free',
      creditsBalance: 0,
      appliedJobIds: ['job-1'],
      savedJobIds: ['job-3'],
      registeredOpportunityIds: ['opp-1'],
      verifiedBadges: ['Verified: React'],
      resumeUploaded: true,
      resumeUrl: 'https://cdn.jobify.example/resumes/vansh_karnwal_resume.pdf',
      resumeProvider: 'r2',
      resumeDetails: {
        fileName: 'vansh_karnwal_resume.pdf',
        resumeUrl: 'https://cdn.jobify.example/resumes/vansh_karnwal_resume.pdf',
        provider: 'r2',
        atsScore: 91,
        wordCount: 340,
        skills: ['React', 'TypeScript', 'JavaScript', 'Node.js', 'TailwindCSS', 'Next.js'],
        missingKeywords: ['Docker', 'CI/CD', 'GraphQL'],
        improvements: ['Add production GraphQL metrics to boost senior match score.']
      },
      resumeBuilderData: DEFAULT_RESUME_BUILDER,
      createdAt: '2026-11-25T10:00:00.000Z'
    },
    {
      id: 'demo-recruiter',
      name: 'Olivia Rhye',
      title: 'Global Talent Lead at Stripe',
      email: 'olivia@stripe.com',
      phone: '+919800112233',
      passwordHash: demoPassHash,
      role: 'recruiter',
      companyId: 'comp-stripe',
      companyName: 'Stripe',
      companySlug: 'stripe',
      emailVerified: true,
      phoneVerified: true,
      isBlocked: false,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      subscriptionTier: 'growth',
      creditsBalance: 250,
      appliedJobIds: [],
      savedJobIds: [],
      registeredOpportunityIds: [],
      verifiedBadges: [],
      resumeUploaded: false,
      resumeDetails: null,
      resumeBuilderData: DEFAULT_RESUME_BUILDER,
      createdAt: '2026-11-20T10:00:00.000Z'
    },
    {
      id: 'demo-admin',
      name: 'Aarav Mehta',
      title: 'Platform Super Admin',
      email: 'admin@jobify.io',
      phone: '+919800000001',
      passwordHash: demoPassHash,
      role: 'admin',
      emailVerified: true,
      phoneVerified: true,
      isBlocked: false,
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
      subscriptionTier: 'enterprise',
      creditsBalance: 9999,
      appliedJobIds: [],
      savedJobIds: [],
      registeredOpportunityIds: [],
      verifiedBadges: [],
      resumeUploaded: false,
      resumeDetails: null,
      resumeBuilderData: DEFAULT_RESUME_BUILDER,
      createdAt: '2026-11-01T10:00:00.000Z'
    }
  ];

  for (const u of defaultUsers) {
    const existing = await getById('users', u.id);
    if (!existing) {
      await upsert('users', u.id, u);
    } else {
      const patch = {};
      if (!existing.passwordHash) patch.passwordHash = demoPassHash;
      if (u.companyId && !existing.companyId) patch.companyId = u.companyId;
      if (u.companySlug && !existing.companySlug) patch.companySlug = u.companySlug;
      if (Object.keys(patch).length > 0) {
        await update('users', u.id, patch);
      }
    }
  }

  const verified = await getMeta('verifiedCompanies', null);
  if (!verified) {
    await setMeta('verifiedCompanies', SEED_VERIFIED_COMPANIES);
  }

  await setMeta('seeded', true);
  await setMeta('seededVersion', 'jobify-v2');
}
