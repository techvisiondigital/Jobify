import express from 'express';
import crypto from 'node:crypto';
import { runDueDigests } from '../digests.js';
import { clientAddress } from '../config/security.js';

const router = express.Router();
let running = false;

function authorized(req) {
  const secret = process.env.CRON_SECRET?.trim() || '';
  const header = req.get('authorization') || '';
  if (secret.length < 32 || !header.startsWith('Bearer ')) return false;
  const given = crypto.createHash('sha256').update(header.slice(7)).digest();
  const expected = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(given, expected);
}

// Deployment check (needs CRON_SECRET): shows the caller the address the rate limiter sees for them.
router.get('/diagnostics', (req, res) => {
  if (!authorized(req)) return res.sendStatus(404);
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').filter(part => part.trim());
  res.json({
    rateLimitAddress: clientAddress(req),
    fromPlatformHeader: clientAddress(req) !== req.ip,
    forwardedEntries: forwarded.length,
    trustProxyHops: req.app.get('trust proxy')
  });
});

// Called hourly by a scheduler (for example Google Cloud Scheduler). Returns only counts.
router.post('/alerts/dispatch', async (req, res, next) => {
  if (!authorized(req)) return res.sendStatus(404);
  if (running) return res.status(409).json({ error: 'A dispatch run is already in progress.' });
  running = true;
  try {
    res.json(await runDueDigests());
  } catch (err) {
    next(err);
  } finally {
    running = false;
  }
});

export default router;
