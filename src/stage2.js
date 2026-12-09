import crypto from 'node:crypto';
import { cleanText, makeId, toNonNegInt } from './domain.js';
import { DEFAULT_INTEGRATIONS } from './integrations.js';

export const CLIENT_STATUSES = ['Prospect', 'Onboarding', 'Active', 'Paused', 'Completed'];

export const POSTING_ACCESS_STATUSES = [
  'Not Started (No Passwords Stored)',
  'Invite Sent (No Passwords Stored)',
  'Confirmed (No Passwords Stored)'
];

export const DEFAULT_ONBOARDING_TASKS = [
  { key: 'brand_assets', title: 'Collect brand assets, logos, and font/color guidelines', owner: 'Account Lead' },
  { key: 'account_access', title: 'Confirm social posting access via official partner invite (no passwords stored)', owner: 'Ops Coordinator' },
  { key: 'competitor_research', title: 'Complete initial competitor & outlier research sprint', owner: 'Strategist' },
  { key: 'content_pillars', title: 'Align on 3-4 core content pillars and offer angles', owner: 'Strategist' },
  { key: 'approval_process', title: 'Confirm client approval contact and turnaround SLA', owner: 'Account Lead' },
  { key: 'first_calendar', title: 'Build and approve first monthly content calendar', owner: 'Producer' },
  { key: 'reporting_cadence', title: 'Set monthly reporting cadence and KPI baseline', owner: 'Account Lead' }
];

export const DEFAULT_PRODUCTION_CHECKLIST_STEPS = [
  { key: 'research', label: 'Research' },
  { key: 'script', label: 'Script' },
  { key: 'design_edit', label: 'Design / Edit' },
  { key: 'caption', label: 'Caption' },
  { key: 'internal_review', label: 'Internal Review' },
  { key: 'client_approval', label: 'Client Approval' },
  { key: 'schedule', label: 'Schedule' },
  { key: 'publish_manual', label: 'Publish Manually' },
  { key: 'report', label: 'Report' }
];

export const AGREEMENT_CHECKLIST_ITEMS = [
  { key: 'scope', label: 'Scope of services & included channels clearly defined' },
  { key: 'deliverables', label: 'Monthly deliverable counts by format documented' },
  { key: 'revisions', label: 'Included revision rounds & extra-round handling stated' },
  { key: 'approvals', label: 'Client approval contact and review turnaround window agreed' },
  { key: 'ownership', label: 'Content ownership & portfolio usage rights specified' },
  { key: 'responsibilities', label: 'Client raw-footage / asset delivery responsibilities noted' },
  { key: 'payment_terms', label: 'Optional payment schedule & invoicing terms confirmed' },
  { key: 'cancellation', label: 'Notice period & cancellation terms documented' },
  { key: 'account_access', label: 'Account access method confirmed (partner invite; no password sharing)' }
];

export function makeDefaultOnboardingChecklist() {
  return DEFAULT_ONBOARDING_TASKS.map((t) => ({
    id: makeId('ob'),
    key: t.key,
    title: t.title,
    owner: t.owner,
    dueDate: '',
    done: false
  }));
}

export function makeDefaultProductionChecklist() {
  return DEFAULT_PRODUCTION_CHECKLIST_STEPS.map((s) => ({
    key: s.key,
    label: s.label,
    done: false
  }));
}

export function makeDefaultIntake(client = {}) {
  const bk = client.brandKit || {};
  return {
    businessType: bk.industry || '',
    goals: '',
    targetAudience: bk.audience || '',
    offers: bk.offer || '',
    platformsHandles: (bk.platforms || []).join(', '),
    competitors: '',
    brandVoice: bk.voice || '',
    existingContentLinks: '',
    assetNotes: '',
    approvalContact: '',
    postingAccessStatus: POSTING_ACCESS_STATUSES[0],
    startDate: '',
    renewalDate: ''
  };
}

export function computeOnboardingProgress(checklist = []) {
  const list = Array.isArray(checklist) ? checklist : [];
  const total = list.length;
  const completed = list.filter((t) => Boolean(t.done)).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, pct };
}

export function DEFAULT_PACKAGE_TEMPLATES() {
  return [
    {
      id: 'pkg_starter_example',
      name: 'Starter Cadence [Example Template]',
      archived: false,
      isExample: true,
      deliverables: { shortVideos: 4, carousels: 2, thumbnails: 2, scripts: 4, captions: 6, staticPosts: 2 },
      platforms: ['Instagram', 'LinkedIn'],
      revisionRounds: 2,
      turnaroundDays: 5,
      reportingCadence: 'Monthly',
      notes: 'Editable example template. Set your own pricing and counts.',
      price: '',
      currency: ''
    },
    {
      id: 'pkg_growth_example',
      name: 'Growth Engine [Example Template]',
      archived: false,
      isExample: true,
      deliverables: { shortVideos: 8, carousels: 4, thumbnails: 4, scripts: 8, captions: 12, staticPosts: 4 },
      platforms: ['Instagram', 'LinkedIn', 'YouTube Shorts'],
      revisionRounds: 2,
      turnaroundDays: 3,
      reportingCadence: 'Bi-weekly + Monthly',
      notes: 'Editable example template for multi-channel weekly cadence.',
      price: '',
      currency: ''
    },
    {
      id: 'pkg_scale_example',
      name: 'Full Studio Retainer [Example Template]',
      archived: false,
      isExample: true,
      deliverables: { shortVideos: 16, carousels: 8, thumbnails: 8, scripts: 16, captions: 24, staticPosts: 8 },
      platforms: ['Instagram', 'LinkedIn', 'YouTube Shorts', 'TikTok'],
      revisionRounds: 3,
      turnaroundDays: 2,
      reportingCadence: 'Weekly Pulse + Monthly',
      notes: 'Editable example template for high-volume agency production.',
      price: '',
      currency: ''
    }
  ];
}

