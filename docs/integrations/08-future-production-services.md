# 08. Future Production Services (PostgreSQL, Object Storage, Email, Monitoring)

**Last verified:** 2026-12-09  
**Priority:** Stage 4+ (When scaling beyond single-node local `JsonStore`)

## Purpose in ContentKiln
Replace local JSON/disk storage and manual token delivery with managed production infrastructure:
1. **PostgreSQL:** Multi-user concurrency, ACID transactions, relational queries.
2. **Object Storage (S3 / GCS / R2):** Durable media uploads with signed URLs instead of `data/uploads/`.
3. **Transactional Email (SMTP / Resend / Postmark):** Automated invite and password-reset delivery instead of manual one-time links.
4. **Error Monitoring & Automated Backups:** Structured log aggregation, alerting, and off-machine encrypted snapshots.

## Prerequisites
- Cloud/hosting account, verified sending domain (SPF/DKIM/DMARC for email), and HTTPS deployment.

## Steps Azim Must Do Himself
1. Provision a managed PostgreSQL instance and obtain `DATABASE_URL`.
2. Create a private object-storage bucket (`OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_REGION`) with CORS and IAM least-privilege keys.
3. Verify a custom domain for transactional email (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`).
4. Configure automated daily database snapshots and log retention.

## Steps Requiring Deployed HTTPS / Legal Pages
- Verified domain for SPF/DKIM email delivery and public Privacy Policy describing third-party processors.

## App-Review / Audit Gates
- Email providers often require domain verification and anti-spam review before lifting sandbox limits.

## Required Env Vars (names only)
- PostgreSQL: `DATABASE_URL`
- Object Storage: `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_ACCESS_KEY`, `OBJECT_STORAGE_SECRET_KEY`
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

## Secret-Handling Rules
- Inject all connection strings and credentials via runtime environment variables / secret manager; never commit `.env`.

## Quota & Cost Notes
- Managed Postgres, storage egress, and email volume have free/starter tiers that change over time. **Verify current pricing/limits in the provider console.**

## ContentKiln Module Mapping
- `src/store.js` (`StorageRepository` interface -> `PostgresStore` + signed-URL media adapter).
- `src/server.js` (invite/reset endpoints -> optional email dispatch when `SMTP_HOST` is configured).

## Manual Fallback
- Stage 3 `JsonStore` (`data/store.json`, `data/store.lkg.json`, `data/uploads/`), checksum-verified JSON backups, and manual one-time invite/reset URLs.

## Official Documentation
- Verify current documentation in your chosen PostgreSQL, S3/GCS/R2, and SMTP provider consoles.
