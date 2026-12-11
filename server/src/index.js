import 'dotenv/config';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ensureSeeded, getDbMode, getStorageMode } from './data/store.js';
import { getActiveProvider, getLocalUploadRoot, missingProductionStorageSettings } from './services/storageService.js';
import { getSearchStatus } from './services/searchService.js';
import { getGatewayStatus } from './services/notificationService.js';
import path from 'node:path';
import { rateLimit, production } from './config/security.js';
import { initFirebase } from './config/firebase.js';
import assetRoutes from './routes/assets.js';
import internalRoutes from './routes/internal.js';
import authRoutes from './routes/auth.js';
import jobsRoutes from './routes/jobs.js';
import opportunitiesRoutes from './routes/opportunities.js';
import feedRoutes from './routes/feed.js';
import resumeRoutes from './routes/resume.js';
import candidateRoutes from './routes/candidate.js';
import recruiterRoutes from './routes/recruiter.js';
import companiesRoutes from './routes/companies.js';
import billingRoutes from './routes/billing.js';
import adminRoutes from './routes/admin.js';
import contactRoutes from './routes/contact.js';
import chatRoutes from './routes/chat.js';
import assessmentsRoutes from './routes/assessments.js';
import interviewsRoutes from './routes/interviews.js';

const app = express();
const PORT = process.env.PORT || 5000;
app.disable('x-powered-by');
// Cloud Run's front end appends the real client IP as the last X-Forwarded-For entry.
// TRUST_PROXY_HOPS=1 there; 0 (default) locally so the header cannot be spoofed.
app.set('trust proxy', Number.parseInt(process.env.TRUST_PROXY_HOPS || '0', 10) || 0);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (
    process.env.NODE_ENV !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin)
  ) {
    return true;
  }
  return false;
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(Object.assign(new Error('Origin not allowed by Jobify CORS policy'), { status: 403 }));
      }
    },
    credentials: false
  })
);
app.use('/api', rateLimit(600, 60000));
app.use('/api/auth', rateLimit(80, 15 * 60000));
app.use(['/api/auth/login','/api/auth/register','/api/auth/otp','/api/auth/forgot-password','/api/auth/reset-password'], rateLimit(25, 15 * 60000));
app.use(['/api/contact','/api/chat'], rateLimit(20, 60000));
app.use(express.json({ limit: '128kb' }));
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Safe local fallback object storage static mount (/uploads)
const uploadRoot = getLocalUploadRoot();
if (!production) fs.mkdirSync(uploadRoot, { recursive: true });
for (const folder of ['photos', 'company_media']) {
  app.use(`/uploads/${folder}`, (req, res, next) => /\.(png|jpe?g|webp)$/i.test(req.path) ? next() : res.sendStatus(404),
    express.static(path.join(uploadRoot, folder), { dotfiles: 'deny', index: false }));
}
app.use('/uploads', (_req, res) => res.sendStatus(404));
app.use('/api/assets', assetRoutes);
app.use('/api/internal', internalRoutes);

// Health endpoint
app.get('/api/health', async (_req, res) => {
  const [searchStatus, gatewayStatus] = await Promise.all([
    getSearchStatus().catch(() => ({ engine: 'local-indexed', connected: false })),
    getGatewayStatus(false).catch(() => ({ email: { provider: 'resend', configured: false }, sms: { provider: 'twilio', configured: false } }))
  ]);

  res.json({
    ok: true,
    service: 'jobify-backend',
    brand: 'Jobify',
    dbMode: getDbMode(),
    storageMode: getStorageMode(),
    storageProvider: getActiveProvider(),
    searchEngine: searchStatus.engine,
    googleSignIn: initFirebase().isFirebaseEnabled,
    notificationGateways: {
      email: { configured: gatewayStatus.email.configured, provider: gatewayStatus.email.provider },
      sms: gatewayStatus.sms
    },
    timestamp: new Date().toISOString()
  });
});

// Route mounts
app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobsRoutes);
app.use('/api/opportunities', opportunitiesRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/candidate', candidateRoutes);
app.use('/api/recruiter', recruiterRoutes);
app.use('/api/companies', companiesRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/assessments', assessmentsRoutes);
app.use('/api/interviews', interviewsRoutes);

// Error handler (including multer errors)
app.use((err, _req, res, _next) => {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error('[Jobify API Error]', status);
  res.status(status).json({ error: status >= 500 ? 'Internal server error.' : 'Request rejected.' });
});

function checkProductionConfig() {
  const missing = ['DATABASE_URL', 'CLIENT_URL'].filter(name => !process.env[name]?.trim());
  missing.push(...missingProductionStorageSettings());
  if (missing.length) throw new Error(`Missing production settings: ${missing.join(', ')}`);
  const optional = {
    'Resend email (OTP, password reset, alerts)': ['RESEND_API_KEY', 'EMAIL_FROM'],
    'Twilio SMS': ['TWILIO_ACCOUNT_SID'],
    'Google sign-in': ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'],
    'Scheduled job alerts': ['CRON_SECRET']
  };
  for (const [feature, names] of Object.entries(optional)) {
    const absent = names.filter(name => !process.env[name]?.trim());
    if (absent.length) console.warn(`[Jobify Config] ${feature} disabled; missing ${absent.join(', ')}`);
  }
}

async function startServer() {
  if (production) checkProductionConfig();
  await ensureSeeded();
  if (production && getActiveProvider() === 'local') throw new Error('Cloudflare R2 storage is required in production.');
  app.listen(PORT, production ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(
      `[Jobify API] Listening on port ${PORT} (db: ${getDbMode()}, storage: ${getActiveProvider()})`
    );
  });
}

startServer().catch(err => {
  console.error('[Jobify Startup Error]', err.message);
  process.exit(1);
});
