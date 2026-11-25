# Academixy local development

For isolated checkpoint tests, use the [Docker runner](DOCKER_CHECKPOINT.md) and [canonical migration/recovery guide](CANONICAL_MIGRATIONS.md), which generate synthetic secrets and never read this workstation's private environment. The separate Windows addresses below are not Docker integration-test targets. Checkpoint 2 reports and remaining release blockers are linked from the Docker guide; no deployment is authorized.

Prepared 10 November 2026. Local address updated 11 November 2026. Production remains undeployed.

**Academixy uses http://127.0.0.1:8090.** Port 8080 belongs to Africa Academy's Docker rehearsal; do not use the old Academixy bookmark. Academixy's API stays on loopback 8081 behind its `/api` proxy and its database stays on 3318. The projects run independently.

## Addresses and private configuration

| Purpose | Local | Intended production |
|---|---|---|
| Frontend | http://127.0.0.1:8090 | https://academixy.com |
| API | http://127.0.0.1:8090/api, proxied to 127.0.0.1:8081 | https://academixy.com/api |
| Database | MariaDB on 127.0.0.1:3318, academixy_local | Hosting details in api/.env |
| Public media | Private storage outside API web root; authorized downloads | https://media.academixy.com |
| Email | Files in storage/local/mail; no SMTP delivery | noreply@academixy.com, SMTP details in api/.env |

`api/.env` holds production database/SMTP settings. Its existing database values were preserved. Missing APP_ENV, public media, SMTP and JWT fields were added. Supply the actual provider SMTP hostname, port, encryption, username and password before a future delivery test. A generated private JWT secret is present; preserve it consistently for a deployment.

`api/.env.local` holds separate synthetic database credentials and a different JWT secret. The PHP development router explicitly selects APP_ENV=local, which loads only this file, never api/.env. The local loader rejects non-loopback database hosts and database names outside the academixy_local naming convention. Existing shell environment values cannot override the selected local file's keys. Never point this file at a production database.

Root `.env.local` has only VITE_API_BASE_URL=/api. Database, JWT, FTP and SMTP secrets must never be placed in VITE_* variables because those are shipped to the browser.

All private env files, FTP details, database files, logs, mail captures, generated test credentials and process receipts are ignored by Git. Do not deploy storage/local, scripts/local, or .env.local files. Production `.env` loading still requires server-level protection from direct HTTP access.

The public media setting records the intended domain; it does not move files, configure DNS/TLS, or make private files public. New private uploads are stored in storage/private-uploads and downloaded through authenticated API routes. Existing production uploads have not been migrated. Deploy only genuinely public assets to the media subdomain; private documents need authorized downloads outside the public web root.

On the actual host, set `PRIVATE_UPLOAD_PATH` to an existing writable absolute directory outside the public document root. The upload service rejects storage inside that root. The local default is `storage/private-uploads`, outside the PHP server's `api` root and denied by Vite. The media subdomain is only for public assets.

## Start and stop

Requirements: Node 22.12 or later (verified with 22.20), dependencies installed with npm ci, PHP with pdo_mysql, and MariaDB 11.4 executables matching the canonical schema-contract engine. The local XAMPP MariaDB 10.4 binary is not schema-fingerprint compatible; pass a reviewed MariaDB 11.4 `bin` directory with `-MariaDbBin`. The setup uses a new repository-private data directory and starts no Windows services; existing MySQL/XAMPP databases are not reused.

From the repository root in PowerShell:

```powershell
powershell -NoProfile -File scripts/local/start.ps1
```

The start script creates configuration only if absent, initializes a new isolated MariaDB data directory, creates a database-scoped application user, imports the base schema without the repository's known-password demo section, and creates six synthetic accounts with generated credentials. Private details are in `storage/local/test-accounts.json`. It applies the three versioned core migrations, taking local SQL snapshots before changes, then starts the PHP API and Vite bound to loopback. Processes run in the background, and logs/process receipts are under storage/local.

Subsequent starts retain the database and do not repeat the schema import or fixture creation. An existing partial database without a successful bootstrap receipt causes a refusal rather than deletion/reinitialization. The database initialization receipt records the source schema hash and imported table count.

To stop only these recorded processes, with graceful database shutdown:

```powershell
powershell -NoProfile -File scripts/local/stop.ps1
```

