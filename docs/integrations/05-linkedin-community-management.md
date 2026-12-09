# 05. LinkedIn Community Management API

**Last verified:** 2026-12-09  
**Priority:** #3 (After HTTPS deployment & vetted access review)

## Purpose in ContentKiln
Manage and publish client LinkedIn Company Page posts, carousels, and page analytics.

## Prerequisites
- LinkedIn Developer App associated with a verified LinkedIn Company Page.
- Deployed HTTPS domain, Privacy Policy, and Terms of Service.

## Steps Azim Must Do Himself
1. Create a LinkedIn Developer App and link it to your agency's verified LinkedIn Company Page.
2. Request the **Community Management API** product (Development tier initially).
3. Prepare a use-case application and screencast if applying for **Standard tier** access.

## Steps Requiring Deployed HTTPS / Legal Pages
- HTTPS OAuth redirect URL, Privacy Policy, and verified organization domain.

## App-Review / Audit Gates
- **Community Management API is a vetted product** with **Development** and **Standard** tiers.
- **Company Page verification** and a **screencast/use-case review** may be required for Standard access. Verify current requirements in LinkedIn docs.

## Required Account Types, Scopes & Redirects
- **Scopes:** Verify current Community Management API organization/post scopes in official LinkedIn docs (do not assume legacy `w_member_social` suffices for Company Pages).
- **Redirect URLs:**
  - Localhost: `http://127.0.0.1:4173/api/oauth/linkedin/callback`
  - Production: `https://YOUR_DOMAIN/api/oauth/linkedin/callback`
- **Env Vars (names only):** `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI`

## Secret-Handling Rules
- Store `LINKEDIN_CLIENT_SECRET` and OAuth access/refresh tokens server-side only.

## Quota & Cost Notes
- Development tier has strict rate/test-org limits; Standard tier is gated by review. **Verify current pricing/limits in the provider console.**

## Privacy, Terms & Data Retention
- Honor LinkedIn API Terms (no unauthorized data scraping or retention beyond client authorization).

## Test Account & Test Plan
- Test with an agency-owned test Company Page in Development tier before applying for Standard tier.

## ContentKiln Module Mapping
- `src/server.js` (LinkedIn OAuth & post endpoint), `public/app.js` (Schedule & Analytics).

## Manual Fallback Until Approved
- Export carousel PNGs and captions from ContentKiln and post manually on LinkedIn.

## Risks & Blockers
- Vetted API review rejection if agency B2B use case or screencast is unclear.

## Official Documentation
- https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview?view=li-lms-2026-11