export function validatePackage(input) {
  const name = cleanText(input?.name, 120);
  if (!name) return { error: 'Package name is required.' };
  const d = input?.deliverables || {};
  const deliverables = {
    shortVideos: toNonNegInt(d.shortVideos, 0),
    carousels: toNonNegInt(d.carousels, 0),
    thumbnails: toNonNegInt(d.thumbnails, 0),
    scripts: toNonNegInt(d.scripts, 0),
    captions: toNonNegInt(d.captions, 0),
    staticPosts: toNonNegInt(d.staticPosts, 0)
  };
  return {
    value: {
      name,
      archived: Boolean(input?.archived),
      isExample: Boolean(input?.isExample),
      deliverables,
      platforms: Array.isArray(input?.platforms)
        ? input.platforms.map((p) => cleanText(p, 40)).filter(Boolean).slice(0, 6)
        : cleanText(input?.platforms, 200).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6),
      revisionRounds: Math.max(0, toNonNegInt(input?.revisionRounds, 2)),
      turnaroundDays: Math.max(1, toNonNegInt(input?.turnaroundDays, 3)),
      reportingCadence: cleanText(input?.reportingCadence, 80) || 'Monthly',
      notes: cleanText(input?.notes, 400),
      price: cleanText(input?.price, 30),
      currency: cleanText(input?.currency, 12)
    }
  };
}

export function mapFormatToDeliverableKey(format) {
  switch (format) {
    case 'Short-Form Video': return 'shortVideos';
    case 'Carousel': return 'carousels';
    case 'YouTube Thumbnail': return 'thumbnails';
    case 'Static Post': return 'staticPosts';
    case 'Text Thread': return 'scripts';
    default: return 'shortVideos';
  }
}

export function computeMonthlyQuota({ client, pkg, contentItems = [], month }) {
  const targetMonth = /^\d{4}-\d{2}$/.test(month || '') ? month : new Date().toISOString().slice(0, 7);
  const d = pkg?.deliverables || { shortVideos: 0, carousels: 0, thumbnails: 0, scripts: 0, captions: 0, staticPosts: 0 };
  const promisedPrimary = (d.shortVideos || 0) + (d.carousels || 0) + (d.thumbnails || 0) + (d.staticPosts || 0);
  const promisedTotal = promisedPrimary || (d.scripts || 0) + (d.captions || 0);

  const clientItems = contentItems.filter(
    (item) => item.clientId === client?.id && (!item.dueDate || item.dueDate.startsWith(targetMonth))
  );

  const created = clientItems.length;
  const approved = clientItems.filter((i) => ['Approved', 'Scheduled', 'Published'].includes(i.stage) || i.approvalStatus === 'Approved').length;
  const scheduled = clientItems.filter((i) => ['Scheduled', 'Published'].includes(i.stage)).length;
  const published = clientItems.filter((i) => i.stage === 'Published').length;
  const remaining = Math.max(0, promisedTotal - created);
  const overQuota = promisedTotal > 0 && created > promisedTotal;
  const utilizationPct = promisedTotal > 0 ? Math.round((created / promisedTotal) * 100) : 0;

  const byFormat = {
    shortVideos: { promised: d.shortVideos || 0, created: clientItems.filter((i) => i.format === 'Short-Form Video').length },
    carousels: { promised: d.carousels || 0, created: clientItems.filter((i) => i.format === 'Carousel').length },
    thumbnails: { promised: d.thumbnails || 0, created: clientItems.filter((i) => i.format === 'YouTube Thumbnail').length },
    staticPosts: { promised: d.staticPosts || 0, created: clientItems.filter((i) => i.format === 'Static Post').length }
  };

  return {
    month: targetMonth,
    promisedTotal,
    created,
    approved,
    scheduled,
    published,
    remaining,
    overQuota,
    utilizationPct,
    byFormat
  };
}

export function validateIntake(input) {
  const title = cleanText(input?.title, 180);
  if (!title) return { error: 'Intake title is required.' };
  return {
    value: {
      clientId: cleanText(input?.clientId, 80),
      title,
      sourceType: cleanText(input?.sourceType, 60) || 'Long-Form Video',
      mediaId: cleanText(input?.mediaId, 80),
      sourceUrl: cleanText(input?.sourceUrl, 300),
      transcript: cleanText(input?.transcript, 12000),
      platforms: Array.isArray(input?.platforms)
        ? input.platforms.map((p) => cleanText(p, 40)).filter(Boolean)
        : cleanText(input?.platforms, 200).split(',').map((s) => s.trim()).filter(Boolean),
      priority: ['Low', 'Normal', 'High', 'Urgent'].includes(input?.priority) ? input.priority : 'Normal',
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(input?.dueDate || '') ? input.dueDate : '',
      status: ['New', 'In Review', 'Briefed', 'Archived'].includes(input?.status) ? input.status : 'New'
    }
  };
}

export function validateBrief(input) {
  const title = cleanText(input?.title, 180);
  if (!title) return { error: 'Brief title is required.' };
  return {
    value: {
      intakeId: cleanText(input?.intakeId, 80),
      clientId: cleanText(input?.clientId, 80),
      title,
      startTime: cleanText(input?.startTime, 20) || '00:00',
      endTime: cleanText(input?.endTime, 20) || '00:45',
      hook: cleanText(input?.hook, 300),
      angle: cleanText(input?.angle, 160) || 'Practical Breakdown',
      platform: cleanText(input?.platform, 40) || 'Instagram',
      format: cleanText(input?.format, 40) || 'Short-Form Video',
      scriptExcerpt: cleanText(input?.scriptExcerpt, 2000),
      onScreenText: cleanText(input?.onScreenText, 300),
      caption: cleanText(input?.caption, 1500),
      cta: cleanText(input?.cta, 200),
      brollNotes: cleanText(input?.brollNotes, 400),
      thumbnailText: cleanText(input?.thumbnailText, 120),
      editorNotes: cleanText(input?.editorNotes, 400),
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(input?.dueDate || '') ? input.dueDate : '',
      status: ['Draft', 'Ready', 'Converted'].includes(input?.status) ? input.status : 'Draft',
      convertedToItemId: cleanText(input?.convertedToItemId, 80) || null
    }
  };
}

/**
 * Deterministic local helper that splits pasted transcript paragraphs into proposed clip briefs.
 * Does NOT call AI or edit video files.
 */
