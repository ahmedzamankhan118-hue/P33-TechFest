# P33 — University Technology Festival
CSC336 Web Technologies | Task 1 of 5

## Test Account Credentials

Live Website: https://p33-tech-fest.vercel.app

| Role | Email | Password |
|---|---|---|
| Administrator | admin@p33festival.example | ahmed1234567 |
| Organizer 1 | organizer1@p33festival.example | zaman1234567 |
| Organizer 2 | organizer2@p33festival.example | khan12345678 |


A full-stack MERN implementation of the three-page P33 revised task. React + Vite UI, Express/Node API, MongoDB/Mongoose persistence. The production server serves the frontend and API together, so a single HTTPS web service is enough.

## 1. Start here (Windows / VS Code)

1. Extract the ZIP. Open the **P33-TechFest** folder in VS Code (the folder containing package.json).
2. Install Node.js 22.12+ (a current LTS release) and Git if not installed. Restart VS Code afterwards.
3. Open **Terminal > New Terminal**. Check:

   ```cmd
   node -v
   npm -v
   git --version
   ```

4. Install packages:

   ```cmd
   npm ci
   ```

5. Create your local environment file. If your terminal prompt is CMD (e.g. C:\...>):

   ```cmd
   copy .env.example .env
   ```

   PowerShell equivalent: `Copy-Item .env.example .env`.
6. Open the new .env file in VS Code. Fill in the MongoDB connection string and choose three different secure passwords, one each for the admin and two organizers. The template email addresses are dedicated demonstration accounts, not real inboxes. You can change the email values if desired. Passwords must be 12–72 bytes for the seed accounts. Do not share your Atlas database password in chat or commit it.
7. Run the app:

   ```cmd
   npm run build
   npm start
   ```

   Open http://localhost:5000 in Chrome. The server automatically creates an initial festival on the first successful connection. Do not run two servers on the same port.

   Optional editing workflow: `npm run dev` starts the frontend at http://localhost:5173 and the API at 5000. Keep PORT=5000 when using this workflow.

8. Sign in with the three accounts from .env. The first seed creates 8 published events (4 workshops and 4 competitions), 2 organizers and 1 administrator. It sets a Pakistan-time clock approximately ten days before the first date, so all three published states are represented. The first publication locks the festival dates. The seed never resets a configured festival. Changing seed credentials after creation does not change existing account passwords.

## 2. MongoDB Atlas setup

If you already have an Atlas account from another project, you can reuse its cluster but use a new database name and a dedicated database user for this assignment.

1. Sign in at https://cloud.mongodb.com/. Create/select a project and a cluster. Pick the appropriate plan (review pricing; do not enable paid services unintentionally).
2. Open Database Access and create a database user with a strong password and read/write permissions limited to the assignment database, e.g. `p33festival`. This is not your Atlas login.
3. Open Network Access and add your current IP address for local testing.
4. On the cluster, click Connect → Drivers → Node.js. Copy the connection URI. Replace username/password placeholders with your own values; URL-encode reserved password characters. Insert `p33festival` after the cluster host and before `?`. The resulting shape is:

   ```text
   mongodb+srv://DATABASE_USER:ENCODED_PASSWORD@CLUSTER_HOST/p33festival?retryWrites=true&w=majority
   ```

5. Set MONGO_URI in your local .env. Use an independent database for live deployment if you plan to modify the clock in tests. For example, deploy to `p33festival_live` using a dedicated appropriately scoped user.
6. When deploying, add the outbound IP ranges of your hosting web service to the Atlas IP access list. Check the provider's service networking page. Prefer restricted ranges rather than permitting every IP.

Official guide: https://www.mongodb.com/docs/atlas/driver-connection/

## 3. Test the project

### A. Automated rules and HTTP smoke tests (no database needed)

Run in a new terminal from the project folder:

```cmd
npm test
npm run build
```

The tests exercise the pure event rules and actual Express HTTP routes against a test double of the database. They do not need your credentials or alter your Atlas database.

### B. Real MongoDB integration (isolated temporary database)

```cmd
npm run build
npm run test:integration
```

The test creates an isolated temporary MongoDB instance (first run may download a MongoDB binary) and a uniquely named test database. It covers the seed, authentication, normalized emails, rejected changes, owner/admin/visitor visibility, concurrency, publication and clock boundary behavior and directly accessible routes. It never points at the application database by default. If the temporary runtime is unavailable, run it on your own PC. An optional P33_TEST_MONGO_URI can point to a **separate test-only server** with allowed creation/deletion of the randomly named test DB. Never supply a production URI.

