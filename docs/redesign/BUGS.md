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

## How each page is tested

1. **Record before.** Open the current page on dev, record every network request (method, path, payload fields, trigger).
2. **Hunt.** Try every action, including the unhappy ones: empty data, very long names, NGN and USD, slow network, a failing request, double-clicks, Back button, refresh mid-flow. Log bugs above.
3. **Rebuild** from the approved mockup.
4. **Record after** and compare: same calls, same fields, same triggers (see `API-CONTRACT.md`).
5. **States:** loading, empty, error with Retry, success toast.
6. **Both themes, keyboard only, and the target widths** (admin 1440 and 1024; student 390).
7. **Money flows** end to end on dev in NGN and USD before merge.
