---
target: admin portal
total_score: 17
max_score: 40
na_heuristics: 
p0_count: 2
p1_count: 2
target_identity: "file:/Users/abassokikioluwa/Desktop/Brixgate-Portal/brixgate-portal/app/(admin-portal)"
timestamp: 2026-11-01T22-46-30Z
slug: app-admin-portal
---
# Admin portal critique — 17/40 (Poor)
Heuristics: 1 status 2 · 2 real-world 3 · 3 control 1 · 4 consistency 1 · 5 error prevention 2 · 6 recognition 2 · 7 efficiency 1 · 8 aesthetic 2 · 9 error recovery 1 · 10 help 2.
Specificity: product-specific skeleton (programme/cohort, ₦/$, WAT, Paystack requery), generic Tailwind-grey surface; #D51520 ×640 carries every role (CTA, nav, tabs, focus, toggles, delete, errors).
Priority issues:
- P0 Destructive actions beside nav controls, styled as primary (programs/[programId]/page.tsx:1513-1518, 1928, 269)
- P0 44 silent catch blocks; failures render as empty/0
- P1 Red semantically overloaded (640 + 62 hover + 134 tint)
- P1 Design system unused: ui/Button 0 imports, 76 hexes ×4,319, 66 button recipes, 53 bespoke overlays, 34 hand tables, 3 toast systems
- P2 IA/efficiency: Cohorts missing from nav, page-local search, no URL state, dead ?create=1 quick actions, 5,881-line cohort page
A11y: 2 aria attrs, 0 htmlFor, 0 Escape handlers, 0 role=dialog, global *:focus outline none.
