"""Publish only after current acceptance; preserve all earlier reports and receipts."""
from pathlib import Path
import datetime,hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();action=sys.argv[2];label=sys.argv[3]if len(sys.argv)>3 else'checkpoint7-final'
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
if not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid evidence label')
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,data):
    with p.open('x',encoding='utf-8')as f:
        if isinstance(data,str):f.write(data)
        else:json.dump(data,f,indent=2)
def execute(command):
    r=subprocess.run(command,cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
    if r.returncode:raise SystemExit('Read-only verification failed')
    return r.stdout
prefix=root/'docs/audits/2026-11-12-CHECKPOINT-7'
if action=='retention':
 previous=read(root/'storage/checkpoints/20261112T191332Z/retained-volumes-final.json')['checkpoints'];first=read(run/'batch-provenance.json')['batch_start_run'];rows=[]
 for identifier in [r['checkpoint']for r in previous]+[first,run.name]:
  command=['docker','volume','ls','-q','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()];volumes=execute(command).split();containers=execute(['docker','ps','-aq','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]).split()
  rows.append({'checkpoint':identifier,'command':command,'volumes':volumes,'containers':containers,'passed':len(volumes)==1 and not containers})
 record={'passed':len(rows)==16 and all(r['passed']for r in rows),'checkpoints':rows,'scope':'Only the two named batch projects stopped without --volumes; all sixteen checkpoint volumes and their clone schemas retained'}
 write(run/'retained-volumes-final.json',record)
 if not record['passed']:raise SystemExit('Retention or teardown failed')
 print('All sixteen checkpoint volumes retained; both batch projects stopped')
