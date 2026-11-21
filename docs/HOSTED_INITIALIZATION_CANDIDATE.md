# Hosted initialization candidate - source only

This checkpoint adds a **non-mutating preflight candidate**, not a hosted initializer. It does not connect by itself, load hosted credentials, create or alter tables, create storage, activate the API, send email/SMS, deploy files or relax the local-only guards in `CanonicalMigrator.php`.

`api/database/HostedInitializationPreflightCandidate.php` requires a short-lived Ed25519-signed admission that pins:

- the authenticated operator and authentication-receipt digest;
- the exact database/server identity and a fresh empty-schema snapshot;
- the immutable canonical manifest, baseline, migration count and a reviewed provider-disable guard;
- PHP extensions, database privileges and private/public storage-root identities;
- disabled providers, nontransactional DDL, advisory-lock-and-recheck concurrency and no automatic retry/rollback;
- retained ledger plus restore-to-a-new-empty-target recovery evidence after partial DDL.

The preflight reads current schema identity, grants and storage facts and refuses drift. It returns `execution_authorized=false` and contains no migration executor. `scripts/hosted-initialization/preflight-candidate.test.php` is meaningful but currently unexecuted test source for signature tampering, admission expiry, operator role, provider mode, excluded-module policy, automatic retry and privilege-policy refusals.

## Unresolved owner decisions

1. The current canonical manifest creates tables for finance, payroll and messaging even though those business/provider modules remain excluded. The candidate currently requires an explicit `schema-presence-only-no-activation` decision; it must not infer that decision.
2. No reviewed hosted `ProviderDisableGuard.php` exists. The preflight reports a null guard hash and therefore cannot pass an admission until a real fail-closed provider adapter is separately designed and reviewed.
3. The trusted operator-signing key, authentication receipt issuer, exact hosted privilege grant and private storage path have not been approved.
4. No hosted migration executor exists. Any executor must acquire the advisory lock, recheck the signed admission and empty schema under the lock, retain step-ledger evidence, refuse automatic retry after STARTED/FAILED, and use a verified restore into a new empty target after partial DDL.
5. No hosted API/database initialization, upload, activation or deployment is authorized by this source checkpoint.
