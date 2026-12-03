# Brixgate Portal Revamp Plan

Drafted Mon 2 Nov 2026. Working doc: update the checkboxes as we go.

## Where we are

| | Link / file | State |
|---|---|---|
| Audit (admin) | `.impeccable/critique/2026-11-01T22-46-30Z__app-admin-portal.md` | 17/40 baseline |
| Product truth | `PRODUCT.md` | Written |
| Design system | https://claude.ai/artifact/Py7TfVRcJWn78BFa9Xcu7x | v2, approved direction |
| Mockups | https://claude.ai/artifact/VC7rqSThi8rZ4mDdd5aBiC | **Direction 1 chosen** (as rendered with design system v2) |

**Locked decisions**
- Layout: **Direction 1** exactly as it shows on the canvas. `Main.dc.html` is the light-mode reference; `Overview-B.dc.html` (dark sidebar) is the starting point for dark mode. Direction 2 (`Overview-C.dc.html`) stays on the canvas as reference only.
- Themes: **light and dark mode with a user toggle** (light by default, remembers the choice, respects the OS setting on first visit).
- Look: cool, clean, techy (Attio / interfere.com). White surfaces on cool navy-tinted greys, 1px borders, near-invisible shadows. No warm/paper/serif.
- Type: DM Sans for headings and numbers, Inter for UI text, Geist Mono for payment refs/IDs.
- Colour: ink `#021024`; brand red `#FF294E` for marks, `#E5173F` for button fills and red text. Red only on: one primary button per screen, overdue/error states, unread dots and counts, one chart series.
- Icons: Phosphor (`@phosphor-icons/react`), regular weight, 16/18/20px.
- Stack: Tailwind v4 + latest shadcn/ui, Sonner toasts, TanStack Table, cmdk command palette, Recharts for charts (already installed).
- Destructive actions live in ⋯ menus with a confirm dialog; Archive preferred over Delete.
- Scope: one design system for the whole portal. Admin first, then instructor, then student, then auth.
- Process: mockup → approve → build, page by page. Never build a screen that hasn't been mocked and approved.

## Decisions (answered Mon 2 Nov 2026)

1. **Brand red:** the website's `#FF294E` (marks, dots), `#E5173F` for button fills and red text.
2. **Branch:** all revamp work happens on **`redesign`**, cut from `dev` at `a591567`. `dev` stays the line for production fixes and is merged into `redesign` regularly. `redesign` merges back only when you approve.
3. **Navigation regroup: approved**, on condition it meets accessibility and usability guidelines and stays easy to find. Acceptance checks:
   - At most 5 groups, at most 5 items per group, every item has an icon **and** a text label.
   - Plain labels people already use (People, Payments, Applications), checked against what the team calls them.
   - Old URLs keep working: `/admin/users`, `/admin/tutors`, `/admin/registrations`, `/admin/expert-applications`, `/admin/organization-requests`, `/admin/enrollments`, `/admin/instructor-pay-settings` redirect to their new home (and the right tab).
   - Everything reachable in two clicks from the sidebar, and by name from ⌘K search.
   - Keyboard: sidebar is a `<nav>` with a label, current page marked `aria-current="page"`, visible focus, collapsed icon-only state has tooltips and accessible names.
4. **Next.js:** stay on Next 14 / React 18 for the whole revamp.

## Non-negotiable: nothing breaks on the backend

The revamp changes how screens look and are organised, not what they send to the API.

- **Contract:** `docs/redesign/API-CONTRACT.md` lists all 260 calls (50 files) the app makes today. Every call stays: same method, path, payload field names, and the same user action triggers it.
- **Before rebuilding a page:** record its real requests and responses on `dev` (browser network log) and paste the payload/response fields under that page in the contract. No field name is ever guessed.
- **While rebuilding:** keep the request code as it is, or move it unchanged into a TanStack Query hook. Presentation changes and data changes never go in the same commit.
- **After rebuilding:** repeat the same actions and compare the network log with the one recorded before. Tick the page's calls in the contract.
- **Money flows** (student finance, admin payments, pricing plans, access fees, manual payments) get an end-to-end run on dev, NGN and USD, full payment and installments, before merge.
- Auth plumbing stays exactly as is: token and role cookies, the 401 redirect rules in `lib/api-client.ts`, `extractLoginData`, `/auth/callback`, the `redirect`, `reset=success`, `reason=session_expired` and `invited=success` query params.

## Phase 0 — Foundation (no screen redesigns yet)

Goal: the new system is installed and usable, existing pages still render correctly.

