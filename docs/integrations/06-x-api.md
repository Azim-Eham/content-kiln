# 06. X API

**Last verified:** 2026-12-09  
**Priority:** #4 (Only if clients pay for prepaid API credits)

## Purpose in ContentKiln
Publish text threads/posts and fetch post metrics on behalf of client X accounts.

## Prerequisites
- X Developer Portal account and prepaid API credits.

## Steps Azim Must Do Himself
1. Create an account in the X Developer Console.
2. Check current pay-per-use credit pricing and purchase prepaid credits only if a client funds them.
3. Configure OAuth 2.0 User Context (PKCE) with callback URLs—**posting on behalf of a user requires OAuth user context, not only a bearer token.**

## Steps Requiring Deployed HTTPS / Legal Pages
- Production OAuth callback URL, Privacy Policy, and Terms of Service.

## App-Review / Audit Gates
- Verify current app-tier and OAuth 2.0 user-context approval rules in the X Developer Console.

## Required Account Types, Scopes & Redirects
- **Scopes:** Verify current OAuth 2.0 user-context scopes (e.g., `tweet.read`, `tweet.write`, `users.read`, `offline.access`) in X docs.
- **Redirect URLs:**
  - Localhost: `http://127.0.0.1:4173/api/oauth/x/callback`
  - Production: `https://YOUR_DOMAIN/api/oauth/x/callback`
- **Env Vars (names only):** `X_CLIENT_ID`, `X_CLIENT_SECRET`, `X_REDIRECT_URI`

## Secret-Handling Rules
- Never store or expose `X_CLIENT_SECRET` or user OAuth tokens in browser code or backups.

## Quota & Cost Notes
- **Current self-serve API access is pay-per-use with prepaid credits and no assumed free posting tier.** **Verify current per-request prices, scopes, and rate limits in the X Developer Console/docs before budgeting.**

## Privacy, Terms & Data Retention
- Comply with X Developer Agreement regarding post deletion and token revocation.

## Test Account & Test Plan
- Only test after confirming credit budget; verify OAuth 2.0 PKCE user-context token exchange and single-post creation.

## ContentKiln Module Mapping
- `src/server.js` (OAuth 2.0 PKCE + post adapter), `public/app.js` (Schedule & Analytics).

## Manual Fallback Until Approved/Funded
- Draft threads in ContentKiln Create Studio / Pipeline and copy-paste manually into X.

## Risks & Blockers
- Ongoing per-request credit cost makes X unviable for `$0`-budget retainers unless billed to the client.

## Official Documentation
- Verify current docs and pricing in X Developer Console (`https://developer.x.com/`).
