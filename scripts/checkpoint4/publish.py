"""Publish only after current acceptance; preserve all earlier reports and receipts."""
from pathlib import Path
import datetime,hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();action=sys.argv[2];label=sys.argv[3]if len(sys.argv)>3 else'checkpoint4-final'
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
prefix=root/'docs/audits/2026-11-12-CHECKPOINT-4'
if action=='retention':
    previous=read(root/'storage/checkpoints/20261112T110533Z/retained-volumes-final.json')['checkpoints'];rows=[]
    for identifier in [r['checkpoint']for r in previous]+[run.name]:
        command=['docker','volume','ls','-q','--filter','label=com.docker.compose.project=academixy-checkpoint-'+identifier.lower()]
        volumes=execute(command).split();rows.append({'checkpoint':identifier,'command':command,'volumes':volumes,'passed':len(volumes)==1})
    containers=execute(['docker','ps','-aq','--filter','label=com.docker.compose.project=academixy-checkpoint-'+run.name.lower()]).split()
    record={'passed':all(r['passed']for r in rows)and not containers,'checkpoints':rows,'current_project_containers':containers,'scope':'Only current isolated project down without --volumes; all ten checkpoint databases retained'}
    write(run/'retained-volumes-final.json',record)
    if not record['passed']:raise SystemExit('Retention or teardown failed')
    print('All ten checkpoint volumes retained; current project containers stopped')
