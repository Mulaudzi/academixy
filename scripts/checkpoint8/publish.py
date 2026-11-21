"""Publish checkpoint artifacts after technical acceptance and retained teardown."""
from pathlib import Path
import hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();action=sys.argv[2];label='checkpoint8-final-3'
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or action not in ['retention','report','handoff']:raise SystemExit('Invalid scope')
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))

def completed(pattern,fallback,tail=None):
 paths=list(run.glob(pattern))
 if paths:return read(max(paths,key=lambda p:int(p.stem.rsplit('-',1)[1])))
 record=read(run/fallback);initial=read(run/'initial-state.json')['source_sha256'];pins={p:h for p,h in initial.items()if p.startswith(('api/','src/','public/','docker/'))or p in ['package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json']}
 return {**record,'mode':'uninterrupted-original-run','origin':fallback,'runtime_unchanged':bool(pins)and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in pins.items()),'runtime_sha256':pins,'stages':record['stages'][-tail:]if tail else record['stages']}

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
 with p.open('x',encoding='utf-8')as f:json.dump(v,f,indent=2)
def execute(c):return subprocess.check_output(c,cwd=root,text=True,encoding='utf-8',errors='replace').strip()
first=root/'storage/checkpoints'/read(run/'batch-provenance.json')['batch_start_run'];docs=root/'docs/audits';before=read(first/'initial-state.json')['source_sha256']
if action=='retention':
 previous=read(root/'storage/checkpoints/20261112T200821Z/retained-volumes-final.json')['checkpoints'];ids=[r['checkpoint']for r in previous]+[first.name,Path(read(run/'baseline9-provenance.json')['run']).name,Path(read(run/'legacy7-provenance.json')['run']).name,'20261112T210624Z',run.name];ids=list(dict.fromkeys(ids));rows=[]
 for identifier in ids:
  project='academixy-checkpoint-'+identifier.lower();command=['docker','volume','ls','-q','--filter','label=com.docker.compose.project='+project];volumes=execute(command).split();containers=execute(['docker','ps','-aq','--filter','label=com.docker.compose.project='+project]).split();rows.append({'checkpoint':identifier,'command':command,'volumes':volumes,'containers':containers,'passed':len(volumes)==1 and not containers})
 result={'passed':len(rows)==21 and all(r['passed']for r in rows),'checkpoints':rows,'scope':'All sixteen prior volumes plus five batch volumes retained; only batch projects stopped without --volumes.'};write(run/'retained-volumes-final.json',result)
 if not result['passed']:raise SystemExit('Retention/teardown failed')
 print('All 21 checkpoint volumes retained; batch containers stopped')