### C. Browser test

Install a Playwright browser once:

```cmd
npx playwright install chromium
npm run test:ui
```

This checks all required screens in a fresh desktop and mobile browser, including refresh, search, pagination and access after sign-out; its Mongo model layer is a test double.

For the actual running application, create a separate .env entry locally:
`P33_BASE_URL=http://localhost:5000`
(or change to the deployed HTTPS URL and use the deployment's dedicated test accounts in your local .env), then run:

```cmd
npm run test:browser
```

This reads public screens and checks admin and both organizer sign-ins, refresh, sign-out and restricted routes. It does not advance the clock. Also perform the manual fresh-browser checklist below.

### D. Manual checklist (important for submission)

| Test | Expected |
| --- | --- |
| Fresh incognito browser: Home | P33, 3 festival dates, stored clock, 8 published events, 3 next deadlines |
| Events, then Next | 6 results on first page, 2 on second; total 8 |
| Search `react` with surrounding spaces, Workshop | 1 event W101; adding Competition format gives empty state |
| Click Clear Filters | Full catalog; Page 1; Upcoming, Open, Closed order |
| Fee ascending or closing descending | State grouping removed; equal values descending text event code |
| Open event details and refresh | Event details, organizer and correct current state remain visible |
| Register a participant with valid credentials | Participant dashboard; open events; name/university editable only |
| Register same email with different case | Reject duplicate |
| Organizer 1 → Manage Events → Create Event | New record is Draft, invisible to public and Organizer 2 |
| Draft capacity 25 or fee 6501 | Reject; use valid values (capacity 1–24, fee 0–6500) |
| Publish a third Workshop at fee 1200 overlapping W101/W102 | Reject with overlap error, existing two retain status |
| Unpublish W102 as Organizer 2 before opening; then publish the draft as Organizer 1 | Allowed; one released slot. Do this only in a separate local/test database |
| Published event after opening: edit title/description | Allowed; other fields and unpublishing rejected |
| Admin dashboard | Event counts by state and account totals by role; date locked after seed publication |
| Admin Users → Create User → Judge | Judge signs in and sees only identity; direct /admin and /manage-events denied |
| Clock advance to opening, then closing | Open at exact opening, Closed at exact closing; dashboards and catalog agree on refresh |
| Sign out, refresh protected page | Redirect to Sign In |
| Mobile width: open hamburger menu, navigate, forms, tables | Usable navigation and no page-width overflow; large tables scroll internally |

**Do not advance the live clock just to demonstrate tests before submission.** The teacher requires the submitted clock to be at least 7 days before the first festival date, with 7+ published events spanning all 3 states. Clock advances are irreversible by design. Test mutations against a separate database. For the live test, use a fresh incognito window and sign in, inspect state and navigate without changing the seeded program.

## 4. Push to a private GitHub repository

1. At https://github.com/new, sign in and create a **Private** repository, for example p33-university-tech-festival. Do not initialize with README or other files, because this project already contains them.
2. In VS Code terminal, from P33-TechFest:

   ```cmd
   git init
   git branch -M main
   git add .
   git status
   ```

   Check that .env and node_modules are NOT staged. .env.example (placeholders only) is safe. If needed, verify `git check-ignore .env`. Do not add database passwords or actual test passwords to the repository.

   ```cmd
   git commit -m "Complete P33 University Technology Festival"
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
   git push -u origin main
   git rev-parse HEAD
   ```

   Replace YOUR_USERNAME and YOUR_REPOSITORY with your private repository values. Authenticate through GitHub when prompted; do not send your personal tokens to anyone. The output of `git rev-parse HEAD` is your commit ID. If Git requests your name/email, set the repo's Git user settings and retry the commit.

Official GitHub guide: https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github

## 5. Deploy HTTPS on Render

Recommended deployment: one Node web service on Render + MongoDB Atlas. Render serves both frontend and backend on the same HTTPS domain. No separate Vercel project or frontend API URL is needed.

1. Sign in at https://dashboard.render.com/ and connect GitHub.
2. New → Web Service → select your **private** P33 repository and authorize Render for that repository.
3. Choose a service name, Node environment, branch main, and repository root (leave Root Directory blank if package.json is at the repository root).
4. Configure:

   | Setting | Value |
   | --- | --- |
   | Build Command | npm ci --include=dev && npm run build |
   | Start Command | npm start |
   | Health Check Path | /api/health |
   | Plan | Choose an available plan after reviewing limits and pricing |
   | Node version | 22.12 or newer; current LTS recommended |

5. Add Environment Variables in Render's private settings, not GitHub:

   - MONGO_URI: your **live** Atlas database URI
   - ADMIN_EMAIL, ADMIN_PASSWORD
   - ORGANIZER1_EMAIL, ORGANIZER1_PASSWORD
   - ORGANIZER2_EMAIL, ORGANIZER2_PASSWORD
   - NODE_ENV: production
   - MONGOMS_DISABLE_POSTINSTALL: 1
   - NODE_VERSION: 22.16.0 (or a newer supported LTS version)

   Choose a distinct long password for every account. No need to set PORT; Render supplies it. Keep this data private.
6. Ensure Atlas Network Access allows the Render service's outgoing IP ranges. Review deployment logs and resolve any reported errors. Render's service URL will be HTTPS on its domain.
7. Visit the **actual** service URL in an incognito browser. Ensure /api/health returns {"ok":true}. Test the required screens and accounts. Verify the published count and clock without advancing it.
8. Ensure the deployed commit corresponds to main; if you make changes, commit and push them and wait for the deployment. Copy the actual latest deployed commit ID from the deployment details (compare to git rev-parse HEAD).

Official Render guide: https://render.com/docs/deploy-node-express-app and https://render.com/docs/web-services

## 6. Privately submit

Complete the submission template below after deployment. Share the dedicated test credentials only through your instructor's private submission channel, not GitHub or a public post.

- Live HTTPS URL:
- Private GitHub repository URL:
- Deployed commit ID:
- Administrator email:
- Administrator password:
- Organizer 1 email:
- Organizer 1 password:
- Organizer 2 email:
- Organizer 2 password:

If the instructor requires repo access, grant only the specified instructor GitHub account access (do not make the repo public). Confirm your institution's academic-integrity and submission rules.

## 7. Architecture and implementation decisions

- `src/main.jsx`: 11 specified routes and a judge identity view. React Router preserves the direct path on refresh.
- `src/style.css`: responsive design.
- `server/index.js`: connection, initial seed, production startup.
- `server/app.js`: all Express routes and server-side authorization.
- `server/auth.js`: normalized emails, bcrypt password hashing, randomly generated session tokens stored as hashes in MongoDB and HttpOnly SameSite cookies. Sign-out revokes the session.
- `server/db.js`: Mongoose user, session, festival models. The small festival's event records live in one document; versioned compare-and-swap updates make rule validation and write atomic across concurrent organizers. (MongoDB's document size limit makes this design suitable for this bounded festival, not an unbounded event platform.)
- `server/rules.js`: one-minute PKT timestamps, validation, half-open registration windows, sweep-line overlap constraint, date locking, counts and catalog sorting.
- `server/seed.js`: first-time demo festival; passwords come from private environment variables.
- `tests/`: rule, HTTP, browser and database-integration tests.

