# Bugs found during the rebuild

The rebuild is also a bug hunt. Before a page is rebuilt, use the current page the way a real admin, instructor or student would, and log every bug here. A page isn't done until its bugs are fixed or moved to a clear follow-up. Backend bugs go to the backend team with the request and response.

Status: **Open** · **Fixed** (with commit) · **Backend** (needs the API team) · **Won't fix** (with reason)

| # | Where | What goes wrong | Status |
|---|---|---|---|
| 1 | Student › Certificates | The Figma export copied the `{{placeholders}}` into layer ids, and the page replaced only the first match, so certificates showed `{{fullname}}`. | Fixed · `e50085b` (dev), `e11b956` (main) |
| 2 | Student › Certificates | Long names and programme titles ran off the certificate. | Fixed · same commits |
| 3 | Student › Certificates | If the certificate failed to load, the preview spun forever with no message. | Fixed · same commits |
| 4 | Admin › Cohort › student | A suspended student's access can't be restored from the portal: no button, no known endpoint. | Backend (ask for endpoint) |
| 5 | Sign in | "Keep me signed in" does nothing. | Open |
| 6 | Set up account (invite) | The name the new user types isn't accepted by the backend. | Backend |
| 7 | Sign in | Redirect after sign-in: some links use `/login?next=`, the page reads `redirect`, so users land on the wrong page. | Open |
| 8 | Admin › Enroll student | The dialog offers a hard-coded "Full Payment" option that isn't one of the programme's real payment options. | Open |
| 9 | Admin › Users | Search and export don't behave as expected; re-test and write down exact steps. | Open (needs repro) |
| 10 | Programme images | Images are matched by exact programme title, so a renamed or new programme silently shows the default picture. | Open (fix with new course cards) |
| 11 | Notifications | Four separate components each keep their own type → icon map, and they call two different "mark read" endpoints (`/users/me/notifications/...` and `/notifications/...`). Confirm which one the backend supports and use one component. | Open (verify on dev) |
| 12 | All selects | The browser's own chevron sits against the right edge of selects. | Fixed in design system (12px inset, 40px right padding); apply in the Select component |
| 13 | Admin shell | The top bar hid itself on every detail page (cohort, programme, user), so notifications and the account menu disappeared there. | Fixed in new shell (redesign) |
| 14 | Admin shell | The account menu's "Settings" item linked to `#` and did nothing. | Removed in new shell (no admin settings page yet) |
| 15 | Admin notifications | Clicking a notification sent admins to the **student** notifications page. | Fixed in new shell: marks it read and stays put |
| 16 | Admin › User detail | `/admin/users/132` shows "Unnamed user" with no email, while the list shows Mary Dalphne. The detail page reads a different name field from the one the list uses. | Open (check `GET /admin/users/{id}` payload) |
| 17 | Admin › Programmes | Programme rows aren't links: clicking a row does nothing, only the small icons work. | Not a bug: rows do navigate; the first click on dev waits for the page to compile |
| 18 | Programme images | The image map lists programmes that don't exist on dev (Product Design, Cloud & DevOps…) and misses real ones (Data Science, AI Automations, AI in Product Marketing). | Open (fix with new course cards) |
| 19 | Admin › Dashboard | "Recent payments" showed `payable_amount` (full price, ₦100,000) instead of `amount_paid` (₦50,000 or ₦30,000 actually received). | Fixed in new Overview |
| 20 | Admin › Dashboard | The enrolment trend only counts the first 100 enrolments (`size=100`), so busy months are undercounted once there are more. | Open (needs a count endpoint or paging) |
| 21 | API · payment overview | `GET /admin/cohorts/{id}/payment-overview` `totals.expected/outstanding` add NGN and USD together (₦600,000 + $150 → 600150); `ought_to_pay` is 0 for some fully paid students and the full price for others; some students have no `currency`. | Backend |
| 22 | Admin › Payments › Checkouts | Choosing a programme without a cohort didn't filter anything: only `cohort_id` was sent, though the API accepts `program_id`. | Fixed in new Payments |
| 23 | Admin › Payments › Checkouts | Changing the status filter kept the current page, so you could land on an empty page. | Not reproducible on dev (filters already reset the page); kept page reset in the rebuild |
| 24 | Admin › Payments › Checkouts | Discounts always showed ₦, even on dollar checkouts. | Fixed (uses the checkout's currency) |
| 25 | Admin › Payments | "Transaction ID" showed the internal row id, not `transaction_id`. | Fixed |
| 26 | Admin › Payments | The payment-type filter was missing `ACCESS_FEE`, which the API returns. | Fixed |
| 27 | Admin › Payments + Overview | Pending and failed payments have no `currency_paid`; reading only that field would show dollar payments in ₦. | Fixed (falls back to `payable_currency`) |
| 28 | Admin › Cohorts | Every cohort showed "0 / 30" students: the list read `enrolled_count`, which the API doesn't send. | Fixed (uses `total_students` from the cohort detail) |
| 29 | Admin › Cohorts | Only one programme's cohorts were visible at a time, with no "all" view. | Fixed (all programmes, with a programme filter) |
| 30 | Admin › Overview, Cohorts | "New cohort" links (`?create=1`) didn't open the form. | Fixed |
| 31 | Data (dev) | Several cohorts are still `OPEN` or `UPCOMING` after their end date (e.g. ended Sat 30 May 2026). The new list shows "Past its end date". | Open (close them, or confirm statuses) |
| 32 | Admin › Cohort › People | "Add facilitator" only searched the first 20 experts (`/experts?size=20`, no paging), so later instructors couldn't be found. | Fixed (size 100); paging still needed if there are more |
| 33 | Admin › Cohort › People | Members and enrolments load 100 at most, so larger cohorts silently lost rows. | Partly fixed: the tab now says when the list is cut off; needs paging on the API |
| 34 | Admin › Cohort › People | If loading failed the tab showed an empty list, not an error. | Fixed (error with Try again; warning if only one of the two lists failed) |
| 35 | Admin › Cohort › People | Team grouping read `organization_name`, which enrolments don't have, so a team lead's teammates never showed. | Open (members carry `enrollmentId` in the API description; confirm on a real response, then group by it) |
| 36 | Admin › Cohort › Schedule | Deleting a session that failed did nothing: the error was swallowed and the dialog stayed open. | Fixed in redesign (error toast) |
| 37 | Admin › Cohort › Schedule | If the schedule failed to load the tab said “No sessions yet”. | Fixed in redesign (error with Try again) |
| 38 | Admin › Cohort › Payments (live) | The student payment panel read the plan from `data.plan`, but the API sends `data.enrollment_payment_plan`, so its plan summary, installments and payments were always blank or ₦0. | Fixed in redesign (live `dev`/`main` still affected) |
| 39 | Admin › Cohort › Payments (live) | Installments read `amount`/`due_amount` (API: `amount_due`); payments read `amount`/`method`/`collected_at` (API: `amount_paid`/`payment_method`/`payment_date`). | Fixed in redesign (live still affected) |
| 40 | Admin › Cohort › Payments (live) | When a student had no plan id, the panel took the first plan returned for that user, which could belong to another cohort. | Fixed in redesign (keeps to this cohort's plan) |
| 41 | API › payment-overview | `totals` add naira and dollars together (cohort 5 on dev: ₦600,000 + $150 came back as expected 600150); cohorts 1 and 2 show collected above expected. | Backend. The redesign totals each currency itself |
| 42 | Admin › Enrol student | "A payment plan already exists for this enrollment" was shown as raw API text. | Fixed (says the student already has a plan here and what to do instead) |
| 43 | Admin › Cohort › Curriculum | Edit mode ticked every lesson of each chosen module, not the lessons the cohort actually has, so saving quietly re-added lessons that had been left out. | Fixed on redesign (editor starts from the cohort's own lessons; partial modules show as Partial) |

## How each page is tested

1. **Record before.** Open the current page on dev, record every network request (method, path, payload fields, trigger).
2. **Hunt.** Try every action, including the unhappy ones: empty data, very long names, NGN and USD, slow network, a failing request, double-clicks, Back button, refresh mid-flow. Log bugs above.
3. **Rebuild** from the approved mockup.
4. **Record after** and compare: same calls, same fields, same triggers (see `API-CONTRACT.md`).
5. **States:** loading, empty, error with Retry, success toast.
6. **Both themes, keyboard only, and the target widths** (admin 1440 and 1024; student 390).
7. **Money flows** end to end on dev in NGN and USD before merge.