- [x] `redesign` branch created from `dev`.
- [x] Rewrite `CLAUDE.md` from the design system (tokens, type, red rules, Phosphor, component list, anti-patterns). Remove the stale Lucide / navy-sidebar / `#D92D20` rules.
- [x] Tailwind v3 → v4 with `npx @tailwindcss/upgrade`; move tokens into `@theme` in `app/globals.css` (names match the design system: `--color-ink`, `--color-brand`, `--radius-lg`…). Remove the global `*:focus { outline-solid: none }`.
- [~] (auth and admin done; instructor and student still to do, need a sign-in) Visual smoke test of every portal after the upgrade (admin, instructor, student, auth) — v4 changes some defaults (border colour, ring width), so check before moving on.
- [x] Fonts: DM Sans and Inter via `next/font/google`, Geist Mono via the `geist` package (Next 14 has no Google entry for it).
- [~] (tokens and `next-themes` done; toggle is on the auth screens, account menu comes with the admin shell. Dark applies only to routes listed in `components/theme/ThemeProvider.tsx`; add each route there as it is rebuilt.) Dark theme: add a `dark` value for every colour token in the design system (navy surfaces from brixgate.com: `#021024` / `#0D1C34` / `#1A3050`), check contrast in both themes, and wire `next-themes` with a toggle in the account menu. Light stays the default.
- [~] (button, input, field, password input, banner, sonner done) `shadcn` init for v4 and add: button, badge, input, label, select, switch, tabs, toggle-group, sidebar, card, table, dropdown-menu, alert-dialog, dialog, sheet, popover, tooltip, command, sonner, skeleton, calendar, form. Restyle each to the design system's `bx-*` previews.
- [ ] Install `motion` (motion.dev) and add shared motion presets (durations, easings, reduced-motion hook).
- [x] Install `@phosphor-icons/react`. (hugeicons and lucide are removed at the end of Phase 5, once nothing imports them.)
- [ ] Shared building blocks in `components/shared/`:
  - `PageHeader` (title, description, actions)
  - `DataTable` (TanStack: server-side search/sort/pagination, URL-synced, row ⋯ menu, loading/empty/error states)
  - `StatStrip` (KPI cells with delta pill and sparkline)
  - `Chart` wrappers (area/line with comparison, bar, tooltip) on Recharts
  - `CohortTrack`
  - `EmptyState`, `ErrorState` (with Retry), `ConfirmAction` (AlertDialog; type-to-confirm option)
  - `Money` / `DateWAT` formatters (₦/$, "Mon 2 Nov 2026, 7:00 PM WAT"), `StatusBadge` (maps API enums to words)
- [ ] One toast system (Sonner); delete the three local ones.
- [ ] Data layer: TanStack Query hooks per resource so every fetch has loading/error states; no more silent `catch {}`.
- [ ] URL state for tabs/filters/search (recommend `nuqs`).

## Phase 1 — Admin shell

- [ ] New sidebar (Direction 1: light in light mode, the dark-sidebar treatment in dark mode) with the regrouped navigation, counts that mean "needs action", collapse to icons below 1280px, logo links to Overview.
- [ ] Topbar: programme switcher, search, notifications, account menu (fix the dead "Settings" link).
- [ ] ⌘K command palette: people, cohorts, programmes, payment references, quick actions.
- [ ] Breadcrumbs on detail pages; keep the topbar on detail pages.
- [ ] Remove `AdminPageLoader` (full-screen bouncing logo); route-level `loading.tsx` skeletons only.

## Phase 2 — Remaining admin mockups (before building each)

In order of daily use and risk. Each goes on the mockup canvas for approval, in light and dark.