The assigned application describes discovery and account management, not actual event-entry enrollment or payment processing; those features are not added. Password registration uses a minimum of eight characters and a maximum of 72 UTF-8 bytes to support bcrypt safely. Nonblank text fields are trimmed and size-limited. Eight published sample events are provided instead of the required minimum of seven.

## Troubleshooting

- **Cannot find package**: run npm ci in the folder with package.json.
- **MONGO_URI is missing**: make sure the actual filename is .env, not .env.txt, and run npm start from P33-TechFest.
- **MongoServerSelectionError**: inspect Atlas cluster state, IP access list, database user password and URI. Use separate user permissions for test and live databases.
- **Address already in use**: stop the other server with Ctrl+C. For local dev use PORT=5000.
- **Authentication fails after changing .env**: seed passwords are applied only during first initialization; use the original credentials or create a fresh independent database.
- **HTTPS login fails**: verify NODE_ENV=production only on HTTPS and inspect Render logs; do not disable cookie protection for live deployment.
- **Dates locked**: correct P33 behavior after first publication. Seed initialization publishes eight events, so generated dates are locked.

### Optional: administrator-controlled blank festival

For a separate practice database only, set `SEED_DEMO=false` before first startup. This creates the three dedicated accounts and a configured but empty festival; the administrator can change the title/first date until the first publication, and advance the clock. Set optional FESTIVAL_TITLE, FESTIVAL_FIRST_DATE and FESTIVAL_CLOCK environment values before first startup to choose the initial configuration (timestamps use YYYY-MM-DDTHH:mm PKT). With the default seeded program, the initial clock must be at least seven days before the first date. Leave SEED_DEMO unset for a submission-ready seeded program. A blank practice database is **not** submission-ready until you create at least seven valid published events across both formats and all three states.
