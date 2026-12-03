# API contract inventory

Every backend call the portal makes today, by file (generated from source on the `redesign` branch, Mon 2 Nov 2026). `{…}` marks a path parameter.

**Rule for the redesign:** a page's redesign is not done until each call listed for it is still made, with the same method, path and payload field names, at the same user action. Before rebuilding a page, add its payload and response fields under its entry (from a real request, never guessed). After rebuilding, tick it off and note the PR.

Totals: 260 calls across 50 files.

## Admin

### `app/(admin-portal)/admin/announcements/page.tsx`

- [ ] `DELETE /admin/announcements/{…}`
- [ ] `GET    /admin/announcements`
- [ ] `GET    /admin/notifications`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `PATCH  /admin/announcements/{…}`
- [ ] `POST   /admin/announcements`

### `app/(admin-portal)/admin/certificates/page.tsx`

- [ ] `DELETE /admin/certificate-types/{…}`
- [ ] `DELETE /admin/user-certificates/{…}`
- [ ] `GET    /admin/certificate-types`
- [ ] `GET    /admin/user-certificates`
- [ ] `PATCH  /admin/certificate-types/{…}`
- [ ] `POST   /admin/certificate-types`

### `app/(admin-portal)/admin/cohorts/[cohortId]/members/[userId]/page.tsx`

- [ ] `GET    /admin/cohort-enrollments`
- [ ] `GET    /admin/cohorts/{…}/members`
- [ ] `GET    /admin/enrollment-payment-plans`
- [ ] `GET    /admin/enrollment-payment-plans/{…}`
- [ ] `GET    /admin/users/{…}`
- [ ] `PATCH  /admin/users/{…}`
- [ ] `POST   /admin/cohorts/{…}/members/{…}/payment-grace-extension`

### `app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx`

- [ ] `DELETE /admin/cohort-schedules/{…}`
- [ ] `DELETE /admin/review-forms/{…}`
- [ ] `DELETE /admin/review-questions/{…}`
- [ ] `GET    /admin/certificate-types`
- [ ] `GET    /admin/cohort-enrollments`
- [ ] `GET    /admin/cohort-schedules`
- [ ] `GET    /admin/cohorts/{…}`
- [ ] `GET    /admin/cohorts/{…}/closure-preview`
- [ ] `GET    /admin/cohorts/{…}/members`
- [ ] `GET    /admin/cohorts/{…}/payment-overview`
- [ ] `GET    /admin/enrollment-payment-plans`
- [ ] `GET    /admin/enrollment-payment-plans/{…}`
- [ ] `GET    /admin/forum-groups`
- [ ] `GET    /admin/pricing-plans`
- [ ] `GET    /admin/pricing-plans/{…}/breakdowns`
- [ ] `GET    /admin/pricing-plans/{…}/breakdowns/{…}/payment-options`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `GET    /admin/programs/{…}/modules`
- [ ] `GET    /admin/programs/{…}/modules/{…}/lessons`
- [ ] `GET    /admin/review-forms`
- [ ] `GET    /admin/review-forms/{…}`
- [ ] `GET    /admin/review-forms/{…}/submissions`
- [ ] `GET    /admin/review-forms/{…}/users/{…}/submissions`
- [ ] `GET    /admin/review-questions/{…}/answers`
- [ ] `GET    /admin/user-certificates`
- [ ] `GET    /admin/users`
- [ ] `GET    /admin/users/{…}`
- [ ] `GET    /cohort-schedules/{…}/attendance`
- [ ] `GET    /cohorts/{…}/modules`
- [ ] `GET    /cohorts/{…}/program-modules/{…}/lessons`
- [ ] `GET    /experts`
- [ ] `PATCH  /admin/cohort-schedules/{…}`
- [ ] `PATCH  /admin/users/{…}`
- [ ] `POST   /admin/certificates`
- [ ] `POST   /admin/cohort-schedules/{…}/lessons`
- [ ] `POST   /admin/cohorts/{…}/close`
- [ ] `POST   /admin/cohorts/{…}/content/selection`
- [ ] `POST   /admin/cohorts/{…}/facilitators`
- [ ] `POST   /admin/cohorts/{…}/members/{…}/payment-grace-extension`
- [ ] `POST   /admin/cohorts/{…}/schedules`
- [ ] `POST   /admin/enrollment-payment-plans/prospect-enrollments`
- [ ] `POST   /admin/enrollment-payment-plans/{…}/manual-payments`
- [ ] `POST   /admin/enrollment-payment-plans/{…}/price-adjustments`
- [ ] `POST   /admin/notifications`
- [ ] `POST   /admin/review-forms`
- [ ] `POST   /admin/review-forms/{…}/questions`
- [ ] `POST   /admin/user-certificates/issue`
- [ ] `POST   /admin/users`
- [ ] `POST   /cohort-schedules/{…}/attendance/open`
- [ ] `POST   /cohort-schedules/{…}/attendance/{…}`
- [ ] `PUT    /admin/review-forms/{…}`
- [ ] `PUT    /admin/review-questions/{…}`
- [ ] `PUT    /cohort-schedules/{…}/attendance/{…}`