elif action=='report':
 gate=read(run/'gates'/(label+'.json'));retained=read(run/'retained-volumes-final.json')
 if gate['status']!='PASS'or not retained['passed']:raise SystemExit('Acceptance and retained teardown required')
 runtime=read(run/(label+'-runtime.json'));schema=read(run/(label+'-schema.json'));first=root/'storage/checkpoints'/read(run/'batch-provenance.json')['batch_start_run'];legacy=Path(read(first/'legacy-provenance.json')['run_root'])
 write(Path(str(prefix)+'-VERIFICATION.json'),{'checkpoint':'7','status':'PASS','scope':gate['scope'],'evidence_root':run.relative_to(root).as_posix(),'legacy_evidence_root':str(legacy),'gate':gate,'runtime':runtime,'actual_default_schema':schema,'retention':retained,'local_unique_constraint_applied':True,'real_school_reconciliation_applied':False,'release_ready':False,'deployed':False})
 report=f"""# Academixy checkpoint 7: local grade reconciliation and database constraint

The named synthetic local batch passed. Duplicate groups were reconciled in new backed-up clones, and the unique grade key is active both in upgraded clones and the fresh default canonical schema. The original compatibility database, all earlier checkpoint volumes, original rows in immutable journal snapshots and verified logical backups remain retained. No real-school data, production configuration, finance/payroll/messaging implementation or deployment was changed. This is not whole-product launch readiness.

## Implemented result

Two immutable canonical successors extend the existing seven-entry chain: `20261112_grade_archive` creates append-only reconciliation history; `20261112_grade_identity` installs `uq_grades_school_exam_student(school_id, exam_id, student_id)` and grade ownership/exam-context triggers. All seven original entries/files, their dependency checksums and the baseline contract are preserved. The new files are explicitly marked -text in .gitattributes, with actual git check-attr evidence, to preserve exact ledger checksums across Windows checkout. The default chain now has nine versions and one additional journal table (119 canonical tables before the checkpoint marker, 120 with it).

The identity successor checks for unresolved duplicates and invalid exam context before its DDL. It never chooses, rewrites or deletes scores. Non-null exam identities are unique; independent NULL-exam assessments remain valid separate rows. The ownership triggers reject mismatched school references and exam subject/class or stored marks outside the exam total. API role checks, decimal validation and derived calculations continue to apply separately.

`GradeReconciler.php` is a private offline clone workflow. It requires a local synthetic marker, a new ck7 clone namespace, a verified full backup, explicit reviewer/reason/keeper decisions for every conflict, the exact target/schema/full-grade snapshot, a separate reviewed plan SHA and a shared migration lock. Foreign-key dependants are refused until relationship handling is reviewed. The transaction retains all original group rows and exact before/after hashes in `grade_reconciliations`, preserves the keeper primary key, applies only explicitly requested calculation normalization, and removes explicitly superseded copies from the active grades table after journaling. Any plan or injected DML failure rolls back the entire transaction. Journal UPDATE and DELETE are rejected by database triggers. A repeated applied plan is refused without repeating data changes.

The CLI prepares an on-disk plan and rereads that exact file for apply. It requires the separate expected SHA, confines artifacts to private checkpoint7 runtime paths, never overwrites a prior receipt, and retains refused attempts. It is not an HTTP administration or grade-delete endpoint. See `docs/GRADE_RECONCILIATION.md` for the operator workflow and versioned assertion mapping.

## What was reconciled

The untouched legacy compatibility source was backed up and restored to a newly created clone. A second clearly labelled synthetic group was added only in that clone, then a new full pinned original-state backup was made before any reconciliation.

| Explicit synthetic decision | At reconciliation commit | Preserved evidence |
|---|---|---|
| Competing fixture scores 11 and 22 | Keep the explicitly selected score-11 row and its ID; archive the competing copy | Both complete original rows and checksums, keeper after-state, rationale and backup SHA |
| Two fixture copies of 60 out of 80 with forged 100 percent/A | Keep the explicitly selected row and ID, normalize to 75 percent/B, archive the other copy | Both forged originals, exact corrected after-state and the explicit normalization decision |

Two superseded copies left the active table; all four original member snapshots remain in the journal and the pinned full backup. No selection rule based on newest/oldest IDs or equal scores is offered for real data. These decisions are fixture-specific rehearsal choices, not academic judgments about real learners. A later shared-writer test edits the retained score-11 row to 12, preserving the immutable historical decision; a separate concurrent raw-SQL test adds one new valid result. Thus the reconciliation receipt describes its commit point, while later current rows reflect those explicit subsequent tests. The separate CLI clone demonstrates the same two decisions without those subsequent edits.

Restoration of both the complete pre-reconciliation state and complete constrained/history state into separate empty schemas passed, including row hashes, schema/trigger signatures and every foreign-key relationship. Original source rows remained byte-identical throughout. Partial-DDL and refused-upgrade clones remain retained rather than being reset or repaired in place.

## Regression and safety evidence

Final constrained evidence: `{run.relative_to(root).as_posix()}`. Frozen compatibility and clone/CLI evidence: `{first.relative_to(root).as_posix()}`; its unchanged run is nested under `legacy-source/storage/checkpoints/{first.name}`. Numbered command receipts contain actual commands, exits, durations and raw logs. Starting dirty source bytes, complete non-secret archives, frozen source checksums, final API/image hashes and the entire frontend asset graph are retained. Acceptance is `gates/{label}.json`; exact final source/teardown handoff is `final-handoff.json`.

The unchanged starting source runs the complete prior checkpoint-6 regression chain on the original seven-version schema. The current source independently runs the complete regression chain on a fresh default nine-version schema. Legacy cases that deliberately require impossible duplicate rows are not disabled: their original versions run unchanged in the frozen lane, and their constrained versions assert named-key duplicate rejection, one editable keeper, correct API conflicts and atomic invalid batches. The eight original temporary-table integrity cases are retained in the frozen lane; the constrained lane uses eight actual canonical-index/ownership checks with SQL rollback/readback. The exact canonical table and migration count assertions change from 118/7 to 119/9. No compiler, lint, browser error guard, role check or persistence assertion was suppressed.

| Gate | Result |
|---|---|
| Full unchanged legacy compatibility chain | Pass, original seven-version source |
| Full current constrained chain | Pass, all nine canonical versions active |
| Application/tooling/preserved-test TypeScript | Zero errors |
| PHP syntax / production build | 102 runtime PHP files pass; build passes |
| Lint / fresh locked dependency audit | Zero errors, 21 retained warnings / zero advisories |
| Original core assertions / stages | 213/213 / 17 |
| Security / module isolation / Apache | 193 / 24 / 20 pass |
| Storage / migration and recovery | 29 / 19 pass |
| Navigation / user-room SQL / malformed JSON | 24 / 30 / 3 pass |
| Original browser suite | 108 pass across Chromium, Firefox, WebKit; no skipped/flaky tests |
| Lifecycle / role / nonfinancial actions / profile browser | 9 / 1 / 12 / 4 pass |
| Photo API/browser/failure/recovery | 20 / 9 / 1 / 1 pass |
| Archive / exclusive evidence guards / event readiness | 1 / 3 / 3 pass |
| Shared-resource components / browser SQL | 33 / 18 pass |
| Admission/exam API / modal / browser SQL | 13 / 57 / 27 pass |
| Legacy-grade API / constrained SQL / browser SQL | 22 / 8 / 12 pass |
| Clone reconciliation, migration, concurrency and recovery | 34/34 |
| Separate CLI-process plan/refusal/exact-file apply | 3/3 |
| Clone/compatibility coordinated restart | 3/3, ten named schemas from the latest rehearsal |
| Fresh constrained default database coordinated restart | 2/2 |

The first 32-case clone rehearsal also passed and is retained. Two additional checks verify unrelated-table preservation and continued shared-writer editing of the keeper; the full 34-case rehearsal repeats on new clones. Neither earlier successful nor intentionally refused/FAILED-DDL evidence is overwritten. The CLI includes a deliberately refused wrong-SHA attempt with its own durable failure receipt.

The rehearsal tests changed plans, wrong targets, production-style scope, backup tampering, missing decisions, wrong keepers, schema drift, unrelated-row drift, concurrent migration locks, unapproved normalization, an injected failure after both journaling and deletion, repeated apply, history mutation and incoming references. It tests real concurrent SQL processes bypassing the API: exactly one result persists, the competing insert is rejected by the database key, and key-changing collisions/forged ownership are rejected. Unreconciled or invalid data refuses DDL without changing scores. An injected post-DDL interruption leaves the index visible and a FAILED marker, refuses automatic retry, and recovers through another empty clone. DDL is never called transactional rollback.

Coordinated restart snapshots prove exact whole-table row hashes and schema/trigger signatures survive an actual database restart. The latest rehearsal snapshots the untouched main compatibility database plus nine named clone/recovery/CLI schemas. Accepted unique indexes and immutable history remain enforced; deliberately failed migration markers remain unchanged. Older rehearsal namespaces are retained in the same volume but are not individually included in that latest ten-schema restart snapshot.

Preserved mail/capture and contacts/payroll metadata probes remain regression checks only, not excluded-module implementation or provider-delivery acceptance. Integration persistence is real MariaDB through the actual Apache/PHP/compiled Vite stack; no core database persistence is mocked. Canonical images use normally reused locked layers, with no CachedRunner substitution or new cold-build claim. The full served graph and all 102 API PHP files match current sources. Runtime: Node {runtime['node']}, Playwright {runtime['playwright']}, Chromium {runtime['browsers']['chromium']['version']}, Firefox {runtime['browsers']['firefox']['version']}, WebKit {runtime['browsers']['webkit']['version']}.

## Commands and operator readback

```text
python <frozen-source>/scripts/checkpoint6/regress.py <frozen-source>/storage/checkpoints/{first.name}
python scripts/checkpoint7/upgrade.py {first.relative_to(root).as_posix()}
python scripts/checkpoint7/upgrade.py {first.relative_to(root).as_posix()} cli
python scripts/checkpoint7/restart.py {first.relative_to(root).as_posix()} compat
python scripts/checkpoint6/regress.py {run.relative_to(root).as_posix()}
python scripts/checkpoint7/restart.py {run.relative_to(root).as_posix()} constrained
npm audit --json
python scripts/checkpoint7/proof.py {run.relative_to(root).as_posix()} {label}
python scripts/checkpoint3c/asset-proof.py {run.relative_to(root).as_posix()} {label}-assets.json
python scripts/checkpoint7/gate.py {run.relative_to(root).as_posix()} phase3a-1 {label}
```

Use a new unused UTC checkpoint directory for a fresh run, prepare generated synthetic secrets with the existing prepare helper, build the canonical images and run the full current regression driver. Do not reseed retained completed databases. The two batch projects use distinct namespaces/volumes and loopback ports 8095 (frozen compatibility) and 8096 (constrained default); tests use the actual 8095 Apache listener inside their own network namespaces. All sixteen checkpoint volumes, logical backups, plans, refused receipts and rehearsal schemas remain. Both named batch projects are stopped without --volumes. Private runtime/secrets/backup artifacts must stay out of repository publication.

## Remaining scope

This closes the local duplicate-reconciliation/constraint evidence gap for the named synthetic rehearsal. It does not select real-school scores, provide a live correction/archive UI, deploy migrations, settle academic policy, establish privacy/retention approval, test every role/action, or certify whole-product readiness. The dormant grade delete method remains unrouted. Concurrent independent edit conflicts, cross-exam lock contention/retry behavior, grade code aliases, changed exam totals, moved students, non-exam rubrics and broader action coverage remain in the backlog. Earlier exclusions and missing features remain visible. No real-school database or production service was connected, changed or deployed.
"""
 write(Path(str(prefix)+'.md'),report)
 write(Path(str(prefix)+'-BACKLOG.md'),"""# Checkpoint 7 ordered backlog

| Priority | Exact files / work | Acceptance criteria |
|---|---|---|
| P0 before any real-data or release use | api/services/GradeReconciler.php; scripts/checkpoint7/reconcile.php; docs/GRADE_RECONCILIATION.md | Obtain actual school-authoritative score decisions, reviewer identity/permissions, private backup and retention/access policy. Rehearse the exact target under exclusive maintenance and stale-plan checks. Local synthetic approval is not real-data or deployment authority. |
| P0 | docs/audits/2026-11-12-CHECKPOINT-3C-ACTION-COVERAGE.json; src/pages; api/routes/api.php | Continue exact role/API/payload/SQL/reload acceptance for remaining launch-critical partial/broken/untested actions. No whole-product readiness from the grade batch. |
| P0 decision, implementation excluded | src/pages/AccountingLedger.tsx; FeeStructures.tsx; Invoices.tsx; Payments.tsx; Payroll.tsx; BulkMessaging.tsx; src/pages/Communications; corresponding controllers | Decide launch visibility/exclusions; known invoice-void handler remains missing. Finance/payroll/messaging implementation and provider delivery stay excluded. |
| P1 | api/controllers/GradeController.php::destroy; api/services/GradeReconciler.php; grade_reconciliations | Define the live non-destructive correction/archive lifecycle, privacy, journal read access and history UI. The dormant delete method remains unregistered; do not expose its missing-status implementation. Do not repurpose clone-only reconciliation as a production action. |
| P1 | api/services/ExamGradeWriter.php; api/controllers/ExamController.php; GradeController.php; src/pages/Grades.tsx | Cross-exam lock ordering and deadlock retries, optimistic independent-editor conflicts, numeric/code aliases, publication policy, changed totals, moved students, score clearing and non-exam/rubric rules. Verify complete teacher/family browser matrix. |
| P1 | api/setup/seed-production.php; api/setup/seed.php; future grade imports/jobs | Keep retired seed paths disabled. Every future writer must honor server calculations, ownership, history requirements and the active database key. Constraint errors must be handled truthfully. |
| P1 | api/controllers/AdmissionController.php; src/components/core/AdmissionActions.tsx | Terminal state rules across interview/update/delete and class placement remain separately scoped. Current status/enrollment serialization stays protected. |
| P1 | src/components/core/ResourcePage.tsx; AdmissionActions.tsx; ExamMarks.tsx; api/index.php | Server request idempotency for ambiguous transport failures and broader identity/role/action acceptance. |
| P1 | src/components/settings/UserAccountSettings.tsx; api/controllers/UploadController.php | Legacy photo recovery, orientation/removal policy, quota races and process-crash orphan handling remain. |
| P1/P2 | src/pages/developer/AutomatedTestDashboard.tsx; six excluded hook warnings; fourteen Fast Refresh warnings | Scoped lifecycle review and compatible export separation with unchanged checks; no suppression or activation of excluded operations. |
| P1 before release | docker/checkpoint/Dockerfile; deployment-specific Apache/PHP/storage configuration | CI/cold-build repetition, authorized staging backup/restore, maintenance/runbook rehearsal and exact target runtime proof. No deployment or launch acceptance inferred from local tests. |

Closed locally: append-only original grade snapshots; versioned explicit keeper/calculation decisions; whole-plan DML rollback; superseded-copy archival; keeper identity preservation; canonical unique and ownership constraints; direct-SQL collision protection; stale/tampered plan refusal; partial-DDL failure/recovery; original and constrained restore; coordinated restart durability; unchanged legacy and full constrained-schema regressions. Next recommended batch: live correction/archive policy and UI design plus remaining nonfinancial action acceptance, without real-data mutation or deployment.
""")
 print('Published checkpoint 7 report, verification and backlog')