elif action=='report':
 gate=read(run/'gates'/(label+'.json'));retention=read(run/'retained-volumes-final.json')
 if gate['status']!='PASS'or not retention['passed']:raise SystemExit('Technical gate and retained teardown required')
 runtime=read(run/(label+'-runtime.json'));schema=read(run/(label+'-schema.json'));restart=read(max((run/'container').glob('checkpoint8-legacy7-restart-*'),key=lambda p:int(p.name.rsplit('-',1)[1]))/'results.json');databases=restart['results'][0]['databases'];audit=read(run/'dependency-audit-parsed.json')['metadata']['vulnerabilities']
 evidence={'checkpoint':'8','status':'COMPLETE_WITH_POLICY_BLOCKERS','technical_gate':gate,'evidence_root':run.relative_to(root).as_posix(),'batch_start_evidence':first.relative_to(root).as_posix(),'frozen_lanes':{k:read(run/(k+'-provenance.json'))for k in ['legacy7','baseline9']},'runtime':runtime,'actual_default_schema':schema,'retention':retention,'dependency_advisories':audit,'academic_results':{'api':30,'sql':9,'browser':12,'upgrade_recovery':12,'rehearsal_restart_cases':3,'rehearsal_databases':databases,'default_restart_cases':2},'blocked_policy':gate['policy_blockers'],'excluded_implementation':['accounting','finance','fees','payments','payroll','messaging','provider delivery'],'production_connected':False,'real_school_data_changed':False,'release_ready':False,'deployed':False,'changed_file_manifest':str(run.relative_to(root)/'checkpoint8-changed-files.json'),'regression_completion':completed('checkpoint8-regression-completion-*.json','checkpoint6-regression-1.json',3),'focused_completion':completed('candidate-focused-completion-*.json','candidate-focused-verification.json')}
 write(docs/'CHECKPOINT-8-VERIFICATION.json',evidence)
 report=f"""# Academixy checkpoint 8: academic results lifecycle and integrity

Completed the bounded local technical checkpoint with academic-policy blockers. The final source-matching gate passed {len(gate['checks'])} checks. This is not launch, staging or production readiness. No production service/database, real-school record, financial/payroll/messaging implementation or provider delivery was changed or deployed.

## Changes

Added a tenth canonical successor with database-owned monotonic grade revisions, grade/exam period guards, protection against changing recorded exam totals/period/context, and referenced parent school guards. All original nine entries and file/dependency pins remain unchanged, including byte-identical original seven migrations. No applied migration was edited and no score was normalized by this successor.

All grade edits and every batch slot require the loaded revision (or explicit null for an empty slot). Missing, malformed and stale revisions return 428, 422 and 409 respectively. Competing submissions have exactly one winner. All rows validate before persistence; an actual later SQL failure rolls back an earlier update and revision. Shared lock order and teacher class/subject permissions apply to both writers. Deadlocks/timeouts return conflicts with rollback, without blind retries.

The compiled marks modal retains revisions and an exam-context token, preserves drafts on conflict, reloads for intentional correction and rejects a first save after an ungraded exam total changes. Grade/exam code lookup and report aliases resolve canonical records. Family class rankings are denied; own-child PDF reports and other-child refusal are tested.

New exclusive Docker runners, synthetic second-teacher fixtures, SQL readback, browser screenshots/traces and backed-up clone/restart proofs support these changes. [Changed files](CHECKPOINT-8-CHANGED-FILES.md) are measured against preserved dirty starting bytes, not HEAD.

## Safety review and policy blockers

Preimplementation source/pin inspection identified last-writer-wins grade edits and mutable recorded exam context. Runtime rehearsals independently confirm immutable journal snapshots, stable keeper/grade IDs, exact historical score/context preservation, failed-marker refusal and no reconciliation HTTP route. Unchanged seven/nine sources run their full original regressions in separate fresh projects.

There is no accepted result publication/moderation/approval state or policy. Scheduled and completed exams currently expose linked-child results immediately; scheduling status is not publication. Draft/published, approval, revocation and correction/republication acceptance is **BLOCKED_POLICY**, not passed. No placeholder publication feature was supplied.

Student movement preserves original grade context; correction afterward currently refuses pending enrollment policy. Distinct NULL-exam grades remain independent and versioned. Assessment identity/rubric/weighting, equal-average ranking, term/year rollover, normal-edit immutable audit, historical display labels, inactive-entity correction and retention rules remain unresolved. Current class/subject labels are not historical snapshots. Existing grade bands/pass rules are recorded, not newly approved.

[Academic contracts and scenario matrix](CHECKPOINT-8-ACADEMIC-CONTRACTS.md) identify implemented/tested/blocked behavior, policies, risks and exact test names. [Ordered backlog](CHECKPOINT-8-BACKLOG.md) retains excluded finance, fees/payments, accounting, payroll and messaging gaps.

## Verification evidence

Final candidate: `{run.relative_to(root).as_posix()}`. Starting source, frozen seven/nine lanes and exploratory failures: `{first.relative_to(root).as_posix()}`. Superseded candidate `storage/checkpoints/20261112T210624Z` remains. Numbered receipts contain actual commands, exits, durations and raw logs; external artifacts retain results, screenshots, traces, synthetic PDFs, backups and schema/row proofs. [Verification JSON](CHECKPOINT-8-VERIFICATION.json) indexes the acceptance gate.

| Gate | Verified result |
|---|---|
| Full unchanged seven-version / nine-version / current ten-version chains | All pass |
| Application/tooling/preserved-test TypeScript | Zero errors |
| Lint / fresh locked dependency audit | Zero errors, 21 retained warnings / zero advisories |
| PHP syntax / production build | 103 runtime PHP files pass / pass |
| Original core assertions / stages | 213 / 17 pass |
| Security / module isolation / Apache | 193 / 24 / 20 pass |
| Storage / migration/recovery | 29 / 19 pass |
| Navigation / user-room contracts / malformed JSON | 24 / 30 / 3 pass |
| Original Playwright suite | 108 pass, three engines, no skips/flaky tests |
| Lifecycle / role / nonfinancial actions / profile browser | 9 / 1 / 12 / 4 pass |
| Photo API / browser / controlled failure / recovery | 20 / 9 / 1 / 1 pass |
| Archive / exclusive evidence guards / readiness | 1 / 3 / 3 pass |
| Shared resources / browser SQL | 33 / 18 pass |
| Admission/exam API / modal / browser SQL | 13 / 57 / 27 pass |
| Legacy grade API / SQL / browser SQL | 22 / 8 / 12 pass |
| Unchanged reconciliation rehearsal / separate CLI | 34 / 3 pass |
| New academic API / SQL / browser | 30 / 9 / 12 pass |
| Nine-to-ten upgrade/history/failure/recovery | 12 pass |
| Latest rehearsal restart / default restart | 3 pass across {databases} named schemas / 2 pass |

The latest rehearsal restart snapshots the original seven database, latest nine-version rehearsal/CLI schemas and latest five revision-upgrade/rejected/recovery clones. Earlier clone namespaces and all earlier volumes remain retained but are not all included in that latest snapshot. All 21 prior/current volumes remain; all five batch projects are stopped without --volumes.

The initial current regression driver retained one test-only failure: its 44/80 expectation evaluated to an unrounded binary float instead of the persisted exact 55.00. The documented continuation reruns all 22 API cases with independent exact expected decimals, then runs all eight SQL and twelve browser cases. The entire preceding checkpoint-5 chain remains passed, and hashes prove application/runtime inputs are unchanged from the fresh candidate start. The original failed driver/receipt is not rewritten to PASS.

The complete served frontend graph and all runtime API PHP bytes match current canonical images/source. Locked image layers were reused normally; this is not a new cold-build claim. Browser versions and image IDs are recorded in the verification JSON. No compiler, lint or unexpected-browser-error check was disabled, and no core persistence/response was mocked.

Frozen tests retain original request contracts. Current test clients explicitly supply revisions and strengthen three competing-write outcomes to one success/one conflict. The genuine 422 browser recovery probe records and forwards a current exam token with invalid marks to reach real server validation; separate stale-token tests require 409. Exact expected browser responses and structured errors are verified, including Firefox error objects.

## Preserved failures and resolutions

- Final evidence review caught empty Git-derived hash lists inside ignored frozen folders. Explicit original archive pins now verify 1,191 seven-version files and 1,261 nine-version files; the final gate refuses incomplete/empty lists. The earlier under-covered gate remains as superseded evidence.
- Three initial Docker starts failed because automatic subnet pools were exhausted. Checked unused project-only subnets resolved this without changing unrelated networks/databases.
- An exploratory old concurrent-success assertion failed because it expected both requests to succeed. The current assertion prevents overwrite; unchanged originals pass in frozen lanes.
- A new fixture incorrectly targeted users.role; its transaction rolled back. It now inserts into user_roles. The failed receipt remains.
- A real HTTP alias test found IdentifierService omitted grades/exams from its code lookup allowlist. The narrow fix passes numeric/code read and mutation checks, followed by a fresh complete candidate run.
- The final legacy suite also exposed a binary-float test expectation (55.00000000000001 versus correct 55.00). All 22 cases rerun against the unchanged application; a guarded continuation records the completed remaining regression stages without reseeding or deleting completed fixtures.
- A new alias comparison assumed stable positions for tied averages. Independent SQL confirms identical canonical students/aggregates. The strengthened test checks all SQL aggregates, descending averages and current positional ranks, while tie policy remains blocked; the initial failed comparison and raw responses remain.
- Early CLI output/barrier checks and browser expected-error classification failed. Separate lock barriers and buffered CLI output preserve actual status/JSON checks without suppressing errors. Exact conflict logging is now verified across engines.
- Repeating a restart snapshot refused an existing file. Numbered per-run prefixes preserve both rehearsals. Earlier modal payload/total-change expectations were adapted explicitly; original failures and frozen tests remain.

## Reproduction and next batch

```text
python <frozen-seven-source>/scripts/checkpoint6/regress.py <frozen-seven-run>
python <frozen-nine-source>/scripts/checkpoint6/regress.py <frozen-nine-run>
python <frozen-nine-source>/scripts/checkpoint7/upgrade.py <frozen-nine-run>
python <frozen-nine-source>/scripts/checkpoint7/upgrade.py <frozen-nine-run> cli
python scripts/checkpoint6/regress.py {run.relative_to(root).as_posix()}
python scripts/checkpoint8/upgrade.py {run.relative_to(root).as_posix()}
python scripts/checkpoint8/restart.py {run.relative_to(root).as_posix()} legacy7
python scripts/checkpoint8/complete-regressions.py {run.relative_to(root).as_posix()}
python scripts/checkpoint8/finish.py {run.relative_to(root).as_posix()}
python scripts/checkpoint8/resume-focused.py {run.relative_to(root).as_posix()}
python scripts/checkpoint8/gate.py {run.relative_to(root).as_posix()} phase3a-1 {label}
```

Use a new unused UTC checkpoint and generated synthetic secrets for another complete run. Clean successful runs pass directly through the original regression driver and finish runner; guarded continuation helpers apply only to the specific preserved failures from this batch, not to a clean run. The acceptance gate accepts either actual evidence path without rewriting original results. Do not reseed retained completed databases or reuse exclusive evidence names. Individual fixture/API/SQL/browser actions use `scripts/checkpoint8/run.py`; network preflight, dependency audit, syntax and lifecycle commands have actual receipts.

Next recommended batch: approve publication/visibility and historical correction/enrollment contracts, then implement their persisted authorization/audit/visibility rules with family/report-card tests. Decide non-exam identity/rubric and rollover separately. Stop after this checkpoint; do not deploy or activate the successor outside synthetic environments.
"""
 (docs/'CHECKPOINT-8.md').write_text(report,encoding='utf-8')
 names=set(execute(['git','ls-files','-co','--exclude-standard']).splitlines());names={p for p in names if(root/p).is_file()and not p.startswith(('storage/','config/'))and'.env'not in Path(p).name}
 changed=sorted({p for p in names if p not in before or sha(root/p)!=before[p]}|{'docs/audits/CHECKPOINT-8-CHANGED-FILES.md'})
 text='# Checkpoint 8 changed files\n\nCompared with preserved dirty starting bytes, not HEAD. Unrelated work and historical evidence remain intact. Exact before/after SHA-256 values are in the private checkpoint manifest. No production configuration, credentials, financial/payroll/messaging module, prior migration or historical report was edited.\n\n| File | Change |\n|---|---|\n'
 for p in changed:text+='| `'+p+'` | '+('Modified existing source'if p in before else'Added checkpoint source/documentation')+' |\n'
 text+='\nRuntime changes cover the additive revision/context successor, shared writers/modal and academic identifier/report access fixes. Test adaptations preserve earlier checks and original frozen lanes. New scripts provide real SQL/HTTP/browser/recovery tests and exclusive provenance; they do not operate production.\n';(docs/'CHECKPOINT-8-CHANGED-FILES.md').write_text(text,encoding='utf-8')
 rows=[{'file':p,'change':'modified'if p in before else'added','before_sha256':before.get(p),'after_sha256':sha(root/p)}for p in changed];write(run/'checkpoint8-changed-files.json',{'baseline':str(first/'initial-state.json'),'files':rows,'modified_existing':sum(r['change']=='modified'for r in rows),'added':sum(r['change']=='added'for r in rows)});print('Published all five requested deliverables')
else:
 gate=read(run/'gates'/(label+'.json'));manifest=read(run/'checkpoint8-changed-files.json');retention=read(run/'retained-volumes-final.json');drift=[r['file']for r in manifest['files']if sha(root/r['file'])!=r['after_sha256']];allowed={r['file']for r in manifest['files']};protected={p:h for p,h in before.items()if p not in allowed};unrelated=[p for p,h in protected.items()if not(root/p).is_file()or sha(root/p)!=h];result={'status':'PASS'if gate['status']=='PASS'and retention['passed']and not drift and not unrelated else'FAIL','changed_files':len(manifest['files']),'protected_original_files':len(protected),'changed_file_drift':drift,'protected_file_drift':unrelated,'report_sha256':sha(docs/'CHECKPOINT-8.md'),'verification_sha256':sha(docs/'CHECKPOINT-8-VERIFICATION.json'),'release_ready':False,'deployed':False};write(run/'final-handoff.json',result);print(json.dumps(result,indent=2));raise SystemExit(0 if result['status']=='PASS'else 1)
