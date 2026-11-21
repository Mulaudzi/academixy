# Local grade reconciliation and canonical identity constraint

This workflow is supported only in explicitly marked synthetic checkpoint clones. It does not authorize real-school reconciliation or production migration. The original database remains intact; all demonstrated repairs occur in newly restored clones. No HTTP reconciliation endpoint is exposed.

## Data contract

Canonical migration `20261112_grade_archive` adds `grade_reconciliations`. Each decision retains full original JSON rows, original checksums, source-backup SHA, reviewer label, reason, selected keeper ID, exact after-state and timestamp. UPDATE and DELETE of journal entries are rejected by database triggers. The keeper keeps its existing primary key; explicitly superseded copies leave the active grades table only after their original rows are archived in the same transaction. Grade lists and reports naturally read the surviving active row; historical evidence remains separate and immutable.

`20261112_grade_identity` refuses unresolved duplicate groups and invalid exam context before installing `uq_grades_school_exam_student(school_id, exam_id, student_id)`. NULL exam IDs remain distinct independent assessments. Ownership triggers reject cross-school references and mismatched exam subject/class or stored marks outside the exam range. These rules supplement existing API permissions and numeric precision checks; they do not replace authentication or define a new academic rubric.

The first seven migration entries/files and baseline contract remain immutable. Two successors are appended in explicit manifest order. On a clean synthetic database all nine versions run normally. A legacy database with duplicates needs the archive successor first, an explicit reviewed reconciliation, and then the identity successor. Failed/partial DDL is not transactionally rolled back: canonical FAILED markers prohibit automatic retry. Restore to a different empty isolated schema or use a separately reviewed successor.

## Local operator steps

1. Create a new isolated clone with `CanonicalBackup::restore`, from a verified full logical backup. Never reset or replace the source database. The clone name must match `academixy_local_ck7...`, and its checkpoint marker must match the active synthetic run.
2. Apply only the canonical prefix ending in `20261112_grade_archive` to that clone. Save a full pre-reconciliation backup and record its exact checksum. Grade rows must still match that backup.
3. Inspect every duplicate and supply explicit keeper IDs and reasons. The tool does not infer truth from newest/oldest IDs or automatically deduplicate equal scores. The checkpoint's choices of fixture score 11 versus 22 and normalization of forged 60/80 calculations are synthetic rehearsal decisions only.
4. Prepare a private decisions file under `/runtime/checkpoint7-*.json`, containing `reviewer` and `decisions`. Each decision requires integer `school_id`, `exam_id`, `student_id`, `keeper_id`, a nonempty `reason` and explicit boolean `normalize_calculation`. Every current conflict group must be covered exactly once. Without explicit normalization, a keeper with an incorrect derived calculation is refused.
5. Run the CLI inside the scoped initializer container with the local generated secrets, not a host production environment:

```text
php /opt/checkpoint7/reconcile.php plan <clone-db> /runtime/checkpoint7-<nonce>-original.json /runtime/checkpoint7-<nonce>-decisions.json /runtime/checkpoint7-<nonce>-plan.json
php /opt/checkpoint7/reconcile.php apply <clone-db> /runtime/checkpoint7-<nonce>-original.json /runtime/checkpoint7-<nonce>-plan.json <separately-reviewed-plan-sha256> /runtime/checkpoint7-<nonce>-receipt.json
```

The apply command rereads the plan from disk. It requires the separate expected SHA, exact target/run identity, unchanged schema, unchanged complete grade snapshot, matching backup and exact conflict membership. Existing receipt files are never overwritten. Refused attempts get separate failure receipts. A shared migration lock and grade/exam row locks protect the transaction. Incoming foreign-key references to grades are refused until reference handling is explicitly reviewed.

6. Inspect the receipt and immutable journal, rerun preflight, and apply the final canonical successor in exclusive maintenance. API traffic is not pointed at these clones. Application locks alone cannot serialize arbitrary external SQL between reconciliation and DDL; the final migration independently refuses new conflicts. Never relax checks or delete offending rows just to install the index.
7. Verify direct INSERT/UPDATE collision rejection, ownership guards, API operations and restart persistence. Rehearse both original-state and constrained-state restore into separate empty schemas. Keep the original backups, decision files, refused attempts and partial-DDL clones private.

## Verification across schema versions

The unchanged starting source is frozen for a complete seven-version compatibility run. The default new source is separately tested using the full nine-version schema. No index is disabled on the canonical database to seed obsolete bad states.

| Previous legacy invariant | Seven-version lane | Nine-version lane |
|---|---|---|
| Two active rows for one exam/student are ambiguous | Exact original fixture and API 409 assertions | Real duplicate fixture INSERT must fail on the named unique key; the one survivor remains editable |
| Generic creation must not overwrite an existing result | Existing 409 and SQL assertions | Same 409 and SQL assertions |
| Generic editing of an ambiguous group must refuse | Exact original two-row 409 check | One active result can be edited with the same ID and correct derived values |
| Invalid later batch input must not partially persist | Original historical-conflict atomicity check | Repeated later student causes atomic 422 with unchanged SQL |
| Preflight must report unresolved conflict | Original BLOCKED report | Exact index metadata, ENFORCED status, no duplicate or invalid-context rows |
| Candidate constraint experiments | Original eight temporary-table checks unchanged | Eight real canonical-index and ownership probes with complete rollback/readback |

The canonical table count increases by one journal table, and migration count increases from seven to nine. Their exact test expectations are updated accordingly. All other original assertions remain in place. The compatibility source and all historical evidence remain byte-preserved.

## Boundaries

This is an offline clone workflow, not a live correction/archive UI. Normal later edits may change an active keeper; they must not rewrite the historical reconciliation snapshot. Arbitrary database administrators can alter schema and permissions; the local CLI is not a protection against a malicious server owner. Business approval, real academic score selection, publication rules, optimistic edit conflicts, non-exam assessment policy and any future production maintenance require separate review. Finance, payroll and messaging implementation and deployment remain excluded.
