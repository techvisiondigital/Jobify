import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let pool = null;
let pgEnabled = false;
let pgInitAttempted = false;
let schemaApplied = false;

/**
 * Maps collection names to safe PostgreSQL table names and typed index columns.
 */
const TABLE_CONFIG = {
  users: {
    table: 'users',
    columns: d => ({
      email: d.email || null,
      name: d.name || 'Jobify User',
      role: d.role || 'candidate',
      title: d.title || null,
      phone: d.phone || null,
      email_verified: Boolean(d.emailVerified),
      phone_verified: Boolean(d.phoneVerified),
      is_blocked: Boolean(d.isBlocked),
      subscription_tier: d.subscriptionTier || 'free',
      credits_balance: Number(d.creditsBalance || 0),
      avatar_url: d.avatar || d.avatarUrl || null
    })
  },
  candidate_profiles: {
    table: 'candidate_profiles',
    columns: d => ({
      user_id: d.userId || d.id,
      email: d.email || null,
      work_preference: d.workPreference || 'hybrid',
      preferred_location: d.preferredLocation || d.location || null,
      experience_years: Number(d.experienceYears || 0),
      expected_salary: Number(d.expectedSalary || 0),
      searchable: d.searchable !== false,
      resume_url: d.resumeUrl || null,
      avatar_url: d.avatarUrl || d.avatar || null,
      profile_completion_pct: Number(d.profileCompletionPct || 0)
    })
  },
  companies: {
    table: 'companies',
    columns: d => ({
      owner_user_id: d.ownerUserId || null,
      name: d.name || 'Company',
      slug: d.slug || null,
      industry: d.industry || null,
      location: d.location || null,
      logo_url: d.logoUrl || null,
      banner_url: d.bannerUrl || null,
      is_verified: Boolean(d.isVerified),
      active_plan: d.activePlan || 'free',
      credits_balance: Number(d.creditsBalance ?? 5)
    })
  },
  jobs: {
    table: 'jobs',
    columns: d => ({
      company_id: d.companyId || null,
      recruiter_id: d.recruiterId || null,
      title: d.title || 'Open Role',
      company: d.company || null,
      department: d.department || null,
      niche_category: d.nicheCategory || null,
      workplace_type: d.workplaceType || 'hybrid',
      location: d.location || null,
      salary_min: Number(d.salaryMin || 0),
      salary_max: Number(d.salaryMax || 0),
      experience: d.experience || null,
      source_type: d.sourceType || 'direct',
      status: d.status || 'active',
      is_flagged: Boolean(d.isFlagged)
    })
  },
  pending_jobs: {
    table: 'pending_jobs',
    columns: d => ({
      company_id: d.companyId || null,
      recruiter_id: d.recruiterId || null,
      title: d.title || 'Pending Role',
      company: d.company || null,
      status: d.status || 'pending'
    })
  },
  applications: {
    table: 'applications',
    columns: d => ({
      job_id: d.jobId || '',
      candidate_id: d.candidateId || null,
      user_id: d.userId || '',
      company_id: d.companyId || null,
      stage: d.stage || 'Applied',
      ats_score: Number(d.atsScore || 0),
      resume_url: d.resumeUrl || null
    })
  },
  candidates: {
    table: 'candidates',
    columns: d => ({
      user_id: d.userId || null,
      job_id: d.jobId || null,
      email: d.email || null,
      stage: d.stage || 'Applied',
      ats_score: Number(d.atsScore || 0),
      resume_url: d.resumeUrl || null
    })
  },
  job_alerts: {
    table: 'job_alerts',
    columns: d => ({
      user_id: d.userId || '',
      frequency: d.frequency || 'daily',
      is_active: d.isActive !== false,
      last_sent_at: d.lastSentAt || null
    })
  },
  interviews: {
    table: 'interviews',
    columns: d => ({
      room_id: d.roomId || null,
      application_id: d.applicationId || null,
      job_id: d.jobId || null,
      candidate_id: d.candidateId || null,
      recruiter_id: d.recruiterId || null,
      status: d.status || 'Upcoming',
      recording_url: d.recordingUrl || null
    })
  },
  interview_signals: {
    table: 'interview_signals',
    columns: d => ({
      room_id: d.roomId || '',
      sender_id: d.senderId || null,
      signal_type: d.signalType || null
    })
  },
  storage_objects: {
    table: 'storage_objects',
    columns: d => ({
      owner_id: d.ownerId || null,
      company_id: d.companyId || null,
      category: d.category || 'resume',
      provider: d.provider || 'local',
      storage_key: d.storageKey || d.id,
      url: d.url || '',
      mime_type: d.mimeType || 'application/octet-stream',
      size_bytes: Number(d.sizeBytes || 0),
      uploaded_at: d.uploadedAt || new Date().toISOString()
    })
  },
  subscriptions_invoices: {
    table: 'subscriptions_invoices',
    columns: d => ({
      user_id: d.userId || null,
      company_id: d.companyId || null,
      plan_code: d.planCode || 'free',
      amount_inr: Number(d.amountInr || 0),
      credits_delta: Number(d.creditsDelta || 0),
      status: d.status || 'paid',
      invoice_number: d.invoiceNumber || null
    })
  },
  support_tickets: {
    table: 'support_tickets',
    columns: d => ({
      email: d.email || null,
      type: d.type || 'support',
      status: d.status || 'Open'
    })
  },
  moderation_reports: {
    table: 'moderation_reports',
    columns: d => ({
      target_type: d.targetType || 'job',
      target_id: d.targetId || '',
      reporter_id: d.reporterId || null,
      status: d.status || 'Pending',
      resolution: d.resolution || null
    })
  },
  otp_verifications: {
    table: 'otp_verifications',
    columns: d => ({
      identifier: d.identifier || '',
      channel: d.channel || 'email',
      purpose: d.purpose || 'verify',
      verified: Boolean(d.verified),
      attempts: Number(d.attempts || 0),
      expires_at: d.expiresAt || new Date(Date.now() + 10 * 60 * 1000).toISOString()
    })
  },
  notification_outbox: {
    table: 'notification_outbox',
    columns: d => ({
      channel: d.channel || 'email',
      provider: d.provider || 'dev',
      recipient: d.recipient || '',
      template_type: d.templateType || null,
      status: d.status || 'logged_dev'
    })
  },
  skill_assessments: {
    table: 'skill_assessments',
    columns: d => ({
      category: d.category || 'Coding',
      skill_name: d.skillName || 'General',
      difficulty: d.difficulty || 'Intermediate',
      duration_seconds: Number(d.durationSeconds || 300)
    })
  },
  assessment_attempts: {
    table: 'assessment_attempts',
    columns: d => ({
      assessment_id: d.assessmentId || '',
      user_id: d.userId || '',
      status: d.status || 'in_progress',
      score: Number(d.score || 0),
      passed: Boolean(d.passed),
      expires_at: d.expiresAt || null
    })
  },
  opportunities: {
    table: 'opportunities',
    columns: d => ({
      type: d.type || null,
      status: d.status || null,
      niche_category: d.nicheCategory || null
    })
  },
  feed_posts: {
    table: 'feed_posts',
    columns: d => ({
      author_id: d.author?.id || d.authorId || null
    })
  },
  system_logs: {
    table: 'system_logs',
    columns: d => ({
      status: d.status || 'info'
    })
  },
  newsletter_subscribers: {
    table: 'newsletter_subscribers',
    columns: d => ({
      email: d.email || ''
    })
  }
};

