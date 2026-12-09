# 02. YouTube Data API v3 (Read-Only Owned-Channel Analytics)

**Last verified:** 2026-12-09  
**Priority:** #2 (Second integration to implement)

## Purpose in ContentKiln
Sync read-only video metadata and owned-channel metrics into ContentKiln Analytics and Monthly Client Reports without manual CSV entry.

## Prerequisites
- Google Cloud project with **YouTube Data API v3** enabled.
- OAuth consent screen configured (External or Testing mode initially).

## Steps Azim Must Do Himself
1. Open Google Cloud Console, create/select a project, and enable **YouTube Data API v3**.
2. Understand the split: an API key only reads public data; **OAuth 2.0 is required for private owned-channel data**.
3. Configure the OAuth Consent Screen and add test users while in Testing mode.
4. Create an OAuth 2.0 Client ID (Web application) with localhost and production redirect URIs.

## Steps Requiring Deployed HTTPS / Legal Pages
- Moving OAuth Consent Screen from "Testing" (limited test users) to "Production" requires a public domain, Privacy Policy URL, Terms of Service URL, and Google OAuth verification.

## App-Review / Audit Gates
- Request the narrow `https://www.googleapis.com/auth/youtube.readonly` scope.
- Google OAuth verification is required for unapproved external users once out of Testing mode; **verify current verification steps in Google Cloud Console.**

## Required Account Types, Scopes & Redirects
- **Scope:** `https://www.googleapis.com/auth/youtube.readonly` (verify in official docs).
- **Redirect URLs:**
  - Localhost: `http://127.0.0.1:4173/api/oauth/youtube/callback`
  - Production: `https://YOUR_DOMAIN/api/oauth/youtube/callback`
- **Env Vars (names only):** `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REDIRECT_URI`

## Secret-Handling Rules
- Store `YOUTUBE_CLIENT_SECRET` and encrypted refresh tokens server-side only. Never expose tokens to client-side JS.

## Quota & Cost Notes
- Quota is project-based (default daily unit buckets); **verify current quota buckets and limits in Google Cloud Console.**

## Privacy, Terms & Data Retention
- Comply with Google API Services User Data Policy (Limited Use) and allow clients to disconnect and purge synced tokens/metrics.

## Test Account & Test Plan
- Add a test Google/YouTube channel in Consent Screen -> Test Users; verify token exchange, read-only channel/video fetch, and token revocation.

## ContentKiln Module Mapping
- `src/server.js` (OAuth callback), `src/store.js` (encrypted per-client token adapter), `public/app.js` (Analytics & Schedule sync button).

## Manual Fallback Until Approved
- Manual metric entry and CSV import in the Analytics view.

## Risks & Blockers
- Google OAuth verification can take several weeks if moving beyond Testing mode.

## Official Documentation
- https://developers.google.com/youtube/data/guides/authentication
- https://developers.google.com/youtube/v3/getting-started/?target=_blank