- [x] Overview in full dark mode (today's dark board darkens only the sidebar; dark mode darkens the whole screen). Do this first: it sets the dark palette for everything else.

- [~] Cohort detail (mocked: Payments tab; still to mock: Overview, People, Schedule, Curriculum tabs) (the 5,881-line page): header with CohortTrack, ≤5 tabs (Overview, People, Schedule, Payments, Curriculum); Reviews/Certificates/Closure move to a ⋯ menu or Settings tab.
- [~] Payments (mocked: Checkouts started + detail panel; still to mock: Payments tab, record manual payment) (list + payment detail drawer): search by name/email/ref, date range, status, gateway, export.
- [ ] Programme detail incl. Pricing (plan → breakdown → payment options flattened; archive instead of delete; no delete beside the expand chevron).
- [ ] People (Students / Instructors / Admins) + person detail.
- [ ] Applications queue (+ review drawer).
- [ ] Key dialogs and forms: create cohort, record manual payment, edit schedule, create pricing plan.
- [ ] Empty, loading and error states for the above.

### Mockup status (Mon 2 Nov 2026)
50 boards on the canvas: admin (22), student (13 incl. 3 phone), instructor (4), sign-in (5), shared states and ⌘K. Still to draw: cohort Overview and Curriculum tabs, Applications Students/Teams tabs and detail pages, certificate-type form, add-session and add-instructor forms, student access-suspended state, review-form modal.
**Tue 1 Dec 2026:** 77 boards added on the right of the canvas ("To approve · …"): every remaining admin page, form and confirm, the admin shell states, phone and invite/change-password screens, and the student suspended and review states. Admin is rolled out first. No build until these are approved. verify-email has no mockup: it belongs to sign-up, which is off.

Open naming/behaviour decisions: rename "Polls" to "Questionnaires" (they are questionnaires); type-to-confirm ARCHIVE for plans with enrolments (proposed); add Live sessions and Forum to the student nav (pages exist, links missing).

## Phase 3 — Admin build, page by page

Each page: feature parity checklist against the old page first, then build, then verify in the browser, then `impeccable critique` (target ≥ 30/40).

| # | Page | Notes |
|---|---|---|
| 1 | Overview | Needs dashboard aggregates (see Backend). Ship with what existing endpoints give if needed. |
| 2 | Payments | Highest-stakes; keep the Paystack requery. Check Jude's installment flow still works end to end. |
| 3 | Cohorts list | |
| 4 | Cohort detail | Split into route segments (`/admin/cohorts/[id]/people`, `/schedule`, `/payments`, …), one file per tab, under 200 lines each. | **Thu 3 Dec 2026: split into route segments with the new header (no behaviour change). Next: rebuild tab by tab (People, Schedule, Payments, Curriculum, then Overview, Reviews, Certificates, Close).**
| 5 | Programmes + Programme detail | Split the 3,172-line file the same way. Access-fee inputs store exactly what's typed. |
| 6 | People (+ detail) | Replaces Users and Tutors. |
| 7 | Applications | Replaces Registrations, Expert applications, Organisation requests. |
| 8 | Coupons, Instructor payouts, Pay settings | |
| 9 | Announcements, Forums, Polls | |
| 10 | Certificates, Waitlist | |

## Phase 4 — Instructor portal (3 pages, ~900 lines)

Mock up then build: Dashboard, Earnings, Settings. Same shell, instructor nav.

## Phase 5 — Student portal (11 pages, ~7,400 lines)

Mock up then build: Dashboard, Courses/Cohort, Sessions, Calendar, Resources, Finance (payments — careful, live users), Certificate, Forum, Notifications, Programs, Settings. Must also work on phones (390px). After this phase, remove hugeicons and lucide.

## Auth screens (moved forward, built right after Phase 0)

Mockups are on the canvas ("Sign in and account screens"): Sign in (light, with motion: drifting learning-path network, floating learner photo, live-session pulse, filling progress bar, rotating class activity; working theme toggle and show/hide password), Sign in (dark, wrong-password error), Forgot password, Check your email (one-time sent animation, working Resend), Set up your account (live password checks and strength bar). Sign-up stays off (`/signup` redirects to `/login`); accounts come from invites and applicant emails.

- [x] Mockups approved (Mon 2 Nov 2026).
- [~] (Tue 1 Dec 2026: login, forgot-password, check-email, reset-password rebuilt in `app/(account)`, still to approve in the browser. update-password, invite/accept and verify-email keep the old shell until they are mocked up.) Rebuild `components/auth/AuthShell.tsx` and the pages in `app/(login)`, `app/(auth-compact)`: login, forgot-password, forgot-password/check-email, reset-password (new user and existing user wording), update-password, invite/accept, verify-email.
- [ ] Keep every call: `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `PUT /users/me/password`, `GET/POST /teams/invites/{token}…`, `PUT /users/me`; and every redirect and query param above.
- [ ] Keep current rules and copy facts: 8+ characters, one uppercase, one number or special character; full name with first and last name for new users; reset link expires in 30 minutes; resend link.
- [ ] **"Keep me signed in": keep it and make it work** (decided Mon 2 Nov 2026). Today the checkbox does nothing and the session cookie lasts 1 day (`max-age=86400`, matching the API's `expires_in`). Plan: when ticked, keep the session for 30 days by storing the `refresh_token` the login response already returns and renewing the access token before it expires; when unticked, a browser-session cookie. Confirm with backend that a refresh endpoint exists and how long refresh tokens live (the applicant token sample showed ~30 days). No change to the login request itself.

## Backend asks (send early; frontend never guesses field names — get a Postman sample first)

> **All backend items are now collected in `BACKEND-REQUESTS.md`** (bugs, missing endpoints, questions). Add new ones there as each page is rebuilt; it goes to the backend team when the build is done.

- Dashboard aggregates: collections by day (NGN/USD, current + previous period), overdue installments grouped by age, active students, attendance rate, sessions today.
  - **Checked on dev, Wed 2 Dec 2026.** What exists today: totals from paginated lists (`/admin/users`, `/admin/payments`, `/admin/cohort-enrollments`, `/admin/expert-applications?status=SUBMITTED`, `/admin/organization-requests?status=SUBMITTED`), cohorts per programme (`/admin/programs/{id}/cohorts`: dates, status), and per-cohort money (`/admin/cohorts/{id}/payment-overview`: `totals.collected / expected / outstanding / students / counts_by_status`).
  - Missing for the approved Overview: (1) **collected in a date range** (`/admin/payments` has `payment_date` but no date filter, so the page would have to download every payment); (2) **overdue installments across all cohorts** (due dates live only inside each plan, `GET /admin/enrollment-payment-plans/{id}` → `installments[].due_date`, one call per student); (3) **sessions this week** (no admin sessions list); (4) **collections by week**. Ask: one `GET /admin/dashboard/summary` (or separate endpoints) returning these, split by currency.
  - Also seen: `/admin/cohorts` and `/admin/enrollment-payment-plans` return 500 without a filter.
- Server-side search/sort/pagination on users, tutors, payments (current search only filters the loaded page).
- Archive (soft-delete) for pricing plans and payment options, and a count of enrolments on each.
- Count of students on each pricing plan and payment option (pricing board shows it; needed before plans can be archived safely).
- Cohort name (not just `cohort_id`) on instructor payout records.
- Remove profile photo: today "Remove photo" only clears it on screen (no API call), so the photo comes back on reload. Needs a delete endpoint, or the button stays out (dropped from the instructor Settings mockup, Thu 5 Nov 2026).
- Instructor teaching tools (run sessions, take attendance, upload resources, grade): no instructor endpoints exist yet. Decided Thu 5 Nov 2026 to keep the instructor portal to Dashboard, Earnings and Settings until the backend adds them.
- New-user name on `POST /auth/reset-password`: the set-up screen asks for a full name but the endpoint doesn't accept it, so it isn't saved.
- Notification preferences (admin Settings mockup shows them; no endpoint exists yet — build or drop).
- Already open: applicant phone number not saved (`fullPhoneNumber` → `full_phone_number`); Jude's second-installment "Payment option not found".

## Quality gates (every page)

- Matches its approved mockup; uses only design-system tokens and shadcn components (no hard-coded hex, no inline styles for colour).
- Red appears only where the rules allow.
- Loading (skeleton), empty and error (with Retry) states; every save/fail toasts.
- Keyboard: labelled inputs, Esc closes dialogs, focus visible, rows reachable by keyboard.
- `tsc` clean, no `any`, files under 200 lines.
- Verified in the browser on dev before it's called done.
- Bug hunt done first and logged in `BUGS.md` (see "How each page is tested" there); the page's bugs are fixed or have a named follow-up.

## Risks

- **Tailwind v4 upgrade touches every page at once.** Mitigate: upgrade alone, smoke-test all portals, fix before any redesign work.
- **Payments regressions affect live students.** Mitigate: parity checklist, test installment and full-payment flows (NGN + USD) on dev before merge.
- **Monolith files** (cohort detail, programme detail) hide behaviour. Mitigate: list every action/endpoint they call before splitting.
- **Dashboard depends on new endpoints.** Mitigate: build against existing data first, swap in aggregates when ready.

## Tomorrow morning: start here

1. ~~Answer the decisions~~ (done) · ~~Create the `redesign` branch~~ (done) · ~~API contract inventory~~ (done) · ~~Auth mockups~~ (done, awaiting approval)
2. ~~Rewrite CLAUDE.md~~ (done; old one kept as `CLAUDE.legacy.md`)
3. Run the Tailwind v4 upgrade and smoke-test every portal (needs an admin and a student session signed in in the browser pane).
4. Mock up the Overview in full dark mode, then Cohort detail.
