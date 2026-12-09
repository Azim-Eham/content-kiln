import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_SALES_DEMO } from '../src/stage2.js';
import { createAppServer } from '../src/server.js';
import { COPY_SNIPPETS, SALES_DOCS } from '../public/sales-demo.js';

test('Sales Demo defaults have blank offer/pricing fields and valid copy snippets/docs list', () => {
  const def = DEFAULT_SALES_DEMO();
  assert.equal(def.offerDraft.price, '');
  assert.equal(def.offerDraft.packageName, '');
  assert.equal(def.offerDraft.deposit, '');
  assert.ok(def.checklist.length >= 5);
  assert.ok(COPY_SNIPPETS.length >= 4);
  assert.equal(SALES_DOCS.length, 11);
});

test('Sales Demo Center RBAC, persistence, and docs route authorization', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-sd-'));
  const { server } = await createAppServer({ dataDir: tmpDir, log: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Owner', email: 'owner@sd.local', password: 'OwnerPassword123' })
    });
    const ownerCookie = setupRes.headers.get('set-cookie').split(';')[0];
    const { csrfToken: ownerCsrf } = await setupRes.json();
    const ownerHdrs = { 'Content-Type': 'application/json', Cookie: ownerCookie, 'X-CSRF-Token': ownerCsrf };

    // Owner can read /api/sales-demo, docs, and SVG assets
    const getSd = await fetch(`${baseUrl}/api/sales-demo`, { headers: { Cookie: ownerCookie } });
    assert.equal(getSd.status, 200);
    const sdJson = await getSd.json();
    assert.equal(sdJson.salesDemo.offerDraft.price, '');

    const docRes = await fetch(`${baseUrl}/docs/sales-demo/01-offer-one-pager.md`, { headers: { Cookie: ownerCookie } });
    assert.equal(docRes.status, 200);
    assert.match(await docRes.text(), /Offer One-Pager/);

    const svgRes = await fetch(`${baseUrl}/docs/sales-demo/assets/contentkiln-wordmark.svg`, { headers: { Cookie: ownerCookie } });
    assert.equal(svgRes.status, 200);
    assert.match(await svgRes.text(), /<svg/);

    // Owner updates checklist and blank offer fields
    const patchRes = await fetch(`${baseUrl}/api/sales-demo`, {
      method: 'PATCH',
      headers: ownerHdrs,
      body: JSON.stringify({
        checklist: [{ key: 'landing_hook', done: true }],
        offerDraft: { packageName: 'Custom Growth', price: '1200', currency: 'USD' },
        notes: 'Prospect prefers weekly batch'
      })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.salesDemo.offerDraft.packageName, 'Custom Growth');
    assert.equal(patched.salesDemo.checklist.find((c) => c.key === 'landing_hook').done, true);

    // Client Approver is denied /api/sales-demo, /docs/sales-demo/*, and state.salesDemo is null
    const inv = await (await fetch(`${baseUrl}/api/invites`, {
      method: 'POST', headers: ownerHdrs, body: JSON.stringify({ role: 'Client Approver', clientId: 'cli_demo_roasters' })
    })).json();
    const acc = await fetch(`${baseUrl}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: inv.token, name: 'Cli', email: 'cli@sd.local', password: 'ClientPassword123' })
    });
    const cliCookie = acc.headers.get('set-cookie').split(';')[0];

    assert.equal((await fetch(`${baseUrl}/api/sales-demo`, { headers: { Cookie: cliCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/docs/sales-demo/01-offer-one-pager.md`, { headers: { Cookie: cliCookie } })).status, 403);
    const cliState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cliCookie } })).json();
    assert.equal(cliState.salesDemo, null);
  } finally {
    await new Promise((r) => server.close(r));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