export function proposeBriefsFromTranscript({ intake, client }) {
  const raw = cleanText(intake?.transcript || '', 12000);
  const paragraphs = raw
    .split(/\n{2,}|\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 12)
    .slice(0, 6);

  const cta = client?.brandKit?.cta || 'Follow for more weekly breakdowns';
  const platform = intake?.platforms?.[0] || 'Instagram';

  if (!paragraphs.length) {
    return [{
      title: `${intake?.title || 'Clip'} — Segment 1`,
      startTime: '00:00',
      endTime: '00:45',
      hook: `Key takeaway from ${intake?.title || 'this recording'}`,
      angle: 'Core Insight',
      platform,
      format: 'Short-Form Video',
      scriptExcerpt: 'Paste transcript paragraphs to auto-split segments locally.',
      onScreenText: '3-Step Breakdown',
      caption: `${intake?.title || 'Highlight'} — ${cta}`,
      cta,
      brollNotes: 'Use clean talking-head + product/workspace b-roll.',
      thumbnailText: 'KEY TAKEAWAY',
      editorNotes: 'Proposed locally from intake metadata (no AI/video editing).'
    }];
  }

  return paragraphs.map((para, idx) => {
    const startSec = idx * 45;
    const endSec = startSec + 45;
    const fmt = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    const firstSentence = para.split(/[.!?]/)[0].trim().slice(0, 90) || para.slice(0, 90);
    return {
      title: `${intake?.title || 'Clip'} — Clip ${idx + 1}`,
      startTime: fmt(startSec),
      endTime: fmt(endSec),
      hook: firstSentence,
      angle: idx === 0 ? 'Opening Hook' : `Point ${idx + 1}`,
      platform,
      format: 'Short-Form Video',
      scriptExcerpt: para.slice(0, 600),
      onScreenText: firstSentence.slice(0, 48).toUpperCase(),
      caption: `${firstSentence}\n\n${cta}`,
      cta,
      brollNotes: 'Cutaway every 4-6s with bold lower-third text.',
      thumbnailText: firstSentence.slice(0, 28).toUpperCase(),
      editorNotes: `Local transcript split #${idx + 1} (${fmt(startSec)}-${fmt(endSec)}).`
    };
  });
}

export function briefToContentItem(brief, client) {
  const scriptParts = [
    brief.hook ? `[HOOK] ${brief.hook}` : '',
    brief.scriptExcerpt ? `[EXCERPT ${brief.startTime}-${brief.endTime}]\n${brief.scriptExcerpt}` : '',
    brief.onScreenText ? `[ON-SCREEN TEXT] ${brief.onScreenText}` : '',
    brief.brollNotes ? `[B-ROLL / VISUAL] ${brief.brollNotes}` : '',
    brief.editorNotes ? `[EDITOR NOTES] ${brief.editorNotes}` : ''
  ].filter(Boolean);

  return {
    id: makeId('cnt'),
    clientId: brief.clientId || client?.id || '',
    title: brief.title,
    stage: 'Script',
    platform: brief.platform || 'Instagram',
    format: brief.format || 'Short-Form Video',
    dueDate: brief.dueDate || '',
    owner: 'Agency Producer',
    caption: brief.caption || (brief.cta ? `${brief.hook}\n\n${brief.cta}` : brief.hook),
    script: scriptParts.join('\n\n'),
    assetId: '',
    assetLink: '',
    approvalStatus: 'Pending',
    revisionsUsed: 0,
    productionChecklist: makeDefaultProductionChecklist(),
    comments: []
  };
}

export function validateProspect(input) {
  const business = cleanText(input?.business, 140);
  if (!business) return { error: 'Prospect business name is required.' };
  return {
    value: {
      business,
      niche: cleanText(input?.niche, 120) || 'Local Service / B2B',
      location: cleanText(input?.location, 120),
      links: cleanText(input?.links, 300),
      observations: cleanText(input?.observations, 600),
      competitors: cleanText(input?.competitors, 400),
      offer: cleanText(input?.offer, 240) || 'Core service offer',
      audience: cleanText(input?.audience, 240) || 'Local buyers and decision makers',
      goal: cleanText(input?.goal, 300) || 'Consistent weekly pipeline of short-form & carousel content',
      status: ['New', 'Sample Pack Ready', 'Proposal Sent', 'Converted'].includes(input?.status) ? input.status : 'New'
    }
  };
}

export function generateSamplePack(prospect) {
  const biz = prospect.business;
  const niche = prospect.niche || 'your industry';
  const audience = prospect.audience || 'your ideal buyers';
  const offer = prospect.offer || 'your core offer';
  const goal = prospect.goal || 'consistent qualified inbound';

  return {
    generatedAt: new Date().toISOString(),
    mode: 'local-template',
    hooks: [
      `3 bottlenecks costing ${audience} time before they book ${offer}.`,
      `What ${biz} does differently in ${niche} to deliver ${goal}.`,
      `Stop guessing ${niche} decisions—use this 60-second checklist.`,
      `The hidden mistake most ${audience} make when comparing providers.`,
      `Behind the scenes at ${biz}: how we handle ${offer} from day one.`
    ],
    scripts: [
      `[Script 1 — Problem/Fix]\nHOOK: 3 bottlenecks costing ${audience} time.\nBODY: Walk through one real client question from ${biz} and show the exact 3-step fix.\nCTA: Reply or book ${offer}.`,
      `[Script 2 — Myth Buster]\nHOOK: Most ${niche} advice skips the part that actually matters.\nBODY: Contrast common guesswork against ${biz}'s practical process.\nCTA: Save this checklist for your next project.`,
      `[Script 3 — Behind the Scenes]\nHOOK: Here is what happens in the first 48 hours of ${offer}.\nBODY: Show 3 concrete checkpoints so ${audience} know what to expect.\nCTA: Message us to check availability.`
    ],
    carouselOutline: [
      `Slide 1: ${niche} Playbook for ${audience}`,
      `Slide 2: Where most teams stall (${prospect.observations || 'inconsistent publishing'})`,
      `Slide 3: Step 1 — Clarify ${offer}`,
      `Slide 4: Step 2 — Weekly repeatable production`,
      `Slide 5: Next step with ${biz}`
    ],
    thumbnailConcepts: [
      { title: 'STOP GUESSING', subtitle: `${niche} Checklist` },
      { title: '3-STEP FIX', subtitle: offer.slice(0, 32) },
      { title: '48-HOUR PLAN', subtitle: biz.slice(0, 32) }
    ],
    miniCalendar: [
      { day: 'Day 1 (Mon)', format: 'Short-Form Video', topic: `Problem/Fix Hook #1 for ${audience}` },
      { day: 'Day 2 (Tue)', format: 'Carousel', topic: `${niche} 5-Slide Playbook` },
      { day: 'Day 3 (Wed)', format: 'Static Post', topic: `Offer breakdown: ${offer}` },
      { day: 'Day 4 (Thu)', format: 'Short-Form Video', topic: 'Myth Buster Script #2' },
      { day: 'Day 5 (Fri)', format: 'Text Thread', topic: '3 common buyer questions answered' },
      { day: 'Day 6 (Sat)', format: 'Short-Form Video', topic: 'Behind-the-scenes process clip' },
      { day: 'Day 7 (Sun)', format: 'Static Post', topic: 'Weekly recap + clear CTA' }
    ],
    outreachDraft: `Hi ${biz} team — I put together a quick 7-day sample content pack tailored to ${niche} (${offer}) based on what we noticed on your channels (${prospect.observations || 'strong core offer with room for weekly short-form & carousel cadence'}). Happy to send the PDF/outline over if useful—no strings attached.`
  };
}

