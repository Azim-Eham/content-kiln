/**
 * Pure domain logic, scoring, validation, CSV/ICS serialization,
 * deterministic local template generation, and labeled demo seed data.
 */

export const PIPELINE_STAGES = [
  'Idea',
  'Script',
  'Design',
  'Review',
  'Approved',
  'Scheduled',
  'Published'
];

export const PLATFORMS = [
  'Instagram',
  'LinkedIn',
  'YouTube Shorts',
  'TikTok',
  'X / Twitter'
];

export const FORMATS = [
  'Short-Form Video',
  'Carousel',
  'Static Post',
  'YouTube Thumbnail',
  'Text Thread'
];

export const ALLOWED_MEDIA_TYPES = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm']
]);

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

export function makeId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function cleanText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

export function toNonNegInt(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

/**
 * Transparent outlier score formula:
 * - weightedEngagement = likes + comments * 2 + shares * 3
 * - engagementRate = views > 0 ? weightedEngagement / views : 0
 * - reachMultiple = followers > 0 ? views / followers : views / 1000
 * - score = min(999, round((reachMultiple * 25 + engagementRate * 500) * 10) / 10)
 */
export function computeOutlierScore({ views = 0, likes = 0, comments = 0, shares = 0, followers = 0 }) {
  const v = toNonNegInt(views, 0);
  const l = toNonNegInt(likes, 0);
  const c = toNonNegInt(comments, 0);
  const s = toNonNegInt(shares, 0);
  const f = toNonNegInt(followers, 0);

  const weightedEngagement = l + c * 2 + s * 3;
  const engagementRate = v > 0 ? weightedEngagement / v : 0;
  const hasFollowerBaseline = f > 0;
  const reachMultiple = hasFollowerBaseline ? v / f : v / 1000;
  const rawScore = reachMultiple * 25 + engagementRate * 500;
  const score = Math.round(Math.min(999, Math.max(0, rawScore)) * 10) / 10;

  return {
    score,
    engagementRatePct: Math.round(engagementRate * 1000) / 10,
    reachMultiple: Math.round(reachMultiple * 100) / 100,
    hasFollowerBaseline
  };
}

export function parseCsv(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_]+/g, '_'));
  return rows.slice(1).map((vals) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
}

export function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(rows, columns) {
  const header = columns.map((c) => csvEscape(c.label)).join(',');
  const lines = rows.map((r) => columns.map((c) => csvEscape(r[c.key])).join(','));
  return [header, ...lines].join('\r\n');
}