// Static allow-list: column names are never taken from requests.
const INDEXED_LOOKUPS = {
  'users.email': 'email',
  'candidate_profiles.userId': 'user_id',
  'companies.slug': 'slug',
  'storage_objects.storageKey': 'storage_key'
};

function getTableConfig(canonicalName) {
  const cfg = TABLE_CONFIG[canonicalName];
  if (!cfg) {
    throw new Error(`Unknown PostgreSQL collection/table: ${canonicalName}`);
  }
  return cfg;
}

export async function initPostgres() {
  if (pgInitAttempted) {
    return { isPostgresEnabled: pgEnabled, pool };
  }
  pgInitAttempted = true;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return { isPostgresEnabled: false, pool: null };
  }

  try {
    const connection = new URL(databaseUrl);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(connection.hostname);
    const useSsl = !local || process.env.DATABASE_SSL === 'true';
    for (const key of ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey']) connection.searchParams.delete(key);
    pool = new Pool({
      connectionString: connection.toString(),
      ssl: useSsl ? { rejectUnauthorized: true, ...(process.env.DATABASE_CA_PEM ? { ca: process.env.DATABASE_CA_PEM.replace(/\\n/g, '\n') } : {}) } : false,
      max: Number(process.env.PG_POOL_MAX || 5),
      // Neon's free compute scales to zero; the first connection after idle can take a few seconds.
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000
    });
    // Neon closes idle connections; without this listener that event would crash the process.
    pool.on('error', () => console.warn('[PostgreSQL] Idle connection closed by server.'));

    await pool.query('SELECT 1');
    await runMigrations(pool);
    pgEnabled = true;
    return { isPostgresEnabled: true, pool };
  } catch (err) {
    // Report only the error class/code (e.g. 28P01 wrong password, ENOTFOUND bad host), never the URL.
    const reason = err?.code || err?.name || 'unknown';
    if (process.env.NODE_ENV === 'production') throw new Error(`Database connection or migration failed (${reason}).`, { cause: err });
    console.warn('[PostgreSQL] Connection or migration failed; local development fallback.');
    if (pool) {
      await pool.end().catch(() => {});
      pool = null;
    }
    pgEnabled = false;
    return { isPostgresEnabled: false, pool: null };
  }
}

