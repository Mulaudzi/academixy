"""Publish only after current acceptance; preserve all earlier reports and receipts."""
from pathlib import Path
import datetime,hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();action=sys.argv[2];label=sys.argv[3]if len(sys.argv)>3 else'checkpoint6-final'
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
prefix=root/'docs/audits/2026-11-12-CHECKPOINT-6'
if action=='retention':
    previous=read(root/'storage/checkpoints/20261112T175545Z/retained-volumes-final.json')['checkpoints'];rows=[]
    for identifier in [r['checkpoint']for r in previous]+['20261112T184138Z',run.name]:
        command=['docker','volume','ls','-q','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]
        volumes=execute(command).split();containers=execute(['docker','ps','-aq','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]).split()
        rows.append({'checkpoint':identifier,'command':command,'volumes':volumes,'containers':containers,'passed':len(volumes)==1 and not containers})
    record={'passed':len(rows)==14 and all(r['passed']for r in rows),'checkpoints':rows,'scope':'Only current batch down without --volumes; all fourteen checkpoint databases retained'}
    write(run/'retained-volumes-final.json',record)
    if not record['passed']:raise SystemExit('Retention or teardown failed')
    print('All fourteen checkpoint volumes retained; projects stopped')
elif action=='report':
    gate=read(run/'gates'/(label+'.json'));retained=read(run/'retained-volumes-final.json')
    if gate['status']!='PASS'or not retained['passed']:raise SystemExit('Acceptance and retained teardown required')
    runtime=read(run/(label+'-runtime.json'))
    write(Path(str(prefix)+'-VERIFICATION.json'),{'checkpoint':'6','status':'PASS','scope':gate['scope'],'evidence_root':run.relative_to(root).as_posix(),'gate':gate,'runtime':runtime,'retention':retained,'canonical_unique_constraint_applied':False,'real_duplicate_reconciliation_applied':False,'release_ready':False,'deployed':False})
    report=f"""# Academixy checkpoint 6: legacy grade writes and duplicate integrity

The named local synthetic application-writer batch passed. No deployment occurred. Finance, fees/payments, payroll and messaging implementation remain excluded. Database-wide uniqueness, reconciliation of real historical scores and whole-product launch readiness are not established.

## Implemented behavior

`api/services/ExamGradeWriter.php` supplies shared exam locking, ownership/context checks, complete batch prevalidation, decimal/range validation, derived percentage/letter calculation, safe remark handling and explicit update/insert. The previously dormant generic controller methods are now registered in `api/routes/api.php`. All three HTTP score mutation paths use this contract: `POST /grades`, `PUT /grades/{{id}}` and `POST /exams/{{id}}/marks`. Creation of an existing exam/student result returns 409 without silently overwriting it. Modal submissions retain update-or-create behavior. Both paths serialize on the same tenant-scoped exam row. Generic grade updates preserve their row identity; requests cannot move them to another student, class, subject, exam, term or year. The entire modal batch is validated before any mutation, including preexisting duplicate conflicts. Student locks use ascending student IDs across batches to reduce lock-order cycles.

The legacy writer now derives exam-linked percentage and letter from the server's exam total, and derives exam subject/class/term/year from the exam after validating supplied values. Client-supplied percentage and letter cannot override that calculation. Existing remarks survive score-only edits; explicit null can clear a remark. Invalid/oversized remarks and invalid scores fail before mutation. Non-exam assessments remain separate records because they have no exam identity; their percentage is still supplied explicitly under a validated zero-to-100 contract, with letter derived from it. This is not a newly defined assessment/rubric policy.

The generic teacher writer requires assigned class and subject, preserving the earlier generic update restriction and applying it to creation. The modal endpoint keeps its established assigned-class permission contract. Grade detail reads now resolve a student's linked student record rather than assuming user ID equals student ID; teacher detail reads enforce assigned class access. These read checks are necessary for safely returning the result of a write. `CoreScope.php` preserves booleans on the grades numeric fields so `true` cannot become the valid mark 1 before numeric validation. Other resources' flag coercion remains unchanged.

`api/services/GradeIntegrity.php` and the guarded CLI `scripts/checkpoint6/audit.php` produce a consistent read-only snapshot of duplicate groups, exact member IDs and row/group SHA256 fingerprints. Conflicting and same-content copies both require review. The report includes exam-context/range anomalies. It performs no winner selection, mutation or DDL. Its candidate composite index is `(school_id, exam_id, student_id)`; nullable exam IDs preserve independent non-exam assessments. The report is private operational evidence, not a new cross-school HTTP endpoint.

## Safe handling of existing conflicts

Conflicting legacy groups now block both the generic writer and modal writer with 409. Existing scores, remarks, metadata and row identities remain intact. No row is removed, merged, hidden or automatically selected as authoritative. Grade detail/list/report reads can still show those retained historical rows; this batch does not silently alter academic reports by choosing a winner.

The unique-index candidate was tested only on connection-local disposable temporary tables. On two conflicting copies the database refuses the index and preserves both copies. On clean synthetic data the index installs without rewriting the row, rejects a direct duplicate and permits multiple null-exam assessments. Full main-schema/table/trigger fingerprints and every main grade row are checked before and after. The candidate is not installed on canonical integration tables or registered as a canonical migration. Historical migration files, their checksums, manifest and provenance are unchanged.

The preflight remains **BLOCKED_PRESERVE_EXISTING_ROWS** on the deliberately conflicted synthetic database. A clean preflight is only a candidate: future installation needs exclusive maintenance, an approved audited reconciliation policy, fresh snapshot/version checks, a canonical successor migration, backup and recovery rehearsal. Application locks prevent new duplicates through the named runtime score routes; they cannot enforce arbitrary SQL writers, legacy seeds or future imports. This boundary is intentional and remains P0 before database-wide integrity can be claimed.

## Actual reproduction and regression evidence

Evidence root: `{run.relative_to(root).as_posix()}`. Numbered command receipts retain exact arguments, exit codes, durations and logs. The dirty initial source snapshot and full non-secret archive are preserved. Acceptance: `gates/{label}.json`; exact final source/teardown handoff: `final-handoff.json`. The byte manifest attributes only this batch against its dirty starting bytes, rather than claiming previous work from HEAD.

The first run `storage/checkpoints/20261112T184138Z` passed all preserved checkpoint-4 and checkpoint-5 regressions, then the new 22-case API suite produced three passes and 19 failures. The controller methods were not registered: generic create/update/detail requests returned 404. This implementation gap was missed in the initial source inspection. The failed command/results and source archive remain unchanged. The second run registers the validated endpoints and repeats the regression chain on a new synthetic database. It passed the 213 core checks, static/build/security/API gates and 108 browsers, then a preexisting focused profile selector failed: BrowserPersisted appeared in both header and profile panel. Its exact original source and failure remain. The only edit scopes that one assertion to the main profile panel; all SQL assertions, writes, error guards and other checks remain byte-identical. The entire focused stage is repeated as phase3c-2, followed by every remaining preserved and new suite in checkpoint6-recovery-1.json. Original full-driver invocations remain FAILED rather than being relabeled green; final acceptance combines their successful gates with the explicit complete recovery chain. Application/API bytes remain identical through recovery. The first recovery then passed all 22 new API cases and seven of eight integrity cases, but its final fingerprint assertion counted the two connection-local temporary tables exposed by this MariaDB version in SHOW TABLES. The diagnostic receipt proves that existing tables and triggers were unchanged. The corrected helper explicitly drops only its two owned TEMPORARY tables before the same exact fingerprint comparison, verifies every persistent table also matched during the experiment, and saves before/during/after hashes. All eight integrity cases are repeated as checkpoint6-integrity-2, The new browser setup then aborted before cases because its helper incorrectly expected 200 from student creation; the real endpoint correctly returned 201. That failure is preserved. The helper now requires exactly 201 for student creation and retains exact statuses elsewhere; all 12 browser cases repeat with new synthetic identities through checkpoint6-recovery-3.json. All eight integrity cases passed through checkpoint6-recovery-2.json. Earlier failed receipts and helper sources are retained; no application source or existing assertion was weakened.

A controlled archived-writer probe runs only after all regression stages have finished. It temporarily loads the exact archived pre-batch GradeController bytes into this one synthetic web container, restarts only that container and uses real Apache/MariaDB calls with dedicated synthetic exam/student identities. It uses the newly registered route table with archived controller code to reproduce the latent legacy defects; the dormant methods were not remotely reachable through those routes before this batch. It reproduces: 60 out of 80 accepts forged 100 percent/A, and repeated POST creates two persisted rows. The first supplemental attempt used a direct web restart, which failed to rejoin the database sharing its namespace, before any probe HTTP cases ran. Exact current source was restored, only the waiting helper process was stopped, and the existing coordinated restart recovered the same retained database. Its interrupted record and original helper are preserved. The successful legacy2 probe uses the repository coordinated restart before and after, stops/rejoins only its own database/init services and retains the volume. A finally block restores the exact current controller before further checks. The restored writer refuses creating/updating the reproduced duplicate group without changing either row, then stores a new clean 60/80 result as 75 percent/B. Original/replacement SHA256 values and the exact restoration receipt are retained. Passing observed-defect probe cases mean the vulnerability was reproduced; they do not describe functioning old software. No host source, school data or production service is changed by the probe.

Commands from the repository root:

```text
python scripts/checkpoint/run.py {run.relative_to(root).as_posix()} build
python scripts/checkpoint6/regress.py {run.relative_to(root).as_posix()}
python scripts/checkpoint6/recover.py {run.relative_to(root).as_posix()}
python scripts/checkpoint6/finish-regress.py {run.relative_to(root).as_posix()}
python scripts/checkpoint6/run.py {run.relative_to(root).as_posix()} browser
npm audit --json
python scripts/checkpoint6/baseline.py {run.relative_to(root).as_posix()}
python scripts/checkpoint6/proof.py {run.relative_to(root).as_posix()} {label}
python scripts/checkpoint3c/asset-proof.py {run.relative_to(root).as_posix()} {label}-assets.json
python scripts/checkpoint6/gate.py {run.relative_to(root).as_posix()} phase3a-1 {label}
python scripts/checkpoint/run.py {run.relative_to(root).as_posix()} down
```

A fresh repetition needs a new unused UTC directory in YYYYMMDDTHHMMSSZ format, `scripts/checkpoint/prepare.py` for that directory, the canonical build, then the new regression driver. Port 8095 must be free. Existing fixture markers deliberately refuse reseeding retained completed databases. Snapshot/archive capture is additionally required for the batch-specific preservation gate. The recovery invocations above record these retained failed attempts; a future successful fresh full driver does not require them. Never reset or reuse a retained database just to obtain green results.

| Check | Result |
|---|---|
| Application/tooling/preserved test TypeScript | Zero errors |
| Lint / production build | Zero errors, 21 retained warnings; build passes |
| PHP syntax | 99 API PHP files pass |
| Fresh locked dependency audit | Zero advisories |
| Original core assertions | 213/213, 17 stages |
| Security / module / Apache | 193 / 24 / 20 pass |
| Storage / migration-recovery / navigation | 29 / 19 / 24 pass |
| User-room SQL / malformed JSON | 30 / 3 pass |
| Original browsers | 108 pass across Chromium, Firefox, WebKit; no skipped/flaky |
| Lifecycle / role / action / profile checks | 9 / 1 / 12 / 4 pass |
| Photo API/browser/failure/recovery | 20 / 9 / 1 / 1 pass |
| Archive / capture guards / readiness | 1 / 3 / 3 pass |
| Shared-resource components / real browser SQL | 33 / 18 pass |
| Preserved admission/exam API / modal / browser SQL | 13 / 57 / 27 pass |
| New legacy-grade API/SQL cases | 22/22 |
| New read-only/disposable constraint cases | 8/8 |
| New compiled legacy-to-modal/Grades browser SQL | 12/12, four per engine |
| Archived-writer reproduction / restored-writer proof | 2 / 2 pass |

Preserved mail/capture and contacts/payroll metadata probes are regressions only; they do not implement excluded business logic or prove delivery. Browser checks use real persistence and inspect database rows independently; no core database persistence is mocked. All existing assertions and guards remain intact; the one profile locator is scoped to its intended panel, with an exact-byte projection check. A helper import was corrected before its stage ran; the source archive and numbered image refresh receipt retain context. Canonical build layers were reused normally; no new cold-build claim or CachedRunner fallback is made. The final gate requires exactly the two deliberate duplicate groups and rejects any additional group. Image/source hashes cover the new helpers, all 99 live API PHP files and complete served asset graph. Node {runtime['node']}, Playwright {runtime['playwright']}, Chromium {runtime['browsers']['chromium']['version']}, Firefox {runtime['browsers']['firefox']['version']}, WebKit {runtime['browsers']['webkit']['version']} are the actual recorded test versions, not a latest-version certification.

## Remaining boundaries

The dormant GradeController.destroy method references a status column absent from the canonical grades schema. No DELETE route is registered. It was not converted into destructive deletion or an invented archive policy in this score-writer batch; it remains an explicit backlog defect. Existing score groups remain visible and unresolved pending an approved adjudication policy. The preflight checks duplicate keys and exam context/range; it is not a complete academic correctness or calculated-letter audit. Cross-exam shared-student lock contention/deadlock recovery and numeric/code alias coverage need further tests; the named concurrency cases verify same-exam races. Grade publication/visibility policy, optimistic concurrency between independent editors, transport idempotency, changed exam totals, moved students, import/rubric rules and broader role/browser matrices remain separate work. Legacy SQL seed scripts are not rewritten or authorized for use.

Only this project's containers/network were stopped without --volumes; all fourteen checkpoint database volumes and private evidence remain. Finance, payroll and messaging feature files were preserved byte-for-byte; shared router edits register grade endpoints only. No staging/production credentials, connections, real data, provider delivery or deployment were used.
"""
    write(Path(str(prefix)+'.md'),report)
    write(Path(str(prefix)+'-BACKLOG.md'),"""# Checkpoint 6 ordered backlog

| Priority | Exact files / work | Acceptance criteria |
|---|---|---|
| P0 | api/services/GradeIntegrity.php; api/database/canonical-manifest.json; new reviewed successor migration | Review exact duplicate fingerprints and decide keeper/archive/audit policy. Implement version-checked, explicitly approved reconciliation with retained originals, backup/restore proof and complete report-read semantics. Re-run preflight under exclusive maintenance, install a reviewed canonical uniqueness successor only when conflict-free, and test application plus direct-SQL concurrency. No current canonical constraint or real-data repair is claimed. |
| P0 | api/setup/seed-production.php; api/setup/seed.php; any future grade import/job | Keep retired seed paths disabled. Before any use, route score writes through the same validated transaction/lock contract and an enforced database constraint. Arbitrary SQL bypasses application-only locks. |
| P0 | docs/audits/2026-11-12-CHECKPOINT-3C-ACTION-COVERAGE.json; src/pages; api/routes/api.php | Continue exact role/API/payload/SQL/reload acceptance for remaining launch-critical partial/broken/untested actions. No whole-product readiness inferred from this batch. |
| P0 decision, implementation excluded | src/pages/AccountingLedger.tsx; FeeStructures.tsx; Invoices.tsx; Payments.tsx; Payroll.tsx; BulkMessaging.tsx; src/pages/Communications; corresponding controllers | Decide launch visibility and exclusions; known missing invoice-void handler remains. Finance/payroll/provider-delivery work stays excluded. |
| P1 | api/controllers/GradeController.php::destroy; api/database/schema.sql | Define a non-destructive grade correction/archive policy and matching schema/read semantics. The dormant delete method references missing status and remains unrouted; do not replace it with hard deletion. Preserve correction history and test duplicate conflicts and permissions. |
| P1 | api/services/ExamGradeWriter.php; GradeIntegrity.php; api/controllers/ExamController.php; src/pages/Grades.tsx | Define publication, changed totals, moved students, non-exam total/rubric rules, historical calculations, grade clearing and optimistic version conflicts. Add typed/context fuzz, mixed-exam lock-order/deadlock recovery, numeric/code alias coverage and complete teacher/family browser matrix. Serialized last-write-wins is not edit conflict detection. |
| P1 | api/controllers/AdmissionController.php; src/components/core/AdmissionActions.tsx | Terminal invariants across interview/update/delete and class placement remain. Current status/enrollment serialization stays protected. |
| P1 | src/components/core/ResourcePage.tsx; AdmissionActions.tsx; ExamMarks.tsx; api/index.php | Server request idempotency for ambiguous network outcomes and broader identity/role/action coverage; client guards alone do not establish retry safety. |
| P1 | src/components/settings/UserAccountSettings.tsx; api/controllers/UploadController.php | Existing photo recovery/orientation/removal/quota/process-crash orphan work remains. |
| P1/P2 | src/pages/developer/AutomatedTestDashboard.tsx; six excluded hook warnings; fourteen Fast Refresh warnings | Scoped lifecycle review without enabling excluded operations; compatible export separation with unchanged checks and no suppression. |
| P1 before release | docker/checkpoint/Dockerfile and authorized deployment-specific configuration | CI/cold build repetition, authorized staging backup/restore and target runtime proof. No deployment or launch readiness from local synthetic success. |

Closed locally for score APIs: duplicate-creating legacy POST, unvalidated exam-linked calculations, generic/modal writer races, context/range/remark validation, ambiguous-group mutation, and grade detail student/teacher identity gaps. Existing duplicate data is safely retained and blocked, not adjudicated. Next recommended batch: audited reconciliation/canonical-constraint design and the grade correction/archive lifecycle, using synthetic clone rehearsal first. No deployment.
""")
    print('Published checkpoint 6 report, verification and backlog')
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
    write(root/extra[1],'# Checkpoint 6 changed files\n\nExact before/after hashes are in the JSON companion. All earlier work is preserved and excluded from attribution. The two generated manifest files are listed separately to avoid recursive self-hashing.\n\n'+'\n'.join('- '+r['change']+': '+r['file']for r in changes)+'\n')
    print(str(len(changes)+2)+' changed files including generated manifests')
elif action=='handoff':
    manifest=read(run/'changed-files-final.json');before=read(run/'batch-starting-state.json')['source_sha256'];allowed={'.dockerignore','docker/checkpoint/Dockerfile','api/controllers/GradeController.php','api/controllers/ExamController.php','api/middleware/CoreScope.php','api/routes/api.php','scripts/checkpoint3c/browser-actions.mjs'}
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
