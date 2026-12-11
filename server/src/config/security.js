import crypto from 'node:crypto';
import net from 'node:net';

export const production = process.env.NODE_ENV === 'production';
export const demoMode = !production && process.env.ALLOW_DEMO_AUTH === 'true';
const configured = process.env.JWT_SECRET?.trim();
const usable = configured && Buffer.byteLength(configured) >= 32 && !/example|change|placeholder|replace|dev-secret/i.test(configured);
if (production && !usable) throw new Error('Production requires an independent high-entropy JWT_SECRET.');
export const signingKey = usable ? configured : crypto.randomBytes(48).toString('base64url');
export const permittedIdentity = user => user && !user.isBlocked &&
  (demoMode || !String(user.id).startsWith('demo-')) && !String(user.id).startsWith('oauth-');

// Which address identifies a visitor for rate limits.
// Render sits behind Cloudflare, which sets CF-Connecting-IP itself (a visitor cannot forge it),
// so there CLIENT_IP_HEADER=cf-connecting-ip. Google Cloud Run uses TRUST_PROXY_HOPS=1 instead.
// Only set CLIENT_IP_HEADER on a platform whose edge always overwrites that header.
const clientIpHeader = (process.env.CLIENT_IP_HEADER || '').trim().toLowerCase();
export function clientAddress(req) {
  if (clientIpHeader) {
    const value = String(req.headers[clientIpHeader] || '').trim();
    if (net.isIP(value)) return value;
  }
  return req.ip;
}

// A per-process backstop. Apply shared quotas at the ingress for multi-replica deployments.
export function rateLimit(max, windowMs) {
  const entries = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of entries) if (entry.until <= now) entries.delete(key);
  }, windowMs);
  timer.unref();
  return (req, res, next) => {
    const now = Date.now();
    const key = clientAddress(req);
    let entry = entries.get(key);
    if (!entry || entry.until <= now) {
      if (!entry && entries.size >= 20000) return res.status(429).json({ error: 'Please retry later.' });
      entry = { until: now + windowMs, count: 0 };
      entries.set(key, entry);
    }
    if (++entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please retry later.' });
    }
    next();
  };
}