export async function runMigrations(targetPool = pool) {
  if (!targetPool || schemaApplied) return;
  const sql = fs.readFileSync(SCHEMA_PATH, 'utf-8');
  await targetPool.query(sql);
  schemaApplied = true;
}

export function isPostgresActive() {
  return pgEnabled && Boolean(pool);
}

export function getPool() {
  return pool;
}

export async function querySql(sql, params = []) {
  if (!pool) throw new Error('PostgreSQL pool is not initialized');
  return pool.query(sql, params);
}

export async function pgList(canonicalName) {
  const { table } = getTableConfig(canonicalName);
  const res = await pool.query(`SELECT id, data FROM ${table} ORDER BY created_at DESC NULLS LAST`);
  return res.rows.map(r => ({ ...r.data, id: r.id }));
}

export async function pgGetById(canonicalName, id) {
  const { table } = getTableConfig(canonicalName);
  const res = await pool.query(`SELECT id, data FROM ${table} WHERE id = $1 LIMIT 1`, [id]);
  if (res.rowCount === 0) return null;
  return { ...res.rows[0].data, id: res.rows[0].id };
}

export async function pgFindOne(canonicalName, field, value) {
  if (value === undefined || value === null) return null;
  const { table } = getTableConfig(canonicalName);
  // Use typed, indexed columns for hot lookups (login email, profile owner, slug, file key).
  const column = INDEXED_LOOKUPS[`${canonicalName}.${field}`];
  const res = column
    ? await pool.query(`SELECT id, data FROM ${table} WHERE ${column} = $1 LIMIT 1`, [String(value)])
    : await pool.query(`SELECT id, data FROM ${table} WHERE data->>$1 = $2 LIMIT 1`, [field, String(value)]);
  if (res.rowCount === 0) return null;
  return { ...res.rows[0].data, id: res.rows[0].id };
}

export async function pgUpsert(canonicalName, id, payload) {
  const cfg = getTableConfig(canonicalName);
  const data = { ...payload, id };
  const cols = cfg.columns(data);
  const colNames = Object.keys(cols);
  const colValues = Object.values(cols);

  const allCols = ['id', ...colNames, 'data'];
  const placeholders = allCols.map((_, idx) => `$${idx + 1}`);
  const updates = [
    ...colNames.map(c => `${c} = EXCLUDED.${c}`),
    'data = EXCLUDED.data'
  ];

  // Add updated_at if table defines it (tables with created_at/updated_at or ignore safely via separate query if absent)
  const sql = `
    INSERT INTO ${cfg.table} (${allCols.join(', ')})
    VALUES (${placeholders.join(', ')})
    ON CONFLICT (id) DO UPDATE SET ${updates.join(', ')}
  `;

  await pool.query(sql, [id, ...colValues, JSON.stringify(data)]);
  return data;
}

export async function pgUpdate(canonicalName, id, partial) {
  const existing = await pgGetById(canonicalName, id);
  if (!existing) return null;
  const merged = { ...existing, ...partial, id, updatedAt: new Date().toISOString() };
  return pgUpsert(canonicalName, id, merged);
}

export async function pgRemove(canonicalName, id) {
  const { table } = getTableConfig(canonicalName);
  await pool.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
  return true;
}

export async function pgClearCollection(canonicalName) {
  const { table } = getTableConfig(canonicalName);
  await pool.query(`TRUNCATE TABLE ${table}`);
  return true;
}

export async function pgGetMeta(key, fallback = null) {
  const res = await pool.query(`SELECT value FROM app_meta WHERE key = $1 LIMIT 1`, [key]);
  if (res.rowCount === 0) return fallback;
  return res.rows[0].value ?? fallback;
}

export async function pgSetMeta(key, value) {
  await pool.query(
    `INSERT INTO app_meta (key, value, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
  return value;
}
