# Graph Report - content-engine  (2026-12-09)

## Corpus Check
- Corpus is ~48,460 words - fits in a single context window. You may not need a graph.

## Summary
- 316 nodes · 754 edges · 17 communities (13 shown, 4 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Frontend Studio & Canvas UI
- HTTP Server & Auth Security
- Agency Delivery & Backups
- Sales Demo Offer & Pitch
- Core Domain & Gemini Prep
- Sales Demo Center & Config
- Social & Payment Integrations
- Docker Deployment Prep
- Demo Walkthrough & UI Shell
- Node Package Manifest
- Architecture & REA Evidence
- Weekly Workflow Diagram
- Working Brand Wordmark
- Elevator Demo Script
- Content Audit Checklist
- Outlier Research Worksheet
- Sales Demo Package Index

## God Nodes (most connected - your core abstractions)
1. `createAppServer()` - 89 edges
2. `renderView()` - 34 edges
3. `cleanText()` - 22 edges
4. `JsonStore` - 20 edges
5. `esc()` - 16 edges
6. `api()` - 16 edges
7. `loadState()` - 16 edges
8. `migrateState()` - 15 edges
9. `toast()` - 14 edges
10. `renderCreateStudio()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `YouTube Data API v3 Read-Only Analytics Integration` --references--> `JsonStore`  [INFERRED]
  docs/integrations/02-youtube-data-api.md → src/store.js
- `Payoneer Manual Client Retainer Payments` --references--> `renderProposals()`  [EXTRACTED]
  docs/integrations/07-payoneer-manual-payments.md → public/stage2.js
- `Gemini API BYOK Drafting Integration` --references--> `proposeBriefsFromTranscript()`  [EXTRACTED]
  docs/integrations/01-gemini-api.md → src/stage2.js
- `Gemini API BYOK Drafting Integration` --references--> `generateSamplePack()`  [EXTRACTED]
  docs/integrations/01-gemini-api.md → src/stage2.js
- `Stage 2 Schema Migration (schemaVersion 1 to 2)` --references--> `migrateState()`  [EXTRACTED]
  docs/stage2-architecture.md → src/stage2.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Stage 4+ OAuth and Provider App-Review Integrations** — docs_integrations_02_youtube_data_api_integration, docs_integrations_03_meta_instagram_facebook_integration, docs_integrations_04_tiktok_content_posting_integration, docs_integrations_05_linkedin_community_management_integration, docs_integrations_06_x_api_integration [INFERRED 0.85]
- **Zero-Secret Local Store and Intake Boundaries** — docs_integrations_readme_universal_rules, docs_integrations_07_payoneer_manual_payments_workflow, docs_stage2_architecture_schema_v2_migration [INFERRED 0.95]
- **Recommended End-to-End Sales Demo Flow** — docs_sales_demo_10_demo_day_checklist_demo_day_checklist, docs_sales_demo_03_discovery_and_audit_discovery_and_audit_worksheet, docs_sales_demo_02_demo_scripts_demo_scripts, docs_sales_demo_04_sample_pack_template_sample_pack_template, docs_sales_demo_06_proposal_and_pricing_worksheet_proposal_pricing_worksheet [EXTRACTED 1.00]
- **Northwind Coffee Roasters [Demo] Reference Artifacts** — docs_sales_demo_02_demo_scripts_northwind_coffee_roasters_demo, docs_sales_demo_04_sample_pack_template_sample_pack_template, docs_sales_demo_09_sample_client_report_sample_client_report, docs_sales_demo_10_demo_day_checklist_pre_call_demo_reset [EXTRACTED 1.00]
- **No-Password Local-First Manual Delivery Boundary** — docs_sales_demo_01_offer_one_pager_no_password_policy, docs_sales_demo_07_objections_and_faq_stage_1_3_manual_publishing, docs_sales_demo_08_onboarding_and_delivery_sop_onboarding_checklist, public_index_local_first_architecture [INFERRED 0.95]
- **ContentKiln Studio 4-Stage Weekly Agency Workflow** — docs_sales_demo_assets_workflow_card_research_stage, docs_sales_demo_assets_workflow_card_create_stage, docs_sales_demo_assets_workflow_card_review_stage, docs_sales_demo_assets_workflow_card_report_stage [EXTRACTED 1.00]

## Communities (17 total, 4 thin omitted)

### Community 0 - "Frontend Studio & Canvas UI"
Cohesion: 0.11
Nodes (52): api(), applyRoleNav(), authStatus, carouselSlides, downloadCanvasPng(), esc(), FORMATS, getActiveClient() (+44 more)

### Community 1 - "HTTP Server & Auth Security"
Cohesion: 0.09
Nodes (40): AGENCY_ROLES, buildSessionCookie(), canApproveContent(), canEditAgencyData(), canManageBackups(), canManageUsers(), clearSessionCookie(), CLIENT_ROLES (+32 more)

### Community 2 - "Agency Delivery & Backups"
Cohesion: 0.11
Nodes (32): makeId(), AGREEMENT_CHECKLIST_ITEMS, appendAudit(), briefToContentItem(), buildMonthlyReport(), CLIENT_STATUSES, computeAgencyKpis(), computeMonthlyQuota() (+24 more)

### Community 3 - "Sales Demo Offer & Pitch"
Cohesion: 0.09
Nodes (26): Four-Step Client Collaboration Workflow, Done-For-You Monthly Deliverables, Offer One-Pager, Demo Scripts (60s / 5m / 10m), Northwind Coffee Roasters [Demo], Discovery & Content Audit Worksheet, 7-Day Sample Pack Structure, Prospect Sample Pack Template + Worked [Demo] Example (+18 more)

### Community 4 - "Core Domain & Gemini Prep"
Cohesion: 0.12
Nodes (26): Gemini API BYOK Drafting Integration, validateEmail(), ALLOWED_MEDIA_TYPES, cleanText(), computeOutlierScore(), csvEscape(), FORMATS, generateContentDrafts() (+18 more)

### Community 5 - "Sales Demo Center & Config"
Cohesion: 0.11
Nodes (15): Production Environment Configuration, COPY_SNIPPETS, copyTextSafe(), renderSalesDemoCenter(), SALES_DOCS, loadConfig(), validateConfig(), CLIENT_CONNECTION_STATUSES (+7 more)

### Community 6 - "Social & Payment Integrations"
Cohesion: 0.10
Nodes (14): YouTube Data API v3 Read-Only Analytics Integration, Meta Instagram and Facebook Unified Login Integration, TikTok Content Posting API Integration, LinkedIn Community Management API Integration, X API OAuth 2.0 PKCE Integration, Payoneer Manual Client Retainer Payments, Future Managed Production Infrastructure, Stage 4+ Integration Setup Guides Index (+6 more)

### Community 7 - "Docker Deployment Prep"
Cohesion: 0.11
Nodes (17): build, environment, ports, restart, volumes, APP_BASE_URL, COOKIE_SECURE, DATA_DIR (+9 more)

### Community 8 - "Demo Walkthrough & UI Shell"
Cohesion: 0.20
Nodes (10): Cedar & Salt Bakery [Demo], 5-Minute Walkthrough Click Path, 10-Minute Full Agency Demo, 7-Stage Kanban & 9-Step Production Checklist Rhythm, Pipeline Item Edit & Checklist Modal (#content-modal), ContentKiln Studio UI (public/index.html), Public Landing Shell (#landing-shell), Workflow Audit Lead Intake Form (#lead-form) (+2 more)

### Community 9 - "Node Package Manifest"
Cohesion: 0.18
Nodes (10): description, engines, node, name, private, scripts, start, test (+2 more)

### Community 10 - "Architecture & REA Evidence"
Cohesion: 0.25
Nodes (4): Production Preparation and Runbook, REA Public Inspection of lgjsocial.com, Observed Social Content Workflow Categories, ContentKiln Studio

### Community 11 - "Weekly Workflow Diagram"
Cohesion: 0.60
Nodes (6): 2. Create (Scripts, Carousels, 1280x720 Thumbnails), Human-Reviewed Agency Delivery, 4. Report (Schedule CSV/ICS & Monthly Recap), 1. Research (Outlier Hooks & Brand Intake), 3. Review (Kanban Stages & Client Sign-Off), ContentKiln Studio Weekly Agency Workflow Diagram

### Community 12 - "Working Brand Wordmark"
Cohesion: 1.00
Nodes (3): ContentKiln Studio, Done-For-You Content Agency OS (Working Brand), ContentKiln Studio Working Wordmark SVG

## Knowledge Gaps
- **24 isolated node(s):** `Stage 4+ Integration Order`, `Sales Demo Package and Center`, `Production Environment Configuration`, `REA Public Inspection of lgjsocial.com`, `Seeded Service Package Templates` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 86 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createAppServer()` connect `HTTP Server & Auth Security` to `Agency Delivery & Backups`, `Core Domain & Gemini Prep`, `Sales Demo Center & Config`, `Social & Payment Integrations`?**
  _High betweenness centrality (0.139) - this node is a cross-community bridge._
- **Are the 12 inferred relationships involving `createAppServer()` (e.g. with `.check()` and `.recordFailure()`) actually correct?**
  _`createAppServer()` has 12 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Stage 4+ Integration Order`, `Sales Demo Package and Center`, `Production Environment Configuration` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend Studio & Canvas UI` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._
- **Why does `JsonStore` connect `Social & Payment Integrations` to `HTTP Server & Auth Security`, `Sales Demo Center & Config`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `renderView()` (e.g. with `api()` and `esc()`) actually correct?**
  _`renderView()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `HTTP Server & Auth Security` be split into smaller, more focused modules?**
  _Cohesion score 0.0946938775510204 - nodes in this community are weakly interconnected._