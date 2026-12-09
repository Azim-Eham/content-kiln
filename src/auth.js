import crypto from 'node:crypto';
import { cleanText } from './domain.js';

export const ROLES = ['Owner', 'Admin', 'Editor', 'Client Approver', 'Client Viewer'];
export const AGENCY_ROLES = ['Owner', 'Admin', 'Editor'];
export const CLIENT_ROLES = ['Client Approver', 'Client Viewer'];

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const INVITE_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours
export const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 10) {
    return 'Password must be at least 10 characters long.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  const keyBuf = Buffer.from(hexKey, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token, secret = '') {
  if (secret) {
    return crypto.createHmac('sha256', secret).update(String(token)).digest('hex');
  }
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function constantTimeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function buildSessionCookie(token, { secure = false, maxAgeSec = Math.floor(SESSION_TTL_MS / 1000) } = {}) {
  const parts = [
    `ck_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSec}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie({ secure = false } = {}) {
  return buildSessionCookie('', { secure, maxAgeSec: 0 });
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    clientId: user.clientId || '',
    disabled: Boolean(user.disabled),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null
  };
}

export function isAgencyRole(role) {
  return AGENCY_ROLES.includes(role);
}

export function isClientRole(role) {
  return CLIENT_ROLES.includes(role);
}

export function canManageUsers(role) {
  return role === 'Owner' || role === 'Admin';
}

export function canManageBackups(role) {
  return role === 'Owner' || role === 'Admin';
}

export function canEditAgencyData(role) {
  return role === 'Owner' || role === 'Admin' || role === 'Editor';
}

export function canApproveContent(role) {
  return role === 'Owner' || role === 'Admin' || role === 'Editor' || role === 'Client Approver';
}

/**
 * In-memory login rate limiter with exponential-ish lockout after 5 failed attempts.
 */
export class LoginRateLimiter {
  constructor({ maxAttempts = 5, windowMs = 60_000 } = {}) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.attempts = new Map();
  }

  check(key) {
    const now = Date.now();
    const rec = this.attempts.get(key);
    if (!rec) return { allowed: true };
    if (now > rec.resetAt) {
      this.attempts.delete(key);
      return { allowed: true };
    }
    if (rec.count >= this.maxAttempts) {
      return { allowed: false, retryAfterSec: Math.ceil((rec.resetAt - now) / 1000) };
    }
    return { allowed: true };
  }

  recordFailure(key) {
    const now = Date.now();
    const rec = this.attempts.get(key);
    if (!rec || now > rec.resetAt) {
      this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
    } else {
      rec.count += 1;
    }
  }

  reset(key) {
    this.attempts.delete(key);
  }
}

/**
 * Filter full state according to authenticated user's role & tenant assignment.
 * Never returns password hashes, session hashes, or token hashes.
 */
export function sanitizeStateForUser(state, user) {
  const base = {
    meta: state.meta,
    leads: isAgencyRole(user.role) ? (state.leads || []) : [],
    packages: isAgencyRole(user.role) ? (state.packages || []) : [],
    prospects: isAgencyRole(user.role) ? (state.prospects || []) : [],
    intakes: isAgencyRole(user.role) ? (state.intakes || []) : [],
    briefs: isAgencyRole(user.role) ? (state.briefs || []) : [],
    proposals: isAgencyRole(user.role)
      ? (state.proposals || [])
      : [],
    integrations: canManageUsers(user.role) ? (state.integrations || []) : [],
    salesDemo: canManageUsers(user.role) ? (state.salesDemo || null) : null,
    clientConnections: isClientRole(user.role)
      ? (state.clientConnections || []).filter((c) => c.clientId === user.clientId)
      : (state.clientConnections || []),
    auditLog: canManageUsers(user.role) ? (state.auditLog || []).slice(0, 100) : [],
    retention: canManageUsers(user.role) ? (state.retention || { auditLogDays: 90, leadsDays: 180 }) : undefined
  };

  if (isClientRole(user.role)) {
    const cid = user.clientId;
    return {
      ...base,
      activeClientId: cid,
      clients: (state.clients || []).filter((c) => c.id === cid),
      research: [],
      contentItems: (state.contentItems || []).filter((i) => i.clientId === cid),
      media: (state.media || []).filter((m) => m.clientId === cid),
      analytics: (state.analytics || []).filter((a) => a.clientId === cid)
    };
  }

  return {
    ...base,
    activeClientId: state.activeClientId,
    clients: state.clients || [],
    research: state.research || [],
    contentItems: state.contentItems || [],
    media: state.media || [],
    analytics: state.analytics || []
  };
}

export function validateEmail(email) {
  const e = cleanText(email, 160).toLowerCase();
  if (!e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return e;
}
