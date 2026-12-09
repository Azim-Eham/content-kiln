import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOutlierScore,
  generateContentDrafts,
  parseCsv,
  toCsv,
  toIcs,
  validateClient,
  validateLead,
  validateUploadMeta
} from '../src/domain.js';

test('computeOutlierScore computes transparent score with and without follower baseline', () => {
  const withFollowers = computeOutlierScore({ views: 50000, likes: 2000, comments: 100, shares: 200, followers: 10000 });
  assert.equal(withFollowers.hasFollowerBaseline, true);
  assert.equal(withFollowers.reachMultiple, 5);
  assert.ok(withFollowers.score > 100);

  const withoutFollowers = computeOutlierScore({ views: 10000, likes: 500, comments: 50, shares: 50, followers: 0 });
  assert.equal(withoutFollowers.hasFollowerBaseline, false);
  assert.equal(withoutFollowers.reachMultiple, 10);

  const zero = computeOutlierScore({ views: 0, likes: 0, comments: 0, shares: 0, followers: 0 });
  assert.equal(zero.score, 0);
});

test('parseCsv and toCsv round-trip quoted fields', () => {
  const csv = 'title,notes\n"Hook, Part 1","Line with ""quotes"""';
  const rows = parseCsv(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Hook, Part 1');
  assert.equal(rows[0].notes, 'Line with "quotes"');

  const out = toCsv(rows, [{ key: 'title', label: 'Title' }, { key: 'notes', label: 'Notes' }]);
  assert.match(out, /"Hook, Part 1"/);
});

test('toIcs generates valid VCALENDAR with VEVENT for dated items', () => {
  const ics = toIcs([
    { id: 'cnt_1', title: 'Launch Post', platform: 'Instagram', format: 'Carousel', stage: 'Scheduled', dueDate: '2026-12-20', caption: 'Hello' },
    { id: 'cnt_2', title: 'Undated', platform: 'LinkedIn', format: 'Static Post', stage: 'Idea', dueDate: '' }
  ], 'Acme');
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261220/);
  assert.doesNotMatch(ics, /Undated/);
});

test('validators reject invalid inputs and accept valid ones', () => {
  assert.ok(validateClient({ name: '' }).error);
  assert.ok(validateClient({ name: 'Acme' }).value.brandKit.primaryColor);
  assert.ok(validateLead({ name: 'Jo', email: 'bad-email' }).error);
  assert.ok(validateLead({ name: 'Jo', email: 'jo@example.com' }).value);
  assert.ok(validateUploadMeta({ filename: 'x.exe', mimeType: 'application/x-msdownload', sizeBytes: 100 }).error);
  assert.ok(validateUploadMeta({ filename: 'big.png', mimeType: 'image/png', sizeBytes: 9 * 1024 * 1024 }).error);
  assert.ok(validateUploadMeta({ filename: 'ok.png', mimeType: 'image/png', sizeBytes: 1024 }).value);
});

test('generateContentDrafts returns deterministic local-template output using brand kit', () => {
  const res = generateContentDrafts({
    brandKit: { industry: 'Solar', audience: 'Homeowners', offer: 'Free roof audit', voice: 'Direct', cta: 'Book audit' },
    topic: 'Winter bill spikes'
  });
  assert.equal(res.mode, 'local-template');
  assert.equal(res.hooks.length, 4);
  assert.match(res.script, /Book audit/);
  assert.ok(res.carouselSlides.length >= 4);
});
