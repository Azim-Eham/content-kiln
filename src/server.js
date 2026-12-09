import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { JsonStore } from './store.js';
import {
  INVITE_TTL_MS,
  LoginRateLimiter,
  RESET_TTL_MS,
  ROLES,
  SESSION_TTL_MS,
  buildSessionCookie,
  canApproveContent,
  canEditAgencyData,
  canManageBackups,
  canManageUsers,
  clearSessionCookie,
  constantTimeEqualStr,
  generateToken,
  hashPassword,
  hashToken,
  isAgencyRole,
  isClientRole,
  parseCookies,
  sanitizeStateForUser,
  sanitizeUser,
  validateEmail,
  validatePasswordStrength,
  verifyPassword
} from './auth.js';
import {
  cleanText,
  generateContentDrafts,
  makeId,
  parseCsv,
  toCsv,
  toIcs,
  validateAnalytics,
  validateClient,
  validateContentItem,
  validateLead,
  validateResearch,
  validateUploadMeta
} from './domain.js';
import {
  CLIENT_STATUSES,
  appendAudit,
  briefToContentItem,
  buildMonthlyReport,
  convertProspectToClient,
  createBackupBundle,
  deleteClientData,
  exportClientBundle,
  generateSamplePack,
  makeDefaultIntake,
  makeDefaultOnboardingChecklist,
  makeDefaultProductionChecklist,
  monthlyReportToMarkdown,
  previewMonthlyPlan,
  proposalToMarkdown,
  proposalToPrintableHtml,
  proposeBriefsFromTranscript,
  purgeByRetention,
  samplePackToMarkdown,
  samplePackToPrintableHtml,
  validateBrief,
  validateIntake,
  validateMagicBytes,
  validatePackage,
  validateProposal,
  validateProspect,
  verifyBackupBundle
} from './stage2.js';
import {
  INTEGRATION_STATUSES,
  getEnvPresence,
  validateClientConnection
} from './integrations.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '../public');
const DEFAULT_DOCS_DIR = path.resolve(__dirname, '../docs/integrations');
const DEFAULT_SALES_DOCS_DIR = path.resolve(__dirname, '../docs/sales-demo');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

function setSecurityHeaders(res, reqId) {
  res.setHeader('X-Request-Id', reqId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'"
  );
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8', filename = '') {
  const headers = {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(text)
  };
  if (filename) {
    headers['Content-Disposition'] = `attachment; filename="${filename}"`;
  }
  res.writeHead(status, headers);
  res.end(text);
}

async function readJsonBody(req, maxBytes = 256 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON body');
    err.status = 400;
    throw err;
  }
}