elif action=='report':
    gate=read(run/'gates'/(label+'.json'));retained=read(run/'retained-volumes-final.json')
    if gate['status']!='PASS'or not retained['passed']:raise SystemExit('Acceptance and retained teardown required')
    runtime=read(run/(label+'-runtime.json'));build=read(run/'cold-build-1.json')
    write(Path(str(prefix)+'-VERIFICATION.json'),{'checkpoint':'4','status':'PASS','scope':gate['scope'],'evidence_root':run.relative_to(root).as_posix(),'gate':gate,'runtime':runtime,'cold_build':build,'retention':retained,'release_ready':False,'deployed':False})
    report=f'''# Academixy checkpoint 4: cold build and shared resource lifetimes

The named local synthetic batch passed. No deployment occurred. Finance, fees/payments, payroll and messaging implementation remained excluded. This is not whole-product launch or staging/production readiness.

## Changes

`docker/checkpoint/Dockerfile` installs all three browser revisions through the locked Playwright package, replacing rolling distro Chromium. `/usr/bin/chromium` points to the installed Playwright Chromium so existing checks keep their transport contract. HTTPS package transport, finite retries and package/browser deadlines remain enforced. The new `.dockerignore` source exception includes checkpoint helpers, with private/generated-file exclusions repeated last so directory exceptions cannot re-include credentials or retained evidence. No CachedRunner image was substituted in the final verification.

`src/components/core/ResourcePage.tsx` now remounts its state when actor, school, actual role, endpoint, query or field schema changes. This clears old rows, choices, pagination and draft state at the identity boundary. List requests have replaceable/page-scoped leases, cancellation and success/error/finally guards. Old pagination callbacks cannot start a stale request.

Each modal owns a separate lifetime. Closing or replacing it cancels old choice reads and clears old choices. Failed choice reads keep Save blocked. Synchronous submit protection prevents duplicate writes before React renders the busy state. A write already accepted by the server can still commit after close/logout; its obsolete completion cannot close a newer form, replace its errors/busy state or start an obsolete reload. Delete completions are similarly scoped and duplicate pending deletes are fenced. Existing fields, permission arrays, endpoints and payload semantics were retained.

All actual shared-form callers inspected were nonfinancial. `rowsFrom` and its separate consumers are unchanged. Custom `AdmissionActions` and `ExamMarks` modal draft/lifetime work remains separately listed below; this batch does not certify every modal in the application.

## Real build and test evidence

Evidence root: `{run.relative_to(root).as_posix()}`. Every numbered command has its actual arguments, exit code, duration and log. `gates/{label}.json` is the acceptance receipt; `final-handoff.json` verifies preservation and teardown. Historical reports and failed attempts were not overwritten.

The actual canonical Compose build used `--no-cache`, exited zero and took **{build['duration_seconds']:.1f} seconds**. That forces fresh application dependency installation, PHP extensions, OS browser dependencies and browser downloads; pinned base-image layers can still be present locally. A subsequent normal canonical build refreshes final test/helper inputs using those successfully built layers. All final gates use the canonical image, with source and full served-asset identity proofs. There was no cached-browser fallback, host PHP substitution or mocked integration persistence.

Actual runtime: Node {runtime['node']}, Playwright {runtime['playwright']}; Chromium {runtime['browsers']['chromium']['version']}, Firefox {runtime['browsers']['firefox']['version']}, WebKit {runtime['browsers']['webkit']['version']}. Image IDs are in `{label}-runtime.json`. These are recorded test versions, not a claim of latest browser or OS vulnerability certification. Playwright documents matching browser installations and `--with-deps` in its [browser guidance](https://playwright.dev/docs/browsers).

| Gate | Result |
|---|---|
| Application / tooling / preserved test TypeScript | Pass, zero errors |
| Additional shared-resource harness TypeScript | Pass under inherited strict options |
| Lint | Zero errors; 21 retained warnings |
| Production build / PHP syntax | Pass; 97/97 PHP |
| Fresh locked dependency audit | Zero advisories |
| Preserved core assertions | 213/213; all 17 stages |
| Security / module isolation / Apache boundaries | 193 / 24 / 20, all pass |
| Storage / migration and recovery | 29 / 19, all pass |
| Navigation / user-room SQL / malformed JSON | 24 / 30 / 3, all pass |
| Original browser suite | 108/108, three engines; no skips/flaky/unexpected results |
| Prior 3C focused suite | 9 lifecycle + 1 role + 12 action + 4 profile browser cases |
| Prior private-photo regression | 20 API/SQL + 9 actual UI cases |
| Prior controlled photo INSERT failure / recovery | Both pass; exact synthetic trigger removed |
| Prior readiness / archive / evidence guards | 3 engines / 1 case / 3 cases, all pass |
| New shared-resource component suite | 33/33: eleven cases in each engine |
| New actual task browser and SQL suite | 18/18: six cases in each engine |

Component tests compile the actual shared component but control read/write promises and stub the surrounding layout/actor context. They prove lifecycle behavior, not persistence or server authorization. They cover reordered successes/errors, loading ownership, cancelled/reopened choices, choice failure, school/query transitions, stale pagination callbacks, late write completion, duplicate submit and unmount.

The new integration journeys run the actual compiled app against Apache and MariaDB. Native fetch forwards genuine server responses and holds their delivery after a real body/commit; it does not invent a response or row. SQL independently verifies cancellation, creation, reload and exactly one committed task. Actual older list/assignee snapshots are held while newer records are created through the API, then released. Closing/reopening a form and logout after an actual commit cannot restore obsolete UI or a session. Console/page/HTTP error guards remain active. These named journeys use admin, not every role/action combination; inherited role/tenant negatives remain separately covered by their original suites. Counts overlap and must not be summed into independent feature coverage.

## Preserved failures and reporting correction

The original 30-case component baseline passed 3 and failed 27, reproducing nine incorrect scenarios across three engines. The first fixed run passed 29/30; its remaining failure was Firefox navigation exceeding the newly introduced four-second harness timeout. That attempt is retained. The new harness uses DOM-content readiness plus explicit component assertions and bounded normal startup waits; the original 108-test configuration/assertions were not changed. The next run passed 30/30, and the final canonical run adds the pagination regression for 33/33. Other new integration attempts, if any, remain in their numbered folders and must be read alongside the final gate.

The previous three-hour report attributed the earlier cold build too narrowly to package transport. Readback shows a 5,478.7-second pause during package unpacking, followed by a completed build log despite a nonzero interrupted controller receipt. The prior log still matches its preserved custody hash. The exact host/VM cause of that pause is not proven. This batch records a successful fresh canonical build without that pause and improves browser version consistency/bounds; it does not claim a proven fix for arbitrary host suspension or storage stalls. `prior-build-readback.json` and `.log` preserve the correction without editing the old report.

The first full lint run had zero errors and 22 warnings: the new component entry needed an exported component for Fast Refresh. Exporting it resolved the new warning; a fresh canonical helper image and full lint retain the original 21 warnings, with no rule suppression or input exclusion.

The first live task-browser attempt tried to click background Logout while a modal was open. The actual modal correctly hides background controls. Its failures, screenshots and exact helper source remain. The corrected journey closes the pending form before using the visible Logout control; it retains the genuine commit/readback and stale-response/session assertions. The first five scenarios were unchanged. No application code changed for this test correction. Original full regressions remain valid; the corrected live suite is rerun in full on the refreshed canonical helper image.

The first host dependency-audit launch could not resolve npm directly through Python on Windows; its empty original log and separate launch-failure record remain. An explicit PowerShell wrapper then captured npm's genuine zero exit and audit JSON. No audit result was inferred from that launch failure.

## Limits and next batch

The local cold-build and the two reproduced ResourcePage races are closed for the named tests. Custom admission/marks modal workflows, broader role/school/UI matrices, other untested launch actions and the existing lint warnings remain. The original feature inventory and exclusions still apply. See the companion backlog; no finance/payroll/provider acceptance is inferred from shared utilities or read-only navigation.

No backend application, migration, production configuration or real school data was changed. Only this checkpoint's containers/network were stopped; all ten historical/current checkpoint database volumes and private artifacts remain. Do not publish the private runtime/secrets archive. No staging/production connection, provider delivery, feature activation or deployment was performed.
'''
    write(Path(str(prefix)+'.md'),report)
    write(Path(str(prefix)+'-BACKLOG.md'),'''# Checkpoint 4 ordered backlog

| Priority | Files / work | Acceptance criteria |
|---|---|---|
| P0 | docs/audits/2026-11-12-CHECKPOINT-3C-ACTION-COVERAGE.json; actual src/pages and api/routes/api.php | Close remaining launch-critical partial/broken/untested actions with exact role, API, payload, SQL and browser reload evidence. This checkpoint accepts only its named shared-form workflows. |
| P0 decision, implementation excluded | src/pages/{AccountingLedger,FeeStructures,Invoices,Payments,Payroll,BulkMessaging}.tsx; src/pages/Communications; corresponding controllers | Decide launch visibility/exclusions. No finance, payroll or delivery implementation/acceptance in this batch. Preserve the known missing invoice-void handler as unresolved. |
| P1 | src/components/core/AdmissionActions.tsx, ExamMarks.tsx | Define current-record/draft behavior on reopen; fence roster/status reads and committed write responses against modal, actor, school and exam changes. Reproduce first, then real browser/SQL verification. |
| P1 | src/components/core/ResourcePage.tsx and nonfinancial callers | Expand to teacher/staff/parent relevant action matrices, multiple reference reads, concurrent delete/update, reference retry UX and role transitions. Existing submit guard is client-side deduplication, not server idempotency. |
| P1 | src/components/settings/UserAccountSettings.tsx; api/controllers/UploadController.php | Legacy broken-photo recovery, removal/orientation policy, quota races and process-crash orphan recovery remain; retain current API/UI rollback proofs. |
| P1 | src/pages/developer/AutomatedTestDashboard.tsx and six excluded business hook warnings from 3C | Separately scoped lifecycle review; do not activate autoRun or financial/provider operations to clear warnings. |
| P2 | Fourteen retained Fast Refresh warnings in lint output | Split exports only with compatible imports and TS/lint/build/browser proof; no suppression. |
| P1 before future release | docker/checkpoint/Dockerfile, deployment-specific Apache/PHP/storage configuration | Repeat CI/cold builds as the host changes, record browser/OS versions, rehearse authorized staging backup/restore and verify actual target behavior. Local success is not deployment authority or whole-product readiness. |

Closed locally: the prior canonical cold build evidence gap and the reproduced shared list/modal choice replacement races. Next recommended development batch: custom admission and marks modal lifetime/draft contracts with real browser persistence, then broader nonfinancial action acceptance. No deployment.
''')
    print('Published checkpoint report, verification and backlog')
