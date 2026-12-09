# 01. Gemini API / Google AI Studio

**Last verified:** 2026-12-09  
**Priority:** #1 (First integration to implement)

## Purpose in ContentKiln
Optional BYOK AI drafting for hooks, short-form scripts, captions, carousel outlines, and transcript-to-brief extraction—replacing deterministic local templates when enabled.

## Prerequisites
- Google account.
- No public HTTPS domain or OAuth app review required for server-side API key usage.

## Steps Azim Must Do Himself
1. Sign in to Google AI Studio (`https://aistudio.google.com/`).
2. Create or select a project and generate a Gemini API key (new AI Studio users may have a default project/key created).
3. Verify free-tier model eligibility and rate limits in AI Studio.
4. If upgrading to paid tier, link a Cloud Billing account / prepay as required; **verify current pricing, minimums, and rate limits in AI Studio before enabling.**

## Steps Requiring Deployed HTTPS / Legal Pages
- None for server-side API key usage. (If offering client-facing BYOK, add clear AI-disclosure & data-handling terms in your Privacy Policy.)

## App-Review / Audit Gates
- None.

## Required Account Types, Permissions & OAuth
- **Account Type:** Google Account / Google AI Studio project.
- **Auth Method:** Server-side API key (`x-goog-api-key` header). No OAuth redirect URL needed.
- **Env Vars (names only):** `GEMINI_API_KEY`, `GEMINI_MODEL`

## Secret-Handling Rules
- Store `GEMINI_API_KEY` only in server environment variables (`.env` locally, secret manager in production). Never expose to browser JS or `data/store.json`.

## Quota & Cost Notes
- Free tier covers certain models subject to rate limits; paid tier requires linked billing/prepay. **Verify current pricing/limits in the provider console.**

## Privacy, Terms & Data Retention
- Review Gemini API free vs. paid tier data-logging terms in Google AI Studio docs before sending sensitive client transcripts.

## Test Account & Test Plan
- Test with a single non-sensitive `[Demo]` brand kit prompt; verify fallback to local templates if `GEMINI_API_KEY` is unset or rate-limited (`429`).

## ContentKiln Module Mapping
- `src/domain.js` (`generateContentDrafts`) and `src/stage2.js` (`proposeBriefsFromTranscript`, `generateSamplePack`), behind an explicit `AI_PROVIDER=gemini` feature flag.

## Manual Fallback Until Approved/Enabled
- Stage 1/2 deterministic local templates in Create Studio, Intake & Briefs, and Prospect Sample Packs.

## Risks & Blockers
- Free-tier RPM/RPD limits can throttle batch generation; paid billing requires card/prepay setup.

## Official Documentation
- https://ai.google.dev/gemini-api/docs/billing?authuser=3
