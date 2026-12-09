# ContentKiln Studio — Stage 1–3

ContentKiln Studio is a local-first, zero-dependency **done-for-you content agency operating system** built with Node.js built-ins and vanilla HTML/CSS/JavaScript.

> **Scope:** Runs 100% locally with `$0` budget, zero external APIs, zero API keys, and zero package installs. Stage 3 adds authentication, RBAC, tenant isolation, audit logging, checksum-verified backups, upload magic-byte checks, and production-prep docs. It does **not** deploy or connect external services.

---

## First-Run Setup & Local Run

Requires **Node.js 20+** (tested on Node v24.21.0).

```bash
# 1. Run automated tests (Stage 1 + Stage 2 + Stage 3)
npm test

# 2. Start the local server (default: http://127.0.0.1:4173)
npm start
```

1. Open `http://127.0.0.1:4173`. The public landing page and lead form are public.
2. Click **Open Studio**. On first run (when no Owner exists), you will be prompted to create the **Owner** account (min 10 characters, including a letter and a number). There is no default password.
3. Data is persisted in `data/store.json`, `data/store.lkg.json`, and `data/uploads/`.

## Roles & Permissions

- **Owner / Admin:** Full agency access + User/Invite management, password-reset links, audit log, retention purge, backups/restores, and client deletion.
- **Editor:** Full agency delivery workflows (clients, packages, intake/briefs, prospects, proposals, research, create studio, Kanban, schedule, media, analytics), without user/backup admin.
- **Client Approver:** Scoped strictly to their assigned client workspace (Client Review, Schedule, Media, Analytics) and can approve/request changes + comment.
- **Client Viewer:** Read-only access to their assigned client workspace.

## Before Any Real Deployment

See [docs/production-deployment.md](docs/production-deployment.md) and [.env.example](.env.example):
1. Set `NODE_ENV=production`, a 32+ char `SESSION_SECRET`, `COOKIE_SECURE=true`, and `APP_BASE_URL` behind an HTTPS reverse proxy.
2. Configure off-machine backups of `data/` and verify `/healthz` and `/readyz`.
3. Plan migration from `JsonStore` to PostgreSQL + S3/GCS when scaling beyond single-instance local storage.

## Recommended Integration Order (Stage 4+)

See [docs/integrations/README.md](docs/integrations/README.md) and the in-app **Integration Center** (Owner/Admin only):
1. **Gemini API** first (BYOK server-side drafting, no HTTPS domain or app review needed).
2. **YouTube Data API v3** second (read-only `youtube.readonly` owned-channel analytics).
3. **Meta, TikTok, and LinkedIn** after HTTPS deployment, Privacy/Terms pages, and provider app review.
4. **X API** only if clients cover prepaid API credits.
5. **Payoneer** manual payment/receiving-account verification in parallel.

## Sales Demo Package

See [docs/sales-demo/README.md](docs/sales-demo/README.md) and the in-app **Sales Demo Center** (Owner/Admin only) for the done-for-you offer one-pager, 60s/5m/10m demo scripts, discovery worksheet, `[Demo]` sample pack & report, outreach templates, blank pricing worksheet, objections FAQ, and demo-day checklist.

---

## Feature Status (Stage 1 + Stage 2)

| Area | Status | Notes |
| --- | --- | --- |
| Public Landing Page & Lead Form | Implemented | Original copy/branding, saves leads to local `data/store.json` |
| Client Lifecycle, Intake & Onboarding | Implemented | Statuses, intake profile (no passwords), 7-task checklist & % progress |
| Service Packages & Monthly Quotas | Implemented | 3 editable example templates (no invented prices), quota & over-quota warnings |
| Raw Content Intake & Clip Briefs | Implemented | Transcript-to-brief local splitter, manual timestamps, convert to pipeline |
| Prospect Sample-Pack Generator | Implemented | 5 hooks, 3 scripts, carousel, 3 thumbnails, 7-day calendar, MD/HTML export, convert to client |
| Proposal & Agreement Checklist | Implemented | Editable builder, operational checklist (not legal advice), MD/HTML export |
| Delivery Ops & Monthly Plan Generator | Implemented | Agency KPIs, client-grouped board, non-overwriting monthly plan, revision tracking |
| Create Studio (Templates + Carousel + 1280x720 Thumbnail) | Implemented | Deterministic local templates, slide reorder, PNG export |
| 7-Stage Pipeline Kanban & Production Checklist | Implemented | Drag-and-drop + move buttons, 9-step persistent checklist, comments |
| Printable Monthly Client Report & Review | Implemented | Package delivery vs promised, onboarding %, MD export, Approve/Request Changes |
| Social Publishing / YouTube OAuth / Gemini BYOK / Billing | Disabled | Shown as future-stage checklists; no secrets stored |

---

## Known Limitations (Stage 1)

- Single-operator local mode (no user authentication or role-based access control).
- No live social scraping or automated social publishing.
- No live LLM calls (Create Studio uses deterministic Brand Kit templates).
- Local JSON file storage (`data/store.json`) is intended for single-machine Stage 1 evaluation.

---

## Stage 2+ Production Roadmap

1. **Authentication & Multi-Tenancy:** Session auth, agency vs. client-viewer RBAC, workspace isolation.
2. **Database & Object Storage:** PostgreSQL (via migrations) + S3/GCS signed uploads for media assets.
3. **YouTube Read-Only OAuth:** Official YouTube Data/Analytics API read-only sync for owned channels.
4. **Gemini BYOK:** Encrypted per-workspace API key handling for optional AI-assisted drafting.
5. **Social Publishing & Billing:** Official platform publishing queues and Stripe subscription/retainer billing.
