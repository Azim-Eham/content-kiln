# REA Public Inspection Evidence — `lgjsocial.com`

**Inspection Method:** Passive public browser capture via REA MCP (`capture_browser_scenario`, headless Chromium launch, `2000ms` settle, DOM + accessibility + network event metadata).  
**Evidence ID:** `ev_298dca9f5d3f4ebc07ccdc4e299d322fcb1772e94dcf507d559fc4a720b34123`  
**Target URL:** `https://www.lgjsocial.com/`  
**Scope:** Public unauthenticated landing page only. No login, form submission, authenticated routes, or proprietary asset copying performed.

---

## 1. Observed Evidence (Directly Captured)

### Page Identity & Navigation
- **Document `<title>`:** `Social Media Creative Director`
- **Final URL / Origin:** `https://www.lgjsocial.com/` (`origin: https://www.lgjsocial.com`)
- **Observed Links (`<a href>`):**
  - `/` ("Creative Director")
  - `#features` ("Features")
  - `#how-it-works` ("How It Works", "See How It Works")
  - `#pricing` ("Pricing")
  - `/login` ("Log In")
  - `/dashboard` ("Get Started Free", "Dashboard")
  - `/privacy` ("Privacy Policy", "Privacy")
  - `/terms` ("Terms of Service", "Terms")
  - `#` ("About", "Blog", "Careers", "Security")

### Observed Public Content Structure (Headings)
- **Hero (`h1`):** `Transform Ideas Into` / `Platform-Ready Content`
- **Features Section (`h2`):** `Everything You Need to Create Better Content`
  - `h3`: `Idea Scraper`
  - `h3`: `Carousel Creator`
  - `h3`: `Kanban Workflow`
  - `h3`: `Media Library`
  - `h3`: `Brand Identity`
  - `h3`: `Multi-Platform Publishing`
- **Workflow Section (`h2`):** `From Idea to Published in Four Simple Steps`
  - `h3`: `Scrape Ideas`
  - `h3`: `Create Content`
  - `h3`: `Review & Refine`
  - `h3`: `Publish Everywhere`
- **Channel Section (`h2`):** `Connect your owned channel`
- **Social Proof Section (`h2`):** `Loved by Content Creators`
- **Pricing Section (`h2`):** `Simple, Transparent Pricing` (`h3`: `Free`, `Pro`, `Agency`)
- **Closing CTA (`h2`):** `Ready to Transform Your Content Workflow?`
- **Footer (`h4`):** `Product`, `Company`, `Legal`

### Observed Network & Client Tech Signals
- **Total network events recorded:** 105 (`request`, `response`, `request-finished`)
- **Observed origins:** `https://www.lgjsocial.com`, `https://static.cloudflareinsights.com`
- **Static asset paths:** `/_next/static/chunks/*.js`, `/_next/static/chunks/*.css`, `/_next/static/chunks/turbopack-*.js`, `/_next/static/media/*.woff2`
- **RSC prefetch request:** `GET https://www.lgjsocial.com/dashboard?_rsc=...`
- **Telemetry / edge:** `https://static.cloudflareinsights.com/beacon.min.js/...` and `/cdn-cgi/rum`

---

## 2. Inferences (Not Directly Proven by Public DOM Alone)

- The public frontend is built with Next.js (App Router + Turbopack) and hosted behind Cloudflare.
- The product positions itself as an end-to-end social content workflow tool spanning idea discovery/scraping, brand identity, carousel creation, media management, Kanban production tracking, and multi-platform publishing.
- `/dashboard` and `/login` indicate an authenticated web application behind the marketing landing page.

---

## 3. Unverified Backend & Authenticated Features (Cannot Be Verified Publicly)

Because inspection was strictly limited to the public unauthenticated landing page:
1. **Authentication & Multi-Tenancy:** Actual login mechanisms, session handling, role-based access, and workspace isolation behind `/login` and `/dashboard` could not be inspected.
2. **Idea Scraper Implementation:** Whether scraping uses live social APIs, headless browsers, third-party scrapers, or manual input, and how rate limits/quotas work, is unverified.
3. **AI Generation & Brand Identity Engine:** Underlying LLM providers, prompt pipelines, model selection, and brand-kit persistence are server-side/authenticated and unverified.
4. **Carousel / Media Editors & Storage:** Object storage backend, media transcoding, and export pipelines are unverified.
5. **Multi-Platform Publishing & OAuth:** Which social platforms have live OAuth integrations, scheduling queues, or webhook/cron workers cannot be verified from public HTML.
6. **Billing & Usage Enforcement:** How `Free`, `Pro`, and `Agency` limits are enforced (e.g., Stripe webhooks, credit metering) is unverified.

---

## 4. Design Direction for ContentKiln Studio (Original Stage 1)

ContentKiln Studio takes inspiration from the high-level workflow categories observed above (Research -> Brand Kit -> Creation -> Kanban -> Media Library -> Scheduling/Publishing -> Analytics/Review) while using **100% original branding, copy, visual design, and architecture**, tailored as a **done-for-you AI content agency operating system** with zero external APIs, zero fabricated testimonials/prices, and honest local-first Stage 1 capabilities.