Optional overrides: `start.ps1 -MariaDbBin <bin-directory> -Php <php-executable> -DatabasePort <port> -ApiPort <port> -FrontendPort <port>`. The selected database, API and frontend ports must be free or already owned by this environment. The start script refuses unmanaged listeners. A non-default database port is written only to the ignored `api/.env.local`; the loopback host, isolated database name and database user restrictions remain mandatory. The frontend proxy is automatically pointed at the selected API port. When a different frontend port is selected, set `ACADEMIXY_TEST_BASE` to its loopback URL for the verification scripts.

## Checks

With the environment running:

```powershell
php scripts/local/check-database.php
php scripts/local/check-mail.php
node scripts/local/smoke.mjs
npm run build
```

The database check verifies database selection and an actual insert/readback/rollback without leaving a probe row. The mail check writes a synthetic JSON message locally and verifies that its transport reports no external delivery. Mail capture currently covers EmailService and the registration welcome-email path; provider-backed bulk messaging is refused by the local router. It is not an assertion that every future integration has a local adapter.

The smoke check verifies proxied API/database health, anonymous record refusal, blocked secret/maintenance URLs, disabled outbound bulk sends, synthetic login, authenticated session readback, local mail capture and browser login. Its browser blocks external resources, including the existing Google Fonts stylesheet, and fails on external fetch/XHR attempts. It uses the installed Microsoft Edge browser; adjust the Playwright channel if Edge is unavailable. Results are saved in storage/local/smoke-results.json without passwords or tokens.

Start/start and stop/start were exercised; synthetic credentials and database contents persisted. Initial local root-account provisioning and PowerShell receipt enumeration defects found during these checks were corrected. A production build and syntax checks on changed PHP files were also run.

## Acceptance limits

The local environment now applies three immutable, hash-recorded migrations: core schema compatibility, onboarding integrity, and session revocation. The original overlapping maintenance migrations are not executed automatically. Never edit an already-applied version; add a new migration.

Core pages use real API persistence. Automated checks cover two schools, unrelated families, CRUD readback, assignment submission/grading, exam marks, library circulation, enrollment, private files, academic reports, and authentication. Run the reproducible suite with `node scripts/local/verify-core.mjs` after starting the environment. Microsoft Edge is required for its browser checks. Each run leaves synthetic records in the isolated database; it does not reset data.

Accounting and communications are excluded. Full application TypeScript/lint failures, dependency advisories, legacy features and hosting acceptance are recorded in the follow-up audit. Passing scoped checks is not full product or production acceptance. Public media DNS/TLS and document-root placement require hosting verification before deployment. No deployment has been made.

## Email addresses to provision

Use `noreply@academixy.com` as the transactional sender, as confirmed by the owner. Create a real authenticated mailbox or provider sender for it. User-facing messages should have a monitored reply-to address.

Recommended additional addresses:

- `support@academixy.com`: customer help and monitored replies; already referenced in the registration welcome template.
- `billing@academixy.com`: invoices, payment queries and commercial administration.
- `privacy@academixy.com`: privacy/data-access enquiries routed to the responsible person.
- `security@academixy.com`: optional dedicated security-reporting address; route to a monitored owner.

These can be aliases into monitored inboxes; separate mailboxes/passwords are not required for every address. Creating these addresses does not implement corresponding in-app workflows. Verify sender authentication and provider DNS requirements before production mail testing. No real email has been sent by this setup.

## Built frontend check

After `npm run build`, run `npm run preview -- --host 127.0.0.1 --port 8082 --strictPort` in a separate terminal while the local API is running. Then run `node scripts/local/core-built-browser.mjs`. This exercises the actual built files through the preview proxy. Stop the preview with Ctrl+C afterwards. It does not establish Apache or production-host acceptance.

Run one verification suite at a time. The main runner and optional built-browser check wait for their synthetic admin login budget instead of disabling or clearing the real login rate limiter. Repeated runs can therefore pause for the remaining five-minute window.

## Isolated integration checkpoint

See [Docker checkpoint](DOCKER_CHECKPOINT.md) for a separate synthetic MariaDB/Apache/compiled-frontend/Chromium environment. It does not use this Windows database or private hosting credentials. Fresh results and known blockers are in [the 11 November checkpoint](audits/2026-11-11-CHECKPOINT.md).
