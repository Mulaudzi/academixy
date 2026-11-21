# Academixy hosting status — 18 November 2026

**Frontend deployed for visual testing. Backend and authenticated application testing are not active. This is not launch readiness.**

The user authorized deploying ready work to academixy.com and using HTTPS. Saved cPanel credentials authenticated successfully over certificate-verified HTTPS. The earlier FTPS hostname mismatch and HTTPS 401 attempts remain in `storage/deployments/`; no certificate validation was disabled.

## Published scope and evidence

- Target: https://academixy.com, configured document root `/home/sxndfomx/public_html`.
- 68 compiled frontend files uploaded through cPanel HTTPS. All 68 remote file hashes match the deployment manifest, including the merged Apache configuration.
- Homepage, `/login` and `/dashboard/settings` return the expected SPA entry bytes. A rendered browser check confirmed the Academixy homepage and login form. No login was submitted and no authenticated feature was accepted.
- Application and tooling TypeScript passed; production build passed after an SWC sandbox-cache failure and host retry; frontend lint passed with zero errors and 20 warnings. Both build logs are retained.
- The unexecuted avatar preview change was excluded using its exact preserved predecessor. The actual working tree and reviewed avatar sources were left intact. No dependency remediation was applied.
- No credential environments, API source, school uploads, database dumps, checkpoint evidence or deployment tools were published in this frontend package.

The original UAPI directory listing omitted hidden files. The first upload safely refused to overwrite `.htaccess`; it created only the empty assets directory. Explicit API2 hidden-file inspection then discovered and backed up the pre-existing configuration. The second version preserved the provider-generated block byte-for-byte and appended frontend routing. `.well-known`, `.ftpquota`, `.user.ini`, `media` and `php.ini` retained their inspected metadata. No existing file was deleted.

Primary deployment receipt: `storage/deployments/20261118T091331Z-frontend/deployment-state.json`, status `FRONTEND_DEPLOYED_68_FILES_BYTE_VERIFIED`. It records every published path/hash, before/after metadata and the original/merged `.htaccess` hashes. Original and merged Apache bytes, plus `homepage-live.png`, are retained beside it. First refusal: `20261118T091102Z-frontend`. Candidate source/build/package evidence: `20261118T083751Z`.

## Backend blocker

Read-only cPanel metadata inspection found the existing application database. Its schema-only dump contains **zero application tables** and no INSERT statements. No school rows were requested and no database was created, imported, migrated, reset or granted new privileges. This inspection does not validate the application database credentials or a PHP application connection.

Read-only evidence: `storage/deployments/20261118T091444Z-backend-readonly/readiness.json` and its private schema response. The PHP-version UAPI request was refused, so hosted PHP/extensions remain unverified. `/api` was not deployed.

`api/database/CanonicalMigrator.php` and the documented canonical runner deliberately require CLI, APP_ENV=local, the synthetic checkpoint marker and a local database name. Do not disable those guards or send the retired web migration scripts to hosting. A separately implemented and verified hosted initialization path is needed before creating the application schema. Preserve the existing empty schema and fail closed if it gains tables in the meantime. Hosted PHP/extensions, private storage outside document roots, runtime configuration, schema identity, disabled provider behavior and protected synthetic test accounts must be verified before API activation.

The last complete regression gate remains historically BLOCKED_NPM_AUDIT, with 20 continuations NOT_RUN; it was not rerun or waived for this visual frontend publication. The prior supervisor-attributed 16/16 header transport result remains a stubbed-fetch result, not hosted persistence proof. Existing landing-page marketing statements and displayed demonstration credentials do not establish working integrations or actual accounts.

Finance, payroll and messaging business workflows were not implemented, tested or activated by this deployment. The frontend includes existing presentation/routes, but no hosted backend/provider or transaction capability was enabled. Do not enter real school information or expect sign-in to work yet.
