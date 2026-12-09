# ContentKiln Studio — Integration Setup Guides

**Last verified:** 2026-12-09  
**Current Stage:** Stage 3 (Zero-dependency local foundation; no external APIs connected).

These guides prepare Azim to set up real external integrations when ready for Stage 4+. No accounts, apps, API keys, or OAuth flows have been created yet.

---

## Recommended Integration Order

1. **[01. Gemini API / Google AI Studio](01-gemini-api.md)** — Lowest friction, works from localhost/server-side BYOK without app review or public HTTPS domain.
2. **[02. YouTube Data API v3 (Read-Only Owned-Channel Analytics)](02-youtube-data-api.md)** — High client value for reporting; narrow `youtube.readonly` scope.
3. **[03. Meta Instagram & Facebook](03-meta-instagram-facebook.md)**, **[04. TikTok Content Posting API](04-tiktok-content-posting.md)**, **[05. LinkedIn Community Management API](05-linkedin-community-management.md)** — Implement **after** deploying to a public HTTPS domain with Privacy Policy & Terms URLs and passing provider app review / business verification.
4. **[06. X API](06-x-api.md)** — Implement **only if clients cover prepaid API credit costs** (pay-per-use, no assumed free posting tier).
5. **[07. Payoneer Manual Client Payments](07-payoneer-manual-payments.md)** — Verify in parallel with no code changes needed first.
6. **[08. Future Production Services](08-future-production-services.md)** — PostgreSQL, Object Storage, Transactional Email, and Error Monitoring/Backups when moving beyond single-node local `JsonStore`.

---

## Universal Rules
- **Never** commit real API keys, client secrets, or OAuth tokens to git or `data/store.json`.
- **Never** collect or store client social passwords—use official OAuth partner/unified-login flows only.
- Always **verify current pricing, scopes, and rate limits in the provider's official console/docs** before implementation.
