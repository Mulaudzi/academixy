# Canonical local migrations and recovery

The canonical entry point is `api/database/CanonicalMigrator.php`, driven by `canonical-manifest.json`. This checkpoint authorizes **local synthetic execution only**. The migrator requires CLI, `APP_ENV=local`, the synthetic checkpoint marker and an `academixy_local_*` database name. These guards intentionally prevent using this runner for staging or production.

The seven immutable versions are `20261110_base`, `20261110_core`, `20261110_core_integrity`, `20261110_core_sessions`, `20261111_modules`, `20261111_tenant_integrity` and `20261112_module_identifiers`. Each pins its source bytes; transitive SQL resources and the structural baseline contract are pinned too. Never edit a version already accepted by a database. Add a reviewed successor.

The exact pinned and provenance resources have `-text` entries in `.gitattributes`. This prevents `core.autocrlf` from rewriting accepted bytes on commit/checkout. The checkpoint's Git byte proof compares filtered versus raw objects for all 16 resources without staging or committing them; all match. Preserve these attributes when adding successors. Do not normalize old migrations merely to make a checksum agree.

`canonical-provenance.json` maps the 57 additional table declarations to their existing repository sources. Existing verified core tables take precedence over conflicting legacy declarations. The module SQL contains table creation only, without demo seeds, destructive scripts or blanket replay of legacy alterations. The identifier successor adds nine nullable unique columns from existing migration declarations; it neither backfills nor overwrites data. Payroll's nullable code is included with its table contract. Schema coverage does not prove every UI/API business workflow works.

Existing databases are adopted only if all three historical core receipts and all 59 application-table definitions match the pinned baseline. Unknown tables/triggers, absent prerequisites, unknown versions, changed hashes and structural drift refuse automatic adoption. An advisory lock serializes migration work. `canonical_migration_runs` records STARTED/APPLIED/FAILED, completed steps and schema fingerprints. MariaDB DDL commits independently: **there is no transactional DDL rollback or automatic partial-run retry**.

For a new isolated checkpoint, from the repository root:

```powershell
python scripts/checkpoint/capture.py init
# Use the NEW directory printed above; do not reuse a historical run.
$checkpointRun = 'storage/checkpoints/<new UTC run directory>'
python scripts/checkpoint/prepare.py $checkpointRun
python scripts/checkpoint/run.py $checkpointRun build
python scripts/checkpoint/run.py $checkpointRun up
python scripts/checkpoint/run.py $checkpointRun fresh-smoke
python scripts/checkpoint/run.py $checkpointRun migration-tests
python scripts/checkpoint/run.py $checkpointRun canonical-upgrade
python scripts/checkpoint/run.py $checkpointRun inspect
python scripts/checkpoint/run.py $checkpointRun down
```

`up` waits for the init process to finish successfully before enabling dependent tests. Fresh bootstrap applies the full manifest before creating synthetic fixtures and its environment marker. A nonempty database without the matching marker is refused, never reset. `down` retains volumes and host artifacts; never add `--volumes`. Each action records a numbered command receipt and raw log. The ordinary web account has SELECT/INSERT/UPDATE/DELETE only; schema execution uses a separate synthetic migrator account. Actual CREATE and ALTER denial is tested.

For an existing verified **synthetic** checkpoint, first use `upgrade-main` to create a private logical backup and verify every existing row through the upgrade. `upgrade-successor` performs equivalent preservation checks including historical ledger rows when adding a later version. These are checkpoint helpers, not an unattended production migration service. Do not invoke them concurrently with tests or writers.

`CanonicalBackup.php` writes a checksummed logical JSON/SQL bundle. Recovery accepts only a new empty isolated schema, recreates actual tables/rows/triggers, verifies row and schema fingerprints and rechecks foreign relationships. It never drops or resets a target. The checkpoint's `recover-main` also restores private file bytes into a new quarantine directory, then upgrades the restored database. Recovery does **not** activate a replacement or change application configuration. Keep backups private; they contain synthetic credentials/session records even though no real school data is used.

Backup/restore proof here uses a quiescent synthetic workload. Live-consistent backup under concurrent writers, production migration authority, hosting configuration and disaster-recovery cutover remain unverified and require a separate authorized batch.

On interruption or checksum/drift refusal, retain the volume, source manifest, command logs and migration ledger. Diagnose the exact failure. Restore a verified backup into a new empty target or design a reviewed successor after inspection. Do not delete ledger entries, change accepted hashes, bypass the environment marker or reset a failed volume. Legacy web/setup/seed/migration entry points are retired before configuration access; protected API setup migration returns 403 and CLI wrappers exit 78. Original SQL and historical receipts remain available as evidence, not executable upgrade instructions.
