# Hosted initialization contract

This checkpoint contains a non-mutating signed-admission preflight and a separate one-shot empty-target executor. Neither component connects by itself, loads hosted credentials, activates the API, sends email/SMS, deploys files or relaxes the local-only guards in `CanonicalMigrator.php`.

`api/database/HostedInitializationPreflightCandidate.php` requires a short-lived Ed25519-signed admission that pins:

- the authenticated operator and authentication-receipt digest;
- the exact database/server identity and a fresh empty-schema snapshot;
- the immutable canonical manifest, baseline, migration count and a reviewed provider-disable guard;
- PHP extensions, database privileges and private/public storage-root identities;
- disabled providers, nontransactional DDL, advisory-lock-and-recheck concurrency and no automatic retry/rollback;
- retained ledger plus restore-to-a-new-empty-target recovery evidence after partial DDL.

The preflight reads current schema identity, grants and storage facts and refuses drift. It returns `execution_authorized=false`; execution is available only through `HostedCanonicalMigrator`, which rechecks the signed admission and empty schema under an advisory lock, writes a private STARTED receipt, records each migration step and refuses replay. The source policy tests and executor rehearsal use only generated signing keys and a fresh allowlisted synthetic database.

## Unresolved owner decisions

1. The current canonical manifest creates tables for finance, payroll and messaging even though those business/provider modules remain excluded. Every admission must explicitly pin `schema-presence-only-no-activation`; schema presence never enables those modules.
2. `ProviderDisableGuard.php` is hash-pinned by the admission and rechecked before and after execution. Finance, payroll and messaging must remain disabled for this release scope.
3. A real staging run still requires an approved short-lived operator signing key, authentication receipt, exact staging database privilege grant and reviewed private/public storage paths.
4. Partial DDL is never retried or automatically rolled back. Preserve the ledger and receipts, then recover into a new empty target from separately verified evidence.
5. Local rehearsal does not authorize hosted upload, staging activation or production deployment. Those are separate release decisions with their own rollback and post-activation evidence.
