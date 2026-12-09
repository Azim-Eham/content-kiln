# 07. Payoneer Manual Client Payments

**Last verified:** 2026-12-09  
**Priority:** Parallel (Verify account capabilities manually; no API assumed)

## Purpose in ContentKiln
Receive international/USD client retainer payments manually while tracking invoice/payment readiness in Proposals and Client Lifecycle.

## Prerequisites
- Personal or Business Payoneer account verified by Azim.

## Steps Azim Must Do Himself
1. Sign in to your own Payoneer account and verify whether you can **receive USD client payments** (e.g., Global Payment Service / Payment Requests).
2. Verify what **withdrawal options and fees** apply in your region (local bank transfer and/or bKash where supported).
3. Send payment requests or receiving-account details manually to clients outside ContentKiln.
4. **Do NOT record bank/Payoneer account numbers, routing numbers, or credentials inside ContentKiln.**

## Steps Requiring Deployed HTTPS / Legal Pages
- None for manual payment requests. (Automated webhooks/billing would require HTTPS + formal merchant/API onboarding.)

## App-Review / Audit Gates
- **Do not assume Payoneer API access.** Standard Payoneer accounts do not provide self-serve SaaS billing APIs.

## Required Account Types, Scopes & Env Vars
- **Account Type:** Verified Payoneer account.
- **Env Vars:** None in Stage 1–3.

## Secret-Handling Rules
- Never store Payoneer credentials, account numbers, or tax IDs in ContentKiln `data/store.json` or `.env`.

## Quota & Cost Notes
- Receiving, currency-conversion, and withdrawal fees vary by corridor and payment method. **Verify current pricing/limits in the provider console.**

## Privacy, Terms & Data Retention
- Keep financial records in your accounting/Payoneer portal; store only optional proposal fee text in ContentKiln if desired.

## Test Account & Test Plan
- Verify receiving-account eligibility and a small test payment/withdrawal directly in Payoneer's own UI.

## ContentKiln Module Mapping
- `public/stage2.js` (`renderProposals` optional price/payment terms), `public/stage3.js` (Integration Center Payoneer status card).

## Manual Fallback
- Manual payment requests via Payoneer dashboard; mark client status `Active` in ContentKiln once retainer clears.

## Risks & Blockers
- Account/KYC verification holds or corridor fee changes.

## Official Documentation
- https://www.payoneer.com/resources/business/weve-partnered-with-bkash-to-streamline-bangladeshi-cross-border-payments/
