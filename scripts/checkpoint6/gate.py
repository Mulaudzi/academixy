"""Checkpoint 6 acceptance from explicit current-run evidence; no release admission."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];label=sys.argv[3];browser=None
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'phase3a-\d+',attempt) or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid scope')
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
checks=[]
def check(name,ok,detail=None):checks.append({'name':name,'status':'PASS'if ok else'FAIL','detail':detail})
def cases(name,p,count):
 rows=read(p)['results'];check(name,len(rows)==count and all(r['status']=='PASS'for r in rows),{'total':len(rows),'failed':[r for r in rows if r['status']!='PASS']})
out=run/'container'/attempt;stages=read(out/'run-phase3a.json')['results']
required=['typescript','tooling-typescript','test-typescript','lint','php-syntax','legacy-browser-discovery','php-mail','build','core-runner','built-browser','apache-boundaries','launch-readonly','phase2b-security','phase2b-crud','phase3a-fixtures','phase3a-contracts','phase3a-malformed-json']
for name in required:
 stage=next((r for r in stages if r['name']==name),None);check(name,stage is not None and stage['exit_code']==0,stage)
core=read(out/'core-verification-run.json')['results'];check('All 17 original core stages',len(core)==17 and all(r['status']=='PASS'for r in core))
total=passed=0
for p in list(out.glob('core-*.json'))+[out/'smoke-results.json']:
 if p.name=='core-verification-run.json':continue
 for r in read(p).get('results',[]):total+=1;passed+=int(r.get('status')=='PASS'or(r.get('status')==200 and r.get('success')is True))
check('Original 213 assertions preserved and passed',total==213 and passed==213,{'total':total,'passed':passed})
cases('Security and permissions',out/'checkpoint-2b-security.json',193)
cases('Module isolation',out/'checkpoint-2b-crud.json',24)
cases('Apache boundaries',out/'apache-boundaries.json',20)
cases('Original launch/navigation checks',out/'launch-readonly.json',24)
cases('Independent user/room and SQL bridge contracts',out/'checkpoint3-contracts.json',30)
cases('Malformed JSON is controlled without losing anonymous authentication',out/'malformed-json-after.json',3)
cases('User archive retains history and invalidates sessions',run/'container/user-archive-extra.json',1)
storage=max((run/'container').glob('storage-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1]));cases('Canonical default/configured storage',storage,29)
migrations=max((run/'runtime').glob('checkpoint-2b-migration-tests-*.json'),key=lambda p:p.stat().st_mtime);cases('Independent migration/recovery adversarial scenarios',migrations,19)
pw=read((run/'container'/browser if browser else out)/'playwright-results.json');stats=pw['stats'];check('All 108 browser tests, no skipped/flaky/interrupted tests',stats.get('expected')==108 and all(stats.get(k,0)==0 for k in ['unexpected','skipped','flaky']),stats)
discovery=(out/'legacy-browser-discovery.log').read_text(encoding='utf-8');check('Discovery includes every configured engine',all('['+b+']'in discovery for b in ['chromium','firefox','webkit'])and'Total: 108 tests in 2 files'in discovery)

before=read(run/'batch-starting-state.json')['source_sha256'];allowed={'.dockerignore','docker/checkpoint/Dockerfile','api/controllers/GradeController.php','api/controllers/ExamController.php','api/middleware/CoreScope.php','api/routes/api.php','scripts/checkpoint3c/browser-actions.mjs'}
protected={p:h for p,h in before.items() if p not in allowed and '__pycache__' not in p and not p.endswith('.pyc')}
drift=[p for p,h in protected.items() if not(root/p).is_file() or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('Only seven scoped existing inputs changed; all earlier code/tests/configs/reports/migrations preserved',not drift,{'protected':len(protected),'drift':drift})
archive=read(run/'original-source-manifest.json');check('Entire non-secret starting archive retained',all(hashlib.sha256((run/'original-source'/p).read_bytes()).hexdigest()==h for p,h in archive.items()),{'files':len(archive)})
first=root/'storage/checkpoints'/read(run/'batch-provenance.json')['batch_start_run'];archive=read(first/'original-source-manifest.json')
check('Original failed-run archive and batch starting bytes preserved',all(hashlib.sha256((first/'original-source'/p).read_bytes()).hexdigest()==h for p,h in archive.items())and(first/'initial-state.json').read_bytes()==(run/'batch-starting-state.json').read_bytes(),{'files':len(archive)})
old_results=read(first/'container/checkpoint6-api-1/results.json')['results']
check('First routing failure evidence retained without relabeling',len(old_results)==22 and sum(r['status']=='FAIL'for r in old_results)==19 and read(first/'checkpoint6-regression-1.json')['status']=='FAILED')

check('Mandatory full runner stages pass',all(r['exit_code']==0 for r in stages))
for name,filename,count in [('Lifecycle','lifecycle-results.json',9),('Role invalidation','role-probe-after.json',1),('Nonfinancial action contracts','action-results.json',12),('Original profile browser','browser-actions-results.json',4)]:cases(name,run/'container/phase3c-2'/filename,count)
check('All 3C runner stages pass',all(s['exit_code']==0 for s in read(run/'container/phase3c-2/runner.json')['stages']))
cases('Photo API/SQL regression',run/'container/avatar-api-1/avatar-api-results.json',20)
cases('Photo browser regression',run/'container/avatar-browser-1/avatar-browser-results.json',9)
cases('Actual photo DB failure cleanup',run/'container/photo-failure-verify.json',1)
cases('Photo persistence recovery',run/'container/photo-failure-recover.json',1)
cases('Exclusive evidence guards',run/'capture-guard-results.json',3)
check('Synthetic failure trigger removed',read(run/'photo-failure-remove.json')['exit_code']==0)
test_attempts={}
for name,prefix,count in [('Shared resource lifetime component tests','checkpoint4-resources',33),('Actual resource browser and SQL journeys','checkpoint4-browser',18)]:
 folder=max((run/'container').glob(prefix+'-*'),key=lambda p:int(p.name.rsplit('-',1)[1])).name;test_attempts[name]=folder
 rows=read(run/'container'/folder/'results.json')['results'];check(name,len(rows)==count and all(r['status']=='PASS'for r in rows)and all(sum(r['engine']==b for r in rows)==count//3 for b in ['chromium','firefox','webkit']),{'total':len(rows),'failed':[r for r in rows if r['status']!='PASS']})
 check(name+' process exits zero',read(run/(folder+'.json'))['exit_code']==0)
for receipt in ['docker-phase3c-2','avatar-api-1','avatar-browser-1','archive-supplemental','photo-failure-prepare','photo-failure-install','photo-failure-verify','photo-failure-remove','photo-failure-recover','readiness-contract-1']:
 check('Successful actual command '+receipt,read(run/(receipt+'.json'))['exit_code']==0)
ready=read(run/'container/readiness-contract-1/playwright-results.json')['stats'];check('Public-event readiness held-request proof in all engines',ready['expected']==3 and all(ready.get(k,0)==0 for k in ['unexpected','skipped','flaky']),ready)
for name in ['api','image']:
 proof=read(run/(label+'-'+name+'-source-proof.json'));check('Current '+name+' source matches tested runtime',proof['matched'] and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':proof['files'],'drift':proof['drift']})
check('Complete served assets match final canonical runner graph',read(run/(label+'-assets.json'))['matched'])
for kind in ['api','image']:
 a=read(run/('checkpoint6-tested-'+kind+'-source-proof.json'))['host_sha256'];b=read(run/(label+'-'+kind+'-source-proof.json'))['host_sha256'];drift=[p for p in a if a[p]!=b.get(p)]
 check('Final '+kind+' source differs only by exact recovered selector',set(a)==set(b) and set(drift)==({'scripts/checkpoint3c/browser-actions.mjs','scripts/checkpoint6/integrity.php','scripts/checkpoint6/browser.mjs'}if kind=='image'else set()),drift)

check('All 99 actual runtime PHP files passed syntax validation','99 runtime PHP files; 0 failed'in(out/'php-syntax.log').read_text(encoding='utf-8'))

audit=read(run/'dependency-audit.log')['metadata']['vulnerabilities'];check('Zero locked dependency advisories',audit['total']==0,audit)
check('Full lint zero errors and retained 21 warnings','21 problems (0 errors, 21 warnings)'in(out/'lint.log').read_text(encoding='utf-8'))
check('Final canonical source rebuild exits zero',read(run/'docker-build-1.json')['exit_code']==0)
check('Fresh dependency audit command exits zero',read(run/'dependency-audit.json')['exit_code']==0)
pipeline=read(run/'checkpoint6-regression-1.json')
check('Second original invocation retains its real focused-stage failure',pipeline['status']=='FAILED' and len(pipeline['stages'])==1 and pipeline['stages'][0]['exit_code']==1)
recovered=read(run/'checkpoint6-recovery-1.json')
check('First recovery retains exact temporary-schema assertion failure after all earlier stages pass',recovered['status']=='FAILED' and len(recovered['stages'])==16 and [s['exit_code']for s in recovered['stages']]==[0]*15+[1])
finished=read(run/'checkpoint6-recovery-2.json')
check('Integrity suite passes; browser fixture status failure retained',finished['status']=='FAILED' and len(finished['stages'])==2 and [s['exit_code']for s in finished['stages']]==[0,1])
last=read(run/'checkpoint6-recovery-3.json');check('Complete corrected browser suite passes',last['status']=='PASS' and len(last['stages'])==1 and last['stages'][0]['exit_code']==0)
setup_log=(run/'checkpoint6-browser-1.log').read_text(encoding='utf8');check('Initial browser setup failure is exactly 201 versus 200',read(run/'checkpoint6-browser-1.json')['exit_code']==1 and 'actual: 201'in setup_log and 'expected: 200'in setup_log and '/students'in setup_log)
original_integrity=read(run/'container/checkpoint6-integrity-1/results.json')['results'];broken=[r for r in original_integrity if r['status']!='PASS']
check('Initial integrity failure is exactly scratch visibility in SHOW TABLES',len(original_integrity)==8 and len(broken)==1 and broken[0]['message']=='Main schema mutation',broken)
schemas=read(run/'container/checkpoint6-integrity-2/schema-evidence.json')
check('Every persistent table definition identical before during and after scratch experiments',schemas['before']==schemas['after_cleanup'] and {p:h for p,h in schemas['with_owned_temporaries'].items()if p not in ['cp6_clean','cp6_conflict']}==schemas['before'])
failed=read(run/'container/phase3c-1/browser-actions-results.json')['results'];failures=[r for r in failed if r['status']!='PASS']
check('Focused failure is exactly the preserved profile locator ambiguity',len(failed)==4 and len(failures)==1 and 'strict mode violation'in failures[0]['message'] and failures[0]['errors']==[] and failures[0]['consoleErrors']==[] and failures[0]['httpErrors']==[],failures)
original_selector=(first/'original-source/scripts/checkpoint3c/browser-actions.mjs').read_bytes()
check('Only the exact profile-panel locator changed; every other assertion/guard preserved',(root/'scripts/checkpoint3c/browser-actions.mjs').read_bytes()==original_selector.replace(b"await page.getByText('BrowserPersisted',{exact:true}).waitFor();",b"await page.getByRole('main').getByText('BrowserPersisted',{exact:true}).waitFor();"))

versions=read(run/(label+'-runtime.json'));check('All three actual canonical browser engines launch and record their versions',set(versions['browsers'])=={'chromium','firefox','webkit'},versions)
for action in ['storage','migration-tests','inspect']:
 receipts=sorted(run.glob('docker-'+action+'-*.json'));check('Independent '+action+' succeeds',bool(receipts) and read(receipts[-1])['exit_code']==0)
for name,prefix,count in [('Workflow modal lifetimes','checkpoint5-modals',57),('Workflow API integrity and privacy','checkpoint5-api',13),('Actual admission and marks browser/SQL','checkpoint5-browser',27)]:
 folder=max((run/'container').glob(prefix+'-*'),key=lambda p:int(p.name.rsplit('-',1)[1])).name;test_attempts[name]=folder
 cases(name,run/'container'/folder/'results.json',count)
 check(name+' command exits zero',read(run/(folder+'.json'))['exit_code']==0)
 if prefix!='checkpoint5-api':
  rows=read(run/'container'/folder/'results.json')['results'];check(name+' covers every engine',all(sum(r['engine']==engine for r in rows)==count//3 for engine in ['chromium','firefox','webkit']))
check('Guarded actual database fixtures executed',read(run/'checkpoint5-fixtures-1.json')['exit_code']==0)
for name,prefix,count in [('Legacy grades API and SQL integrity','checkpoint6-api',22),('Read-only reconciliation and disposable constraint experiments','checkpoint6-integrity',8),('Legacy-to-modal compiled app browser/SQL','checkpoint6-browser',12)]:
 folder=max((run/'container').glob(prefix+'-*'),key=lambda p:int(p.name.rsplit('-',1)[1])).name;test_attempts[name]=folder
 cases(name,run/'container'/folder/'results.json',count)
 check(name+' command exits zero',read(run/(folder+'.json'))['exit_code']==0)
 if prefix.endswith('browser'):
  rows=read(run/'container'/folder/'results.json')['results'];check(name+' covers every engine',all(sum(r['engine']==engine for r in rows)==4 for engine in ['chromium','firefox','webkit']))
check('Guarded grade fixtures executed',read(run/'checkpoint6-fixtures-1.json')['exit_code']==0)
for mode in ['before','after']:cases('Controlled archived legacy writer probe '+mode,run/'container'/('legacy2-probe-'+mode)/'results.json',2)
interrupted=read(run/'legacy-probe-interrupted.json');check('Interrupted supplemental attempt restored before retry and executed no HTTP probe',not interrupted['probe_cases_started'] and not interrupted['probe_runtime_marker_created'] and read(run/'legacy-emergency-restore.json')['exit_code']==0 and read(run/'docker-restart-1.json')['exit_code']==0)
restored=read(run/'legacy2-source-restoration.json');check('Archived writer restored to exact current source',restored['restored_exactly'] and restored['current_sha256']==hashlib.sha256((root/'api/controllers/GradeController.php').read_bytes()).hexdigest() and restored['archived_sha256']==before['api/controllers/GradeController.php'])
for name in ['legacy2-probe-before','legacy2-probe-after','legacy2-install-archived','legacy2-restart-archived','legacy2-restore-current','legacy2-restart-current']:check('Controlled probe command '+name,read(run/(name+'.json'))['exit_code']==0)
audit=read(run/'container/legacy2-probe-after/grade-integrity-report.json');check('Final read-only preflight blocks unresolved conflicts and applies no changes',audit['read_only'] and not audit['changes_applied'] and audit['unique_index_preflight']=='BLOCKED_PRESERVE_EXISTING_ROWS' and len(audit['duplicate_groups'])==2,audit['unique_index_preflight'])
expected_conflicts={int(read(run/'runtime/workflow6-fixtures.json')['legacyExam']),int(read(run/'runtime/checkpoint6-probe.json')['exam']['id'])}
check('No new duplicate group beyond the exact two deliberate fixtures',{int(g['exam_id'])for g in audit['duplicate_groups']}==expected_conflicts and all(int(g['row_count'])==2 for g in audit['duplicate_groups']))
record={'checkpoint':'6','status':'PASS'if all(c['status']=='PASS'for c in checks)else'FAIL','scope':'Active application score writers share exam serialization and validation; existing conflicts preserved and blocked; read-only reconciliation evidence and disposable unique-index proof only. No canonical constraint installation, production reconciliation or deployment.','checks':checks,'test_attempts':test_attempts,'raw_stages':stages,'regression_pipeline':pipeline,'recovery_pipeline':recovered,'final_recovery_pipeline':finished,'browser_recovery_pipeline':last,'acceptance_note':'Original failed invocations retained; exact profile locator correction, whole focused stage repeated and every remaining suite run; temporary table visibility diagnosed and exact persistent fingerprint verified after owned scratch cleanup; application sources unchanged during recovery','release_ready':False,'deployed':False}
(run/'gates').mkdir(exist_ok=True)
with(run/'gates'/(label+'.json')).open('x')as f:json.dump(record,f,indent=2)
print(json.dumps({'status':record['status'],'failed':[c['name']for c in checks if c['status']!='PASS']},indent=2))
raise SystemExit(0 if record['status']=='PASS'else 1)
