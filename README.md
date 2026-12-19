# P33 — University Technology Festival | Task 2

ADMIN_EMAIL=admin@p33festival.example
ADMIN_PASSWORD=ahmed1234567
ORGANIZER1_EMAIL=organizer1@p33festival.example
ORGANIZER1_PASSWORD=zaman1234567
ORGANIZER2_EMAIL=organizer2@p33festival.example
ORGANIZER2_PASSWORD=khan12345678
PARTICIPANT_EMAIL=participant@p33festival.example
PARTICIPANT_PASSWORD=haris1234567
MERN (MongoDB Atlas, Express, React, Node.js). This is a separate continuation of Task 1, retaining its festival rules and 11 original views; Task 2 adds competition teams, individual workshop entry, queues, withdrawals, notifications and organizer entry inspection. A safe seeded festival has 8 published events, including open workshop W101 and open competitions C201/C202.

## Run on Windows (VS Code Command Prompt)

1. Extract this ZIP into a **new folder**. Do not overwrite Task 1. Open the inner P33-TechFest-Task2 folder containing package.json.
2. Run `npm ci` once.
3. Run `copy .env.example .env`. Open .env and fill in the private environment values (see below).
4. Run `npm run build`, followed by `npm start`.
5. Open http://localhost:5000. Keep that terminal open. Ctrl+C stops the server. To restart, just run `npm start` again (rebuild after code changes).

### MongoDB and private test access

Use the same Atlas cluster **with a new database name**: `p33festival_task2`. In your Task 1 connection URI change only the database pathname after the cluster hostname from `p33festival` to `p33festival_task2` (keep the actual username, URL-encoded password, cluster hostname and query). The Atlas user must have read/write access to the new database. Avoid using Task 1's live database: it has its own clock and events.

Fill these values in the local .env and the Vercel environment settings. The emails below are suggested dedicated testing identities; choose distinct secure passwords of 12–72 UTF-8 bytes. **Do not store actual passwords or the Atlas URI in GitHub.** The Task 2 PDF requires dedicated credentials to be submitted privately. If the instructor explicitly overrides that for test credentials only, use the requested private submission procedure and never disclose real Atlas credentials.

| Account               | Environment keys                        | Suggested email                 |
| --------------------- | --------------------------------------- | ------------------------------- |
| Admin                 | ADMIN_EMAIL, ADMIN_PASSWORD             | admin@p33festival.example       |
| Organizer 1           | ORGANIZER1_EMAIL, ORGANIZER1_PASSWORD   | organizer1@p33festival.example  |
| Organizer 2           | ORGANIZER2_EMAIL, ORGANIZER2_PASSWORD   | organizer2@p33festival.example  |
| Dedicated participant | PARTICIPANT_EMAIL, PARTICIPANT_PASSWORD | participant@p33festival.example |

`MONGO_URI` is the Atlas connection URI; local `PORT=5000`. Set both participant variables; the participant seed uses division B. The new database initializes once; restarting never resets events, clock, memberships, queues or passwords. A password in .env does not reset an existing account. Leave optional SEED_DEMO/FESTIVAL_CLOCK/FESTIVAL_FIRST_DATE commented for submission. The initial clock is stored at first startup; Task 1 calendar policy is retained. W101, C201 and C202 start open. Do not advance the submitted clock merely to test closure.

## What to test

### Automated (separate from real production records)

Use a second terminal with the same project directory:

    npm test
    npm run test:integration

The first command runs pure policy tests and actual Express HTTP tests using a mocked database. The second starts an isolated temporary MongoDB instance and drops only its randomly named database after testing. It never intentionally uses the .env live database. If the binary cannot run, optionally set P33_TEST_MONGO_URI to a dedicated test-cluster URI with temporary database permissions (not your production credentials).

To test real layout in Chromium:

    npx playwright install chromium
    npm run test:ui

This uses a mocked persistence layer and tests Task 1 plus Task 2 browser workflows, desktop and mobile. A live non-mutating browser check is available after deployment:

    npm run test:browser

Set P33_BASE_URL in **local** .env to the actual HTTPS Task 2 URL. This signs in with all four dedicated accounts, visits pages, refreshes and signs out without changing entries, events or the clock. Run it in a fresh browser context.

### Manual checks (use a separate practice database when changing data)

- Sign in as the dedicated participant, open W101, request one place; check My Entries and Notices. Refresh. Duplicate active requests are rejected. Withdraw and verify the notice and allowance.
- Register two additional participant test accounts in a practice database. Form a competition team, invite by email, accept while signed in as recipient, return as captain, enter together. Check roster lock, confirmation and all members' allowance.
- Invite, decline, revoke, transfer captaincy, leave while unlocked; verify the history and unauthorized action failures.
- For waiting-list testing, create a small-capacity event before it opens, then advance the **practice** clock. Confirm one entrant and queue others; priority B/A/C with FIFO inside a division. Withdraw a confirmed entry and watch automatic promotion; members with five confirmations are skipped without losing priority.
- Inspect entries as the owning organizer (required withdrawal reason); a different organizer cannot inspect those records.
- Advance a practice clock across competition closing times: invitations/waiting claims expire and waiting teams unlock; confirmations remain.
- Check mobile menu, direct links and refresh, read/unread notice counts, private pages when signed out, and original Task 1 catalog and admin functionality.
- For submission, leave at least one workshop and one competition open. Check in a fresh incognito browser using all four accounts.