elif action=='manifest':
    before=read(run/'batch-starting-state.json')['source_sha256'];paths=execute(['git','ls-files','-co','--exclude-standard']).splitlines()
    extra=[Path(str(prefix)+'-CHANGED-FILES.json').relative_to(root).as_posix(),Path(str(prefix)+'-CHANGED-FILES.md').relative_to(root).as_posix()]
    changes=[]
    for p in sorted(set(paths)|set(before)):
        if p in extra or p.startswith(('storage/','config/'))or '.env'in Path(p).name or '__pycache__'in p or p.endswith('.pyc'):continue
        after=sha(root/p)if(root/p).is_file()else None
        if before.get(p)!=after:changes.append({'file':p,'before_sha256':before.get(p),'after_sha256':after,'change':'added'if p not in before else'deleted'if after is None else'modified'})
    record={'scope':'Compared with preserved dirty starting bytes, not HEAD; private files, storage and Python caches excluded','count':len(changes),'changes':changes,'additional_generated_files':extra}
    write(run/'changed-files-final.json',record);write(root/extra[0],record)
    write(root/extra[1],'# Checkpoint 7 changed files\n\nExact before/after hashes are in the JSON companion. All earlier work is preserved and excluded from attribution. The two generated manifest files are listed separately to avoid recursive self-hashing.\n\n'+'\n'.join('- '+r['change']+': '+r['file']for r in changes)+'\n')
    print(str(len(changes)+2)+' changed files including generated manifests')
