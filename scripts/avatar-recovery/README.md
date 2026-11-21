# Avatar commit recovery tests

Use only newly prepared, marked synthetic Docker checkpoints and the local
`desktop-linux` named-pipe engine. No production configuration or providers.
Run `scripts/storage-recovery/run.py <run> fixtures` once, then
`python scripts/avatar-recovery/run.py <run> negative` against the old source,
or `fixed` and `browser` against a new repaired-source snapshot/build.
Each action requires a fresh private output/control directory; never replay it.
Use a separate fresh checkpoint for the unchanged full continuation verifier.

The real MariaDB proxy captures the exact owned staged PNG before forwarding
COMMIT. `lost-ack` drops the real server OK and connection. `lost-ack-error`
suppresses that OK and substitutes a clearly synthetic transport ERR while
retaining the connection; the database has already committed, and its subsequent
ROLLBACK is a real no-op. `disconnect-before-commit` closes without forwarding
COMMIT. These are transport faults, not mocked database persistence or actual
database rejections. Negative tests preserve metadata/missing-file evidence and
restore only their own new synthetic committed PNG from its captured exact bytes.

The fixed API matrix verifies both ambiguous paths, conservative retained staging
after pre-forward disconnect, and confirmed normal replacement. Existing full
photo-failure tests retain the real known-rollback cleanup checks. The three-engine
compiled UI matrix uses genuine HTTP commits and independent SQL/filesystem reads;
only response delivery is controlled. Its credential-redacted traces/screenshots
remain outside the container. This adds no durable avatar idempotency guarantee.

The root CLI-only configuration worker checks local environment before connecting,
then exact database/run markers, and restores the original generated config in
`finally`. No HTTP fault endpoint exists. The host runner guards source identity
and requires at least 4 GiB free; existing document quota assertions retain their
unchanged 2 GiB precondition. Keep all logs, failed receipts, files and volumes.
