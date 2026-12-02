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

- Notifications: two different "mark as read" endpoints are used in the code (`PATCH /users/me/notifications/{id}/read` and `PATCH /notifications/{id}/read`, plus `POST /notifications/mark-all-read`). Which is current? The new admin shell uses the `/users/me/...` ones.
- `GET /admin/users/{id}`: what name fields does it return? The list returns `name`; the detail page shows "Unnamed user" for the same person.
- Cohort `status` values: we see `OPEN`, `UPCOMING`, `CLOSED`. Is that the full list? Some `UPCOMING` cohorts on dev have dates in the past.