export function samplePackToMarkdown(prospect) {
  const sp = prospect.samplePack || generateSamplePack(prospect);
  return [
    `# Sample Content Pack — ${prospect.business}`,
    `*Generated locally by ContentKiln Studio (deterministic template — edit before sending).*\n`,
    `- **Niche:** ${prospect.niche}`,
    `- **Audience:** ${prospect.audience}`,
    `- **Offer:** ${prospect.offer}`,
    `- **Goal:** ${prospect.goal}\n`,
    `## 5 Hooks`,
    ...sp.hooks.map((h, i) => `${i + 1}. ${h}`),
    `\n## 3 Short-Form Scripts`,
    ...sp.scripts.map((s, i) => `### Script ${i + 1}\n\`\`\`\n${s}\n\`\`\``),
    `\n## Carousel Outline`,
    ...sp.carouselOutline.map((c) => `- ${c}`),
    `\n## 3 Thumbnail Concepts`,
    ...sp.thumbnailConcepts.map((t, i) => `${i + 1}. **${t.title}** — ${t.subtitle}`),
    `\n## 7-Day Mini Calendar`,
    `| Day | Format | Topic |`,
    `| --- | --- | --- |`,
    ...sp.miniCalendar.map((d) => `| ${d.day} | ${d.format} | ${d.topic} |`),
    `\n## Outreach Message Draft (Manual Send Only)`,
    `> ${sp.outreachDraft}`
  ].join('\n');
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function samplePackToPrintableHtml(prospect) {
  const sp = prospect.samplePack || generateSamplePack(prospect);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Sample Pack — ${escapeHtml(prospect.business)}</title>
  <style>body{font-family:system-ui,sans-serif;max-width:820px;margin:28px auto;padding:0 18px;color:#0f172a;line-height:1.5}h1,h2{border-bottom:1px solid #cbd5e1;padding-bottom:6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}pre{background:#f1f5f9;padding:12px;border-radius:6px;white-space:pre-wrap}@media print{.no-print{display:none}}</style>
  </head><body>
  <button class="no-print" onclick="window.print()">Print / Save PDF</button>
  <h1>Sample Content Pack — ${escapeHtml(prospect.business)}</h1>
  <p><strong>Niche:</strong> ${escapeHtml(prospect.niche)} &middot; <strong>Offer:</strong> ${escapeHtml(prospect.offer)} &middot; <strong>Goal:</strong> ${escapeHtml(prospect.goal)}</p>
  <h2>5 Hooks</h2><ol>${sp.hooks.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ol>
  <h2>3 Short-Form Scripts</h2>${sp.scripts.map((s) => `<pre>${escapeHtml(s)}</pre>`).join('')}
  <h2>Carousel Outline</h2><ul>${sp.carouselOutline.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
  <h2>3 Thumbnail Concepts</h2><ul>${sp.thumbnailConcepts.map((t) => `<li><strong>${escapeHtml(t.title)}</strong> — ${escapeHtml(t.subtitle)}</li>`).join('')}</ul>
  <h2>7-Day Mini Calendar</h2><table><thead><tr><th>Day</th><th>Format</th><th>Topic</th></tr></thead><tbody>${sp.miniCalendar.map((d) => `<tr><td>${escapeHtml(d.day)}</td><td>${escapeHtml(d.format)}</td><td>${escapeHtml(d.topic)}</td></tr>`).join('')}</tbody></table>
  <h2>Outreach Draft (Manual Send)</h2><p>${escapeHtml(sp.outreachDraft)}</p>
  </body></html>`;
}

export function convertProspectToClient(prospect) {
  const clientId = makeId('cli');
  const client = {
    id: clientId,
    name: prospect.business,
    archived: false,
    isDemo: false,
    status: 'Onboarding',
    packageId: '',
    brandKit: {
      industry: prospect.niche || 'General Business',
      audience: prospect.audience || 'Decision makers',
      offer: prospect.offer || 'Core service',
      voice: 'Clear, practical, trustworthy',
      primaryColor: '#c2410c',
      secondaryColor: '#0f172a',
      accentColor: '#f59e0b',
      fontChoice: 'Editorial Serif + Sans',
      cta: `Ask about ${prospect.offer || 'our services'}`,
      platforms: ['Instagram', 'LinkedIn']
    },
    intake: {
      ...makeDefaultIntake({ brandKit: { industry: prospect.niche, audience: prospect.audience, offer: prospect.offer } }),
      goals: prospect.goal || '',
      competitors: prospect.competitors || '',
      existingContentLinks: prospect.links || '',
      assetNotes: prospect.observations || ''
    },
    onboardingChecklist: makeDefaultOnboardingChecklist()
  };
  return client;
}

export function validateProposal(input) {
  const title = cleanText(input?.title, 180);
  if (!title) return { error: 'Proposal title is required.' };
  const checklist = {};
  for (const item of AGREEMENT_CHECKLIST_ITEMS) {
    checklist[item.key] = Boolean(input?.agreementChecklist?.[item.key]);
  }
  return {
    value: {
      title,
      targetType: input?.targetType === 'prospect' ? 'prospect' : 'client',
      targetId: cleanText(input?.targetId, 80),
      targetName: cleanText(input?.targetName, 140),
      packageId: cleanText(input?.packageId, 80),
      packageName: cleanText(input?.packageName, 140),
      scope: cleanText(input?.scope, 2000),
      deliverablesSummary: cleanText(input?.deliverablesSummary, 1000),
      timeline: cleanText(input?.timeline, 400) || 'Weekly production cadence with monthly planning.',
      revisionRounds: Math.max(0, toNonNegInt(input?.revisionRounds, 2)),
      approvalProcess: cleanText(input?.approvalProcess, 400) || 'Client reviews items in the Review view before scheduling.',
      reporting: cleanText(input?.reporting, 400) || 'Monthly summary report of deliverables and entered metrics.',
      price: cleanText(input?.price, 40),
      paymentTerms: cleanText(input?.paymentTerms, 240),
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(input?.startDate || '') ? input.startDate : '',
      notes: cleanText(input?.notes, 1000),
      agreementChecklist: checklist
    }
  };
}

export function proposalToMarkdown(prop) {
  const checkedLines = AGREEMENT_CHECKLIST_ITEMS.map(
    (item) => `- [${prop.agreementChecklist?.[item.key] ? 'x' : ' '}] ${item.label}`
  );
  return [
    `# ${prop.title}`,
    `*Prepared for: ${prop.targetName || 'Client'} | Package: ${prop.packageName || 'Custom'}*\n`,
    `## Scope`,
    prop.scope || 'Done-for-you content production workflow.',
    `\n## Monthly Deliverables`,
    prop.deliverablesSummary || 'See assigned package deliverable counts.',
    `\n## Timeline & Revisions`,
    `- **Start Date:** ${prop.startDate || 'TBD'}`,
    `- **Timeline:** ${prop.timeline}`,
    `- **Included Revisions:** ${prop.revisionRounds} round(s) per deliverable`,
    `- **Approval Process:** ${prop.approvalProcess}`,
    `- **Reporting:** ${prop.reporting}`,
    prop.price ? `- **Optional Fee:** ${prop.price} (${prop.paymentTerms || 'terms TBD'})` : `- **Fee / Terms:** Not specified`,
    prop.notes ? `\n## Notes\n${prop.notes}` : '',
    `\n## Agreement-Readiness Checklist (Operational Checklist — Not Legal Advice)`,
    ...checkedLines
  ].filter(Boolean).join('\n');
}

export function proposalToPrintableHtml(prop) {
  const checked = AGREEMENT_CHECKLIST_ITEMS.map(
    (i) => `<li>[${prop.agreementChecklist?.[i.key] ? 'X' : ' '}] ${escapeHtml(i.label)}</li>`
  ).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(prop.title)}</title>
  <style>body{font-family:system-ui,sans-serif;max-width:820px;margin:28px auto;padding:0 18px;color:#0f172a;line-height:1.5}h1,h2{border-bottom:1px solid #cbd5e1;padding-bottom:6px}@media print{.no-print{display:none}}</style>
  </head><body>
  <button class="no-print" onclick="window.print()">Print / Save PDF</button>
  <h1>${escapeHtml(prop.title)}</h1>
  <p><strong>Prepared for:</strong> ${escapeHtml(prop.targetName || 'Client')} &middot; <strong>Package:</strong> ${escapeHtml(prop.packageName || 'Custom')}</p>
  <h2>Scope</h2><p>${escapeHtml(prop.scope || 'Done-for-you content production workflow.')}</p>
  <h2>Deliverables</h2><p>${escapeHtml(prop.deliverablesSummary || 'As specified in package.')}</p>
  <h2>Timeline, Revisions &amp; Reporting</h2>
  <ul>
    <li><strong>Start Date:</strong> ${escapeHtml(prop.startDate || 'TBD')}</li>
    <li><strong>Timeline:</strong> ${escapeHtml(prop.timeline)}</li>
    <li><strong>Revisions:</strong> ${prop.revisionRounds} round(s)</li>
    <li><strong>Approvals:</strong> ${escapeHtml(prop.approvalProcess)}</li>
    <li><strong>Reporting:</strong> ${escapeHtml(prop.reporting)}</li>
    ${prop.price ? `<li><strong>Optional Fee:</strong> ${escapeHtml(prop.price)} (${escapeHtml(prop.paymentTerms || 'TBD')})</li>` : ''}
  </ul>
  ${prop.notes ? `<h2>Notes</h2><p>${escapeHtml(prop.notes)}</p>` : ''}
  <h2>Agreement-Readiness Checklist (Operational Only — Not Legal Advice)</h2>
  <ul>${checked}</ul>
  </body></html>`;
}

export function previewMonthlyPlan({ client, pkg, month, existingItems = [] }) {
  const targetMonth = /^\d{4}-\d{2}$/.test(month || '') ? month : new Date().toISOString().slice(0, 7);
  if (!pkg) return { month: targetMonth, itemsToCreate: [], skippedReason: 'No package assigned to this client.' };
  const d = pkg.deliverables || {};
  const specs = [
    { format: 'Short-Form Video', target: d.shortVideos || 0 },
    { format: 'Carousel', target: d.carousels || 0 },
    { format: 'YouTube Thumbnail', target: d.thumbnails || 0 },
    { format: 'Static Post', target: d.staticPosts || 0 }
  ];

  const existingInMonth = existingItems.filter((i) => i.clientId === client.id && (i.dueDate || '').startsWith(targetMonth));
  const itemsToCreate = [];
  const platforms = pkg.platforms?.length ? pkg.platforms : (client.brandKit?.platforms || ['Instagram']);
  let dayCursor = 2;

  for (const spec of specs) {
    const already = existingInMonth.filter((i) => i.format === spec.format).length;
    const needed = Math.max(0, spec.target - already);
    for (let k = 0; k < needed; k++) {
      const day = Math.min(28, dayCursor);
      dayCursor = dayCursor + 2 > 28 ? 1 : dayCursor + 2;
      const dueDate = `${targetMonth}-${String(day).padStart(2, '0')}`;
      itemsToCreate.push({
        id: makeId('cnt'),
        clientId: client.id,
        title: `${client.name.replace(/\s*\[Demo\]$/, '')} — ${spec.format} #${already + k + 1} (${targetMonth})`,
        stage: 'Idea',
        platform: platforms[(itemsToCreate.length) % platforms.length],
        format: spec.format,
        dueDate,
        owner: 'Agency Producer',
        caption: client.brandKit?.cta || '',
        script: `Planned from package "${pkg.name}" for ${targetMonth}.`,
        assetId: '',
        assetLink: '',
        approvalStatus: 'Pending',
        revisionsUsed: 0,
        productionChecklist: makeDefaultProductionChecklist(),
        comments: []
      });
    }
  }
  return { month: targetMonth, itemsToCreate, existingCount: existingInMonth.length };
}