**Split Thu 3 Dec 2026 (redesign), no behaviour change.** The page is now a shared layout (`[cohortId]/(tabs)/layout.tsx`, loads the cohort via `GET /admin/cohorts/{…}`) plus one route per section: `/curriculum`, `/people`, `/schedule`, `/payments`, `/reviews`, `/certificates`, `/close`. Each renders its tab moved verbatim into `components/admin/cohort/legacy/` with every call above unchanged. One difference: `GET /admin/programs/{…}/cohorts?size=50` (used only to fill in missing dates) now runs only when the cohort detail has no start date. Tabs now remount when you switch, so each refetches its data (before, all seven stayed mounted).

### `app/(admin-portal)/admin/cohorts/page.tsx`

- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `POST   /admin/programs/{…}/cohorts`

**Rebuilt Thu 3 Dec 2026 (redesign).** `POST /admin/programs/{…}/cohorts` now sends the same body as the programme page's New cohort form (title, start/end dates, status, max_students, learning_format, frequency, description, duration, admission_period, plus the camelCase copies that form sends). Lists load `GET /admin/programs/{…}/cohorts?page=1&size=100` for every programme (was one programme, 20 per page) and `GET /admin/cohorts/{…}` for the cohorts on screen (student counts).

### `app/(admin-portal)/admin/coupons/page.tsx`

- [ ] `GET    /admin/coupons`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `PATCH  /admin/coupons/{…}`
- [ ] `POST   /admin/coupons`

### `app/(admin-portal)/admin/dashboard/page.tsx`

- [ ] `GET    /admin/cohort-enrollments`
- [ ] `GET    /admin/expert-applications`
- [ ] `GET    /admin/organization-requests`
- [ ] `GET    /admin/payments`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `GET    /admin/users`

**Rebuilt Wed 2 Dec 2026 (redesign, Overview).** Kept: `GET /admin/cohort-enrollments?page=1&size=1` (count), `GET /admin/cohort-enrollments?page=1&size=100[&program_id|cohort_id]` (trend), `GET /admin/payments?page=1&size=4` (recent), `GET /admin/programs?page=1&size=100`, `GET /admin/programs/{…}/cohorts?page=1&size=100`. Changed: expert applications and team requests now `size=5` (same endpoints and status filter; the total still comes from `pagination.total_elements`). Added (read-only): `GET /admin/programs/{…}/cohorts` for every programme, and `GET /admin/cohorts/{…}/payment-overview` for each open cohort. Dropped (figures no longer shown): `GET /admin/users?page=1&size=1`, `GET /admin/programs?page=1&size=1`, `GET /admin/payments?page=1&size=1`.

### `app/(admin-portal)/admin/enrollments/page.tsx`

