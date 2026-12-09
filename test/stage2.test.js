import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  briefToContentItem,
  buildMonthlyReport,
  computeMonthlyQuota,
  computeOnboardingProgress,
  convertProspectToClient,
  generateSamplePack,
  migrateState,
  monthlyReportToMarkdown,
  previewMonthlyPlan,
  proposalToMarkdown,
  proposeBriefsFromTranscript,
  samplePackToMarkdown,
  validateProposal
} from '../src/stage2.js';
import { createAppServer } from '../src/server.js';

test('computeOnboardingProgress calculates completion percentage', () => {
  const list = [
    { id: '1', done: true },
    { id: '2', done: true },
    { id: '3', done: false },
    { id: '4', done: false }
  ];
  assert.deepEqual(computeOnboardingProgress(list), { total: 4, completed: 2, pct: 50 });
  assert.deepEqual(computeOnboardingProgress([]), { total: 0, completed: 0, pct: 0 });
});

test('computeMonthlyQuota tracks promised vs created/approved/scheduled/published and over-quota', () => {
  const client = { id: 'c1' };
  const pkg = { deliverables: { shortVideos: 2, carousels: 1, thumbnails: 0, staticPosts: 0 } };
  const items = [
    { clientId: 'c1', format: 'Short-Form Video', stage: 'Approved', approvalStatus: 'Approved', dueDate: '2026-12-05' },
    { clientId: 'c1', format: 'Short-Form Video', stage: 'Scheduled', approvalStatus: 'Approved', dueDate: '2026-12-10' },
    { clientId: 'c1', format: 'Carousel', stage: 'Published', approvalStatus: 'Approved', dueDate: '2026-12-15' },
    { clientId: 'c1', format: 'Carousel', stage: 'Idea', approvalStatus: 'Pending', dueDate: '2026-12-20' }
  ];
  const q = computeMonthlyQuota({ client, pkg, contentItems: items, month: '2026-12' });
  assert.equal(q.promisedTotal, 3);
  assert.equal(q.created, 4);
  assert.equal(q.approved, 3);
  assert.equal(q.scheduled, 2);
  assert.equal(q.published, 1);
  assert.equal(q.remaining, 0);
  assert.equal(q.overQuota, true);
});

test('proposeBriefsFromTranscript and briefToContentItem preserve fields', () => {
  const intake = {
    id: 'int_1',
    clientId: 'c1',
    title: 'Podcast Ep 1',
    platforms: ['LinkedIn'],
    transcript: 'First paragraph about workflow bottlenecks.\n\nSecond paragraph about weekly batching.'
  };
  const proposals = proposeBriefsFromTranscript({ intake, client: { brandKit: { cta: 'Book call' } } });
  assert.equal(proposals.length, 2);
  const item = briefToContentItem({ ...proposals[0], clientId: 'c1', dueDate: '2026-12-22' }, { id: 'c1' });
  assert.equal(item.clientId, 'c1');
  assert.equal(item.platform, 'LinkedIn');
  assert.equal(item.dueDate, '2026-12-22');
  assert.equal(item.productionChecklist.length, 9);
});