## GitHub upload (separate Task 2 repository)

Use the instructor's allowed push window: **do not push between 2 PM and 11 PM Pakistan time**. Update README before 2 PM if required. Do not change the already-submitted Task 1 repository or its deployment. A separate private repo is the conservative interpretation of the instructor's clone instruction; confirm with the instructor/course if they instead require the same repo history.

Create a new private repository on GitHub named P33-TechFest-Task2, without initializing a README. From the extracted inner folder:

    git init
    git branch -M main
    git check-ignore .env
    git add .
    git status

Check .env, node_modules and dist are NOT staged. .env.example must retain placeholders. After checking:

    git commit -m "Implement P33 Task 2"
    git remote add origin https://github.com/YOUR_GITHUB_USERNAME/P33-TechFest-Task2.git
    git push -u origin main
    git rev-parse HEAD

If preserving the repository history is required, clone Task 1 to a separate folder, remove the old remote / point it at the new Task 2 repo, then copy these files over (not .git). Never push Task 2 to Task 1 without confirmation. The original Task 1 README may contain dedicated test credentials; use the new safe README and keep any imported history private. An independent new private repository avoids copying those credentials in history.

## Deploy on Vercel (HTTPS)

This project already includes api/handler.js and vercel.json. They route frontend and API traffic, initialize MongoDB with a cached connection, and implement direct SPA URL refresh. No Render card is necessary.

1. In Vercel create a **new** project and import P33-TechFest-Task2.
2. Choose Vite, root directory ./, output dist; install/build commands are configured in vercel.json.
3. Add the environment variables from your **new** .env privately in Vercel settings (not GitHub). Ensure MONGO_URI points to p33festival_task2, not the Task 1 DB. PORT and P33_BASE_URL are not necessary for hosted runtime; set P33_BASE_URL in local .env for tests.
4. Deploy. If Atlas refuses connections, verify your IP access configuration and authorization. Reuse a working dedicated test Atlas configuration; restrict network access and credentials as far as the hosting service permits. Never expose database credentials or use a production database.
5. Open https://YOUR-TASK2-PROJECT.vercel.app/api/health. It should return {"ok":true}. Then visit the home page and all role dashboards from a fresh incognito browser. Verify the new Task 2 views and the open workshop/competition.
6. Confirm Vercel reports a successful deployment of your latest main commit. Use git rev-parse HEAD to obtain the exact commit ID.

Privately submit: the live HTTPS URL, repository URL, deployed commit ID, admin and both organizer test credentials, and participant test credentials. Provide the instructor repository access if requested. Do not publicly post credentials.

## Task 2 architecture and rule decisions

- server/registration.js: pure transitions over teams, invitations, entries and notices. Waiting and confirmed are active. Original entry roster, captain, division, sequence and submission minute survive later changes and promotion.
- server/db.js: single festival aggregate persisted in MongoDB. Compare-and-swap using a version field atomically commits events, clock, teams, notices and entries. Concurrent conflicts retry against current state, including simultaneous submissions and withdrawals. This simple aggregate is suited to a small university festival, not unlimited production scale.
- Each event occupancy is confirmed entry count, not member count. A participant's allowance counts all confirmed entries, even after closing. Waiting claims consume no allowance. Team requests count all accepted members individually.
- Queue precedence: B, A, C, then monotonic request sequence (even same minute). Globally, capacity ascending, then code ascending as text; promote one and recompute because allowances may change. Blocked claims retain their position; no eligible claim is skipped for a new applicant. A new applicant with a vacancy but a blocked member is rejected; if full, valid blocked claims may wait.
- Invitation outcomes are immutable history; accepting/forming expires other pending invitations in that event. Active entry locks captaincy and roster; it expires outstanding team invitations. Withdrawing unlocks; repeated withdrawal is a no-op, new submission gets a fresh ID.
- Clock advance processes all crossed closing boundaries; expiry notices use the exact closing minute in PKT. Confirmation time and original request ID are preserved. Notice read state is persisted. Only relevant participants and owning organizers receive private roster information.
- UI extends Event Details and Participant Dashboard with vacancies, queue and own status; direct routes /teams, /entries, /notices and /organizer/entries/:code. Existing role guards enforce role access; server-side authorization is authoritative.
- API requests: GET /api/registration (own history, teams, invitations, notices), POST /api/registration/:action (form, invite, accept, decline, revoke, transfer, leave, enter, withdraw, read), GET /api/organizer/entries/:code (owner only). Task 1 endpoints remain compatible.
- No payment collection or judging functionality is implied by Task 2; no payment data is requested.

See TEST_REPORT.md for actual verified outcomes and remaining environment checks.
