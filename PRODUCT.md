# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students** (post-enrolment only): attend live sessions, submit assignments, download resources, track progress, pay installments, earn a certificate.
- **Instructors / tutors**: run sessions, upload resources, grade, view cohort analytics, track their payouts.
- **Admins** (internal Brixgate staff, desktop, daily use) — all four jobs are core:
  - Ops: set up cohorts, schedules and sessions; manage members and tutors.
  - Finance: chase overdue installments, verify Paystack (NGN) / Stripe (USD) payments, manage coupons and instructor payouts.
  - Admissions: work the pipeline — registrations, waitlist, expert applications, organisation requests.
  - Content: build the programme bank, pricing plans, certificates, announcements.

## Product Purpose

The Brixgate Portal is the post-purchase home for Brixgate's AI training programmes. There is no marketplace or discovery inside it. Success for admins is running cohorts and collecting payments without errors or backend double-checking; for students it is attending, completing and getting certified.

## Positioning

A Nigerian AI-training operation run end to end in one portal: two-layer curriculum (Programmes are the reusable bank, Cohorts are dated instances with their own schedule, members, pricing and payments), dual-currency installment billing, and WAT-native scheduling.

## Operating Context

- Admin work happens on desktop/laptop (1024px minimum, 1440px primary); student portal also used on mobile.
- Money: ₦ (Paystack) and $ (Stripe); installments, grace periods, suspend-on-overdue, manual payment attestation, Paystack requery.
- Time: WAT (UTC+1); dates as "Mon 14 Apr 2025".
- Phone numbers +234.
- Cohort lifecycle ends in a Closure flow; certificates issue at completion.

## Capabilities and Constraints

- Next.js App Router, TypeScript strict, Tailwind, shadcn/ui; REST backend at `/api/v1` via axios `apiClient`. Never guess API field names — map from a real payload.
- Work happens on `dev`; merge to `main` only on explicit deploy approval.
- Redesign decisions (2026-11-02): one shared design system for the whole portal, admin adopts it first; upgrade to Tailwind v4 + latest shadcn; Phosphor icons replace hugeicons; prefer established libraries (shadcn blocks, Tremor, Sonner, TanStack Table, cmdk) over hand-built components.
- Destructive actions must always confirm; plans/records with live enrolments should not be casually deletable.
- Light and dark themes with a user toggle; light is the default (decided 2026-11-02).

## Brand Commitments

- Name: Brixgate. Official brand red: **#D92D20**.
- Red is a highlight, not a surface: reserved for the primary action, active markers and genuine errors. Overuse reads as generic and is explicitly rejected by the owner.
- Overall direction stated by the owner: white and grey, calm, Teachable-admin-like; red only where necessary.
- Real Nigerian names and content only (e.g. Adunola Okafor, Chukwuemeka Eze); no lorem ipsum, no $ for NGN amounts.

## Evidence on Hand

- Owner-supplied reference: Teachable "Setup guide" admin screenshot (layout concept only, not to copy).
- Audit baseline: `.impeccable/critique/2026-11-01T22-46-30Z__app-admin-portal.md` (17/40).
- No testimonials, metrics or customer claims are on file; do not fabricate them.

## Product Principles

1. Ops first: the admin should surface what needs action today (overdue payments, pending reviews, upcoming sessions), not vanity totals.
2. Money and data are never lost silently: every failure is visible, every destructive action is guarded.
3. Use the platform, don't rebuild it: proven components over bespoke ones.
4. Restraint carries the brand: one accent, used where it means something.
5. Nigerian context is native, not localised: ₦, WAT, +234 everywhere by default.

## Accessibility & Inclusion

Target WCAG 2.2 AA: labelled inputs, keyboard-operable dialogs and tables, visible focus, colour never the only signal.
