# Academixy hosted deployment checkpoint — 19 November 2026

## Outcome

Academixy is deployed at `https://academixy.com` for controlled tester registration and login. The PHP API is active at `https://academixy.com/api`, the canonical MariaDB schema is initialized, and the current compiled frontend/backend release was remotely byte verified.

This is not an unrestricted whole-product launch claim. Finance, payroll and messaging remain deliberately disabled and excluded. The preserved Windows full-core runner was not rerun because unrelated `WsToastNotification.exe` occupied its fixed port 8090; that process was not touched.

## Hosted state

- Canonical initialization: `APPLIED`, 12 migrations, 121 tables.
- Hosted schema fingerprint: `bc0332f3024cb2750a608066bf4f751bad07fc94c2f520fdbda99cc53ab72e2a`.
- Frontend: 68 compiled release files, remote byte readback passed.
- Backend: API release plus final registration-controller deltas, remote byte readback passed.
- Dependencies: 302 Composer runtime files, remote byte readback passed; PHPMailer autoload passed.
- Private config: `/home/sxndfomx/academixy-private-config/api.env`, mode 0600.
- Private uploads: `/home/sxndfomx/academixy-private-uploads`, mode 0700.
- Public media: `/home/sxndfomx/public_html/media`, mode 0750.
- SMTP: TLS connection and authentication passed on SSL port 465; the dedicated probe sent no message and was deleted.
- Finance, payroll and messaging flags: `false`; representative live routes return HTTP 503 `MODULE_DISABLED`.
- Production-only protection: `/api/test` and `/api/setup/health` return HTTP 404.

## Fixes made during hosted acceptance

- Added locked PHPMailer 6.12.0 and TCPDF 6.11.4 dependencies.
- Aligned frontend/backend registration password minimum at 10 characters.
- Completed required single-school registration fields.
- Added primary-campus principal and student-count capture to multi-campus registration.
- Normalized blank optional year/website/registration fields before database writes.
- Moved welcome email after database commit so mail-provider availability cannot roll back a valid account.
- Added safe `Throwable` handling and transaction-state checks.
- Removed database exception details from production registration responses.
- Removed public legacy demo usernames/passwords from the login page.

## Verification

| Gate | Result |
|---|---|
| PHP syntax | PASS — 276 files, 0 failures |
| Hosted admission source tests | PASS |
| Provider-disable guard tests | PASS |
| TypeScript | PASS |
| ESLint | PASS — 0 errors, 20 warnings |
| Production build | PASS — Vite 8.3.7, 2,240 modules |
| npm audit | PASS — 0 vulnerabilities across 415 dependencies |
| Composer audit | PASS — no advisories or abandoned packages |
| Live API policy/auth suite | PASS — 12 checks |
| Single-school browser registration/login | PASS |
| Multi-campus browser registration/login | PASS — 0 console errors, 0 failed requests |
| Final login-page credential check | PASS — legacy demo credentials absent |

Primary evidence:

- `storage/deployments/20261119T125809Z-hosted-initialization`
- `storage/deployments/20261119T130952Z-api-dependencies/deployment-state.json`
- `storage/deployments/20261119T132835Z-current-release/deployment-state.json`
- `storage/deployments/20261119T132356Z-smtp-auth/smtp-auth.json`
- `storage/deployments/20261119T132046742Z-live-browser-registration/browser-report.json`
- `storage/deployments/20261119T132255279Z-live-browser-group-registration/browser-report.json`
- `storage/deployments/20261119T133007590Z-live-login-page/login-page.json`
- `storage/deployments/20261119T133009509Z-live-smoke/live-smoke.json`

## Synthetic production-test records

Five successful, clearly labelled `@example.test` smoke accounts and their synthetic schools were retained in the hosted database as evidence. One is a multi-campus group. They represent no real person and no deliverable mailbox; generated passwords and tokens were never persisted. Failed pre-fix attempts rolled back transactionally.

## Remaining limits and next actions

1. Keep finance, payroll and messaging disabled until their separately scoped acceptance and provider tests are complete.
2. Re-run the preserved full local core suite when port 8090 is free; do not terminate unrelated software merely to obtain a green run.
3. Obtain independent review of the final deployed source before claiming unrestricted whole-product launch readiness.
4. Use a small controlled tester cohort first and monitor PHP/mail logs during registration and login.
5. Confirm sender-domain DNS/reputation and real inbox delivery separately. SMTP authentication is not proof of recipient delivery.
6. Provision or route monitored `support@academixy.com`, `privacy@academixy.com`, and optionally `security@academixy.com`; keep `billing@academixy.com` for the later finance scope.
