# 03. Meta Instagram & Facebook Publishing and Analytics

**Last verified:** 2026-12-09  
**Priority:** #3 (After HTTPS deployment & app review)

## Purpose in ContentKiln
Connect client Instagram Professional accounts and Facebook Pages for scheduled publishing and insights sync.

## Prerequisites
- Deployed public HTTPS domain, Privacy Policy URL, Terms of Service URL, and Data Deletion Callback URL.
- Meta Developer account and Business Portfolio.

## Steps Azim Must Do Himself
1. Register a Meta Developer account and create an App in Meta App Dashboard.
2. Configure **Instagram API with Unified Login** (current recommended setup for new integrations): clients connect an Instagram Professional account via Instagram or Facebook login, select business portfolio/assets, and approve permissions; the server exchanges the OAuth code for a token.
3. Submit for Meta Business Verification and App Review with screencasts before onboarding live external clients.

## Steps Requiring Deployed HTTPS / Legal Pages
- OAuth redirect URIs, Data Deletion Callback, Privacy Policy, and Terms of Service all require a live public HTTPS domain.

## App-Review / Audit Gates
- **Meta App Review** and **Business Verification** are required for production permissions; **verify current permissions, app review, and business verification requirements in Meta's official developer documentation before implementation.**

## Required Account Types, Scopes & Redirects
- **Client Account Type:** Instagram Professional (Business or Creator) linked as needed.
- **Scopes:** Verify exact current Unified Login scopes in Meta docs (e.g., content publishing & insights permissions—do not guess deprecated names).
- **Redirect URLs:**
  - Localhost: `http://127.0.0.1:4173/api/oauth/meta/callback` (dev mode only)
  - Production: `https://YOUR_DOMAIN/api/oauth/meta/callback`
- **Env Vars (names only):** `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`

## Secret-Handling Rules
- Never expose `META_APP_SECRET` or user/page access tokens to the browser. Store tokens encrypted server-side.

## Quota & Cost Notes
- Meta Graph API is generally free within rate limits, subject to Business Verification and rate-limit tiers. **Verify current pricing/limits in the provider console.**

## Privacy, Terms & Data Retention
- Must implement Meta's Data Deletion Callback and honor token revocation/client deletion.

## Test Account & Test Plan
- Test in Development Mode with App Admin/Tester Instagram Professional accounts before submitting App Review screencasts.

## ContentKiln Module Mapping
- `src/server.js` (OAuth + webhook/deletion routes), `public/stage2.js` / Schedule view (replacing disabled Stage 1/2 checklist).

## Manual Fallback Until Approved
- Export schedule CSV/ICS and media assets from ContentKiln, publish manually, and mark items `Published` in Schedule.

## Risks & Blockers
- Business Verification and App Review rejections if screencasts or data-deletion endpoints are incomplete.

## Official Documentation
- Verify current Unified Login docs in Meta for Developers (`https://developers.facebook.com/docs/instagram-platform/`).