export function toIcs(items, clientName = 'ContentKiln Studio') {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ContentKiln Studio//Stage 1//EN',
    'CALSCALE:GREGORIAN'
  ];
  const escIcs = (str) => String(str ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  for (const item of items) {
    if (!item.dueDate) continue;
    const dateDigits = item.dueDate.replace(/-/g, '').slice(0, 8);
    if (!/^\d{8}$/.test(dateDigits)) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${item.id}@contentkiln.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dateDigits}`);
    lines.push(`SUMMARY:${escIcs(`[${item.platform}] ${item.title}`)}`);
    lines.push(`DESCRIPTION:${escIcs(`Client: ${clientName}\nStage: ${item.stage}\nFormat: ${item.format}\n${item.caption || ''}`)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function validateClient(input) {
  const name = cleanText(input?.name, 120);
  if (!name) return { error: 'Client name is required.' };
  const brandKit = input?.brandKit || {};
  return {
    value: {
      name,
      archived: Boolean(input?.archived),
      isDemo: Boolean(input?.isDemo),
      brandKit: {
        industry: cleanText(brandKit.industry, 120) || 'General Business',
        audience: cleanText(brandKit.audience, 240) || 'Decision makers and buyers',
        offer: cleanText(brandKit.offer, 240) || 'Core service package',
        voice: cleanText(brandKit.voice, 160) || 'Clear, practical, trustworthy',
        primaryColor: /^#[0-9a-fA-F]{6}$/.test(brandKit.primaryColor || '') ? brandKit.primaryColor : '#c2410c',
        secondaryColor: /^#[0-9a-fA-F]{6}$/.test(brandKit.secondaryColor || '') ? brandKit.secondaryColor : '#18181b',
        accentColor: /^#[0-9a-fA-F]{6}$/.test(brandKit.accentColor || '') ? brandKit.accentColor : '#f59e0b',
        fontChoice: cleanText(brandKit.fontChoice, 60) || 'Editorial Serif + Sans',
        cta: cleanText(brandKit.cta, 160) || 'Book a 15-minute discovery call',
        platforms: Array.isArray(brandKit.platforms) && brandKit.platforms.length
          ? brandKit.platforms.map((p) => cleanText(p, 40)).filter(Boolean).slice(0, 6)
          : ['Instagram', 'LinkedIn']
      }
    }
  };
}

export function validateResearch(input) {
  const title = cleanText(input?.title, 180);
  if (!title) return { error: 'Title or hook is required.' };
  const views = toNonNegInt(input?.views, 0);
  const likes = toNonNegInt(input?.likes, 0);
  const comments = toNonNegInt(input?.comments, 0);
  const shares = toNonNegInt(input?.shares, 0);
  const followers = toNonNegInt(input?.followers, 0);
  const metrics = computeOutlierScore({ views, likes, comments, shares, followers });
  return {
    value: {
      clientId: cleanText(input?.clientId, 80),
      sourceHandle: cleanText(input?.sourceHandle, 80) || '@competitor',
      platform: cleanText(input?.platform, 40) || 'Instagram',
      format: cleanText(input?.format, 40) || 'Short-Form Video',
      title,
      url: cleanText(input?.url, 300),
      notes: cleanText(input?.notes, 500),
      views,
      likes,
      comments,
      shares,
      followers,
      outlierScore: metrics.score,
      engagementRatePct: metrics.engagementRatePct,
      reachMultiple: metrics.reachMultiple,
      hasFollowerBaseline: metrics.hasFollowerBaseline,
      convertedToItemId: cleanText(input?.convertedToItemId, 80) || null
    }
  };
}

export function validateContentItem(input) {
  const title = cleanText(input?.title, 180);
  if (!title) return { error: 'Content title is required.' };
  const stage = PIPELINE_STAGES.includes(input?.stage) ? input.stage : 'Idea';
  const platform = cleanText(input?.platform, 40) || 'Instagram';
  const format = cleanText(input?.format, 40) || 'Short-Form Video';
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(input?.dueDate || '') ? input.dueDate : '';
  const approvalStatus = ['Pending', 'Approved', 'Changes Requested'].includes(input?.approvalStatus)
    ? input.approvalStatus
    : (stage === 'Approved' || stage === 'Scheduled' || stage === 'Published' ? 'Approved' : 'Pending');

  return {
    value: {
      clientId: cleanText(input?.clientId, 80),
      title,
      stage,
      platform,
      format,
      dueDate,
      owner: cleanText(input?.owner, 80) || 'Agency Producer',
      caption: cleanText(input?.caption, 3000),
      script: cleanText(input?.script, 4000),
      assetId: cleanText(input?.assetId, 80) || '',
      assetLink: cleanText(input?.assetLink, 300),
      approvalStatus
    }
  };
}

export function validateAnalytics(input) {
  const title = cleanText(input?.title, 180);
  if (!title) return { error: 'Content title is required.' };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input?.date || '') ? input.date : new Date().toISOString().slice(0, 10);
  return {
    value: {
      clientId: cleanText(input?.clientId, 80),
      contentId: cleanText(input?.contentId, 80) || '',
      title,
      platform: cleanText(input?.platform, 40) || 'Instagram',
      format: cleanText(input?.format, 40) || 'Short-Form Video',
      date,
      views: toNonNegInt(input?.views, 0),
      likes: toNonNegInt(input?.likes, 0),
      comments: toNonNegInt(input?.comments, 0),
      shares: toNonNegInt(input?.shares, 0),
      saves: toNonNegInt(input?.saves, 0),
      clicks: toNonNegInt(input?.clicks, 0)
    }
  };
}

export function validateLead(input) {
  const name = cleanText(input?.name, 120);
  const email = cleanText(input?.email, 160);
  const company = cleanText(input?.company, 140);
  if (!name || !email || !email.includes('@')) {
    return { error: 'Valid name and email are required.' };
  }
  return {
    value: {
      name,
      email,
      company: company || 'Independent Brand',
      channels: cleanText(input?.channels, 160) || 'Instagram, LinkedIn',
      goal: cleanText(input?.goal, 500) || 'Consistent weekly content production'
    }
  };
}

export function validateUploadMeta({ filename, mimeType, sizeBytes }) {
  const ext = ALLOWED_MEDIA_TYPES.get(mimeType);
  if (!ext) {
    return { error: 'Unsupported file type. Allowed: PNG, JPEG, WEBP, GIF, MP4, WEBM.' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    return { error: `File size must be between 1 byte and ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.` };
  }
  const safeName = cleanText(filename, 120).replace(/[^a-zA-Z0-9._-]+/g, '_') || `asset${ext}`;
  return { value: { safeName, ext, mimeType, sizeBytes } };
}

/**
 * Deterministic local template generator using the selected client's Brand Kit.
 * Stage 1 only — does NOT call any external LLM API.
 */
export function generateContentDrafts({ brandKit, topic, platform = 'Instagram', format = 'Short-Form Video', angle = 'Contrarian Breakdown' }) {
  const cleanTopic = cleanText(topic, 180) || `${brandKit.industry} weekly bottleneck`;
  const audience = brandKit.audience || 'business owners';
  const offer = brandKit.offer || 'our core service';
  const voice = brandKit.voice || 'practical and direct';
  const cta = brandKit.cta || 'DM us to learn more';
  const tagBase = brandKit.industry.toLowerCase().replace(/[^a-z0-9]+/g, '');

  const hooks = [
    `Most ${audience} get "${cleanTopic}" backwards — here is the 3-step fix.`,
    `If you are still handling ${cleanTopic} the manual way, you are leaking hours every week.`,
    `What ${brandKit.industry} leaders do differently on ${cleanTopic} (${angle}).`,
    `Stop guessing on ${cleanTopic}: the exact checklist we use for ${offer}.`
  ];

  const script = [
    `[0:00 - 0:03 | HOOK] ${hooks[0]}`,
    `[0:03 - 0:15 | CONTEXT] For ${audience}, the real bottleneck isn't effort — it's repeating work without a system.`,
    `[0:15 - 0:38 | VALUE] Step 1: Audit where ${cleanTopic} stalls.\nStep 2: Standardize the repeatable 80%.\nStep 3: Keep human review on the final 20% in a ${voice} tone.`,
    `[0:38 - 0:45 | CTA] Want this built for your team via ${offer}? ${cta}.`
  ].join('\n\n');

  const caption = [
    `${cleanTopic} doesn't need more guesswork — it needs a repeatable workflow.`,
    `Built for ${audience} in a ${voice} voice.`,
    `Next step: ${cta}`,
    `#${tagBase || 'contentagency'} #${platform.toLowerCase().replace(/[^a-z0-9]+/g, '')} #contentstrategy #workflow`
  ].join('\n\n');

  const carouselSlides = [
    { heading: cleanTopic, body: `A ${voice} playbook for ${audience}` },
    { heading: '1. The Hidden Cost', body: `Why ad-hoc ${cleanTopic} slows down ${offer}.` },
    { heading: '2. The Shift', body: 'Move from one-off posts to a structured pipeline: Research -> Script -> Review -> Publish.' },
    { heading: '3. The Weekly Cadence', body: 'Batch 1 research sprint, 3 core drafts, and 1 client approval checkpoint.' },
    { heading: 'Next Step', body: cta }
  ];

  const thumbnailConcepts = [
    {
      headline: cleanTopic.toUpperCase().slice(0, 32),
      subtext: `${brandKit.industry} Playbook`,
      badge: angle.toUpperCase().slice(0, 18),
      layout: 'split'
    },
    {
      headline: 'STOP DOING THIS',
      subtext: cleanTopic.slice(0, 42),
      badge: platform.toUpperCase(),
      layout: 'bold-center'
    }
  ];

  return {
    mode: 'local-template',
    notice: 'Generated deterministically by local Stage 1 templates using your Brand Kit (no external AI API called).',
    topic: cleanTopic,
    platform,
    format,
    angle,
    hooks,
    script,
    caption,
    carouselSlides,
    thumbnailConcepts
  };
}

export function computePatternInsights(analyticsRows) {
  if (!analyticsRows.length) {
    return ['No analytics entries yet. Add manual metrics or import a CSV to compute pattern insights.'];
  }
  const byFormat = new Map();
  const byPlatform = new Map();
  for (const row of analyticsRows) {
    const eng = row.likes + row.comments * 2 + row.shares * 3 + (row.saves || 0) * 2;
    const fEntry = byFormat.get(row.format) || { views: 0, eng: 0, count: 0 };
    fEntry.views += row.views;
    fEntry.eng += eng;
    fEntry.count += 1;
    byFormat.set(row.format, fEntry);

    const pEntry = byPlatform.get(row.platform) || { views: 0, eng: 0, count: 0 };
    pEntry.views += row.views;
    pEntry.eng += eng;
    pEntry.count += 1;
    byPlatform.set(row.platform, pEntry);
  }

  const topFormat = [...byFormat.entries()].sort((a, b) => (b[1].views / b[1].count) - (a[1].views / a[1].count))[0];
  const topPlatform = [...byPlatform.entries()].sort((a, b) => (b[1].views / b[1].count) - (a[1].views / a[1].count))[0];
  const totalViews = analyticsRows.reduce((s, r) => s + r.views, 0);
  const avgViews = Math.round(totalViews / analyticsRows.length);

  const insights = [
    `Average views across ${analyticsRows.length} tracked item(s): ${avgViews.toLocaleString()}.`
  ];
  if (topFormat) {
    insights.push(`Highest average views by format: ${topFormat[0]} (${Math.round(topFormat[1].views / topFormat[1].count).toLocaleString()} avg views across ${topFormat[1].count} post(s)).`);
  }
  if (topPlatform) {
    insights.push(`Top-performing platform: ${topPlatform[0]} (${Math.round(topPlatform[1].views / topPlatform[1].count).toLocaleString()} avg views).`);
  }
  return insights;
}

export function DEFAULT_SEED_DATA() {
  const c1 = 'cli_demo_roasters';
  const c2 = 'cli_demo_harbor';
  return {
    meta: {
      schemaVersion: 1,
      demoBanner: 'Fictional demo data loaded for Stage 1 evaluation. Replace or clear in Settings.'
    },
    activeClientId: c1,
    clients: [
      {
        id: c1,
        name: 'Northwind Coffee Roasters [Demo]',
        archived: false,
        isDemo: true,
        brandKit: {
          industry: 'Specialty Coffee',
          audience: 'Home brewers and independent cafe buyers',
          offer: 'Monthly single-origin roast subscription',
          voice: 'Warm, craft-focused, zero jargon',
          primaryColor: '#c2410c',
          secondaryColor: '#1c1917',
          accentColor: '#f59e0b',
          fontChoice: 'Editorial Serif + Sans',
          cta: 'Claim your sample roast box',
          platforms: ['Instagram', 'YouTube Shorts', 'LinkedIn']
        }
      },
      {
        id: c2,
        name: 'Harborline Home Services [Demo]',
        archived: false,
        isDemo: true,
        brandKit: {
          industry: 'Residential HVAC & Plumbing',
          audience: 'Homeowners in coastal neighborhoods',
          offer: 'Seasonal 24-point home reliability tune-up',
          voice: 'Calm, practical, transparent pricing',
          primaryColor: '#0f766e',
          secondaryColor: '#0f172a',
          accentColor: '#38bdf8',
          fontChoice: 'Geometric Sans',
          cta: 'Schedule your seasonal inspection',
          platforms: ['Instagram', 'LinkedIn', 'TikTok']
        }
      }
    ],
    research: [
      {
        id: 'res_demo_1',
        clientId: c1,
        sourceHandle: '@craftbean_lab [Demo]',
        platform: 'Instagram',
        format: 'Short-Form Video',
        title: 'Why your morning pour-over tastes sour (3-second grind fix)',
        url: '',
        notes: 'High save-to-like ratio; tight 35-second demo.',
        views: 84200,
        likes: 4120,
        comments: 195,
        shares: 610,
        followers: 18500,
        ...(() => {
          const m = computeOutlierScore({ views: 84200, likes: 4120, comments: 195, shares: 610, followers: 18500 });
          return { outlierScore: m.score, engagementRatePct: m.engagementRatePct, reachMultiple: m.reachMultiple, hasFollowerBaseline: m.hasFollowerBaseline };
        })(),
        convertedToItemId: 'cnt_demo_1'
      },
      {
        id: 'res_demo_2',
        clientId: c1,
        sourceHandle: '@roast_journal [Demo]',
        platform: 'LinkedIn',
        format: 'Carousel',
        title: '5 packaging mistakes that kill wholesale cafe reorders',
        url: '',
        notes: 'B2B angle for cafe owners.',
        views: 29400,
        likes: 890,
        comments: 74,
        shares: 132,
        followers: 9200,
        ...(() => {
          const m = computeOutlierScore({ views: 29400, likes: 890, comments: 74, shares: 132, followers: 9200 });
          return { outlierScore: m.score, engagementRatePct: m.engagementRatePct, reachMultiple: m.reachMultiple, hasFollowerBaseline: m.hasFollowerBaseline };
        })(),
        convertedToItemId: null
      }
    ],
    contentItems: [
      {
        id: 'cnt_demo_1',
        clientId: c1,
        title: '3-Second Grind Fix for Sour Pour-Over [Demo]',
        stage: 'Script',
        platform: 'Instagram',
        format: 'Short-Form Video',
        dueDate: '2026-12-12',
        owner: 'Agency Producer',
        caption: 'Fix sour coffee in one click of your burr grinder. Claim your sample roast box.',
        script: '[0:00] If your pour-over tastes sharp or sour, stop changing your water temp.\n[0:05] Go two clicks finer on your burr grinder and extend bloom to 45 seconds.',
        assetId: '',
        assetLink: '',
        approvalStatus: 'Pending',
        comments: [{ id: 'cmt_1', author: 'Strategist', text: 'Keep the intro under 3 seconds.', createdAt: '2026-12-08T10:00:00Z' }]
      },
      {
        id: 'cnt_demo_2',
        clientId: c1,
        title: 'Single-Origin Storage Checklist [Demo]',
        stage: 'Approved',
        platform: 'LinkedIn',
        format: 'Carousel',
        dueDate: '2026-12-14',
        owner: 'Design Lead',
        caption: 'Stop freezing whole-bean bags in clear jars. Here is the 4-slide storage checklist.',
        script: 'Slide 1: Stop ruining fresh roast\nSlide 2: Avoid light & oxygen\nSlide 3: Rest 7 days\nSlide 4: Claim your sample roast box',
        assetId: '',
        assetLink: '',
        approvalStatus: 'Approved',
        comments: []
      },
      {
        id: 'cnt_demo_3',
        clientId: c1,
        title: 'Winter Roast Tasting Notes [Demo]',
        stage: 'Scheduled',
        platform: 'YouTube Shorts',
        format: 'Short-Form Video',
        dueDate: '2026-12-16',
        owner: 'Agency Producer',
        caption: 'Cocoa, toasted hazelnut, and clean finish — winter lot is live.',
        script: '25-second tasting breakdown.',
        assetId: '',
        assetLink: '',
        approvalStatus: 'Approved',
        comments: []
      },
      {
        id: 'cnt_demo_4',
        clientId: c2,
        title: 'Pre-Freeze Pipe Check in 60 Seconds [Demo]',
        stage: 'Review',
        platform: 'Instagram',
        format: 'Short-Form Video',
        dueDate: '2026-12-15',
        owner: 'Agency Producer',
        caption: 'Three valves every homeowner should locate before the first cold snap.',
        script: 'Walkthrough of main shutoff, outdoor spigot, and crawlspace check.',
        assetId: '',
        assetLink: '',
        approvalStatus: 'Pending',
        comments: []
      }
    ],
    media: [],
    analytics: [
      {
        id: 'ana_demo_1',
        clientId: c1,
        contentId: 'cnt_demo_3',
        title: 'Burr vs Blade Grinder Blind Test [Demo]',
        platform: 'Instagram',
        format: 'Short-Form Video',
        date: '2026-12-01',
        views: 14200,
        likes: 640,
        comments: 38,
        shares: 92,
        saves: 210,
        clicks: 44
      },
      {
        id: 'ana_demo_2',
        clientId: c1,
        contentId: '',
        title: 'Wholesale Cafe Margin Breakdown [Demo]',
        platform: 'LinkedIn',
        format: 'Carousel',
        date: '2026-12-04',
        views: 8900,
        likes: 310,
        comments: 29,
        shares: 54,
        saves: 118,
        clicks: 67
      },
      {
        id: 'ana_demo_3',
        clientId: c1,
        contentId: '',
        title: '60-Second AeroPress Travel Recipe [Demo]',
        platform: 'YouTube Shorts',
        format: 'Short-Form Video',
        date: '2026-12-06',
        views: 19600,
        likes: 880,
        comments: 42,
        shares: 115,
        saves: 290,
        clicks: 52
      }
    ],
    leads: []
  };
}
