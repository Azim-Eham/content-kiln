import { cleanText } from './domain.js';

export const INTEGRATION_STATUSES = [
  'Not started',
  'Researching',
  'Account created',
  'App created',
  'Waiting review',
  'Ready to implement',
  'Connected later',
  'Blocked'
];

export const CLIENT_CONNECTION_STATUSES = [
  'not connected',
  'access requested',
  'client approved',
  'ready',
  'blocked'
];

export const CLIENT_PLATFORMS = ['Instagram', 'Facebook', 'YouTube', 'TikTok', 'LinkedIn', 'X'];

export function DEFAULT_INTEGRATIONS() {
  return [
    {
      id: 'gemini',
      name: 'Gemini API / Google AI Studio',
      purpose: 'Optional BYOK AI drafting for hooks, scripts, captions, and transcript-to-brief proposals.',
      priority: 1,
      status: 'Not started',
      readinessChecklist: [
        { key: 'account', label: 'Sign in to Google AI Studio and create project', done: false },
        { key: 'limits', label: 'Verify free-tier model limits & billing rules in AI Studio', done: false },
        { key: 'env', label: 'Set GEMINI_API_KEY in server environment (never in UI/JSON)', done: false }
      ],
      blockersNotes: '',
      lastChecked: '',
      requiredEnvVars: ['GEMINI_API_KEY', 'GEMINI_MODEL'],
      guidePath: '/docs/integrations/01-gemini-api.md',
      officialUrl: 'https://ai.google.dev/gemini-api/docs/billing?authuser=3',
      manualFallback: 'Deterministic local Brand-Kit templates in Create Studio and Intake.'
    },
    {
      id: 'youtube',
      name: 'YouTube Data API v3 (Read-Only)',
      purpose: 'Sync owned-channel video metadata and analytics into ContentKiln reports.',
      priority: 2,
      status: 'Not started',
      readinessChecklist: [
        { key: 'project', label: 'Enable YouTube Data API v3 in Google Cloud Console', done: false },
        { key: 'consent', label: 'Configure OAuth Consent Screen & youtube.readonly scope', done: false },
        { key: 'https', label: 'Deploy HTTPS domain + Privacy/Terms for Production verification', done: false }
      ],
      blockersNotes: '',
      lastChecked: '',
      requiredEnvVars: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REDIRECT_URI'],
      guidePath: '/docs/integrations/02-youtube-data-api.md',
      officialUrl: 'https://developers.google.com/youtube/data/guides/authentication',
      manualFallback: 'Manual metric entry and CSV import in Analytics.'
    },
    {
      id: 'meta',
      name: 'Meta Instagram & Facebook',
      purpose: 'Unified Login connection for Instagram Professional & Facebook Page publishing/insights.',
      priority: 3,
      status: 'Not started',
      readinessChecklist: [
        { key: 'app', label: 'Create Meta App with Instagram API with Unified Login', done: false },
        { key: 'https', label: 'Configure HTTPS Privacy Policy, Terms & Data Deletion callback', done: false },
        { key: 'review', label: 'Pass Meta Business Verification & App Review', done: false }
      ],
      blockersNotes: 'Requires deployed HTTPS domain and Meta App Review.',
      lastChecked: '',
      requiredEnvVars: ['META_APP_ID', 'META_APP_SECRET', 'META_REDIRECT_URI'],
      guidePath: '/docs/integrations/03-meta-instagram-facebook.md',
      officialUrl: 'https://developers.facebook.com/docs/instagram-platform/',
      manualFallback: 'Export schedule CSV/ICS & PNGs; publish manually and mark Published.'
    },
    {
      id: 'tiktok',
      name: 'TikTok Content Posting API',
      purpose: 'Send approved short-form videos as drafts (video.upload) or direct posts (video.publish).',
      priority: 4,
      status: 'Not started',
      readinessChecklist: [
        { key: 'app', label: 'Register TikTok Developer app & Login Kit / Content Posting', done: false },
        { key: 'ux', label: 'Implement creator-info, privacy selector, disclosure & consent UX', done: false },
        { key: 'audit', label: 'Pass TikTok compliance audit for public posting', done: false }
      ],
      blockersNotes: 'Unaudited apps restricted to SELF_ONLY private posting.',
      lastChecked: '',
      requiredEnvVars: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REDIRECT_URI'],
      guidePath: '/docs/integrations/04-tiktok-content-posting.md',
      officialUrl: 'https://developers.tiktok.com/docs/en/content-sharing-guidelines',
      manualFallback: 'Download video from Media Library and upload manually in TikTok Studio.'
    },
    {
      id: 'linkedin',
      name: 'LinkedIn Community Management API',
      purpose: 'Publish and track client LinkedIn Company Page posts and carousels.',
      priority: 5,
      status: 'Not started',
      readinessChecklist: [
        { key: 'app', label: 'Create LinkedIn App linked to verified Company Page', done: false },
        { key: 'dev', label: 'Request Community Management API (Development tier)', done: false },
        { key: 'std', label: 'Submit use-case & screencast for Standard tier review', done: false }
      ],
      blockersNotes: 'Vetted product; Standard tier requires Company Page & review.',
      lastChecked: '',
      requiredEnvVars: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET', 'LINKEDIN_REDIRECT_URI'],
      guidePath: '/docs/integrations/05-linkedin-community-management.md',
      officialUrl: 'https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview?view=li-lms-2026-11',
      manualFallback: 'Export carousel PNGs & captions; post manually on LinkedIn.'
    },
    {
      id: 'x',
      name: 'X API',
      purpose: 'Publish threads/posts via OAuth 2.0 user context (only if client funds prepaid credits).',
      priority: 6,
      status: 'Not started',
      readinessChecklist: [
        { key: 'pricing', label: 'Verify pay-per-use credit pricing in X Developer Console', done: false },
        { key: 'oauth', label: 'Configure OAuth 2.0 PKCE user-context callback', done: false }
      ],
      blockersNotes: 'Pay-per-use prepaid credits; no assumed free posting tier.',
      lastChecked: '',
      requiredEnvVars: ['X_CLIENT_ID', 'X_CLIENT_SECRET', 'X_REDIRECT_URI'],
      guidePath: '/docs/integrations/06-x-api.md',
      officialUrl: 'https://developer.x.com/',
      manualFallback: 'Copy-paste drafted threads manually into X.'
    },
    {
      id: 'payoneer',
      name: 'Payoneer (Manual Client Payments)',
      purpose: 'Receive USD client retainer payments manually; do not assume API access.',
      priority: 7,
      status: 'Not started',
      readinessChecklist: [
        { key: 'usd', label: 'Verify USD receiving-account eligibility in Payoneer account', done: false },
        { key: 'withdraw', label: 'Verify local bank / bKash withdrawal options and fees', done: false }
      ],
      blockersNotes: 'Never record Payoneer account numbers or credentials in ContentKiln.',
      lastChecked: '',
      requiredEnvVars: [],
      guidePath: '/docs/integrations/07-payoneer-manual-payments.md',
      officialUrl: 'https://www.payoneer.com/resources/business/weve-partnered-with-bkash-to-streamline-bangladeshi-cross-border-payments/',
      manualFallback: 'Send manual Payoneer payment requests outside ContentKiln.'
    },
    {
      id: 'postgres',
      name: 'PostgreSQL Database',
      purpose: 'Replace local JsonStore for multi-user concurrency and ACID persistence in Stage 4+.',
      priority: 8,
      status: 'Not started',
      readinessChecklist: [
        { key: 'prov', label: 'Provision managed PostgreSQL instance', done: false },
        { key: 'adapter', label: 'Implement StorageRepository Postgres adapter', done: false }
      ],
      blockersNotes: '',
      lastChecked: '',
      requiredEnvVars: ['DATABASE_URL'],
      guidePath: '/docs/integrations/08-future-production-services.md',
      officialUrl: '',
      manualFallback: 'Local JsonStore with atomic writes and store.lkg.json.'
    },
    {
      id: 'object_storage',
      name: 'Object Storage (S3 / GCS / R2)',
      purpose: 'Durable cloud media storage with signed URLs instead of local data/uploads/.',
      priority: 9,
      status: 'Not started',
      readinessChecklist: [
        { key: 'bucket', label: 'Create private bucket with CORS & IAM credentials', done: false },
        { key: 'adapter', label: 'Wire signed upload/download adapter in src/store.js', done: false }
      ],
      blockersNotes: '',
      lastChecked: '',
      requiredEnvVars: ['OBJECT_STORAGE_BUCKET', 'OBJECT_STORAGE_REGION', 'OBJECT_STORAGE_ACCESS_KEY', 'OBJECT_STORAGE_SECRET_KEY'],
      guidePath: '/docs/integrations/08-future-production-services.md',
      officialUrl: '',
      manualFallback: 'Local data/uploads/ directory with magic-byte validation.'
    },
    {
      id: 'email',
      name: 'Transactional Email (SMTP)',
      purpose: 'Automated delivery of invite and password-reset links.',
      priority: 10,
      status: 'Not started',
      readinessChecklist: [
        { key: 'dns', label: 'Verify sending domain (SPF/DKIM/DMARC)', done: false },
        { key: 'smtp', label: 'Set SMTP_HOST, SMTP_USER, SMTP_PASS in runtime env', done: false }
      ],
      blockersNotes: '',
      lastChecked: '',
      requiredEnvVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'],
      guidePath: '/docs/integrations/08-future-production-services.md',
      officialUrl: '',
      manualFallback: 'Copy one-time invite & reset URLs shown once in Users & Security.'
    }
  ];
}

/**
 * Returns boolean presence only for declared env var names. Never returns values.
 */
export function getEnvPresence(integrations = [], env = process.env) {
  const presence = {};
  for (const item of integrations) {
    for (const name of item.requiredEnvVars || []) {
      presence[name] = Boolean(env[name] && String(env[name]).trim());
    }
  }
  return presence;
}

export function validateClientConnection(input) {
  const clientId = cleanText(input?.clientId, 80);
  const platform = cleanText(input?.platform, 40);
  const status = CLIENT_CONNECTION_STATUSES.includes(input?.status) ? input.status : 'not connected';
  if (!clientId || !platform) return { error: 'clientId and platform are required.' };
  return {
    value: {
      clientId,
      platform,
      status,
      handleLabel: cleanText(input?.handleLabel, 100),
      lastChecked: /^\d{4}-\d{2}-\d{2}$/.test(input?.lastChecked || '') ? input.lastChecked : '',
      notes: cleanText(input?.notes, 300)
    }
  };
}
