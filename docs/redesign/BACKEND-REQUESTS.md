# Backend requests from the portal redesign

Everything the new portal needs that the API doesn't give us yet, collected while we rebuild. **Share with the backend team when the build is complete.** Each item says what's missing, where it shows up, and what we do in the meantime.

Last updated: Wed 2 Dec 2026. Base URL checked: `https://dev.api.brixgate.com/api/v1`.

## 1. Bugs in existing endpoints

| # | Endpoint | Problem | Effect in the portal today |
|---|---|---|---|
| B1 | `GET /admin/cohorts/{id}/payment-overview` | `totals.expected` and `totals.outstanding` add NGN and USD together (₦600,000 + $150 → `600150`). | We add amounts up per currency ourselves and don't use the totals. |
| B2 | same | `students[].ought_to_pay` is 0 for some fully paid students and the full price for others. | "Expected" isn't shown anywhere. |
| B3 | same | Some `students[]` have no `currency`. | Counted as NGN, which may be wrong for USD students. |
| B4 | `GET /admin/cohorts` and `GET /admin/enrollment-payment-plans` with no filter | Return **500** instead of a list (or a 400 saying a filter is required). | We only call them with a filter. |
| B5 | `POST /auth/reset-password` (account set-up) | The full name the new user types isn't accepted, so it's never saved. | New users keep whatever name the admin typed. |
| B6 | Applicant registration | Phone number isn't saved (`fullPhoneNumber` vs `full_phone_number`). | Applicants have no phone on file. |
| B7 | Installment payments | Second installment fails with "Payment option not found" (Jude's case). | Student can't pay their next installment. |

## 2. Missing endpoints and fields

### Overview (admin dashboard)
One summary endpoint (for example `GET /admin/dashboard/summary?from=&to=`) returning, **split by currency**:
- Money collected in a date range, plus the previous period, so we can show the change (`/admin/payments` has `payment_date` but no date filter).
- Collections by week, for the chart.
- Overdue installments across all cohorts: student, cohort, installment number, amount, due date, days late. Today due dates live only inside each plan, so we'd need one request per student.
- Sessions today and this week: time (WAT), title, cohort, instructor, meeting link.
- Active students and attendance rate.

*Until then:* the Overview shows collected / still to collect in open cohorts, enrolments, applications, open cohorts, the enrolment trend and recent payments. The overdue table, sessions and collections chart are left out (nothing is faked).

### Lists
- Server-side search, sort and pagination for users, instructors and payments (search today only filters the page already loaded).
- A total count for enrolments by month, or a higher page size: the enrolment trend reads only the first 100 enrolments.

### Payments
- **Search** payments and checkouts by name, email or reference (the API ignores `search`/`q` today).
- **Filters** by gateway (`payment_method`), currency and date range on `/admin/payments`, and by provider on `/admin/payment-intents` (all ignored today; only `status` and `payment_type`, or `program_id`/`cohort_id`/`status`, work).
- **Programme and cohort on each payment** (payments only carry `entity_id`, `pricing_plan_id`; checkouts carry `program` and `cohort`). The approved design shows "Programme · Cohort" on the Payments tab; left out until then.
- **Export** (CSV) of payments with the current filters.
- **Email a reminder** for an unpaid checkout (in the approved design; no endpoint).
- **Cohort Payments tab (Mon 14 Dec 2026):** the approved design has "Send reminder", "Remind all overdue" and "Copy payment link" per student. There are no endpoints, so they are left out.
- **payment-overview totals** mix currencies (₦ and $ summed into one number). Please return totals per currency, and add the cohort member id to each student (the grace extension needs it; today the portal looks it up with a second request).
- **Activity history** for a checkout (started, link created, paid/expired with times) for the timeline in the design.
- Confirm the meaning of checkout amount fields: `original_amount`, `program_base_price`, `program_final_price`, `discount_amount`, `coupon_value`, `wallet_applied_amount`, `total_amount`, `provider_amount`, so the panel can show a full price breakdown. Today it shows the charged amount and any discount, coupon or wallet amount.

### Student courses and resources
- **Course status:** `cohort_enrollment.completion_status` stays `NOT_STARTED` after a cohort starts. The portal now works the status out from the cohort's dates (shipped Sun 6 Dec 2026, `f55ed2f` on main), but the backend should update `completion_status` itself (In progress from the start date, Completed when the student finishes).
- **Downloading videos:** `GET /program-resources/{id}/download` returns a link that browsers play instead of saving. Please sign it with `Content-Disposition: attachment; filename="…"` (e.g. S3 `response-content-disposition`) so "Download" saves the file.
- **Old Zoom recordings:** resources that link to Zoom cloud recordings now say "no longer available" (Zoom deleted them when the account ended). Content team to re-upload from Zoho or replace the links.

### People
- **Restore access** for a suspended student (no endpoint, so admins can't undo a suspension from the portal).
- Remove profile photo (the button only clears it on screen; it comes back on reload).

### Programmes and pricing
- Archive (soft delete) for pricing plans and payment options, with the number of enrolments on each, so plans with students can't be deleted by mistake.

### Payouts
- Cohort name (not only `cohort_id`) on instructor payout records.

### Instructor portal
- Instructor endpoints for running sessions, taking attendance, uploading resources and grading. Until they exist the instructor portal stays at Dashboard, Earnings and Settings.

### Settings
- Notification preferences (shown in the admin Settings mockup; no endpoint yet, so it's left out).

## 3. Questions to confirm

- Student count for a cohort: `GET /admin/cohorts/2` says `total_students: 8`, while `payment-overview` for the same cohort lists 11 students. Which is the enrolled count? (The Cohorts list uses `total_students`.)
- Cohort list (`/admin/programs/{id}/cohorts`) has no student count, so the portal makes one extra request per cohort on screen. Could the list include `total_students`?
- Cohort `learning_format` and `frequency` come back as display text ("Live Session, Online", "Weekly") but the forms send codes (`LIVE`, `WEEKLY`). Which does the API expect?

- `GET /payments/requery/{reference}`: what does the response look like? The portal reads `data.payment_status`, then `data.status`, then the same inside `data.payment` / `data.transaction` / `data.intent` (kept from the old page). A documented shape would make this safe.
- Some `PENDING` enrollment payments have `amount_paid` 300,000 with `payable_amount` 0 and no currency. Are these real, or test leftovers?

- Notifications: two different "mark as read" endpoints are used in the code (`PATCH /users/me/notifications/{id}/read` and `PATCH /notifications/{id}/read`, plus `POST /notifications/mark-all-read`). Which is current? The new admin shell uses the `/users/me/...` ones.
- `GET /admin/users/{id}`: what name fields does it return? The list returns `name`; the detail page shows "Unnamed user" for the same person.
- Cohort `status` values: we see `OPEN`, `UPCOMING`, `CLOSED`. Is that the full list? Some `UPCOMING` cohorts on dev have dates in the past.
- Schedule: the session list has no attendance count. Could `GET /admin/cohort-schedules` include `present_count` and `expected_count` per session, so the Schedule tab can show attendance without one request per session?
- Enrolment payment plans: `POST /admin/enrollment-payment-plans/prospect-enrollments` returns "A payment plan already exists for this enrollment" (errors.user_id: "Use the existing enrollment payment plan.") when the student already has a plan, e.g. from a checkout they started themselves. There is no endpoint to change a student's payment option (full → 3 installments) or cancel their plan, so admins are stuck. Could we have one (e.g. `PATCH /admin/enrollment-payment-plans/{id}` with `payment_option_id`, allowed while nothing has been paid), and could the 409/400 reply include the existing plan's id?
