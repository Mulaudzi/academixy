# Academixy hosted student-onboarding release — 21 November 2026

## Outcome

The bounded student-onboarding repair is deployed and verified on `https://academixy.com`. A fresh synthetic owner journey passed registration, login, subject creation, teacher creation, class creation, student creation, student reload, student edit and the post-edit reload. The final browser run recorded zero console errors and zero failed requests.

This closes the specific hosted failure recorded in `HOSTED-CORE-ONBOARDING-2026-11-19.md`. It does not establish unrestricted production readiness or replace the still-unrun fresh Docker/MariaDB/full-browser continuation gate. Finance, payroll and messaging remained disabled and were not exercised.

## Deployed files

- `api/services/JsonTextField.php`: new JSON-text storage boundary for user-facing medical notes.
- `api/controllers/StudentController.php`: encode/decode medical notes; project linked student email/phone through a school-scoped user join.
- `assets/index-Cmsz2BQs.js`: compiled frontend containing the `Classes` to `Class` title correction.
- `index.html`: compiled release entry referencing the new application bundle.

The first deployment command stopped before uploading because the live cPanel index representation differed from the public byte readback. Read-only reconciliation proved a two-line charset normalization. The next upload wrote the four allowlisted files; backend byte checks passed, while the receipt remained stopped because cPanel immediately normalized the index again. A separate read-only release verification then passed the known cPanel normalization, exact public index/asset hashes, `/`, `/login`, `/register`, `/dashboard` and API health. The stopped receipts remain stopped and preserved.

## Verification

| Check | Result |
| --- | --- |
| Focused student storage/list contract | PASS — 18 checks |
| PHP syntax | PASS — StudentController and JsonTextField |
| TypeScript | PASS |
| ESLint | PASS — 0 errors, 20 existing warnings |
| Production build | PASS — 2,240 modules |
| cPanel backend readback | PASS — exact controller/helper bytes |
| Public frontend readback | PASS — exact index and new asset bytes |
| Public routes and API health | PASS |
| Final hosted browser journey | PASS — 8 named HTTP responses, 0 console errors, 0 failed requests |
| Post-release live API policy/auth smoke | PASS — 12 checks |

Final response sequence:

- owner registration: HTTP 201
- owner login: HTTP 200
- subject creation: HTTP 200
- teacher creation: HTTP 201
- class creation: HTTP 201
- student creation: HTTP 201
- student update: HTTP 200
- post-update student list refresh: HTTP 200

## Preserved attempts

- `storage/deployments/20261121T084623Z-student-onboarding-preflight`: initial read-only live delta.
- `storage/deployments/20261121T084905Z-student-onboarding-delta`: stopped before upload on the cPanel/public index mismatch.
- `storage/deployments/20261121T084927Z-student-onboarding-preflight`: proved the two-line cPanel index normalization.
- `storage/deployments/20261121T085022Z-student-onboarding-delta`: four files uploaded; stopped on normalized cPanel index hash after backend verification.
- `storage/deployments/20261121T085041Z-student-onboarding-preflight`: confirmed deployed backend bytes and active public candidate index.
- `storage/deployments/20261121T085130Z-student-onboarding-release-readback`: read-only release verification PASS.
- `storage/deployments/20261121T085149494Z-live-browser-core-onboarding`: interrupted after class evidence; not accepted.
- `storage/deployments/20261121T085300583Z-live-browser-core-onboarding`: student POST 201, then failed because the list omitted linked email.
- `storage/deployments/20261121T085517Z-student-list-account-delta`: one-file list projection release PASS and byte verified.
- `storage/deployments/20261121T085531706Z-live-browser-core-onboarding`: complete workflow passed, but runner-induced aborted refresh kept the run failed.
- `storage/deployments/20261121T085634314Z-live-browser-core-onboarding`: final clean PASS.
- `storage/deployments/20261121T085814840Z-live-smoke`: post-release policy/auth smoke PASS.

Clearly labelled synthetic `@example.test` school and user records from these attempts remain hosted as evidence. Generated passwords and tokens were never persisted. No real person, deliverable mailbox or production school data was used.

## Remaining production gates

1. Run the fresh isolated Docker/MariaDB 21-stage continuation and browser regression when shared-engine access is explicitly authorized.
2. Complete current acceptance reconciliation for the six enabled core module families.
3. Prove independent restored-clone authentication, private-file readback and restart recovery.
4. Obtain independent final-source review and close the outstanding security, credential, policy and operating-readiness gates.
5. Keep finance, payroll and messaging disabled until their separate implementation and acceptance programmes are complete.