elif action=='manifest':
    before=read(run/'initial-state.json')['source_sha256'];paths=execute(['git','ls-files','-co','--exclude-standard']).splitlines()
    extra=[Path(str(prefix)+'-CHANGED-FILES.json').relative_to(root).as_posix(),Path(str(prefix)+'-CHANGED-FILES.md').relative_to(root).as_posix()]
    changes=[]
    for p in sorted(set(paths)|set(before)):
        if p in extra or p.startswith(('storage/','config/'))or '.env'in Path(p).name or '__pycache__'in p or p.endswith('.pyc'):continue
        after=sha(root/p)if(root/p).is_file()else None
        if before.get(p)!=after:changes.append({'file':p,'before_sha256':before.get(p),'after_sha256':after,'change':'added'if p not in before else'deleted'if after is None else'modified'})
    record={'scope':'Compared with preserved dirty starting bytes, not HEAD; private files, storage and Python caches excluded','count':len(changes),'changes':changes,'additional_generated_files':extra}
    write(run/'changed-files-final.json',record);write(root/extra[0],record)
    write(root/extra[1],'# Checkpoint 4 changed files\n\nExact before/after hashes are in the JSON companion. All earlier work is preserved and excluded from attribution. The two generated manifest files are listed separately to avoid recursive self-hashing.\n\n'+'\n'.join('- '+r['change']+': '+r['file']for r in changes)+'\n')
    print(str(len(changes)+2)+' changed files including generated manifests')
elif action=='handoff':
    manifest=read(run/'changed-files-final.json');before=read(run/'initial-state.json')['source_sha256'];allowed={'.dockerignore','docker/checkpoint/Dockerfile','src/components/core/ResourcePage.tsx'}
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
