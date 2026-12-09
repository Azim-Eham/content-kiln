import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_INTEGRATIONS, getEnvPresence } from '../src/integrations.js';
import { createAppServer } from '../src/server.js';

test('getEnvPresence reports booleans only without leaking secret values', () => {
  const list = DEFAULT_INTEGRATIONS();
  const res = getEnvPresence(list, { GEMINI_API_KEY: 'super-secret-do-not-leak' });
  assert.equal(res.GEMINI_API_KEY, true);
  assert.equal(res.YOUTUBE_CLIENT_ID, false);
  assert.equal(JSON.stringify(res).includes('super-secret'), false);
});

test('Integration Center RBAC, persistence, env-presence, docs serving, and per-client connection isolation', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-int-'));
  const { server } = await createAppServer({ dataDir: tmpDir, log: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Setup Owner
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Owner', email: 'owner@int.local', password: 'OwnerPassword123' })
    });
    const ownerCookie = setupRes.headers.get('set-cookie').split(';')[0];
    const { csrfToken: ownerCsrf } = await setupRes.json();
    const ownerHdrs = { 'Content-Type': 'application/json', Cookie: ownerCookie, 'X-CSRF-Token': ownerCsrf };

    // Owner can read integrations, docs, and update checklist/status/notes
    const intList = await (await fetch(`${baseUrl}/api/integrations`, { headers: { Cookie: ownerCookie } })).json();
    assert.equal(intList.integrations.length, 10);
    assert.equal(typeof intList.envPresence.GEMINI_API_KEY, 'boolean');

    const guideRes = await fetch(`${baseUrl}/docs/integrations/01-gemini-api.md`, { headers: { Cookie: ownerCookie } });
    assert.equal(guideRes.status, 200);
    assert.match(await guideRes.text(), /Gemini API/);

    const patchRes = await fetch(`${baseUrl}/api/integrations/gemini`, {
      method: 'PATCH',
      headers: ownerHdrs,
      body: JSON.stringify({
        status: 'Researching',
        blockersNotes: 'Checking free tier limits',
        lastChecked: '2026-12-09',
        readinessChecklist: [{ key: 'account', done: true }]
      })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.integration.status, 'Researching');
    assert.equal(patched.integration.readinessChecklist[0].done, true);

    // Owner sets client connections for two different clients
    await fetch(`${baseUrl}/api/client-connections`, {
      method: 'PUT',
      headers: ownerHdrs,
      body: JSON.stringify({ clientId: 'cli_demo_roasters', platform: 'Instagram', status: 'client approved', handleLabel: '@northwind' })
    });
    await fetch(`${baseUrl}/api/client-connections`, {
      method: 'PUT',
      headers: ownerHdrs,
      body: JSON.stringify({ clientId: 'cli_demo_harbor', platform: 'Instagram', status: 'ready', handleLabel: '@harborline' })
    });

    // Create Editor and Client Approver
    const edInv = await (await fetch(`${baseUrl}/api/invites`, {
      method: 'POST', headers: ownerHdrs, body: JSON.stringify({ role: 'Editor' })
    })).json();
    const edAcc = await fetch(`${baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: edInv.token, name: 'Ed', email: 'ed@int.local', password: 'EditorPassword123' })
    });
    const edCookie = edAcc.headers.get('set-cookie').split(';')[0];
    const { csrfToken: edCsrf } = await edAcc.json();

    // Editor cannot access /api/integrations or /docs/integrations/*
    assert.equal((await fetch(`${baseUrl}/api/integrations`, { headers: { Cookie: edCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/docs/integrations/01-gemini-api.md`, { headers: { Cookie: edCookie } })).status, 403);
    // Editor can update client connection tracker
    assert.equal((await fetch(`${baseUrl}/api/client-connections`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: edCookie, 'X-CSRF-Token': edCsrf },
      body: JSON.stringify({ clientId: 'cli_demo_roasters', platform: 'LinkedIn', status: 'access requested' })
    })).status, 200);

    // Client Approver for cli_demo_roasters
    const clInv = await (await fetch(`${baseUrl}/api/invites`, {
      method: 'POST', headers: ownerHdrs, body: JSON.stringify({ role: 'Client Approver', clientId: 'cli_demo_roasters' })
    })).json();
    const clAcc = await fetch(`${baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: clInv.token, name: 'Cli', email: 'cli@int.local', password: 'ClientPassword123' })
    });
    const clCookie = clAcc.headers.get('set-cookie').split(';')[0];
    const { csrfToken: clCsrf } = await clAcc.json();

    assert.equal((await fetch(`${baseUrl}/api/integrations`, { headers: { Cookie: clCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/client-connections`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: clCookie, 'X-CSRF-Token': clCsrf },
      body: JSON.stringify({ clientId: 'cli_demo_roasters', platform: 'Instagram', status: 'ready' })
    })).status, 403);

    const clState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: clCookie } })).json();
    assert.equal(clState.integrations.length, 0);
    assert.ok(clState.clientConnections.every((c) => c.clientId === 'cli_demo_roasters'));
    assert.equal(clState.clientConnections.some((c) => c.clientId === 'cli_demo_harbor'), false);
  } finally {
    await new Promise((r) => server.close(r));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
