import jwt from 'jsonwebtoken';
import { getById } from '../data/store.js';
import { permittedIdentity, signingKey } from '../config/security.js';

export function signToken(user) {
  if (!permittedIdentity(user)) throw new Error('Session unavailable.');
  return jwt.sign(
    { uid: user.id, version: user.sessionVersion || 'initial' },
    signingKey,
    { expiresIn: '2h', issuer: 'jobify-api', audience: 'jobify-web', algorithm: 'HS256' }
  );
}

export function sanitizeUser(user) {
  if (!user) return null;
  const safe = { ...user };
  delete safe.passwordHash;
  delete safe.sessionVersion;
  return safe;
}

export function getRoleAvatar(role) {
  if (role === 'recruiter') {
    return 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';
  }
  if (role === 'admin') {
    return 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150';
  }
  return 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150';
}

async function resolveRequestUser(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return { user: null, isAuthenticated: false };
  }

  // Provider tokens are exchanged only at the verified Firebase endpoint.
  const decoded = jwt.verify(token, signingKey, { algorithms: ['HS256'], issuer: 'jobify-api', audience: 'jobify-web' });
  const user = await getById('users', decoded.uid);
  if (!permittedIdentity(user) || decoded.version !== (user.sessionVersion || 'initial')) {
    throw Object.assign(new Error('User account not found'), { status: 401 });
  }
  return { user, isAuthenticated: true };
}

/**
 * Soft-attaches authenticated user from Bearer token (sets req.user = null when unauthenticated or invalid token).
 */
export async function optionalAuth(req, res, next) {
  try {
    const { user, isAuthenticated } = await resolveRequestUser(req);
    if (user?.isBlocked) {
      return res.status(403).json({
        error: 'Your account has been suspended by a Jobify administrator.'
      });
    }
    req.user = user;
    req.isAuthenticated = isAuthenticated;
    req.authError = null;
    return next();
  } catch (err) {
    req.user = null;
    req.isAuthenticated = false;
    req.authError = err;
    return next();
  }
}

export const attachUser = optionalAuth;

/**
 * Enforces valid authentication and non-blocked user status.
 */
export async function requireAuth(req, res, next) {
  try {
    if (req.authError) {
      return res.status(req.authError.status || 401).json({
        error: req.authError.message || 'Invalid or expired authentication token'
      });
    }
    if (req.isAuthenticated === undefined) {
      const { user, isAuthenticated } = await resolveRequestUser(req);
      req.user = user;
      req.isAuthenticated = isAuthenticated;
    }
    if (!req.isAuthenticated || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.user.isBlocked) {
      return res.status(403).json({
        error: 'Your account has been suspended by a Jobify administrator.'
      });
    }
    return next();
  } catch (err) {
    return res.status(err.status || 401).json({
      error: 'Invalid or expired session. Please sign in again.'
    });
  }
}

/**
 * Strict RBAC guard checking authenticated user role (never trusts spoofable client headers).
 */
export function requireRole(...roles) {
  return async (req, res, next) => {
    if (req.authError) {
      return res.status(req.authError.status || 401).json({
        error: req.authError.message || 'Invalid or expired authentication token'
      });
    }
    if (req.isAuthenticated === undefined) {
      try {
        const { user, isAuthenticated } = await resolveRequestUser(req);
        req.user = user;
        req.isAuthenticated = isAuthenticated;
      } catch (err) {
        return res.status(err.status || 401).json({
          error: 'Invalid or expired session. Please sign in again.'
        });
      }
    }

    if (!req.isAuthenticated || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.user.isBlocked) {
      return res.status(403).json({
        error: 'Your account has been suspended by a Jobify administrator.'
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
    }
    return next();
  };
}
