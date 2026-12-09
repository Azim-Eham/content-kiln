# ContentKiln Studio — Stage 2 Architecture & Migration Notes

## Data Model & Backward-Compatible Migration (`schemaVersion: 1 -> 2`)

Stage 2 extends `data/store.json` via `migrateState()` in `src/stage2.js` whenever `JsonStore.init()` or `POST /api/import/state.json` runs:

- **Top-level collections added:** `packages`, `intakes`, `briefs`, `prospects`, `proposals`.
- **Client extensions:** `status` (`Prospect`, `Onboarding`, `Active`, `Paused`, `Completed`), `packageId`, `intake` (operational profile; never stores passwords), and `onboardingChecklist` (7 default tasks with owner, due date, completion state).
- **Content item extensions:** `revisionsUsed` (incremented on `Changes Requested`) and `productionChecklist` (9-step workflow: Research -> Report).
- **Example Package Templates:** Three editable templates (`Starter Cadence`, `Growth Engine`, `Full Studio Retainer`) seeded with deliverable counts and blank `price` / `currency` fields.

## Stage 2 Limitations

- Local single-operator mode (no multi-user authentication or client login portal).
- Deterministic local templates only (no live LLM, video transcoding, or social publishing).
- Agreement-readiness checklist is an operational checklist only, not legal advice.

## Next Integration Steps (Stage 3+)

1. Multi-tenant authentication & client-portal RBAC.
2. PostgreSQL + S3/GCS object storage migration.
3. Official YouTube Read-Only OAuth, social publishing APIs, Gemini BYOK, and Stripe billing.
