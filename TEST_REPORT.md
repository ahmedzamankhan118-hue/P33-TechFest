# Verification report — P33
Verification performed in the development workspace on 17 December 2026.

| Check | Actual outcome |
| --- | --- |
| npm install | Dependencies installed |
| npm test | PASS: 18 tests (17 rule tests and 1 actual Express HTTP smoke test with mocked model persistence) |
| npm run build | PASS: production Vite bundle built |
| npm run test:ui | PASS: Chromium 158, 1280×800 desktop and 390×844 mobile, actual React/Express with mocked MongoDB model persistence |
| npm run test:integration | BLOCKED: MongoDB temporary binary exited before the database could start (code 100, "open: Operation not permitted" in this environment). Real MongoDB integration was not verified. |
| npm run test:browser against a live HTTPS site | NOT RUN: no live deployment or dedicated real accounts configured in this workspace |
| Private GitHub push / Render HTTPS deployment | NOT DONE: requires the student's own GitHub, Atlas and hosting accounts |

## What passed

- Strict calendar dates and minute precision; three consecutive festival dates
- P33 fee, capacity, format, and code restrictions; opening and closing validation
- Half-open state boundaries and correct clock progression
- Future workshop interval limit; touching windows; exempt formats/fees; draft release
- Atomic rule transform rejects invalid publish/edit without changing old input
- Date locking, event immutability and organizer-only mutation
- Default/explicit catalog sort, code tie, search/filter + pagination, home deadlines
- HTTP authentication, authorization, session revocation and draft visibility (test double)
- All 11 UI screens plus judge account view at two viewport sizes, role sign-ins, sign-out, direct/refresh routes, title search, format filter, empty result, Clear Filters, and pagination (test double)

The browser test uncovered two issues (field label association and sign-out navigation race); both were fixed and the final browser test passed. The browser tests are not evidence of live MongoDB persistence or a deployed HTTPS app. Follow README.md to complete actual integration and submission checks. Avoid advancing the live festival clock before submission.