- [ ] `GET    /admin/cohort-enrollments`
- [ ] `GET    /admin/cohorts/{…}`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`

### `app/(admin-portal)/admin/expert-applications/[id]/page.tsx`

- [ ] `GET    /admin/expert-applications/{…}`
- [ ] `PATCH  /admin/expert-applications/{…}/status`

### `app/(admin-portal)/admin/expert-applications/page.tsx`

- [ ] `GET    /admin/expert-applications`

### `app/(admin-portal)/admin/forums/page.tsx`

- [ ] `DELETE /admin/forum-groups/{…}`
- [ ] `DELETE /admin/forum-groups/{…}/members/{…}`
- [ ] `DELETE /forum/comments/{…}`
- [ ] `DELETE /forum/posts/{…}`
- [ ] `GET    /admin/forum-groups`
- [ ] `GET    /admin/forum-groups/{…}/members`
- [ ] `GET    /admin/users`
- [ ] `GET    /forum/posts/{…}/comments`
- [ ] `PATCH  /admin/forum-groups/{…}`
- [ ] `PATCH  /admin/forum-groups/{…}/members/{…}`
- [ ] `POST   /admin/forum-groups`
- [ ] `POST   /admin/forum-groups/{…}/members`
- [ ] `POST   /forum/posts/{…}/comments`

### `app/(admin-portal)/admin/instructor-pay-settings/page.tsx`

- [ ] `DELETE /admin/instructor-pay-settings/{…}`
- [ ] `GET    /admin/instructor-pay-settings`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `PATCH  /admin/instructor-pay-settings/{…}`
- [ ] `POST   /admin/instructor-pay-settings`

### `app/(admin-portal)/admin/instructor-payouts/page.tsx`

- [ ] `DELETE /admin/instructor-payouts/{…}/adjustments/{…}`
- [ ] `GET    /admin/instructor-payouts`
- [ ] `PATCH  /admin/instructor-payouts/{…}`
- [ ] `POST   /admin/instructor-payouts/{…}/adjustments`

### `app/(admin-portal)/admin/organization-requests/[id]/page.tsx`

- [ ] `GET    /admin/organization-requests/{…}`
- [ ] `PATCH  /admin/organization-requests/{…}/status`

### `app/(admin-portal)/admin/organization-requests/page.tsx`

- [ ] `GET    /admin/organization-requests`

### `app/(admin-portal)/admin/payments/page.tsx`

- [ ] `GET    /admin/payment-intents`
- [ ] `GET    /admin/payments`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `GET    /payments/requery/{…}`

**Rebuilt Wed 2 Dec 2026 (redesign).** Same calls: `GET /admin/payments?page&size=20[&payment_type][&status]`, `GET /admin/payment-intents?page&size=20[&cohort_id][&status]`, `GET /admin/programs` (size 100), `GET /admin/programs/{…}/cohorts` (size 100, only when a programme is chosen), `GET /payments/requery/{payment_reference}` (pending payments) and `GET /payments/requery/{brixgate_reference}` (checkouts awaiting payment), each from the panel's "Check with …" button. Changed: checkouts filtered by programme alone now send `program_id` (accepted by the API; before, nothing was sent). After a successful re-check the list is refetched.

### `app/(admin-portal)/admin/polls/page.tsx`

- [ ] `GET    /admin/questionnaires`
- [ ] `GET    /admin/questionnaires/{…}/summaries`

### `app/(admin-portal)/admin/programs/[programId]/page.tsx`

- [ ] `DELETE /admin/cohorts/{…}`
- [ ] `DELETE /admin/pricing-plans/{…}`
- [ ] `DELETE /admin/pricing-plans/{…}/breakdowns/{…}/payment-options/{…}`
- [ ] `DELETE /admin/programs/{…}/modules/{…}`
- [ ] `DELETE {…}/lessons/{…}`
- [ ] `DELETE {…}/resources/{…}`
- [ ] `GET    /admin/cohorts/{…}`
- [ ] `GET    /admin/pricing-plans`
- [ ] `GET    /admin/pricing-plans/{…}`
- [ ] `GET    /admin/pricing-plans/{…}/breakdowns/{…}/payment-options`
- [ ] `GET    /admin/programs`
- [ ] `GET    /admin/programs/{…}`
- [ ] `GET    /admin/programs/{…}/cohorts`
- [ ] `GET    /admin/programs/{…}/modules`
- [ ] `GET    /program-resources/{…}/download`
- [ ] `PATCH  /admin/cohorts/{…}`
- [ ] `PATCH  /admin/pricing-plans/{…}`
- [ ] `PATCH  /admin/pricing-plans/{…}/breakdowns/{…}`
- [ ] `PATCH  /admin/pricing-plans/{…}/breakdowns/{…}/payment-options/{…}/disable`
- [ ] `PATCH  /admin/pricing-plans/{…}/breakdowns/{…}/payment-options/{…}/enable`
- [ ] `PATCH  /admin/programs/{…}`
- [ ] `PATCH  /admin/programs/{…}/modules/{…}`
- [ ] `PATCH  {…}/lessons/{…}`
- [ ] `PATCH  {…}/resources/{…}`
- [ ] `POST   /admin/cohorts/{…}/resources`
- [ ] `POST   /admin/pricing-plans`
- [ ] `POST   /admin/pricing-plans/{…}/breakdowns`
- [ ] `POST   /admin/pricing-plans/{…}/breakdowns/{…}/payment-options`
- [ ] `POST   /admin/programs/{…}/cohorts`
- [ ] `POST   /admin/programs/{…}/modules`
- [ ] `POST   /program-resources`
- [ ] `POST   {…}/lessons`
- [ ] `POST   {…}/resources`

### `app/(admin-portal)/admin/programs/page.tsx`

- [ ] `DELETE /admin/programs/{…}`
- [ ] `GET    /admin/programs`
- [ ] `PATCH  /admin/programs/{…}`
- [ ] `POST   /admin/programs`

### `app/(admin-portal)/admin/registrations/page.tsx`

- [ ] `GET    /admin/waitlist`
- [ ] `GET    /waitlist/access-fee-payments/{…}`

### `app/(admin-portal)/admin/tutors/page.tsx`

- [ ] `GET    /experts`
- [ ] `PATCH  /admin/users/{…}`
- [ ] `POST   /admin/users`

### `app/(admin-portal)/admin/users/[userId]/page.tsx`

- [ ] `GET    /admin/enrollment-payment-plans`
- [ ] `GET    /admin/enrollment-payment-plans/{…}`
- [ ] `GET    /admin/users/{…}`
- [ ] `GET    /admin/users/{…}/wallet`
- [ ] `PATCH  /admin/users/{…}`
- [ ] `POST   /admin/users/{…}/wallet/adjust`

### `app/(admin-portal)/admin/users/page.tsx`

- [ ] `GET    /admin/users`
- [ ] `GET    /admin/users/{…}`
- [ ] `PATCH  /admin/users/{…}`
- [ ] `POST   /admin/users`

### `app/(admin-portal)/admin/waitlist/page.tsx`

- [ ] `GET    /admin/waitlist`

## Instructor

### `app/(instructor-portal)/instructor/dashboard/page.tsx`

- [ ] `GET    /me/instructor-payouts`

### `app/(instructor-portal)/instructor/earnings/page.tsx`

- [ ] `GET    /me/instructor-payouts`

### `app/(instructor-portal)/instructor/settings/page.tsx`

- [ ] `PATCH  /users/me`
- [ ] `POST   /users/me/change-password`
- [ ] `POST   /users/me/profile-picture`
- [ ] `PUT    /users/me`

## Student

### `app/(portal)/student/calendar/page.tsx`

- [ ] `GET    /cohort-schedules`
- [ ] `GET    /cohort-schedules/{…}/attendance`
- [ ] `GET    /users/me/programs`
- [ ] `POST   /cohort-schedules/{…}/attendance/check-in`

### `app/(portal)/student/certificate/page.tsx`

- [ ] `GET    /cohorts/{…}/members`
- [ ] `GET    /users/me/certifications`
- [ ] `GET    /users/me/programs`

### `app/(portal)/student/courses/[cohortId]/page.tsx`

- [ ] `GET    /cohorts/{…}/modules`
- [ ] `GET    /cohorts/{…}/resources`
- [ ] `GET    /program-resources/{…}/download`
- [ ] `GET    /review-forms`
- [ ] `GET    /review-forms/{…}`
- [ ] `GET    /users/me/programs`
- [ ] `POST   /cohorts/{…}/reviews`
- [ ] `POST   /review-forms/{…}/submissions`

### `app/(portal)/student/finance/page.tsx`

- [ ] `GET    /me/enrollment-payment-plans`
- [ ] `GET    /me/enrollment-payment-plans/{…}`
- [ ] `GET    /me/wallet`
- [ ] `GET    /payments`
- [ ] `GET    /payments/requery/{…}`
- [ ] `GET    /users/me/programs`
- [ ] `POST   /payments/initiate`

### `app/(portal)/student/forum/page.tsx`

- [ ] `DELETE /forum/comments/{…}`
- [ ] `DELETE /forum/posts/{…}`
- [ ] `GET    /forum/groups`
- [ ] `GET    /forum/posts`
- [ ] `GET    /forum/posts/{…}/comments`
- [ ] `PATCH  /forum/posts/{…}`
- [ ] `POST   /forum/posts`
- [ ] `POST   /forum/posts/{…}/comments`

### `app/(portal)/student/notifications/page.tsx`

- [ ] `GET    /users/me/notifications`
- [ ] `PATCH  /users/me/notifications/read-all`
- [ ] `PATCH  /users/me/notifications/{…}/read`

### `app/(portal)/student/programs/page.tsx`

- [ ] `GET    /users/me/programs`

### `app/(portal)/student/resources/page.tsx`

- [ ] `GET    /cohorts/{…}/resources`
- [ ] `GET    /program-resources/{…}/download`
- [ ] `GET    /users/me/programs`

### `app/(portal)/student/settings/page.tsx`

- [ ] `GET    /users/me/programs`
- [ ] `POST   /users/me/profile-picture`
- [ ] `PUT    /users/me`

## Auth

### `app/(auth-compact)/forgot-password/page.tsx`

- [ ] `POST   /auth/forgot-password`

### `app/(auth-compact)/invite/accept/page.tsx`

- [ ] `GET    /teams/invites/{…}`
- [ ] `POST   /teams/invites/{…}/accept`
- [ ] `POST   /teams/invites/{…}/decline`
- [ ] `PUT    /users/me`

### `app/(auth-compact)/reset-password/page.tsx`

- [ ] `POST   /auth/reset-password`

### `app/(login)/login/page.tsx`

- [ ] `POST   /auth/login`

### `app/(login)/update-password/page.tsx`

- [ ] `PUT    /users/me/password`

## Shared

### `components/layout/NotificationBell.tsx`

- [ ] `GET    /users/me/notifications`
- [ ] `PATCH  /users/me/notifications/read-all`
- [ ] `PATCH  /users/me/notifications/{…}/read`

### `components/layout/Sidebar.tsx`

- [ ] `GET    /forum/groups`

### `components/shared/NotificationDropdown.tsx`

- [ ] `GET    /users/me/notifications`
- [ ] `PATCH  /notifications/{…}/read`
- [ ] `POST   /notifications/mark-all-read`

### `components/student/MiniCalendar.tsx`

- [ ] `GET    /cohort-schedules`
- [ ] `GET    /users/me/programs`

### `components/student/MyLearning.tsx`

- [ ] `GET    /cohorts/{…}/resources`
- [ ] `GET    /users/me/programs`

### `components/student/NotificationsPanel.tsx`

- [ ] `GET    /users/me/announcements`
- [ ] `GET    /users/me/notifications`
- [ ] `PATCH  /users/me/notifications/read-all`
- [ ] `PATCH  /users/me/notifications/{…}/read`

### `components/student/PaymentAlertBanner.tsx`

- [ ] `GET    /me/enrollment-payment-plans`

### `components/teams/TeamFeature.tsx`

- [ ] `DELETE /cohort-enrollments/{…}/invitees/{…}`
- [ ] `GET    /cohort-enrollments/{…}/invitees`
- [ ] `GET    /pricing-plans`
- [ ] `GET    /users/me/programs`
- [ ] `POST   /cohort-enrollments/{…}/invitees`
- [ ] `POST   /cohort-enrollments/{…}/invitees/{…}/resend`

### `lib/auth-context.tsx`

- [ ] `GET    /users/me`
- [ ] `POST   /auth/logout`