export function computeAgencyKpis(state, referenceDate = new Date().toISOString().slice(0, 10)) {
  const clients = (state.clients || []).filter((c) => !c.archived);
  const prospects = (state.prospects || []).filter((p) => p.status !== 'Converted');
  const items = state.contentItems || [];
  const month = referenceDate.slice(0, 7);

  const refMs = Date.parse(referenceDate);
  const weekMs = refMs + 7 * 86400000;

  let dueThisWeek = 0;
  let overdue = 0;
  for (const item of items) {
    if (item.stage === 'Published' || !item.dueDate) continue;
    const dMs = Date.parse(item.dueDate);
    if (dMs < refMs) overdue++;
    else if (dMs <= weekMs) dueThisWeek++;
  }

  const awaitingApproval = items.filter((i) => i.stage === 'Review' || i.approvalStatus === 'Pending').length;
  const revisionRequests = items.filter((i) => i.approvalStatus === 'Changes Requested' || (i.revisionsUsed || 0) > 0).length;

  let promisedSum = 0;
  let createdSum = 0;
  for (const c of clients) {
    const pkg = (state.packages || []).find((p) => p.id === c.packageId);
    if (pkg) {
      const q = computeMonthlyQuota({ client: c, pkg, contentItems: items, month });
      promisedSum += q.promisedTotal;
      createdSum += q.created;
    }
  }
  const packageUtilizationPct = promisedSum > 0 ? Math.round((createdSum / promisedSum) * 100) : 0;

  return {
    prospectsCount: prospects.length,
    onboardingCount: clients.filter((c) => c.status === 'Onboarding').length,
    activeCount: clients.filter((c) => (c.status || 'Active') === 'Active').length,
    dueThisWeek,
    overdue,
    awaitingApproval,
    revisionRequests,
    packageUtilizationPct
  };
}

