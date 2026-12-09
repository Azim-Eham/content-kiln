# 04. TikTok Content Posting API

**Last verified:** 2026-12-09  
**Priority:** #3 (After HTTPS deployment & app audit)

## Purpose in ContentKiln
Send approved short-form video deliverables to TikTok as drafts (`video.upload`) or direct posts (`video.publish`).

## Prerequisites
- Deployed HTTPS domain, Privacy Policy, Terms of Service, and TikTok Developer app.

## Steps Azim Must Do Himself
1. Create a TikTok for Developers account and register an app.
2. Add Login Kit and Content Posting API products.
3. Implement mandatory UX requirements before submitting for audit: creator-info query, privacy-level selector, commercial-content disclosure toggles, explicit user consent, and publish-status polling.
4. Submit app for TikTok audit/compliance approval.

## Steps Requiring Deployed HTTPS / Legal Pages
- Verified domain/URL ownership, Privacy Policy, Terms of Service, and HTTPS OAuth callback.

## App-Review / Audit Gates
- **Unaudited clients are restricted to private (`SELF_ONLY`) posting and limited users.**
- **Public posting requires TikTok audit/compliance approval.** Verify current audit rules in TikTok docs.

## Required Account Types, Scopes & Redirects
- **Scopes:** `video.publish` (Direct Post), `video.upload` (upload/draft); verify additional creator-info scopes in TikTok docs.
- **Redirect URLs:**
  - Localhost: `http://127.0.0.1:4173/api/oauth/tiktok/callback`
  - Production: `https://YOUR_DOMAIN/api/oauth/tiktok/callback`
- **Env Vars (names only):** `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REDIRECT_URI`

## Secret-Handling Rules
- Keep `TIKTOK_CLIENT_SECRET` and OAuth tokens server-side only.

## Quota & Cost Notes
- Subject to TikTok API rate limits and daily upload caps. **Verify current pricing/limits in the provider console.**

## Privacy, Terms & Data Retention
- Must display TikTok-mandated consent & commercial-content disclosures in the UI prior to posting.

## Test Account & Test Plan
- Test `SELF_ONLY` private posting with sandbox/test accounts and verify publish-status polling before requesting public audit.

## ContentKiln Module Mapping
- `src/server.js` (OAuth + publish-status poller), `public/app.js` (Schedule & Media publish modal with creator-info & consent controls).

## Manual Fallback Until Approved
- Download video/caption from ContentKiln Media Library & Pipeline and upload manually in TikTok Studio.

## Risks & Blockers
- Strict UX compliance audit; missing commercial-content disclosure or privacy selector causes rejection.

## Official Documentation
- https://developers.tiktok.com/docs/en/content-sharing-guidelines
- https://developers.tiktok.com/doc/content-posting-api-reference-direct-post