elif action=='handoff':
    manifest=read(run/'changed-files-final.json');before=read(run/'batch-starting-state.json')['source_sha256'];allowed={'.gitattributes','.dockerignore','docker/checkpoint/Dockerfile','api/database/canonical-manifest.json','api/services/GradeIntegrity.php','scripts/checkpoint2/migration-tests.php','scripts/checkpoint3/contracts.mjs','scripts/checkpoint5/fixtures.php','scripts/checkpoint5/api.mjs','scripts/checkpoint6/api.mjs','scripts/checkpoint6/integrity.php'}
    protected={p:h for p,h in before.items()if p not in allowed and '__pycache__'not in p and not p.endswith('.pyc')}
    checks={'gate_pass':read(run/'gates'/(label+'.json'))['status']=='PASS','retained_teardown':read(run/'retained-volumes-final.json')['passed'],'manifest_current':all(sha(root/c['file'])==c['after_sha256']if c['after_sha256']else not(root/c['file']).exists()for c in manifest['changes']),'all_other_starting_files_unchanged':all((root/p).is_file()and sha(root/p)==h for p,h in protected.items())}
    for name in ['api','image']:
        proof=read(run/(label+'-'+name+'-source-proof.json'));checks[name+'_current']=proof['matched']and all(sha(root/p)==h for p,h in proof['host_sha256'].items())
    checks['no_current_project_containers']=not execute(['docker','ps','-aq','--filter','label=com.docker.compose.project=academixy-checkpoint-'+run.name.lower()]).strip()
    r=subprocess.run(['git','diff','--check'],cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace');write(run/'final-diff-check.log',r.stdout+r.stderr);checks['diff_check']=r.returncode==0
    record={'status':'PASS'if all(checks.values())else'FAIL','at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'checks':checks,'protected_files':len(protected),'changed_files':manifest['count']+2,'generated_manifest_sha256':{p:sha(root/p)for p in manifest['additional_generated_files']},'release_ready':False,'deployed':False}
    write(run/'final-handoff.json',record);print(json.dumps(record,indent=2))
    if record['status']!='PASS':raise SystemExit(1)
else:raise SystemExit('Unknown action')
