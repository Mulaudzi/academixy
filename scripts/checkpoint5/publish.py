"""Publish only after current acceptance; preserve all earlier reports and receipts."""
from pathlib import Path
import datetime,hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();action=sys.argv[2];label=sys.argv[3]if len(sys.argv)>3 else'checkpoint5-final-2'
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
prefix=root/'docs/audits/2026-11-12-CHECKPOINT-5'
if action=='retention':
    previous=read(root/'storage/checkpoints/20261112T152311Z/retained-volumes-final.json')['checkpoints'];rows=[]
    for identifier in [r['checkpoint']for r in previous]+['20261112T172223Z',run.name]:
        command=['docker','volume','ls','-q','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]
        volumes=execute(command).split();containers=execute(['docker','ps','-aq','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]).split()
        rows.append({'checkpoint':identifier,'command':command,'volumes':volumes,'containers':containers,'passed':len(volumes)==1 and not containers})
    record={'passed':len(rows)==12 and all(r['passed']for r in rows),'checkpoints':rows,'scope':'Both batch projects down without --volumes; all twelve checkpoint databases retained'}
    write(run/'retained-volumes-final.json',record)
    if not record['passed']:raise SystemExit('Retention or teardown failed')
    print('All twelve checkpoint volumes retained; projects stopped')
elif action=='report':
    gate=read(run/'gates'/(label+'.json'));retained=read(run/'retained-volumes-final.json')
    if gate['status']!='PASS'or not retained['passed']:raise SystemExit('Acceptance and retained teardown required')
    runtime=read(run/(label+'-runtime.json'))
    write(Path(str(prefix)+'-VERIFICATION.json'),{'checkpoint':'5','status':'PASS','scope':gate['scope'],'evidence_root':run.relative_to(root).as_posix(),'initial_failed_run':'storage/checkpoints/20261112T172223Z','gate':gate,'runtime':runtime,'retention':retained,'release_ready':False,'deployed':False})
    report=f"""# Academixy checkpoint 5: admission and exam marks modals

The named local synthetic batch passed. No deployment occurred. Finance, fees/payments, payroll and messaging implementation remained excluded. Whole-product launch and staging/production readiness are not established.

## Changes

Admission review now reads the current application on every open, clears canceled notes, blocks submission during loading or read failure, and provides retry. Actor, school and record changes reset the modal. Duplicate submissions are fenced synchronously. An old committed response cannot close or overwrite a newer draft or refresh an obsolete scope. Enrollment and review cannot be submitted together from the same component. The backend status endpoint locks the application row against enrollment and refuses reopening an enrolled application, preserving its student, decision and notes.

Exam marks now load the authoritative exam, saved results and all class roster pages before allowing edits. Cancel discards draft edits; reopening reloads persisted marks. Only changed scores are submitted. Zero is valid, unchanged submissions are refused, clearing a saved score is explicitly unsupported, and scores must fit both the current exam total and two-decimal database precision. Read failure, incomplete/changed/invalid rosters and duplicate saved results block editing with a truthful error. Request lifetimes and actor/school/exam keys fence late reads and writes. A pending old write prevents another submission while allowing a new draft to remain intact. Successful current saves refresh the exam list.

The API prevalidates the entire batch before writing. Exam-level row locking serializes concurrent marks submissions through this endpoint. The legacy grades schema lacks a unique exam/student key: the old INSERT ON DUPLICATE KEY UPDATE therefore inserted additional rows. This batch replaces that path with an explicit scoped update or insert under the existing transaction. Omitted remarks preserve the existing teacher remark. Duplicate legacy rows return 409 without choosing a winner or deleting data. Student/parent exam detail reads expose only their linked marks rather than classmates' results.

Preserved mail/capture and contacts/payroll metadata probes remain regression evidence, not excluded-module functionality or delivery acceptance. No schema, migration, production configuration or historical test/report was modified. Only seven existing batch inputs changed: the two modal components, Exams page, AdmissionController, ExamController, Dockerfile and .dockerignore. Additional isolated fixtures, strict component harness and numbered verification helpers are additive. Exact byte attribution uses the original dirty batch snapshot, not HEAD or the later retry snapshot.

## Evidence and reproducibility

Final evidence: `{run.relative_to(root).as_posix()}`. Initial failed evidence: `storage/checkpoints/20261112T172223Z`. Numbered command receipts retain exact arguments, exit code, duration and logs. Final acceptance is `gates/{label}.json`; final source-preservation and teardown receipt is `final-handoff.json`.

Initial controlled component tests against the preserved checkpoint-4 image produced 48 failures and 6 passes out of 54. A preliminary runner typo (string timeout) and its exact source are retained separately. After the first frontend fixes those same 54 cases passed. The first real-database run passed every preserved checkpoint-4 regression, then the new API suite produced 8 passes and 3 failures. Two exposed the duplicate-row persistence bug; one was a test expectation error: foreign batch student validation correctly returns 422 Invalid student in batch before target lookup, rather than 404. The assertion was corrected to that exact status/message with unchanged SQL checks. No failing historical receipt was overwritten. The final fresh database adds actual concurrent-upsert and legacy-conflict refusal cases plus component conflict cases. Its full regression invocation passed every earlier suite, the 13 API cases and 57 component cases, then finished with 26/27 new browser cases passing: Firefox serialized the intentional API validation Error as `API Error: Error`. The remaining database/draft/retry assertions passed. The exact observer source and failed receipt remain. The observer now inspects the console Error argument and requires its exact message, plus the exact expected 422 endpoint, retained draft, unchanged SQL and one-row successful retry. All 27 browser cases were repeated across all engines using new synthetic identities in the same isolated database. No application, API or other executable helper changed between these two browser runs; source hashes enforce that. The original sequential driver remains FAILED; final acceptance explicitly combines its successful preserved gates with the complete corrected 27-case rerun rather than relabeling the failed command green.

Commands from the repository root:

```text
python scripts/checkpoint/run.py storage/checkpoints/20261112T172223Z down
python scripts/checkpoint/run.py {run.relative_to(root).as_posix()} build
python scripts/checkpoint5/regress.py {run.relative_to(root).as_posix()}
npm audit --json
python scripts/checkpoint5/proof.py {run.relative_to(root).as_posix()} {label}
python scripts/checkpoint5/gate.py {run.relative_to(root).as_posix()} phase3a-1 {label}
python scripts/checkpoint/run.py {run.relative_to(root).as_posix()} down
```

For a fresh repetition, choose a new unused UTC run ID in the same YYYYMMDDTHHMMSSZ format, run `python scripts/checkpoint/prepare.py storage/checkpoints/<NEW-ID>`, build that project, and invoke the regression driver with that new directory. Port 8095 must be free. Never rerun fixture creation against these retained completed databases: the new fixture helper deliberately refuses reseeding an existing workflow marker. The batch-specific gate additionally requires its preserved starting snapshot, archives and source proofs.

The regression driver runs the complete preserved checkpoint-4 driver, then guarded workflow fixtures, real API/SQL tests, component lifetime tests and actual compiled-app browser/SQL tests. All integration persistence uses the isolated MariaDB through Apache. Component tests separately use controlled promises and establish no database proof. Browser hold tests delay genuine responses after real commits; they do not manufacture persistence. The one intentional validation 422 in each engine is checked by exact endpoint/status and structured console Error.message and the draft must recover after correcting the exam total; unrelated HTTP, console and page errors remain failures.

| Gate | Result |
|---|---|
| Application / tooling / preserved test TypeScript | Pass, zero errors |
| Workflow and shared-resource harness strict TypeScript | Pass |
| Lint | Zero errors, 21 retained warnings |
| PHP / compiled production build | 97 PHP files pass; build passes |
| Locked dependency audit | Zero advisories |
| Preserved core API/browser assertions | 213/213, all 17 stages |
| Security / module isolation / Apache boundaries | 193 / 24 / 20 pass |
| Storage / migration and recovery | 29 / 19 pass |
| Navigation / user-room SQL / malformed JSON | 24 / 30 / 3 pass |
| Original browser suite | 108 pass, all three engines; zero skipped/flaky |
| Lifecycle / role invalidation / nonfinancial actions / profile browser | 9 / 1 / 12 / 4 pass |
| Photo API / browser / controlled failure / recovery | 20 / 9 / 1 / 1 pass |
| User archive / capture guards / event readiness | 1 / 3 / 3 pass |
| Preserved shared-resource components / real browser SQL | 33 / 18 pass |
| New modal component lifetime cases | 57/57, 19 per engine |
| New admission and exam API/SQL integrity cases | 13/13 |
| New compiled-app admission and marks browser/SQL cases | 27/27, 9 per engine |

Canonical images were rebuilt normally with established locked dependency layers; this batch does not claim a new cold build. Checkpoint 4 retains the successful no-cache build evidence. No CachedRunner fallback was used. Final image inputs, all 97 live PHP files and complete served asset graph match host SHA256 records. Runtime: Node {runtime['node']}, Playwright {runtime['playwright']}, Chromium {runtime['browsers']['chromium']['version']}, Firefox {runtime['browsers']['firefox']['version']}, WebKit {runtime['browsers']['webkit']['version']}. Actual image IDs and browser paths are retained.

## Limits and next batch

The modal endpoint now avoids creating duplicates itself and refuses existing conflicts. This is not a database-wide uniqueness guarantee: generic GradeController.store remains an independent legacy writer, and historical duplicates require an authorized reconciliation policy before any future unique-index migration. No real data was inspected or repaired. Simultaneous distinct editors use serialized last-write-wins, not versioned optimistic concurrency. Client submission guards do not establish server request idempotency after transport failure.

The backend terminal rule covers status review versus enrollment. Broader admission interview/update/delete lifecycle invariants, all role/browser matrices, grade publication/visibility policy, term/subject alignment, rubric/import/export and roster movement policies are not certified by these named checks. Existing exclusions and unresolved launch action inventory remain; consult the companion ordered backlog. Twenty-one lint warnings remain visible without suppression. All twelve historical/current database volumes and private evidence remain; both batch projects are stopped. Do not publish private runtime/secrets artifacts.
"""
    write(Path(str(prefix)+'.md'),report)
    write(Path(str(prefix)+'-BACKLOG.md'),"""# Checkpoint 5 ordered backlog

| Priority | Exact files / work | Acceptance criteria |
|---|---|---|
| P0 | api/controllers/GradeController.php; api/controllers/ExamController.php; api/database/schema.sql; api/database/canonical-manifest.json | Define all exam-linked grade writers and safe existing-duplicate reconciliation. Lock every writer consistently; detect conflicting existing rows without deletion; add tenant/exam/student uniqueness only after authorized reversible migration design and compatibility/recovery proof. Both generic and modal concurrent writes must produce exactly one valid result. Current modal endpoint closure is not global uniqueness. |
| P0 | docs/audits/2026-11-12-CHECKPOINT-3C-ACTION-COVERAGE.json; src/pages; api/routes/api.php | Close remaining launch-critical partial/broken/untested nonfinancial actions with role, payload, SQL and reload evidence; named modal tests do not certify the whole product. |
| P0 decision, implementation excluded | src/pages/AccountingLedger.tsx; FeeStructures.tsx; Invoices.tsx; Payments.tsx; Payroll.tsx; BulkMessaging.tsx; src/pages/Communications; corresponding controllers | Decide launch visibility/exclusions before release; missing invoice-void handler stays unresolved. No finance/payroll/provider-delivery acceptance in this batch. |
| P1 | api/controllers/AdmissionController.php; src/components/core/AdmissionActions.tsx | Review terminal behavior across scheduleInterview/update/destroy and concurrent API callers, enrollment class assignment and policy. Add state/version conflicts and recovery proof before claiming a full admissions lifecycle. |
| P1 | api/controllers/ExamController.php; GradeController.php; src/components/core/ExamMarks.tsx; src/pages/Grades.tsx | Define publication/family visibility, class movement, totals changed after grading, term/subject consistency, score clearing and version conflict policies. Test teacher/parent/student browser actions and concurrent distinct editors. Existing range/precision and family row filtering are verified, not full academic policy. |
| P1 | src/components/core/ResourcePage.tsx; src/components/core/AdmissionActions.tsx; ExamMarks.tsx; api/index.php | Server idempotency for transport failure/retry and wider identity-transition/role/browser matrices. Verify no double mutation after ambiguous network outcomes. |
| P1 | src/components/settings/UserAccountSettings.tsx; api/controllers/UploadController.php | Existing broken-photo recovery, orientation/removal policy, quota races and process-crash orphan recovery remain. Retain rollback evidence. |
| P1 | src/pages/developer/AutomatedTestDashboard.tsx and six excluded business hook warnings | Scoped lifecycle review without activating autoRun or excluded operations. |
| P2 | eslint.config.js and fourteen retained Fast Refresh warnings | Compatible export separation with imports, TypeScript, build and browser proof; no suppressions. |
| P1 before future release | docker/checkpoint/Dockerfile; deployment-specific Apache/PHP/storage configuration | CI/cold-build repeat as host changes; authorized staging backup/restore and target behavior proof. No deployment authority or readiness inferred from local tests. |

Closed locally: current-status review, cancel/reopen drafts, modal response races, complete roster loading, dirty-only zero-valid marks saves, remark preservation, modal endpoint duplicate creation, terminal review/enrollment race and family result row isolation. Next recommended batch: unify grade write contracts and safe duplicate reconciliation preparation, then broader nonfinancial role/action acceptance. No deployment.
""")
    print('Published checkpoint 5 report, verification and backlog')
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
    write(root/extra[1],'# Checkpoint 5 changed files\n\nExact before/after hashes are in the JSON companion. All earlier work is preserved and excluded from attribution. The two generated manifest files are listed separately to avoid recursive self-hashing.\n\n'+'\n'.join('- '+r['change']+': '+r['file']for r in changes)+'\n')
    print(str(len(changes)+2)+' changed files including generated manifests')
elif action=='handoff':
    manifest=read(run/'changed-files-final.json');before=read(run/'batch-starting-state.json')['source_sha256'];allowed={'.dockerignore','docker/checkpoint/Dockerfile','src/components/core/AdmissionActions.tsx','src/components/core/ExamMarks.tsx','src/pages/Exams.tsx','api/controllers/AdmissionController.php','api/controllers/ExamController.php'}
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