export function resolveSafeStaticPath(publicDir, reqPathname) {
  if (!reqPathname || reqPathname.includes('\0')) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(reqPathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  if (!rel || rel.split('/').some((seg) => seg === '..')) return null;
  const root = path.resolve(publicDir);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

function getClientIp(req, trustProxy) {
  if (trustProxy && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

export async function createAppServer({ dataDir, publicDir = DEFAULT_PUBLIC_DIR, config: configOverride, log = true } = {}) {
  const config = configOverride || loadConfig(process.env);
  const effectiveDataDir = dataDir || config.dataDir;
  const store = new JsonStore(effectiveDataDir);
  await store.init();
  const rateLimiter = new LoginRateLimiter({ maxAttempts: 5, windowMs: 60_000 });

  function getSessionAndUser(req) {
    const state = store.getState();
    const cookies = parseCookies(req);
    const rawToken = cookies.ck_session;
    if (!rawToken) return { session: null, user: null };
    const tokenHash = hashToken(rawToken, config.sessionSecret);
    const now = Date.now();
    const session = (state.sessions || []).find((s) => s.tokenHash === tokenHash && Date.parse(s.expiresAt) > now);
    if (!session) return { session: null, user: null };
    const user = (state.users || []).find((u) => u.id === session.userId && !u.disabled);
    if (!user) return { session: null, user: null };
    return { session, user };
  }

  function createSessionForUser(state, userId) {
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken, config.sessionSecret);
    const csrfToken = generateToken();
    const now = Date.now();
    state.sessions = (state.sessions || []).filter((s) => Date.parse(s.expiresAt) > now);
    state.sessions.push({
      id: makeId('ses'),
      userId,
      tokenHash,
      csrfToken,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_TTL_MS).toISOString()
    });
    return { rawToken, csrfToken };
  }

  function assertTenantClient(user, targetClientId) {
    if (isClientRole(user.role)) {
      return targetClientId === user.clientId;
    }
    return true;
  }

  const server = http.createServer(async (req, res) => {
    const reqId = crypto.randomUUID();
    const started = Date.now();
    setSecurityHeaders(res, reqId);

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    res.on('finish', () => {
      if (log) {
        console.log(JSON.stringify({
          ts: new Date().toISOString(),
          reqId,
          method,
          path: pathname,
          status: res.statusCode,
          ms: Date.now() - started
        }));
      }
    });

    try {
      // --- Health & Readiness ---
      if (method === 'GET' && (pathname === '/healthz' || pathname === '/api/health')) {
        return sendJson(res, 200, { ok: true, stage: 3, app: 'ContentKiln Studio' });
      }
      if (method === 'GET' && pathname === '/readyz') {
        const writable = await store.isWritable();
        const ready = Boolean(store.getState()) && writable;
        return sendJson(res, ready ? 200 : 503, { ready, writable, recoveredFromCorrupt: store.recoveredFromCorrupt });
      }

      // --- Public Lead Form ---
      if (method === 'POST' && pathname === '/api/leads') {
        const body = await readJsonBody(req);
        const { error, value } = validateLead(body);
        if (error) return sendJson(res, 400, { error });
        const state = store.getState();
        const lead = { id: makeId('lead'), ...value, createdAt: new Date().toISOString() };
        state.leads.unshift(lead);
        appendAudit(state, { actor: 'public-lead-form', action: 'lead.created', entity: 'lead', entityId: lead.id });
        await store.save();
        return sendJson(res, 201, { lead });
      }

      // --- Auth Status & Public Auth Flows ---
      if (method === 'GET' && pathname === '/api/auth/status') {
        const state = store.getState();
        const needsSetup = (state.users || []).length === 0;
        const { session, user } = getSessionAndUser(req);
        return sendJson(res, 200, {
          needsSetup,
          authenticated: Boolean(user),
          user: sanitizeUser(user),
          csrfToken: session?.csrfToken || null
        });
      }

      if (method === 'POST' && pathname === '/api/auth/setup') {
        const state = store.getState();
        if ((state.users || []).length > 0) {
          return sendJson(res, 403, { error: 'Owner account already exists.' });
        }
        const body = await readJsonBody(req);
        const email = validateEmail(body.email);
        const name = cleanText(body.name, 100) || 'Agency Owner';
        const pwErr = validatePasswordStrength(body.password);
        if (!email) return sendJson(res, 400, { error: 'Valid email is required.' });
        if (pwErr) return sendJson(res, 400, { error: pwErr });

        const owner = {
          id: makeId('usr'),
          email,
          name,
          role: 'Owner',
          clientId: '',
          passwordHash: hashPassword(body.password),
          disabled: false,
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString()
        };
        state.users.push(owner);
        const { rawToken, csrfToken } = createSessionForUser(state, owner.id);
        appendAudit(state, { actor: owner.email, action: 'auth.owner_setup', entity: 'user', entityId: owner.id });
        await store.save();
        return sendJson(
          res,
          201,
          { user: sanitizeUser(owner), csrfToken },
          { 'Set-Cookie': buildSessionCookie(rawToken, { secure: config.cookieSecure }) }
        );
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const email = validateEmail(body.email) || '';
        const ip = getClientIp(req, config.trustProxy);
        const rateKey = `${ip}:${email}`;
        const limit = rateLimiter.check(rateKey);
        if (!limit.allowed) {
          return sendJson(res, 429, { error: `Too many failed attempts. Try again in ${limit.retryAfterSec}s.` });
        }

        const state = store.getState();
        const user = (state.users || []).find((u) => u.email === email);
        if (!user || user.disabled || !verifyPassword(body.password || '', user.passwordHash)) {
          rateLimiter.recordFailure(rateKey);
          return sendJson(res, 401, { error: 'Invalid email or password.' });
        }

        rateLimiter.reset(rateKey);
        user.lastLoginAt = new Date().toISOString();
        const { rawToken, csrfToken } = createSessionForUser(state, user.id);
        appendAudit(state, { actor: user.email, action: 'auth.login', entity: 'user', entityId: user.id });
        await store.save();
        return sendJson(
          res,
          200,
          { user: sanitizeUser(user), csrfToken },
          { 'Set-Cookie': buildSessionCookie(rawToken, { secure: config.cookieSecure }) }
        );
      }

      if (method === 'POST' && pathname === '/api/auth/accept-invite') {
        const body = await readJsonBody(req);
        const rawTok = cleanText(body.token, 128);
        const pwErr = validatePasswordStrength(body.password);
        const name = cleanText(body.name, 100);
        const email = validateEmail(body.email);
        if (!rawTok || !email || !name) return sendJson(res, 400, { error: 'Token, name, and valid email are required.' });
        if (pwErr) return sendJson(res, 400, { error: pwErr });

        const state = store.getState();
        const tokenHash = hashToken(rawTok, config.sessionSecret);
        const now = Date.now();
        const invite = (state.invites || []).find(
          (i) => i.tokenHash === tokenHash && !i.revoked && !i.usedAt && Date.parse(i.expiresAt) > now
        );
        if (!invite) return sendJson(res, 400, { error: 'Invite link is invalid, expired, or already used.' });
        if ((state.users || []).some((u) => u.email === email)) {
          return sendJson(res, 400, { error: 'An account with this email already exists.' });
        }

        const user = {
          id: makeId('usr'),
          email,
          name,
          role: invite.role,
          clientId: invite.clientId || '',
          passwordHash: hashPassword(body.password),
          disabled: false,
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString()
        };
        invite.usedAt = new Date().toISOString();
        invite.usedByUserId = user.id;
        state.users.push(user);
        const { rawToken, csrfToken } = createSessionForUser(state, user.id);
        appendAudit(state, { actor: user.email, action: 'invite.accepted', entity: 'user', entityId: user.id, details: `Role: ${user.role}` });
        await store.save();
        return sendJson(
          res,
          201,
          { user: sanitizeUser(user), csrfToken },
          { 'Set-Cookie': buildSessionCookie(rawToken, { secure: config.cookieSecure }) }
        );
      }

      if (method === 'POST' && pathname === '/api/auth/reset-password') {
        const body = await readJsonBody(req);
        const rawTok = cleanText(body.token, 128);
        const pwErr = validatePasswordStrength(body.newPassword);
        if (!rawTok) return sendJson(res, 400, { error: 'Reset token is required.' });
        if (pwErr) return sendJson(res, 400, { error: pwErr });

        const state = store.getState();
        const tokenHash = hashToken(rawTok, config.sessionSecret);
        const now = Date.now();
        const reset = (state.passwordResets || []).find(
          (r) => r.tokenHash === tokenHash && !r.usedAt && Date.parse(r.expiresAt) > now
        );
        if (!reset) return sendJson(res, 400, { error: 'Reset token is invalid, expired, or already used.' });
        const user = (state.users || []).find((u) => u.id === reset.userId && !u.disabled);
        if (!user) return sendJson(res, 400, { error: 'Account unavailable.' });

        user.passwordHash = hashPassword(body.newPassword);
        reset.usedAt = new Date().toISOString();
        state.sessions = (state.sessions || []).filter((s) => s.userId !== user.id);
        appendAudit(state, { actor: user.email, action: 'auth.password_reset_completed', entity: 'user', entityId: user.id });
        await store.save();
        return sendJson(res, 200, { ok: true });
      }

      // --- Static Files (served publicly so SPA can render Setup/Login/Landing) ---
      if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/') && !pathname.startsWith('/docs/')) {
        const filePath = resolveSafeStaticPath(publicDir, pathname);
        if (!filePath) return sendJson(res, 403, { error: 'Forbidden path' });
        const stat = await fs.stat(filePath).catch(() => null);
        if (!stat || !stat.isFile()) return sendJson(res, 404, { error: 'Not found' });
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_MAP[ext] || 'application/octet-stream';
        const buf = await fs.readFile(filePath);
        res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': buf.length });
        return res.end(method === 'HEAD' ? undefined : buf);
      }

      // --- AUTHENTICATED API GATE ---
      const { session, user } = getSessionAndUser(req);
      if (!user || !session) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }

      // CSRF protection for all state-changing authenticated requests
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
        const csrfHeader = req.headers['x-csrf-token'];
        if (!csrfHeader || !constantTimeEqualStr(String(csrfHeader), session.csrfToken)) {
          return sendJson(res, 403, { error: 'Invalid or missing CSRF token.' });
        }
      }

      const state = store.getState();

      // --- Authenticated Auth Routes ---
      if (method === 'POST' && pathname === '/api/auth/logout') {
        state.sessions = (state.sessions || []).filter((s) => s.id !== session.id);
        appendAudit(state, { actor: user.email, action: 'auth.logout', entity: 'session', entityId: session.id });
        await store.save();
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie({ secure: config.cookieSecure }) });
      }

      if (method === 'POST' && pathname === '/api/auth/logout-all') {
        state.sessions = (state.sessions || []).filter((s) => s.userId !== user.id);
        appendAudit(state, { actor: user.email, action: 'auth.logout_all', entity: 'user', entityId: user.id });
        await store.save();
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie({ secure: config.cookieSecure }) });
      }

      if (method === 'POST' && pathname === '/api/auth/change-password') {
        const body = await readJsonBody(req);
        if (!verifyPassword(body.currentPassword || '', user.passwordHash)) {
          return sendJson(res, 400, { error: 'Current password is incorrect.' });
        }
        const pwErr = validatePasswordStrength(body.newPassword);
        if (pwErr) return sendJson(res, 400, { error: pwErr });
        user.passwordHash = hashPassword(body.newPassword);
        state.sessions = (state.sessions || []).filter((s) => s.userId !== user.id);
        const { rawToken, csrfToken } = createSessionForUser(state, user.id);
        appendAudit(state, { actor: user.email, action: 'auth.password_changed', entity: 'user', entityId: user.id });
        await store.save();
        return sendJson(
          res,
          200,
          { ok: true, csrfToken },
          { 'Set-Cookie': buildSessionCookie(rawToken, { secure: config.cookieSecure }) }
        );
      }

      // --- State (Role & Tenant Filtered) ---
      if (method === 'GET' && pathname === '/api/state') {
        return sendJson(res, 200, sanitizeStateForUser(state, user));
      }

      // --- User & Invite Management (Owner / Admin only) ---
      if (method === 'GET' && pathname === '/api/users') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        return sendJson(res, 200, {
          users: (state.users || []).map(sanitizeUser),
          invites: (state.invites || []).map((i) => ({
            id: i.id,
            role: i.role,
            clientId: i.clientId || '',
            expiresAt: i.expiresAt,
            revoked: Boolean(i.revoked),
            usedAt: i.usedAt || null,
            createdAt: i.createdAt
          }))
        });
      }

      const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
      if (userMatch && method === 'PATCH') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const targetId = decodeURIComponent(userMatch[1]);
        const target = (state.users || []).find((u) => u.id === targetId);
        if (!target) return sendJson(res, 404, { error: 'User not found' });
        const body = await readJsonBody(req);
        const nextRole = ROLES.includes(body.role) ? body.role : target.role;
        const nextDisabled = body.disabled !== undefined ? Boolean(body.disabled) : target.disabled;

        const activeOwners = (state.users || []).filter((u) => u.role === 'Owner' && !u.disabled);
        if (target.role === 'Owner' && activeOwners.length <= 1 && (nextDisabled || nextRole !== 'Owner')) {
          return sendJson(res, 400, { error: 'Cannot disable or demote the last active Owner.' });
        }
        target.role = nextRole;
        target.disabled = nextDisabled;
        if (body.clientId !== undefined) target.clientId = cleanText(body.clientId, 80);
        if (target.disabled) {
          state.sessions = (state.sessions || []).filter((s) => s.userId !== target.id);
        }
        appendAudit(state, { actor: user.email, action: 'user.updated', entity: 'user', entityId: target.id, details: `role=${target.role}, disabled=${target.disabled}` });
        await store.save();
        return sendJson(res, 200, { user: sanitizeUser(target) });
      }

      const userRevokeMatch = pathname.match(/^\/api\/users\/([^/]+)\/revoke-sessions$/);
      if (userRevokeMatch && method === 'POST') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const targetId = decodeURIComponent(userRevokeMatch[1]);
        const target = (state.users || []).find((u) => u.id === targetId);
        if (!target) return sendJson(res, 404, { error: 'User not found' });
        state.sessions = (state.sessions || []).filter((s) => s.userId !== target.id);
        appendAudit(state, { actor: user.email, action: 'user.sessions_revoked', entity: 'user', entityId: target.id });
        await store.save();
        return sendJson(res, 200, { ok: true });
      }

      const userResetMatch = pathname.match(/^\/api\/users\/([^/]+)\/reset-link$/);
      if (userResetMatch && method === 'POST') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const targetId = decodeURIComponent(userResetMatch[1]);
        const target = (state.users || []).find((u) => u.id === targetId && !u.disabled);
        if (!target) return sendJson(res, 404, { error: 'Active user not found' });
        const rawTok = generateToken();
        state.passwordResets.unshift({
          id: makeId('rst'),
          userId: target.id,
          tokenHash: hashToken(rawTok, config.sessionSecret),
          expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString(),
          usedAt: null,
          createdAt: new Date().toISOString()
        });
        appendAudit(state, { actor: user.email, action: 'user.reset_link_created', entity: 'user', entityId: target.id });
        await store.save();
        return sendJson(res, 201, {
          token: rawTok,
          resetUrl: `${config.appBaseUrl}/#reset=${rawTok}`,
          expiresInMinutes: 60
        });
      }

      if (method === 'POST' && pathname === '/api/invites') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const role = ROLES.includes(body.role) ? body.role : null;
        if (!role || role === 'Owner') return sendJson(res, 400, { error: 'Valid non-Owner role is required.' });
        const clientId = cleanText(body.clientId, 80);
        if (isClientRole(role) && !clientId) {
          return sendJson(res, 400, { error: 'Client assignment is required for Client Approver/Viewer roles.' });
        }
        const rawTok = generateToken();
        const invite = {
          id: makeId('inv'),
          role,
          clientId,
          tokenHash: hashToken(rawTok, config.sessionSecret),
          expiresAt: new Date(Date.now() + INVITE_TTL_MS).toISOString(),
          revoked: false,
          usedAt: null,
          createdAt: new Date().toISOString()
        };
        state.invites.unshift(invite);
        appendAudit(state, { actor: user.email, action: 'invite.created', entity: 'invite', entityId: invite.id, details: `role=${role}` });
        await store.save();
        return sendJson(res, 201, {
          invite: { id: invite.id, role: invite.role, clientId: invite.clientId, expiresAt: invite.expiresAt },
          token: rawTok,
          inviteUrl: `${config.appBaseUrl}/#invite=${rawTok}`
        });
      }

      const invRevokeMatch = pathname.match(/^\/api\/invites\/([^/]+)\/revoke$/);
      if (invRevokeMatch && method === 'POST') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const invId = decodeURIComponent(invRevokeMatch[1]);
        const inv = (state.invites || []).find((i) => i.id === invId);
        if (!inv) return sendJson(res, 404, { error: 'Invite not found' });
        inv.revoked = true;
        appendAudit(state, { actor: user.email, action: 'invite.revoked', entity: 'invite', entityId: inv.id });
        await store.save();
        return sendJson(res, 200, { ok: true });
      }

      // --- Clients ---
      if (method === 'POST' && pathname === '/api/clients') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateClient(body);
        if (error) return sendJson(res, 400, { error });
        const client = {
          id: makeId('cli'),
          ...value,
          status: CLIENT_STATUSES.includes(body.status) ? body.status : 'Onboarding',
          packageId: cleanText(body.packageId, 80),
          intake: body.intake ? { ...makeDefaultIntake(value), ...body.intake } : makeDefaultIntake(value),
          onboardingChecklist: Array.isArray(body.onboardingChecklist) && body.onboardingChecklist.length
            ? body.onboardingChecklist
            : makeDefaultOnboardingChecklist()
        };
        state.clients.push(client);
        state.activeClientId = client.id;
        appendAudit(state, { actor: user.email, action: 'client.created', entity: 'client', entityId: client.id });
        await store.save();
        return sendJson(res, 201, { client, activeClientId: state.activeClientId });
      }

      const clientMatch = pathname.match(/^\/api\/clients\/([^/]+)$/);
      if (clientMatch && method === 'PATCH') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const clientId = decodeURIComponent(clientMatch[1]);
        const idx = state.clients.findIndex((c) => c.id === clientId);
        if (idx === -1) return sendJson(res, 404, { error: 'Client not found' });
        const body = await readJsonBody(req);
        if (body.setActiveOnly) {
          state.activeClientId = clientId;
          await store.save();
          return sendJson(res, 200, { activeClientId: clientId, client: state.clients[idx] });
        }
        const cur = state.clients[idx];
        const merged = { ...cur, ...body, brandKit: { ...cur.brandKit, ...(body.brandKit || {}) } };
        const { error, value } = validateClient(merged);
        if (error) return sendJson(res, 400, { error });
        state.clients[idx] = {
          id: clientId,
          ...value,
          status: CLIENT_STATUSES.includes(body.status) ? body.status : (cur.status || 'Active'),
          packageId: body.packageId !== undefined ? cleanText(body.packageId, 80) : (cur.packageId || ''),
          intake: body.intake ? { ...(cur.intake || makeDefaultIntake(cur)), ...body.intake } : (cur.intake || makeDefaultIntake(cur)),
          onboardingChecklist: Array.isArray(body.onboardingChecklist) ? body.onboardingChecklist : (cur.onboardingChecklist || makeDefaultOnboardingChecklist())
        };
        appendAudit(state, { actor: user.email, action: 'client.updated', entity: 'client', entityId: clientId });
        await store.save();
        return sendJson(res, 200, { client: state.clients[idx] });
      }

      if (clientMatch && method === 'DELETE') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const clientId = decodeURIComponent(clientMatch[1]);
        const resDel = deleteClientData(state, clientId);
        if (!resDel) return sendJson(res, 404, { error: 'Client not found' });
        for (const m of resDel.deletedMedia) {
          await store.deleteUploadFile(m.storedName);
        }
        appendAudit(state, { actor: user.email, action: 'client.deleted', entity: 'client', entityId: clientId, details: resDel.removed.name });
        await store.save();
        return sendJson(res, 200, { deleted: clientId });
      }

      const clientExportMatch = pathname.match(/^\/api\/clients\/([^/]+)\/export\.json$/);
      if (clientExportMatch && method === 'GET') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const clientId = decodeURIComponent(clientExportMatch[1]);
        const bundle = exportClientBundle(state, clientId);
        if (!bundle) return sendJson(res, 404, { error: 'Client not found' });
        appendAudit(state, { actor: user.email, action: 'client.exported', entity: 'client', entityId: clientId });
        await store.save();
        return sendText(res, 200, JSON.stringify(bundle, null, 2), 'application/json; charset=utf-8', `client-${clientId}.json`);
      }

      const clientArchiveMatch = pathname.match(/^\/api\/clients\/([^/]+)\/archive$/);
      if (clientArchiveMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const clientId = decodeURIComponent(clientArchiveMatch[1]);
        const client = state.clients.find((c) => c.id === clientId);
        if (!client) return sendJson(res, 404, { error: 'Client not found' });
        client.archived = !client.archived;
        if (client.archived && state.activeClientId === clientId) {
          const next = state.clients.find((c) => !c.archived);
          if (next) state.activeClientId = next.id;
        }
        appendAudit(state, { actor: user.email, action: 'client.archive_toggled', entity: 'client', entityId: clientId });
        await store.save();
        return sendJson(res, 200, { client, activeClientId: state.activeClientId });
      }

      // --- Research Lab (Agency Only) ---
      if (method === 'POST' && pathname === '/api/research') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateResearch({ ...body, clientId: body.clientId || state.activeClientId });
        if (error) return sendJson(res, 400, { error });
        const record = { id: makeId('res'), ...value };
        state.research.unshift(record);
        await store.save();
        return sendJson(res, 201, { record });
      }

      if (method === 'POST' && pathname === '/api/research/import-csv') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const rows = parseCsv(body.csv || '');
        if (!rows.length) return sendJson(res, 400, { error: 'CSV must include a header row and at least one data row.' });
        const clientId = cleanText(body.clientId, 80) || state.activeClientId;
        const imported = [];
        for (const r of rows.slice(0, 200)) {
          const { error, value } = validateResearch({
            clientId,
            sourceHandle: r.source_handle || r.handle || r.creator || '@imported',
            platform: r.platform || 'Instagram',
            format: r.format || 'Short-Form Video',
            title: r.title || r.hook || r.topic || '',
            url: r.url || '',
            notes: r.notes || '',
            views: r.views,
            likes: r.likes,
            comments: r.comments,
            shares: r.shares,
            followers: r.followers
          });
          if (!error) {
            const record = { id: makeId('res'), ...value };
            state.research.unshift(record);
            imported.push(record);
          }
        }
        if (!imported.length) return sendJson(res, 400, { error: 'No valid rows found. Ensure a "title" or "hook" column is present.' });
        await store.save();
        return sendJson(res, 201, { importedCount: imported.length, records: imported });
      }

      const researchConvertMatch = pathname.match(/^\/api\/research\/([^/]+)\/convert$/);
      if (researchConvertMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const resId = decodeURIComponent(researchConvertMatch[1]);
        const rec = state.research.find((r) => r.id === resId);
        if (!rec) return sendJson(res, 404, { error: 'Research record not found' });
        const item = {
          id: makeId('cnt'),
          clientId: rec.clientId || state.activeClientId,
          title: rec.title,
          stage: 'Idea',
          platform: rec.platform,
          format: rec.format,
          dueDate: '',
          owner: 'Agency Producer',
          caption: `Inspired by ${rec.sourceHandle} (Outlier Score: ${rec.outlierScore})`,
          script: rec.notes || '',
          assetId: '',
          assetLink: rec.url || '',
          approvalStatus: 'Pending',
          revisionsUsed: 0,
          productionChecklist: makeDefaultProductionChecklist(),
          comments: []
        };
        state.contentItems.unshift(item);
        rec.convertedToItemId = item.id;
        await store.save();
        return sendJson(res, 201, { item, record: rec });
      }

      // --- Local Template Generator (Agency Only) ---
      if (method === 'POST' && pathname === '/api/generate') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const clientId = cleanText(body.clientId, 80) || state.activeClientId;
        const client = state.clients.find((c) => c.id === clientId);
        if (!client) return sendJson(res, 404, { error: 'Client not found' });
        const drafts = generateContentDrafts({
          brandKit: client.brandKit,
          topic: body.topic,
          platform: body.platform,
          format: body.format,
          angle: body.angle
        });
        return sendJson(res, 200, drafts);
      }

      // --- Content Pipeline ---
      if (method === 'POST' && pathname === '/api/content') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateContentItem({ ...body, clientId: body.clientId || state.activeClientId });
        if (error) return sendJson(res, 400, { error });
        const item = {
          id: makeId('cnt'),
          ...value,
          revisionsUsed: 0,
          productionChecklist: Array.isArray(body.productionChecklist) ? body.productionChecklist : makeDefaultProductionChecklist(),
          comments: []
        };
        state.contentItems.unshift(item);
        await store.save();
        return sendJson(res, 201, { item });
      }

      const contentMatch = pathname.match(/^\/api\/content\/([^/]+)$/);
      if (contentMatch && method === 'PATCH') {
        if (!canApproveContent(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const itemId = decodeURIComponent(contentMatch[1]);
        const idx = state.contentItems.findIndex((c) => c.id === itemId);
        if (idx === -1 || !assertTenantClient(user, state.contentItems[idx].clientId)) {
          return sendJson(res, 404, { error: 'Content item not found' });
        }
        const body = await readJsonBody(req);
        const existing = state.contentItems[idx];
        // Client Approver can only update approvalStatus and stage (Approved / Review)
        const allowedPatch = isClientRole(user.role)
          ? {
              approvalStatus: body.approvalStatus,
              stage: body.approvalStatus === 'Approved' ? 'Approved' : 'Review',
              forceRevisionIncrement: body.forceRevisionIncrement
            }
          : body;

        const { error, value } = validateContentItem({ ...existing, ...allowedPatch });
        if (error) return sendJson(res, 400, { error });
        const wasChanges = existing.approvalStatus === 'Changes Requested';
        const nowChanges = value.approvalStatus === 'Changes Requested';
        let revisionsUsed = existing.revisionsUsed || 0;
        if (allowedPatch.incrementRevision || (nowChanges && (!wasChanges || allowedPatch.forceRevisionIncrement))) {
          revisionsUsed += 1;
        }
        state.contentItems[idx] = {
          ...existing,
          ...value,
          revisionsUsed,
          productionChecklist: Array.isArray(allowedPatch.productionChecklist)
            ? allowedPatch.productionChecklist
            : (existing.productionChecklist || makeDefaultProductionChecklist())
        };
        if (existing.approvalStatus !== state.contentItems[idx].approvalStatus) {
          appendAudit(state, {
            actor: user.email,
            action: 'content.approval_changed',
            entity: 'content',
            entityId: itemId,
            details: state.contentItems[idx].approvalStatus
          });
        }
        await store.save();
        return sendJson(res, 200, { item: state.contentItems[idx] });
      }

      if (contentMatch && method === 'DELETE') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const itemId = decodeURIComponent(contentMatch[1]);
        const before = state.contentItems.length;
        state.contentItems = state.contentItems.filter((c) => c.id !== itemId);
        if (state.contentItems.length === before) return sendJson(res, 404, { error: 'Content item not found' });
        appendAudit(state, { actor: user.email, action: 'content.deleted', entity: 'content', entityId: itemId });
        await store.save();
        return sendJson(res, 200, { deleted: itemId });
      }

      const commentMatch = pathname.match(/^\/api\/content\/([^/]+)\/comments$/);
      if (commentMatch && method === 'POST') {
        if (!canApproveContent(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const itemId = decodeURIComponent(commentMatch[1]);
        const item = state.contentItems.find((c) => c.id === itemId);
        if (!item || !assertTenantClient(user, item.clientId)) {
          return sendJson(res, 404, { error: 'Content item not found' });
        }
        const body = await readJsonBody(req);
        const text = cleanText(body.text, 500);
        if (!text) return sendJson(res, 400, { error: 'Comment text is required.' });
        const comment = {
          id: makeId('cmt'),
          author: user.name || user.email,
          text,
          createdAt: new Date().toISOString()
        };
        item.comments = item.comments || [];
        item.comments.push(comment);
        await store.save();
        return sendJson(res, 201, { comment, item });
      }

      // --- Schedule Exports (Tenant Isolated) ---
      if (method === 'GET' && pathname === '/api/export/schedule.csv') {
        const clientId = isClientRole(user.role) ? user.clientId : (url.searchParams.get('clientId') || state.activeClientId);
        if (!assertTenantClient(user, clientId)) return sendJson(res, 403, { error: 'Forbidden' });
        const rows = state.contentItems.filter((c) => c.clientId === clientId && (c.dueDate || c.stage === 'Scheduled' || c.stage === 'Published'));
        const csv = toCsv(rows, [
          { key: 'id', label: 'ID' },
          { key: 'title', label: 'Title' },
          { key: 'stage', label: 'Stage' },
          { key: 'platform', label: 'Platform' },
          { key: 'format', label: 'Format' },
          { key: 'dueDate', label: 'Due Date' },
          { key: 'owner', label: 'Owner' },
          { key: 'approvalStatus', label: 'Approval' }
        ]);
        return sendText(res, 200, csv, 'text/csv; charset=utf-8', 'contentkiln-schedule.csv');
      }

      if (method === 'GET' && pathname === '/api/export/schedule.ics') {
        const clientId = isClientRole(user.role) ? user.clientId : (url.searchParams.get('clientId') || state.activeClientId);
        if (!assertTenantClient(user, clientId)) return sendJson(res, 403, { error: 'Forbidden' });
        const client = state.clients.find((c) => c.id === clientId);
        const rows = state.contentItems.filter((c) => c.clientId === clientId && c.dueDate);
        const ics = toIcs(rows, client?.name || 'ContentKiln Studio');
        return sendText(res, 200, ics, 'text/calendar; charset=utf-8', 'contentkiln-schedule.ics');
      }

      // --- Media Library (Hardened with Magic Bytes + Tenant Isolation) ---
      if (method === 'POST' && pathname === '/api/media') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req, 12 * 1024 * 1024);
        const rawBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.replace(/^data:[^;]+;base64,/, '') : '';
        const buffer = Buffer.from(rawBase64, 'base64');
        const { error, value } = validateUploadMeta({
          filename: body.filename,
          mimeType: body.mimeType,
          sizeBytes: buffer.length
        });
        if (error) return sendJson(res, 400, { error });
        if (!validateMagicBytes(buffer, value.mimeType)) {
          return sendJson(res, 400, { error: 'File contents do not match declared media type.' });
        }
        const id = makeId('med');
        const storedName = `${id}${value.ext}`;
        await store.saveUploadFile(storedName, buffer);
        const asset = {
          id,
          clientId: cleanText(body.clientId, 80) || state.activeClientId,
          filename: value.safeName,
          storedName,
          mimeType: value.mimeType,
          sizeBytes: value.sizeBytes,
          tags: Array.isArray(body.tags)
            ? body.tags.map((t) => cleanText(t, 40)).filter(Boolean).slice(0, 10)
            : cleanText(body.tags, 200).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10),
          createdAt: new Date().toISOString()
        };
        state.media.unshift(asset);
        await store.save();
        return sendJson(res, 201, { asset });
      }

      const mediaFileMatch = pathname.match(/^\/api\/media\/([^/]+)\/file$/);
      if (mediaFileMatch && method === 'GET') {
        const mediaId = decodeURIComponent(mediaFileMatch[1]);
        const asset = state.media.find((m) => m.id === mediaId);
        if (!asset || !assertTenantClient(user, asset.clientId)) {
          return sendJson(res, 404, { error: 'Media asset not found' });
        }
        const filePath = store.resolveUploadPath(asset.storedName);
        if (!filePath) return sendJson(res, 400, { error: 'Invalid asset path' });
        const buf = await fs.readFile(filePath).catch(() => null);
        if (!buf) return sendJson(res, 404, { error: 'Stored file missing' });
        res.writeHead(200, {
          'Content-Type': asset.mimeType || 'application/octet-stream',
          'Content-Length': buf.length
        });
        return res.end(buf);
      }

      const mediaMatch = pathname.match(/^\/api\/media\/([^/]+)$/);
      if (mediaMatch && method === 'DELETE') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const mediaId = decodeURIComponent(mediaMatch[1]);
        const asset = state.media.find((m) => m.id === mediaId);
        if (!asset) return sendJson(res, 404, { error: 'Media asset not found' });
        state.media = state.media.filter((m) => m.id !== mediaId);
        for (const item of state.contentItems) {
          if (item.assetId === mediaId) item.assetId = '';
        }
        await store.deleteUploadFile(asset.storedName);
        appendAudit(state, { actor: user.email, action: 'media.deleted', entity: 'media', entityId: mediaId });
        await store.save();
        return sendJson(res, 200, { deleted: mediaId });
      }

      // --- Analytics (Agency Only for Mutations) ---
      if (method === 'POST' && pathname === '/api/analytics') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateAnalytics({ ...body, clientId: body.clientId || state.activeClientId });
        if (error) return sendJson(res, 400, { error });
        const entry = { id: makeId('ana'), ...value };
        state.analytics.unshift(entry);
        await store.save();
        return sendJson(res, 201, { entry });
      }

      if (method === 'POST' && pathname === '/api/analytics/import-csv') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const rows = parseCsv(body.csv || '');
        if (!rows.length) return sendJson(res, 400, { error: 'CSV must include a header row and at least one data row.' });
        const clientId = cleanText(body.clientId, 80) || state.activeClientId;
        const imported = [];
        for (const r of rows.slice(0, 300)) {
          const { error, value } = validateAnalytics({
            clientId,
            title: r.title || r.content || '',
            platform: r.platform || 'Instagram',
            format: r.format || 'Short-Form Video',
            date: r.date || '',
            views: r.views,
            likes: r.likes,
            comments: r.comments,
            shares: r.shares,
            saves: r.saves,
            clicks: r.clicks
          });
          if (!error) {
            const entry = { id: makeId('ana'), ...value };
            state.analytics.unshift(entry);
            imported.push(entry);
          }
        }
        if (!imported.length) return sendJson(res, 400, { error: 'No valid rows found. Ensure a "title" column is present.' });
        await store.save();
        return sendJson(res, 201, { importedCount: imported.length, entries: imported });
      }

      // --- Backups, Retention & Reset (Owner / Admin Only) ---
      if (method === 'GET' && pathname === '/api/export/state.json') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const bundle = createBackupBundle(state);
        appendAudit(state, { actor: user.email, action: 'backup.exported', entity: 'system' });
        await store.save();
        return sendText(res, 200, JSON.stringify(bundle, null, 2), 'application/json; charset=utf-8', 'contentkiln-backup.json');
      }

      if (method === 'POST' && pathname === '/api/import/preview') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req, 2 * 1024 * 1024);
        const verified = verifyBackupBundle(body);
        if (verified.error) return sendJson(res, 400, { error: verified.error });
        return sendJson(res, 200, { summary: verified.summary, isLegacy: verified.isLegacy });
      }

      if (method === 'POST' && pathname === '/api/import/state.json') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req, 2 * 1024 * 1024);
        const verified = verifyBackupBundle(body);
        if (verified.error) return sendJson(res, 400, { error: verified.error });
        const next = verified.state;
        const safeState = {
          ...next,
          users: Array.isArray(next.users) && next.users.length ? next.users : state.users,
          sessions: state.sessions,
          auditLog: state.auditLog
        };
        await store.setState(safeState);
        appendAudit(store.getState(), { actor: user.email, action: 'backup.restored', entity: 'system', details: `clients=${safeState.clients.length}` });
        await store.save();
        return sendJson(res, 200, { ok: true, state: sanitizeStateForUser(store.getState(), user) });
      }

      if (method === 'POST' && pathname === '/api/reset-demo') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const preserveAuth = body.preserveAuth !== false;
        const next = await store.resetToDemo({ preserveAuth });
        if (preserveAuth) {
          appendAudit(next, { actor: user.email, action: 'system.reset_demo', entity: 'system' });
          await store.save();
        }
        return sendJson(res, 200, { ok: true, preserveAuth, state: preserveAuth ? sanitizeStateForUser(next, user) : null });
      }

      if (method === 'POST' && pathname === '/api/retention/purge') {
        if (!canManageBackups(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const auditLogDays = Number(body.auditLogDays ?? state.retention?.auditLogDays ?? 90);
        const leadsDays = Number(body.leadsDays ?? state.retention?.leadsDays ?? 180);
        state.retention = { auditLogDays, leadsDays };
        const result = purgeByRetention(state, { auditLogDays, leadsDays });
        appendAudit(state, { actor: user.email, action: 'retention.purged', entity: 'system', details: JSON.stringify(result) });
        await store.save();
        return sendJson(res, 200, { ok: true, ...result, retention: state.retention });
      }

      // --- STAGE 2: Packages (Agency Only) ---
      if (method === 'POST' && pathname === '/api/packages') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validatePackage(body);
        if (error) return sendJson(res, 400, { error });
        const pkg = { id: makeId('pkg'), ...value };
        state.packages.push(pkg);
        await store.save();
        return sendJson(res, 201, { pkg });
      }

      const pkgMatch = pathname.match(/^\/api\/packages\/([^/]+)$/);
      if (pkgMatch && method === 'PATCH') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const pkgId = decodeURIComponent(pkgMatch[1]);
        const idx = state.packages.findIndex((p) => p.id === pkgId);
        if (idx === -1) return sendJson(res, 404, { error: 'Package not found' });
        const body = await readJsonBody(req);
        const { error, value } = validatePackage({ ...state.packages[idx], ...body });
        if (error) return sendJson(res, 400, { error });
        state.packages[idx] = { id: pkgId, ...value };
        await store.save();
        return sendJson(res, 200, { pkg: state.packages[idx] });
      }

      const pkgArchMatch = pathname.match(/^\/api\/packages\/([^/]+)\/archive$/);
      if (pkgArchMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const pkgId = decodeURIComponent(pkgArchMatch[1]);
        const pkg = state.packages.find((p) => p.id === pkgId);
        if (!pkg) return sendJson(res, 404, { error: 'Package not found' });
        pkg.archived = !pkg.archived;
        await store.save();
        return sendJson(res, 200, { pkg });
      }

      // --- STAGE 2: Intakes & Clip Briefs (Agency Only) ---
      if (method === 'POST' && pathname === '/api/intakes') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateIntake({ ...body, clientId: body.clientId || state.activeClientId });
        if (error) return sendJson(res, 400, { error });
        const intake = { id: makeId('int'), ...value };
        state.intakes.unshift(intake);
        await store.save();
        return sendJson(res, 201, { intake });
      }

      const intakeProposeMatch = pathname.match(/^\/api\/intakes\/([^/]+)\/propose-briefs$/);
      if (intakeProposeMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const intakeId = decodeURIComponent(intakeProposeMatch[1]);
        const intake = state.intakes.find((i) => i.id === intakeId);
        if (!intake) return sendJson(res, 404, { error: 'Intake not found' });
        const client = state.clients.find((c) => c.id === intake.clientId);
        const proposals = proposeBriefsFromTranscript({ intake, client });
        const created = proposals.map((p) => {
          const b = { id: makeId('brf'), intakeId: intake.id, clientId: intake.clientId, ...p, dueDate: intake.dueDate || '', status: 'Draft', convertedToItemId: null };
          state.briefs.unshift(b);
          return b;
        });
        intake.status = 'Briefed';
        await store.save();
        return sendJson(res, 201, { mode: 'local-transcript-parser', briefs: created });
      }

      if (method === 'POST' && pathname === '/api/briefs') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateBrief({ ...body, clientId: body.clientId || state.activeClientId });
        if (error) return sendJson(res, 400, { error });
        const brief = { id: makeId('brf'), ...value };
        state.briefs.unshift(brief);
        await store.save();
        return sendJson(res, 201, { brief });
      }

      const briefMatch = pathname.match(/^\/api\/briefs\/([^/]+)$/);
      if (briefMatch && method === 'PATCH') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const briefId = decodeURIComponent(briefMatch[1]);
        const idx = state.briefs.findIndex((b) => b.id === briefId);
        if (idx === -1) return sendJson(res, 404, { error: 'Brief not found' });
        const body = await readJsonBody(req);
        const { error, value } = validateBrief({ ...state.briefs[idx], ...body });
        if (error) return sendJson(res, 400, { error });
        state.briefs[idx] = { id: briefId, ...value };
        await store.save();
        return sendJson(res, 200, { brief: state.briefs[idx] });
      }

      const briefConvertMatch = pathname.match(/^\/api\/briefs\/([^/]+)\/convert$/);
      if (briefConvertMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const briefId = decodeURIComponent(briefConvertMatch[1]);
        const brief = state.briefs.find((b) => b.id === briefId);
        if (!brief) return sendJson(res, 404, { error: 'Brief not found' });
        const client = state.clients.find((c) => c.id === brief.clientId);
        const item = briefToContentItem(brief, client);
        state.contentItems.unshift(item);
        brief.status = 'Converted';
        brief.convertedToItemId = item.id;
        await store.save();
        return sendJson(res, 201, { item, brief });
      }

      // --- STAGE 2: Prospects & Sample Packs (Agency Only) ---
      if (method === 'POST' && pathname === '/api/prospects') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateProspect(body);
        if (error) return sendJson(res, 400, { error });
        const prospect = { id: makeId('pros'), ...value, samplePack: null, convertedClientId: null };
        state.prospects.unshift(prospect);
        await store.save();
        return sendJson(res, 201, { prospect });
      }

      const prosSampleMatch = pathname.match(/^\/api\/prospects\/([^/]+)\/sample-pack$/);
      if (prosSampleMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const prosId = decodeURIComponent(prosSampleMatch[1]);
        const prospect = state.prospects.find((p) => p.id === prosId);
        if (!prospect) return sendJson(res, 404, { error: 'Prospect not found' });
        const body = await readJsonBody(req);
        if (body.samplePack) {
          prospect.samplePack = body.samplePack;
        } else {
          prospect.samplePack = generateSamplePack(prospect);
          if (prospect.status === 'New') prospect.status = 'Sample Pack Ready';
        }
        await store.save();
        return sendJson(res, 200, { prospect });
      }

      const prosConvMatch = pathname.match(/^\/api\/prospects\/([^/]+)\/convert$/);
      if (prosConvMatch && method === 'POST') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const prosId = decodeURIComponent(prosConvMatch[1]);
        const prospect = state.prospects.find((p) => p.id === prosId);
        if (!prospect) return sendJson(res, 404, { error: 'Prospect not found' });
        if (prospect.convertedClientId) {
          return sendJson(res, 200, { prospect, client: state.clients.find((c) => c.id === prospect.convertedClientId) });
        }
        const client = convertProspectToClient(prospect);
        state.clients.push(client);
        state.activeClientId = client.id;
        prospect.status = 'Converted';
        prospect.convertedClientId = client.id;
        appendAudit(state, { actor: user.email, action: 'prospect.converted', entity: 'client', entityId: client.id });
        await store.save();
        return sendJson(res, 201, { prospect, client, activeClientId: state.activeClientId });
      }

      const prosMdMatch = pathname.match(/^\/api\/prospects\/([^/]+)\/export\.md$/);
      if (prosMdMatch && method === 'GET') {
        if (!isAgencyRole(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const prosId = decodeURIComponent(prosMdMatch[1]);
        const prospect = state.prospects.find((p) => p.id === prosId);
        if (!prospect) return sendJson(res, 404, { error: 'Prospect not found' });
        return sendText(res, 200, samplePackToMarkdown(prospect), 'text/markdown; charset=utf-8', `sample-pack-${prosId}.md`);
      }

      const prosHtmlMatch = pathname.match(/^\/api\/prospects\/([^/]+)\/export\.html$/);
      if (prosHtmlMatch && method === 'GET') {
        if (!isAgencyRole(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const prosId = decodeURIComponent(prosHtmlMatch[1]);
        const prospect = state.prospects.find((p) => p.id === prosId);
        if (!prospect) return sendJson(res, 404, { error: 'Prospect not found' });
        return sendText(res, 200, samplePackToPrintableHtml(prospect), 'text/html; charset=utf-8');
      }

      // --- STAGE 2: Proposals (Agency Only) ---
      if (method === 'POST' && pathname === '/api/proposals') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateProposal(body);
        if (error) return sendJson(res, 400, { error });
        const proposal = { id: makeId('prop'), ...value, createdAt: new Date().toISOString() };
        state.proposals.unshift(proposal);
        await store.save();
        return sendJson(res, 201, { proposal });
      }

      const propMatch = pathname.match(/^\/api\/proposals\/([^/]+)$/);
      if (propMatch && method === 'PATCH') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const propId = decodeURIComponent(propMatch[1]);
        const idx = state.proposals.findIndex((p) => p.id === propId);
        if (idx === -1) return sendJson(res, 404, { error: 'Proposal not found' });
        const body = await readJsonBody(req);
        const { error, value } = validateProposal({ ...state.proposals[idx], ...body });
        if (error) return sendJson(res, 400, { error });
        state.proposals[idx] = { ...state.proposals[idx], ...value };
        await store.save();
        return sendJson(res, 200, { proposal: state.proposals[idx] });
      }

      const propMdMatch = pathname.match(/^\/api\/proposals\/([^/]+)\/export\.md$/);
      if (propMdMatch && method === 'GET') {
        if (!isAgencyRole(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const propId = decodeURIComponent(propMdMatch[1]);
        const prop = state.proposals.find((p) => p.id === propId);
        if (!prop) return sendJson(res, 404, { error: 'Proposal not found' });
        return sendText(res, 200, proposalToMarkdown(prop), 'text/markdown; charset=utf-8', `proposal-${propId}.md`);
      }

      const propHtmlMatch = pathname.match(/^\/api\/proposals\/([^/]+)\/export\.html$/);
      if (propHtmlMatch && method === 'GET') {
        if (!isAgencyRole(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const propId = decodeURIComponent(propHtmlMatch[1]);
        const prop = state.proposals.find((p) => p.id === propId);
        if (!prop) return sendJson(res, 404, { error: 'Proposal not found' });
        return sendText(res, 200, proposalToPrintableHtml(prop), 'text/html; charset=utf-8');
      }

      // --- STAGE 2: Monthly Delivery Plan Generator (Agency Only) ---
      if (method === 'POST' && pathname === '/api/delivery/plan-preview') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const client = state.clients.find((c) => c.id === (body.clientId || state.activeClientId));
        if (!client) return sendJson(res, 404, { error: 'Client not found' });
        const pkg = state.packages.find((p) => p.id === (body.packageId || client.packageId));
        const preview = previewMonthlyPlan({ client, pkg, month: body.month, existingItems: state.contentItems });
        return sendJson(res, 200, { ...preview, count: preview.itemsToCreate.length });
      }

      if (method === 'POST' && pathname === '/api/delivery/plan-generate') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const client = state.clients.find((c) => c.id === (body.clientId || state.activeClientId));
        if (!client) return sendJson(res, 404, { error: 'Client not found' });
        const pkg = state.packages.find((p) => p.id === (body.packageId || client.packageId));
        const preview = previewMonthlyPlan({ client, pkg, month: body.month, existingItems: state.contentItems });
        if (!preview.itemsToCreate.length) {
          return sendJson(res, 200, { createdCount: 0, items: [], message: preview.skippedReason || 'Monthly quota already covered.' });
        }
        state.contentItems.unshift(...preview.itemsToCreate);
        await store.save();
        return sendJson(res, 201, { createdCount: preview.itemsToCreate.length, items: preview.itemsToCreate });
      }

      // --- STAGE 2: Monthly Report Markdown (Tenant Isolated) ---
      if (method === 'GET' && pathname === '/api/reports/monthly.md') {
        const clientId = isClientRole(user.role) ? user.clientId : (url.searchParams.get('clientId') || state.activeClientId);
        if (!assertTenantClient(user, clientId)) return sendJson(res, 403, { error: 'Forbidden' });
        const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);
        const client = state.clients.find((c) => c.id === clientId);
        if (!client) return sendJson(res, 404, { error: 'Client not found' });
        const pkg = state.packages.find((p) => p.id === client.packageId);
        const report = buildMonthlyReport({ client, pkg, contentItems: state.contentItems, analytics: state.analytics, month });
        return sendText(res, 200, monthlyReportToMarkdown(report), 'text/markdown; charset=utf-8', `monthly-report-${month}.md`);
      }

      // --- Integration Center (Owner / Admin Only) & Client Connections ---
      if (method === 'GET' && pathname === '/api/integrations') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        return sendJson(res, 200, {
          integrations: state.integrations || [],
          envPresence: getEnvPresence(state.integrations || [])
        });
      }

      const intMatch = pathname.match(/^\/api\/integrations\/([^/]+)$/);
      if (intMatch && method === 'PATCH') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const intId = decodeURIComponent(intMatch[1]);
        const target = (state.integrations || []).find((i) => i.id === intId);
        if (!target) return sendJson(res, 404, { error: 'Integration not found' });
        const body = await readJsonBody(req);
        if (body.status && INTEGRATION_STATUSES.includes(body.status)) {
          target.status = body.status;
        }
        if (Array.isArray(body.readinessChecklist)) {
          target.readinessChecklist = target.readinessChecklist.map((step) => {
            const upd = body.readinessChecklist.find((u) => u.key === step.key);
            return upd ? { ...step, done: Boolean(upd.done) } : step;
          });
        }
        if (body.blockersNotes !== undefined) target.blockersNotes = cleanText(body.blockersNotes, 500);
        if (body.lastChecked !== undefined) target.lastChecked = /^\d{4}-\d{2}-\d{2}$/.test(body.lastChecked || '') ? body.lastChecked : '';
        appendAudit(state, { actor: user.email, action: 'integration.updated', entity: 'integration', entityId: intId, details: `status=${target.status}` });
        await store.save();
        return sendJson(res, 200, { integration: target, envPresence: getEnvPresence(state.integrations || []) });
      }

      if (method === 'PUT' && pathname === '/api/client-connections') {
        if (!canEditAgencyData(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const { error, value } = validateClientConnection({ ...body, clientId: body.clientId || state.activeClientId });
        if (error) return sendJson(res, 400, { error });
        state.clientConnections = state.clientConnections || [];
        const idx = state.clientConnections.findIndex((c) => c.clientId === value.clientId && c.platform === value.platform);
        if (idx === -1) state.clientConnections.push(value);
        else state.clientConnections[idx] = value;
        appendAudit(state, { actor: user.email, action: 'client_connection.updated', entity: 'client', entityId: value.clientId, details: `${value.platform}=${value.status}` });
        await store.save();
        return sendJson(res, 200, { connection: value });
      }

      const docsMatch = pathname.match(/^\/docs\/integrations\/([a-zA-Z0-9._-]+\.md)$/);
      if (docsMatch && method === 'GET') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const filePath = resolveSafeStaticPath(DEFAULT_DOCS_DIR, `/${docsMatch[1]}`);
        if (!filePath) return sendJson(res, 403, { error: 'Forbidden path' });
        const md = await fs.readFile(filePath, 'utf8').catch(() => null);
        if (!md) return sendJson(res, 404, { error: 'Guide not found' });
        return sendText(res, 200, md, 'text/markdown; charset=utf-8');
      }

      // --- Sales Demo Center (Owner / Admin Only) ---
      if (method === 'GET' && pathname === '/api/sales-demo') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        return sendJson(res, 200, { salesDemo: state.salesDemo });
      }

      if (method === 'PATCH' && pathname === '/api/sales-demo') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJsonBody(req);
        const cur = state.salesDemo;
        if (Array.isArray(body.checklist)) {
          cur.checklist = cur.checklist.map((step) => {
            const upd = body.checklist.find((u) => u.key === step.key);
            return upd ? { ...step, done: Boolean(upd.done) } : step;
          });
        }
        if (body.offerDraft && typeof body.offerDraft === 'object') {
          for (const k of ['packageName', 'deliverables', 'price', 'currency', 'deposit', 'timeline', 'revisionLimit']) {
            if (body.offerDraft[k] !== undefined) {
              cur.offerDraft[k] = cleanText(body.offerDraft[k], 240);
            }
          }
        }
        if (body.notes !== undefined) cur.notes = cleanText(body.notes, 1000);
        appendAudit(state, { actor: user.email, action: 'sales_demo.updated', entity: 'sales_demo' });
        await store.save();
        return sendJson(res, 200, { salesDemo: cur });
      }

      const salesDocMatch = pathname.match(/^\/docs\/sales-demo\/((?:assets\/)?[a-zA-Z0-9._-]+\.(?:md|svg))$/);
      if (salesDocMatch && method === 'GET') {
        if (!canManageUsers(user.role)) return sendJson(res, 403, { error: 'Forbidden' });
        const filePath = resolveSafeStaticPath(DEFAULT_SALES_DOCS_DIR, `/${salesDocMatch[1]}`);
        if (!filePath) return sendJson(res, 403, { error: 'Forbidden path' });
        const content = await fs.readFile(filePath, 'utf8').catch(() => null);
        if (!content) return sendJson(res, 404, { error: 'Document not found' });
        const ctype = filePath.endsWith('.svg') ? 'image/svg+xml; charset=utf-8' : 'text/markdown; charset=utf-8';
        return sendText(res, 200, content, ctype);
      }

      return sendJson(res, 404, { error: 'Route not found' });
    } catch (err) {
      const status = err.status || 500;
      return sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });

  return { server, store, config };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = loadConfig(process.env);
  const { server } = await createAppServer({ config });
  server.listen(config.port, config.host, () => {
    console.log(JSON.stringify({
      ts: new Date().toISOString(),
      event: 'server.listening',
      url: `http://${config.host}:${config.port}`,
      env: config.nodeEnv
    }));
  });

  const shutdown = (signal) => {
    console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'server.shutdown', signal }));
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
