# ContentKiln Studio — Production Preparation & Runbook

> **Stage 3 Status:** Production-foundation code and docs only. Do **not** deploy without completing the checklist below.

## 1. Environment Configuration
Copy `.env.example` to `.env` and configure:
- `NODE_ENV=production`
- `SESSION_SECRET`: random >= 32-character secret (`openssl rand -hex 32`)
- `COOKIE_SECURE=true` (requires HTTPS termination)
- `APP_BASE_URL=https://your-domain.example`
- `TRUST_PROXY=true` when behind Nginx/Caddy/Cloudflare

`src/config.js` refuses to start in `production` if `SESSION_SECRET` is missing/short or `COOKIE_SECURE` is `false`.

## 2. Reverse Proxy & HTTPS Notes
Terminate TLS at Nginx, Caddy, or a managed load balancer and proxy to `http://127.0.0.1:4173`:
- Forward `X-Forwarded-For` and `X-Forwarded-Proto`
- Set `client_max_body_size 15M;` (to accommodate 8 MB base64 media uploads)
- Health checks: `GET /healthz` (liveness) and `GET /readyz` (readiness/writable store)

## 3. Backup & Restore Runbook
- **Export:** Owner/Admin downloads `/api/export/state.json` (contains `manifest.sha256` + `schemaVersion: 3`). Also back up `data/uploads/`.
- **Automatic LKG:** Before any migration, import, or reset, `JsonStore` writes `data/store.lkg.json`. If `store.json` is corrupted, it quarantines `store.corrupt.<ts>.json` and recovers from `store.lkg.json`.
- **Restore:** Use Settings -> *Preview & Verify Checksum* before confirming restore.

## 4. Database & Object Storage Migration Plan
`JsonStore` in `src/store.js` implements the `StorageRepository` interface (`init`, `getState`, `save`, `setState`, `saveUploadFile`, `resolveUploadPath`, `deleteUploadFile`).
To move to PostgreSQL + S3/GCS:
1. Implement `PostgresStore` with the same method signatures (or per-entity queries) backed by `pg` migrations.
2. Replace `saveUploadFile` / `resolveUploadPath` with signed S3/GCS object keys.

## 5. Security & Privacy Checklist
- [x] `scrypt` per-user salted password hashes + `timingSafeEqual`
- [x] Hashed server-side session tokens in `HttpOnly; SameSite=Lax` cookies
- [x] CSRF token enforcement (`X-CSRF-Token`) on authenticated mutations
- [x] Login rate limiting (`429` after 5 failures / 60s)
- [x] Strict RBAC & cross-client tenant isolation on every API & export
- [x] Upload allowlist + 8 MB cap + magic-byte verification
- [x] Audit log for auth, user/invite, approval, backup, and deletion events
- [ ] Configure HTTPS reverse proxy & real `SESSION_SECRET` before public exposure
- [ ] Set up off-machine encrypted backups for `data/`
