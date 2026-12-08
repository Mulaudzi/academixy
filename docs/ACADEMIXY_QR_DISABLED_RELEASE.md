# Academixy QR backend release preparation

Scope: Academixy backend only, default-off. Candidate is the scoped working diff from `c0e5695` on `codex/release-reconciliation-20261121`. Last retained Academixy backend receipt `20261125T123718Z-central-auth-backend/deployment-state.json` verifies the schema through `20261124_central_identity` (position 23). It does not establish the current live prefix. The two subsequent positions are school roles (24) and Invoices (25). Obtain a schema-only exact hosted ledger readback before treating this as a 25→29 release.

| Runtime file | Candidate SHA-256 |
|---|---|
| `api/index.php` | `ded42d693de7f5f03ffbae0dfd8e9b6b8d26d72ba468fb1e8173558d07c95880` |
| `api/routes/api.php` | `9935e3029e9095c1f1c6254a1890f207fde6fb5f4f8c52a4a911894786fa2775` |
| `api/middleware/AuthMiddleware.php` | `26a4248703dee169df9372f4cddcc5484ed041732f725731a68d51698583522a` |
| `api/controllers/CentralAuthController.php` | `73e20ff31a57cf0c3b99d5efb3843c6562a1dae1b9f6a253914b0773034f8d5d` |
| `api/services/SchoolAuthorityInspection.php` | `6a2723637102c9884120feffbbf27a2671c889457770326e211caa4838c0d744` |
| `api/services/SchoolAuthorityConsent.php` | `416031f82b7cac3cdf649f02648b14b0dbe5e4318865b4f1eb241de2003262fd` |
| `api/database/canonical-manifest.json` | `c270c353390fcc9ffbe9e2bb20032c31b79ddb55346d1072dbc6bece79bdbf69` |

For an exact verified 25-prefix, apply only the four pinned PHP migrations, in order:

1. `20261126_school_authority` — `9b0e6ab22d95391dcae8a8efe62e450f4b482f948b70a8a0799e543bf108a3d7`
2. `20261126_school_authority_invalidation` — `a48041d588b5f752ff03019b0d84c72f3a8313aa6ae97d9286891eeca7db7303`
3. `20261126_school_authority_consent` — `45e6482c1ab7901dd3f8fa35459be19846976a3b48ceb21d88433d173a8d21d4`
4. `20261126_school_authority_version_history` — `eea3c4e62f6e2ef0517b85448954eccacf7143998ec4d6bd0d1201019bcdf0f1`

If readback returns position 23, stop the QR-only migration package. Request separate approval for the two prerequisites as a disabled schema-only batch, or review a QR-only successor chain. Do not mark missing steps applied. The old Central Auth deployment script is pinned to 12→23 and backs up a different affected-table list. It is precedent for signed admission, strict HTTPS, and entry-file restoration, not an executable QR release runner.

## Hosted sequence

1. Use the separately authorized Academixy account and strict hostname-valid HTTPS. Verify exact document root and protected environment pointer. Capture the existing runtime checksums, canonical ledger/status and trigger and table inventories. Stage an exact-path manifest against that readback and reject drift from the reviewed baseline.
2. Keep `SCHOOL_AUTHORITY_QR_ENABLED=false` and `SCHOOL_AUTHORITY_QR_CONSENT_ENABLED=false` in the private backend environment. Back up original deployment bytes outside the web root. Obtain a protected, checksummed schema/data backup and a restore verification receipt, including the school/role tables and trigger definitions. Verify hosted CREATE/ALTER/TRIGGER privileges with scoped readback. Run only an approved and rehearsed one-use admission or a hosting database operator using the exact pinned prefix.
3. Verify all 29 ordered schema receipts, trigger inventory and runtime hashes. Publish internal service dependencies before the route/front controller. Verify the disabled endpoints return 503 with no-store and that ordinary Central signup/start and the public portal remain healthy. Keep the release disabled if any readback is uncertain.
4. For the separately activated pilot, provision two distinct backend credentials. QR owns the raw inspection bearer under `ACADEMIXY_AUTHORIZATION_TOKEN` and Academixy stores only `SCHOOL_AUTHORITY_QR_TOKEN_SHA256`. The Academixy-to-QR registry/issuance credential has separate scope and protected custody. Both integrations bind the exact QR client identifier. A designated school owner/admin signs in through Central Auth, consents for the exact school and operations, and verifies via the protected registry workflow. No impersonation or reuse of disposable fixture identities.
5. Roll back by closing grant ingress, disabling flags and restoring verified code bytes while retaining additive schema and evidence. Never drop production authority records to complete rollback. If an activation ever occurred, revoke affected grants and leave older versions revoked before resuming.

Evidence before hosted work: all seven listed release hashes currently match local bytes, all four migrations match the manifest, 29-version isolated apply/replay, 42 focused checks, 9 joint loopback checks, and 10 full isolated Central-browser-to-QR checks. No hosted preflight, backup, deployment, or pilot consent was executed for this package.

## Hosted update, 26 November 2026

The live ledger readback confirmed exact position 23 and disabled QR and Invoices. The six-migration candidate overlay is recorded in `storage/deployments/qr-hosted-preflight-4889d07b9491a642/disabled-overlay-491a0cc8/manifest.json`. The source-only hashes above describe the earlier branch candidate. The overlay manifest pins the actual bytes prepared from verified hosted originals.

A production snapshot of 126 InnoDB tables (357,304 bytes) was saved outside the document root. The original dump SHA-256 is `773c9c2765677c62a6d9757541a17c8e0a48d0078e8899bfd6b68f4bdedf682c`. See `storage/deployments/qr-hosted-backup-75b0a01fb3da26ca/backup.json`.

Restore attempt one stopped during scope checks, before importing. Attempt two reached the isolated target and stopped on MariaDB `1227 / 42000` at dump line 594. The private error identified a stored-object definer requiring the `SET USER` privilege. The attempt retained the original untouched dump, its exact status file, and the partial isolated database. Both temporary accounts and scheduler jobs were removed and verified. No production migrations or backend deployment occurred.

The restore was subsequently verified without expanding database privileges. The checked original dump remains unchanged. A separate on-host copy stripped only executable trigger definer clauses so the 32 restored triggers use the temporary database owner's authority. The isolated restore verified all 126 tables, 32 trigger owners, and the exact 23-version migration ledger. The temporary restore user and scheduler job were removed. This establishes a reproducible recovery procedure that maps trigger ownership to the authorized target owner. It does not establish that an unprivileged account can restore arbitrary original definers unchanged. Evidence: `storage/deployments/qr-hosted-restore-b32e7e37998ee24c/restore.json`.

The first release execution stopped before DDL because CLI treated the private working directory as the document root. Its receipts remain in `storage/deployments/qr-hosted-release-f42f50dfa3d1b811/`. A new read-only run confirmed the exact original ledger, flags and deployed bytes still matched. The corrected execution set the real public document root and completed migrations 24–29 with the verified disabled 13-file overlay. The exact completed receipt and independent public/readback checks are in `storage/deployments/qr-hosted-release-712b31f3da9fee5e/`. Both QR routes returned HTTP 503 and no-store, while the portal and Central Auth start continued to respond. Temporary scheduler cleanup was verified. No QR grant or workload credential was activated.