export function buildMonthlyReport({ client, pkg, contentItems = [], analytics = [], month }) {
  const targetMonth = /^\d{4}-\d{2}$/.test(month || '') ? month : new Date().toISOString().slice(0, 7);
  const quota = computeMonthlyQuota({ client, pkg, contentItems, month: targetMonth });
  const onboarding = computeOnboardingProgress(client?.onboardingChecklist || []);
  const clientItems = contentItems.filter((i) => i.clientId === client?.id);
  const nextDeliverables = clientItems
    .filter((i) => i.stage !== 'Published')
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    .slice(0, 8);
  const approvalNeeded = clientItems.filter((i) => i.stage === 'Review' || i.approvalStatus === 'Pending' || i.approvalStatus === 'Changes Requested');
  const clientAnalytics = analytics.filter((a) => a.clientId === client?.id);
  const totalViews = clientAnalytics.reduce((s, a) => s + (a.views || 0), 0);
  const totalLikes = clientAnalytics.reduce((s, a) => s + (a.likes || 0), 0);

  return {
    month: targetMonth,
    clientName: client?.name || '',
    clientStatus: client?.status || 'Active',
    packageName: pkg?.name || 'No package assigned',
    quota,
    onboarding,
    nextDeliverables,
    approvalNeeded,
    analyticsSummary: { count: clientAnalytics.length, totalViews, totalLikes, rows: clientAnalytics }
  };
}

export function monthlyReportToMarkdown(report) {
  return [
    `# Monthly Client Report — ${report.clientName} (${report.month})`,
    `- **Client Status:** ${report.clientStatus}`,
    `- **Assigned Package:** ${report.packageName}`,
    `- **Onboarding Progress:** ${report.onboarding.completed}/${report.onboarding.total} (${report.onboarding.pct}%)\n`,
    `## Package Delivery Summary (${report.month})`,
    `- **Promised:** ${report.quota.promisedTotal}`,
    `- **Created:** ${report.quota.created}`,
    `- **Approved:** ${report.quota.approved}`,
    `- **Scheduled:** ${report.quota.scheduled}`,
    `- **Published:** ${report.quota.published}\n`,
    `## Items Needing Approval (${report.approvalNeeded.length})`,
    ...(report.approvalNeeded.length
      ? report.approvalNeeded.map((i) => `- **${i.title}** (${i.platform} · ${i.format}) — ${i.approvalStatus}`)
      : ['- None pending.']),
    `\n## Next Deliverables (${report.nextDeliverables.length})`,
    ...(report.nextDeliverables.length
      ? report.nextDeliverables.map((i) => `- ${i.dueDate || 'Unscheduled'}: **${i.title}** [${i.stage}]`)
      : ['- No upcoming deliverables.']),
    `\n## Manually Entered Analytics`,
    `- **Tracked Posts:** ${report.analyticsSummary.count}`,
    `- **Total Views:** ${report.analyticsSummary.totalViews.toLocaleString()}`,
    `- **Total Likes:** ${report.analyticsSummary.totalLikes.toLocaleString()}`
  ].join('\n');
}

/**
 * Backward-compatible migration from Stage 1-4 to Stage 5 (schemaVersion 5).
 */
export function DEFAULT_SALES_DEMO() {
  return {
    checklist: [
      { key: 'reset_demo', label: 'Confirm [Demo] business workspace is clean', targetView: 'settings', done: false },
      { key: 'landing_hook', label: 'Open Landing Page & frame done-for-you service', targetView: 'landing', done: false },
      { key: 'research_outlier', label: 'Show Research Lab outlier scoring & Convert to Idea', targetView: 'research', done: false },
      { key: 'create_studio', label: 'Show Create Studio Brand-Kit templates, Carousel & Thumbnail', targetView: 'studio', done: false },
      { key: 'pipeline_review', label: 'Show Pipeline Kanban & Client Review approval flow', targetView: 'review', done: false },
      { key: 'integration_notes', label: 'Clarify manual Stage 1-3 vs future Integration Center', targetView: 'integrations', done: false }
    ],
    offerDraft: {
      packageName: '',
      deliverables: '',
      price: '',
      currency: '',
      deposit: '',
      timeline: '',
      revisionLimit: ''
    },
    notes: ''
  };
}

