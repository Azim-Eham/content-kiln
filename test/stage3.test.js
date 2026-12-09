import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { hashPassword, validatePasswordStrength, verifyPassword } from '../src/auth.js';
import { createBackupBundle, verifyBackupBundle } from '../src/stage2.js';
import { JsonStore } from '../src/store.js';
import { createAppServer } from '../src/server.js';

test('config rejects unsafe production settings', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production', SESSION_SECRET: 'short', COOKIE_SECURE: 'true' }), /SESSION_SECRET/);
  assert.throws(() => loadConfig({ NODE_ENV: 'production', SESSION_SECRET: 'a'.repeat(32), COOKIE_SECURE: 'false' }), /COOKIE_SECURE/);
  const ok = loadConfig({ NODE_ENV: 'production', SESSION_SECRET: 'a'.repeat(32), COOKIE_SECURE: 'true' });
  assert.equal(ok.isProd, true);
});

test('scrypt password hashing, strength check, and constant-time verify', () => {
  assert.ok(validatePasswordStrength('short'));
  assert.ok(validatePasswordStrength('onlyletterslong'));
  assert.equal(validatePasswordStrength('StrongPass123'), null);
  const h = hashPassword('StrongPass123');
  assert.ok(h.startsWith('scrypt$'));
  assert.equal(verifyPassword('StrongPass123', h), true);
  assert.equal(verifyPassword('WrongPass123', h), false);
});

test('backup manifest checksum detects tampering', () => {
  const bundle = createBackupBundle({ meta: { schemaVersion: 3 }, clients: [], contentItems: [] });
  assert.equal(verifyBackupBundle(bundle).summary.checksumVerified, true);
  bundle.state.clients.push({ id: 'tampered' });
  assert.match(verifyBackupBundle(bundle).error, /checksum mismatch/i);
});

test('corrupt store.json is quarantined and recovered from last-known-good backup', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-corrupt-'));
  try {
    const s1 = new JsonStore(tmpDir);
    await s1.init();
    s1.getState().clients[0].name = 'LKG Preserved';
    await s1.save();
    await s1.createLkgBackup();

    // Corrupt store.json
    await fs.writeFile(path.join(tmpDir, 'store.json'), '{bad json!!!', 'utf8');
    const s2 = new JsonStore(tmpDir);
    await s2.init();
    assert.equal(s2.recoveredFromCorrupt, true);
    assert.equal(s2.getState().clients[0].name, 'LKG Preserved');
    const files = await fs.readdir(tmpDir);
    assert.ok(files.some((f) => f.startsWith('store.corrupt.')));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Stage 3 auth, CSRF, rate limit, RBAC, tenant isolation, last-owner, invites, magic bytes, and health', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-s3-'));
  const { server } = await createAppServer({ dataDir: tmpDir, log: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    // Health & Readiness
    assert.equal((await fetch(`${baseUrl}/healthz`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/readyz`)).status, 200);

    // Owner setup
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Owner', email: 'owner@s3.local', password: 'OwnerPassword123' })
    });
    assert.equal(setupRes.status, 201);
    const ownerCookie = setupRes.headers.get('set-cookie').split(';')[0];
    const { user: ownerUser, csrfToken: ownerCsrf } = await setupRes.json();

    // CSRF rejection on mutation without token
    const noCsrf = await fetch(`${baseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ name: 'NoCSRF' })
    });
    assert.equal(noCsrf.status, 403);

    // Last-owner protection
    const disableOwner = await fetch(`${baseUrl}/api/users/${ownerUser.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie, 'X-CSRF-Token': ownerCsrf },
      body: JSON.stringify({ disabled: true })
    });
    assert.equal(disableOwner.status, 400);

    // Upload magic-byte rejection (text claiming to be image/png)
    const spoofedPng = await fetch(`${baseUrl}/api/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie, 'X-CSRF-Token': ownerCsrf },
      body: JSON.stringify({ filename: 'fake.png', mimeType: 'image/png', dataBase64: Buffer.from('not-a-png').toString('base64') })
    });
    assert.equal(spoofedPng.status, 400);

    // Create Client Approver invite for cli_demo_roasters
    const invRes = await fetch(`${baseUrl}/api/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie, 'X-CSRF-Token': ownerCsrf },
      body: JSON.stringify({ role: 'Client Approver', clientId: 'cli_demo_roasters' })
    });
    assert.equal(invRes.status, 201);
    const { token: invToken } = await invRes.json();

    // Accept invite
    const accRes = await fetch(`${baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invToken, name: 'Client User', email: 'client@s3.local', password: 'ClientPassword123' })
    });
    assert.equal(accRes.status, 201);
    const clientCookie = accRes.headers.get('set-cookie').split(';')[0];
    const { csrfToken: clientCsrf } = await accRes.json();

    // Single-use invite cannot be reused
    const reuseRes = await fetch(`${baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: invToken, name: 'Dup', email: 'dup@s3.local', password: 'ClientPassword123' })
    });
    assert.equal(reuseRes.status, 400);

    // Tenant isolation: Client Approver only sees cli_demo_roasters and no prospects/packages/users
    const cState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: clientCookie } })).json();
    assert.equal(cState.clients.length, 1);
    assert.equal(cState.clients[0].id, 'cli_demo_roasters');
    assert.equal(cState.prospects.length, 0);
    assert.equal(cState.packages.length, 0);
    assert.equal((await fetch(`${baseUrl}/api/users`, { headers: { Cookie: clientCookie } })).status, 403);
    // Cross-client item cnt_demo_4 (belongs to cli_demo_harbor) is hidden (404)
    const crossPatch = await fetch(`${baseUrl}/api/content/cnt_demo_4`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: clientCookie, 'X-CSRF-Token': clientCsrf },
      body: JSON.stringify({ approvalStatus: 'Approved' })
    });
    assert.equal(crossPatch.status, 404);

    // Login rate limiting (5 failures -> 429 on 6th)
    for (let i = 0; i < 5; i++) {
      const bad = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'owner@s3.local', password: 'WrongPassword1' })
      });
      assert.equal(bad.status, 401);
    }
    const locked = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner@s3.local', password: 'WrongPassword1' })
    });
    assert.equal(locked.status, 429);
  } finally {
    await new Promise((r) => server.close(r));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
