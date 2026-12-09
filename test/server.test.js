import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createAppServer, resolveSafeStaticPath } from '../src/server.js';

async function setupOwner(baseUrl) {
  const res = await fetch(`${baseUrl}/api/auth/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Owner', email: 'owner@test.local', password: 'TestPassword123' })
  });
  assert.equal(res.status, 201);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await res.json();
  return { cookie, csrfToken };
}

async function withServer(fn) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-test-'));
  const { server } = await createAppServer({ dataDir: tmpDir, log: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn({ baseUrl, tmpDir });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

test('resolveSafeStaticPath blocks directory traversal', () => {
  const pub = path.resolve('public');
  assert.equal(resolveSafeStaticPath(pub, '/../package.json'), null);
  assert.equal(resolveSafeStaticPath(pub, '/%2e%2e/package.json'), null);
  assert.ok(resolveSafeStaticPath(pub, '/index.html'));
});

test('server enforces security headers, traversal protection, and payload size limit', async () => {
  await withServer(async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('permissions-policy'));

    const trav = await fetch(`${baseUrl}/..%2Fpackage.json`);
    assert.equal(trav.status, 403);

    const big = await fetch(`${baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'a@b.com', goal: 'x'.repeat(300 * 1024) })
    });
    assert.equal(big.status, 413);
  });
});

test('full authenticated API workflow persists across server restart', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-persist-'));
  try {
    let s1 = await createAppServer({ dataDir: tmpDir, log: false });
    await new Promise((r) => s1.server.listen(0, '127.0.0.1', r));
    const url1 = `http://127.0.0.1:${s1.server.address().port}`;

    // Public lead submission works without auth
    const leadRes = await fetch(`${url1}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Lead', email: 'lead@test.local', company: 'TestCo' })
    });
    assert.equal(leadRes.status, 201);

    // Unauthenticated state request is blocked
    const unauth = await fetch(`${url1}/api/state`);
    assert.equal(unauth.status, 401);

    const { cookie, csrfToken } = await setupOwner(url1);
    const authHeaders = { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken };

    const cliRes = await fetch(`${url1}/api/clients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'TestCo Workspace', brandKit: { industry: 'SaaS' } })
    });
    assert.equal(cliRes.status, 201);
    const { client } = await cliRes.json();

    const csvRes = await fetch(`${url1}/api/research/import-csv`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ csv: 'title,views,likes,followers\nTest Outlier,25000,1200,5000' })
    });
    assert.equal(csvRes.status, 201);
    const { records } = await csvRes.json();

    const convRes = await fetch(`${url1}/api/research/${records[0].id}/convert`, { method: 'POST', headers: authHeaders });
    assert.equal(convRes.status, 201);
    const { item } = await convRes.json();

    const moveRes = await fetch(`${url1}/api/content/${item.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ stage: 'Scheduled', dueDate: '2026-12-25' })
    });
    assert.equal(moveRes.status, 200);

    const tinyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const medRes = await fetch(`${url1}/api/media`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ filename: 'pixel.png', mimeType: 'image/png', dataBase64: tinyPngBase64 })
    });
    assert.equal(medRes.status, 201);

    await new Promise((r) => s1.server.close(r));

    // Boot 2: verify state & session survived restart
    let s2 = await createAppServer({ dataDir: tmpDir, log: false });
    await new Promise((r) => s2.server.listen(0, '127.0.0.1', r));
    const url2 = `http://127.0.0.1:${s2.server.address().port}`;

    const stateRes = await fetch(`${url2}/api/state`, { headers: { Cookie: cookie } });
    assert.equal(stateRes.status, 200);
    const state = await stateRes.json();
    assert.ok(state.leads.some((l) => l.email === 'lead@test.local'));
    assert.ok(state.clients.some((c) => c.id === client.id));
    assert.ok(state.contentItems.some((i) => i.id === item.id && i.stage === 'Scheduled'));

    const icsRes = await fetch(`${url2}/api/export/schedule.ics?clientId=${client.id}`, { headers: { Cookie: cookie } });
    assert.equal(icsRes.status, 200);
    assert.match(await icsRes.text(), /20261225/);

    await new Promise((r) => s2.server.close(r));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