export function migrateState(rawState) {
  const state = rawState && typeof rawState === 'object' ? { ...rawState } : {};
  state.meta = { ...(state.meta || {}), schemaVersion: 5 };
  state.packages = Array.isArray(state.packages) && state.packages.length ? state.packages : DEFAULT_PACKAGE_TEMPLATES();
  state.intakes = Array.isArray(state.intakes) ? state.intakes : [];
  state.briefs = Array.isArray(state.briefs) ? state.briefs : [];
  state.prospects = Array.isArray(state.prospects) ? state.prospects : [];
  state.proposals = Array.isArray(state.proposals) ? state.proposals : [];
  state.users = Array.isArray(state.users) ? state.users : [];
  state.sessions = Array.isArray(state.sessions) ? state.sessions : [];
  state.invites = Array.isArray(state.invites) ? state.invites : [];
  state.passwordResets = Array.isArray(state.passwordResets) ? state.passwordResets : [];
  state.auditLog = Array.isArray(state.auditLog) ? state.auditLog : [];
  state.retention = state.retention && typeof state.retention === 'object'
    ? { auditLogDays: toNonNegInt(state.retention.auditLogDays, 90), leadsDays: toNonNegInt(state.retention.leadsDays, 180) }
    : { auditLogDays: 90, leadsDays: 180 };

  const defaultIntegrations = DEFAULT_INTEGRATIONS();
  const existingIntegrations = Array.isArray(state.integrations) ? state.integrations : [];
  state.integrations = defaultIntegrations.map((def) => {
    const found = existingIntegrations.find((x) => x.id === def.id);
    return found ? { ...def, ...found } : def;
  });
  state.clientConnections = Array.isArray(state.clientConnections) ? state.clientConnections : [];
  const defSales = DEFAULT_SALES_DEMO();
  state.salesDemo = state.salesDemo && typeof state.salesDemo === 'object'
    ? {
        checklist: Array.isArray(state.salesDemo.checklist) && state.salesDemo.checklist.length
          ? state.salesDemo.checklist
          : defSales.checklist,
        offerDraft: { ...defSales.offerDraft, ...(state.salesDemo.offerDraft || {}) },
        notes: typeof state.salesDemo.notes === 'string' ? state.salesDemo.notes : ''
      }
    : defSales;

  state.clients = (Array.isArray(state.clients) ? state.clients : []).map((c, idx) => ({
    ...c,
    status: CLIENT_STATUSES.includes(c.status) ? c.status : (idx === 1 ? 'Onboarding' : 'Active'),
    packageId: typeof c.packageId === 'string' && c.packageId ? c.packageId : (c.isDemo ? (idx === 0 ? 'pkg_growth_example' : 'pkg_starter_example') : ''),
    intake: c.intake ? { ...makeDefaultIntake(c), ...c.intake } : makeDefaultIntake(c),
    onboardingChecklist: Array.isArray(c.onboardingChecklist) && c.onboardingChecklist.length
      ? c.onboardingChecklist
      : makeDefaultOnboardingChecklist()
  }));

  state.contentItems = (Array.isArray(state.contentItems) ? state.contentItems : []).map((item) => ({
    ...item,
    revisionsUsed: toNonNegInt(item.revisionsUsed, 0),
    productionChecklist: Array.isArray(item.productionChecklist) && item.productionChecklist.length
      ? item.productionChecklist
      : makeDefaultProductionChecklist()
  }));

  // Seed demo Stage 2 records only when empty on demo state
  const hasDemoClient = state.clients.some((c) => c.id === 'cli_demo_roasters');
  if (hasDemoClient && !state.prospects.length && !state.intakes.length) {
    const demoProspect = {
      id: 'pros_demo_1',
      business: 'Cedar & Salt Bakery [Demo]',
      niche: 'Artisan Bakery & Cafe',
      location: 'Portland, OR',
      links: 'https://example.test/cedar-salt',
      observations: 'Strong photography but posts irregularly without short-form video hooks.',
      competitors: '@local_crumb, @hearth_bakes',
      offer: 'Weekend pastry pre-order boxes',
      audience: 'Neighborhood regulars and weekend brunch crowd',
      goal: 'Sell out weekend pre-order boxes consistently',
      status: 'Sample Pack Ready',
      convertedClientId: null
    };
    demoProspect.samplePack = generateSamplePack(demoProspect);
    state.prospects.push(demoProspect);

    const demoIntake = {
      id: 'int_demo_1',
      clientId: 'cli_demo_roasters',
      title: 'Founder Roastery Walkthrough Q&A [Demo]',
      sourceType: 'Long-Form Video',
      mediaId: '',
      sourceUrl: '',
      transcript: 'When people brew single-origin coffee at home, the first mistake is using boiling water right off the kettle.\n\nThe second mistake is buying pre-ground bags two weeks before brewing instead of grinding fresh.',
      platforms: ['Instagram', 'YouTube Shorts'],
      priority: 'High',
      dueDate: '2026-12-18',
      status: 'Briefed'
    };
    state.intakes.push(demoIntake);

    state.briefs.push({
      id: 'brf_demo_1',
      intakeId: demoIntake.id,
      clientId: 'cli_demo_roasters',
      title: 'Stop Using Boiling Water on Single-Origin [Demo]',
      startTime: '00:00',
      endTime: '00:38',
      hook: 'The first mistake is using boiling water right off the kettle.',
      angle: 'Brewing Mistake Fix',
      platform: 'Instagram',
      format: 'Short-Form Video',
      scriptExcerpt: 'Let your kettle rest 45 seconds off the boil so delicate aromatics stay intact.',
      onScreenText: 'WAIT 45 SECONDS',
      caption: 'One kettle tweak for cleaner pour-over.',
      cta: 'Claim your sample roast box',
      brollNotes: 'Close-up kettle pour + thermometer shot.',
      thumbnailText: 'TOO HOT?',
      editorNotes: 'Keep under 40s.',
      dueDate: '2026-12-19',
      status: 'Ready',
      convertedToItemId: null
    });
  }

  return state;
}