test('sample pack generation, markdown export, and prospect conversion preserve sample pack', () => {
  const prospect = {
    id: 'pros_1',
    business: 'Summit Roofing',
    niche: 'Roofing',
    offer: 'Free inspection',
    audience: 'Homeowners',
    goal: 'More inspections'
  };
  const pack = generateSamplePack(prospect);
  assert.equal(pack.hooks.length, 5);
  assert.equal(pack.scripts.length, 3);
  assert.equal(pack.thumbnailConcepts.length, 3);
  assert.equal(pack.miniCalendar.length, 7);
  assert.ok(pack.outreachDraft.includes('Summit Roofing'));

  const md = samplePackToMarkdown({ ...prospect, samplePack: pack });
  assert.match(md, /## 5 Hooks/);
  assert.match(md, /## 7-Day Mini Calendar/);

  const client = convertProspectToClient({ ...prospect, samplePack: pack });
  assert.equal(client.status, 'Onboarding');
  assert.equal(client.onboardingChecklist.length, 7);
});

test('proposal validation and markdown export include operational checklist disclaimer', () => {
  const { error, value } = validateProposal({
    title: 'Q1 Proposal',
    targetName: 'Summit Roofing',
    packageName: 'Starter',
    revisionRounds: 2,
    agreementChecklist: { scope: true, account_access: true }
  });
  assert.equal(error, undefined);
  const md = proposalToMarkdown(value);
  assert.match(md, /Not Legal Advice/);
  assert.match(md, /- \[x\] Scope of services/);
});

test('previewMonthlyPlan distributes drafts without overwriting existing items', () => {
  const client = { id: 'c1', name: 'Acme', brandKit: { cta: 'Go', platforms: ['Instagram'] } };
  const pkg = { name: 'Starter', deliverables: { shortVideos: 3, carousels: 1, thumbnails: 0, staticPosts: 0 }, platforms: ['Instagram'] };
  const existing = [{ clientId: 'c1', format: 'Short-Form Video', dueDate: '2026-12-03' }];
  const plan = previewMonthlyPlan({ client, pkg, month: '2026-12', existingItems: existing });
  assert.equal(plan.itemsToCreate.length, 3); // 2 short videos + 1 carousel
});

test('migrateState upgrades Stage 1 schema to Stage 2 without losing data', () => {
  const v1 = {
    meta: { schemaVersion: 1 },
    activeClientId: 'c1',
    clients: [{ id: 'c1', name: 'Legacy Client', brandKit: { industry: 'Tech' } }],
    research: [],
    contentItems: [{ id: 'cnt1', clientId: 'c1', title: 'Legacy Post', stage: 'Idea' }],
    media: [],
    analytics: [],
    leads: []
  };
  const v2 = migrateState(v1);
  assert.equal(v2.meta.schemaVersion, 5);
  assert.equal(v2.clients[0].name, 'Legacy Client');
  assert.equal(v2.clients[0].onboardingChecklist.length, 7);
  assert.equal(v2.contentItems[0].productionChecklist.length, 9);
  assert.ok(v2.packages.length >= 3);
});

test('Stage 2 server APIs: revision tracking, monthly plan, prospect conversion, and Stage 1 import migration', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentkiln-s2-'));
  const { server } = await createAppServer({ dataDir: tmpDir, log: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const setup = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Owner', email: 'owner@s2.local', password: 'Password123!' })
    });
    const cookie = setup.headers.get('set-cookie').split(';')[0];
    const { csrfToken } = await setup.json();
    const hdrs = { 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrfToken };

    // Request changes increments revisionsUsed
    const rev1 = await fetch(`${baseUrl}/api/content/cnt_demo_2`, {
      method: 'PATCH',
      headers: hdrs,
      body: JSON.stringify({ approvalStatus: 'Changes Requested' })
    });
    const r1Json = await rev1.json();
    assert.equal(r1Json.item.revisionsUsed, 1);

    // Monthly report markdown
    const repRes = await fetch(`${baseUrl}/api/reports/monthly.md?clientId=cli_demo_roasters&month=2026-12`, {
      headers: { Cookie: cookie }
    });
    assert.equal(repRes.status, 200);
    assert.match(await repRes.text(), /Monthly Client Report/);

    // Stage 1 backup import migrates cleanly
    const impRes = await fetch(`${baseUrl}/api/import/state.json`, {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({
        meta: { schemaVersion: 1 },
        clients: [{ id: 'c_imp', name: 'Imported V1', brandKit: { industry: 'Retail' } }],
        contentItems: []
      })
    });
    assert.equal(impRes.status, 200);
    const impJson = await impRes.json();
    assert.equal(impJson.state.meta.schemaVersion, 5);
    assert.equal(impJson.state.clients[0].onboardingChecklist.length, 7);
  } finally {
    await new Promise((r) => server.close(r));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
