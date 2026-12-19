# P33 Task 2 — Verification report

Development verification: December 19, 2026.

| Check                    | Outcome                                     |
| ------------------------ | ------------------------------------------- |
| npm test                 | PASS — 27/27 automated tests                |
| npm run build            | PASS — production build                     |
| npm run test:integration | PASS — 1/1 real MongoDB integration test    |
| npm run test:ui          | PASS — 2/2 desktop and mobile browser tests |
| Live HTTPS / GitHub      | Pending Task 2 deployment                   |

Automated rule and HTTP coverage includes:

- Existing Task 1 calendar, publication, ownership, state, catalog, authorization and searches.
- Individual registration, capacity, duplicate protection, allowance including closed events, blocked waiting entries and new requests.
- B/A/C queue precedence, same-minute FIFO, priority reset, original ID preservation, global capacity and lexical code precedence.
- Invitations, recipient/captain-only authorization, decline/revoke/expiry, membership capacity, one team per competition, captain transfer, roster lock, team entry and all-member allowance.
- Withdrawal authorization and reason, repeated no-op, automatic promotions, expiration across multiple clock boundaries, per-recipient persisted notice read state.
- HTTP concurrent requests through compare-and-swap (mocked database), simultaneous duplicate and overall allowance races, public/owner/private access and notification consistency.

Run remaining checks as described in README. Do not mutate the submitted live festival just to demonstrate tests; use a separate practice database.