// --- STAGE 3: Audit, Backup Manifest/Checksum, Per-Client Export/Delete, Retention ---

export function appendAudit(state, { actor = 'system', action, entity, entityId = '', details = '' }) {
  if (!state.auditLog) state.auditLog = [];
  state.auditLog.unshift({
    id: makeId('aud'),
    ts: new Date().toISOString(),
    actor: cleanText(String(actor), 120),
    action: cleanText(String(action), 80),
    entity: cleanText(String(entity), 60),
    entityId: cleanText(String(entityId), 80),
    details: cleanText(String(details), 300)
  });
  if (state.auditLog.length > 2000) {
    state.auditLog.length = 2000;
  }
}

export function createBackupBundle(state) {
  // Exclude ephemeral sessions & reset tokens from backup export
  const exportable = {
    ...state,
    sessions: [],
    passwordResets: []
  };
  const canonical = JSON.stringify(exportable);
  const sha256 = crypto.createHash('sha256').update(canonical).digest('hex');
  return {
    manifest: {
      app: 'ContentKiln Studio',
      schemaVersion: state.meta?.schemaVersion || 3,
      exportedAt: new Date().toISOString(),
      sha256,
      summary: {
        clients: (state.clients || []).length,
        contentItems: (state.contentItems || []).length,
        research: (state.research || []).length,
        packages: (state.packages || []).length,
        prospects: (state.prospects || []).length,
        proposals: (state.proposals || []).length,
        users: (state.users || []).length
      }
    },
    state: exportable
  };
}

export function verifyBackupBundle(rawBundle) {
  if (!rawBundle || typeof rawBundle !== 'object') {
    return { error: 'Invalid backup payload.' };
  }
  // Support both Stage 3 manifest bundles and legacy Stage 1/2 raw state JSON
  if (rawBundle.manifest && rawBundle.state) {
    const canonical = JSON.stringify(rawBundle.state);
    const actualHash = crypto.createHash('sha256').update(canonical).digest('hex');
    if (rawBundle.manifest.sha256 && rawBundle.manifest.sha256 !== actualHash) {
      return { error: 'Backup checksum mismatch: file may be corrupted or tampered with.' };
    }
    if (!Array.isArray(rawBundle.state.clients) || !Array.isArray(rawBundle.state.contentItems)) {
      return { error: 'Backup state missing required clients or contentItems arrays.' };
    }
    return {
      isLegacy: false,
      manifest: rawBundle.manifest,
      state: rawBundle.state,
      summary: {
        schemaVersion: rawBundle.manifest.schemaVersion || rawBundle.state.meta?.schemaVersion || 3,
        exportedAt: rawBundle.manifest.exportedAt || null,
        clients: rawBundle.state.clients.length,
        contentItems: rawBundle.state.contentItems.length,
        users: (rawBundle.state.users || []).length,
        checksumVerified: Boolean(rawBundle.manifest.sha256)
      }
    };
  }

  if (Array.isArray(rawBundle.clients) && Array.isArray(rawBundle.contentItems)) {
    return {
      isLegacy: true,
      manifest: null,
      state: rawBundle,
      summary: {
        schemaVersion: rawBundle.meta?.schemaVersion || 1,
        exportedAt: null,
        clients: rawBundle.clients.length,
        contentItems: rawBundle.contentItems.length,
        users: (rawBundle.users || []).length,
        checksumVerified: false
      }
    };
  }

  return { error: 'Unrecognized backup format.' };
}

export function exportClientBundle(state, clientId) {
  const client = (state.clients || []).find((c) => c.id === clientId);
  if (!client) return null;
  return {
    exportedAt: new Date().toISOString(),
    client,
    contentItems: (state.contentItems || []).filter((i) => i.clientId === clientId),
    research: (state.research || []).filter((r) => r.clientId === clientId),
    intakes: (state.intakes || []).filter((i) => i.clientId === clientId),
    briefs: (state.briefs || []).filter((b) => b.clientId === clientId),
    media: (state.media || []).filter((m) => m.clientId === clientId),
    analytics: (state.analytics || []).filter((a) => a.clientId === clientId)
  };
}

export function deleteClientData(state, clientId) {
  const idx = (state.clients || []).findIndex((c) => c.id === clientId);
  if (idx === -1) return null;
  const removed = state.clients[idx];
  const deletedMedia = (state.media || []).filter((m) => m.clientId === clientId);
  state.clients = state.clients.filter((c) => c.id !== clientId);
  state.contentItems = (state.contentItems || []).filter((i) => i.clientId !== clientId);
  state.research = (state.research || []).filter((r) => r.clientId !== clientId);
  state.intakes = (state.intakes || []).filter((i) => i.clientId !== clientId);
  state.briefs = (state.briefs || []).filter((b) => b.clientId !== clientId);
  state.media = (state.media || []).filter((m) => m.clientId !== clientId);
  state.analytics = (state.analytics || []).filter((a) => a.clientId !== clientId);
  if (state.activeClientId === clientId) {
    state.activeClientId = state.clients.find((c) => !c.archived)?.id || state.clients[0]?.id || '';
  }
  return { removed, deletedMedia };
}

export function purgeByRetention(state, { auditLogDays, leadsDays }) {
  const now = Date.now();
  let purgedAudit = 0;
  let purgedLeads = 0;
  if (Number.isFinite(auditLogDays) && auditLogDays >= 0) {
    const cutoff = now - auditLogDays * 86400000;
    const before = (state.auditLog || []).length;
    state.auditLog = (state.auditLog || []).filter((a) => Date.parse(a.ts) >= cutoff);
    purgedAudit = before - state.auditLog.length;
  }
  if (Number.isFinite(leadsDays) && leadsDays >= 0) {
    const cutoff = now - leadsDays * 86400000;
    const before = (state.leads || []).length;
    state.leads = (state.leads || []).filter((l) => !l.createdAt || Date.parse(l.createdAt) >= cutoff);
    purgedLeads = before - state.leads.length;
  }
  return { purgedAudit, purgedLeads };
}

export function validateMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  switch (mimeType) {
    case 'image/png':
      return buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/gif':
      return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'video/mp4':
      return buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'video/webm':
      return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
    default:
      return false;
  }
}
