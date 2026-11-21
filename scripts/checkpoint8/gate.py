"""Checkpoint 6 acceptance from explicit current-run evidence; no release admission."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];label=sys.argv[3];browser=None
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'phase3a-\d+',attempt) or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid scope')
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))

def completed(pattern,fallback,tail=None):
 paths=list(run.glob(pattern))
 if paths:return read(max(paths,key=lambda p:int(p.stem.rsplit('-',1)[1])))
 record=read(run/fallback);initial=read(run/'initial-state.json')['source_sha256'];pins={p:h for p,h in initial.items()if p.startswith(('api/','src/','public/','docker/'))or p in ['package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json']}
 return {**record,'mode':'uninterrupted-original-run','origin':fallback,'runtime_unchanged':bool(pins)and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in pins.items()),'runtime_sha256':pins,'stages':record['stages'][-tail:]if tail else record['stages']}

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

check('Mandatory full runner stages pass',all(r['exit_code']==0 for r in stages))
for name,filename,count in [('Lifecycle','lifecycle-results.json',9),('Role invalidation','role-probe-after.json',1),('Nonfinancial action contracts','action-results.json',12),('Original profile browser','browser-actions-results.json',4)]:cases(name,run/'container/phase3c-1'/filename,count)
check('All 3C runner stages pass',all(s['exit_code']==0 for s in read(run/'container/phase3c-1/runner.json')['stages']))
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
for receipt in ['docker-phase3c-1','avatar-api-1','avatar-browser-1','archive-supplemental','photo-failure-prepare','photo-failure-install','photo-failure-verify','photo-failure-remove','photo-failure-recover','readiness-contract-1']:
 check('Successful actual command '+receipt,read(run/(receipt+'.json'))['exit_code']==0)
ready=read(run/'container/readiness-contract-1/playwright-results.json')['stats'];check('Public-event readiness held-request proof in all engines',ready['expected']==3 and all(ready.get(k,0)==0 for k in ['unexpected','skipped','flaky']),ready)
for name in ['api','image']:
 proof=read(run/(label+'-'+name+'-source-proof.json'));check('Current '+name+' source matches tested runtime',proof['matched'] and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':proof['files'],'drift':proof['drift']})
check('Complete served assets match final canonical runner graph',read(run/(label+'-assets.json'))['matched'])
check('All 103 runtime PHP files pass syntax validation','103 runtime PHP files; 0 failed'in(out/'php-syntax.log').read_text(encoding='utf8'))
audit=read(run/'dependency-audit-parsed.json')['metadata']['vulnerabilities'];check('Fresh locked dependency audit has zero advisories',audit['total']==0 and read(run/'dependency-audit.json')['exit_code']==0,audit)
check('Lint has zero errors and retained warnings','21 problems (0 errors, 21 warnings)'in(out/'lint.log').read_text(encoding='utf8'))
check('Canonical default build succeeds',read(run/'docker-build-1.json')['exit_code']==0)
check('Complete constrained regression chain succeeds',completed('checkpoint8-regression-completion-*.json','checkpoint6-regression-1.json',3)['status']=='PASS' and read(run/'checkpoint5-regression-1.json')['status']=='PASS')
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

first=root/'storage/checkpoints'/read(run/'batch-provenance.json')['batch_start_run']
before=read(first/'initial-state.json')['source_sha256']
allowed={'.dockerignore','.gitattributes','api/controllers/ExamController.php','api/controllers/GradeController.php','api/database/canonical-manifest.json','api/index.php','api/middleware/CoreScope.php','api/routes/api.php','api/services/ExamGradeWriter.php','api/services/IdentifierService.php','docker/checkpoint/Dockerfile','scripts/checkpoint3/contracts.mjs','scripts/checkpoint3c/actions.mjs','scripts/checkpoint5/api.mjs','scripts/checkpoint5/browser.mjs','scripts/checkpoint5/fixtures.php','scripts/checkpoint5/modals.mjs','scripts/checkpoint6/api.mjs','scripts/checkpoint6/browser.mjs','scripts/local/core-workflows.mjs','src/components/core/ExamMarks.tsx','tests/workflows/harness.tsx'}
protected={p:h for p,h in before.items()if p not in allowed};drift=[p for p,h in protected.items()if not(root/p).is_file()or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('All existing code and historical evidence outside the exact 22-file allowlist remain unchanged',not drift,{'protected_files':len(protected),'drift':drift})
check('Exact starting dirty source archive remains unchanged',all(hashlib.sha256((first/'original-source'/p).read_bytes()).hexdigest()==h for p,h in before.items()),{'files':len(before)})
manifest=read(root/'api/database/canonical-manifest.json');original=read(first/'original-source/api/database/canonical-manifest.json')
check('One additive technical successor preserves all nine original manifest entries',len(manifest['migrations'])==10 and manifest['migrations'][:9]==original['migrations'] and manifest['baseline_contract_sha256']==original['baseline_contract_sha256'])
check('Every migration and dependency still matches its pinned bytes',all(hashlib.sha256((root/'api/database'/name).read_bytes()).hexdigest()==h for row in manifest['migrations'] for name,h in {row['file']:row['sha256'],**row.get('dependencies',{})}.items()))
check('Migration source byte safety verified before implementation',read(first/'migration-safety.json')['status']=='PASS')
attrs=(run/'migration-attributes.log').read_text(encoding='utf8');check('New migration checkout normalization is disabled',read(run/'migration-attributes.json')['exit_code']==0 and 'api/database/migrations/20261112_grade_revisions.php: text: unset'in attrs)
for kind,expected_versions in [('legacy7',7),('baseline9',9)]:
 meta=read(run/(kind+'-provenance.json'));target=Path(meta['run']);source=Path(meta['source']);proof=read(max(run.glob('frozen-source-archive-proof-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1])))[kind];reference=first/'initial-state.json'if kind=='baseline9'else root/'storage/checkpoints/20261112T195052Z/legacy-provenance.json';initial=read(reference)['source_sha256'if kind=='baseline9'else'source_archive_sha256'];check(kind+' explicit archive proof is complete and matches the original input pins',proof['passed'] and len(initial)>1000 and proof['files']==len(initial) and proof['source_sha256']==initial)
 check(kind+' original full regression driver passed unchanged',read(target/'checkpoint6-regression-1.json')['status']=='PASS')
 check(kind+' frozen source bytes remain exactly their captured inputs',all(hashlib.sha256((source/p).read_bytes()).hexdigest()==h for p,h in initial.items()),{'files':len(initial)})
 frozen=read(source/'api/database/canonical-manifest.json');check(kind+' expected manifest prefix preserved',len(frozen['migrations'])==expected_versions and manifest['migrations'][:expected_versions]==frozen['migrations'])
 cases(kind+' original API security',target/'container/phase3a-1/checkpoint-2b-security.json',193)
 pwstats=read(target/'container/phase3a-1/playwright-results.json')['stats'];check(kind+' all 108 original browsers without skips or flaky results',pwstats.get('expected')==108 and all(pwstats.get(k,0)==0 for k in ['unexpected','skipped','flaky']),pwstats)
meta9=read(run/'baseline9-provenance.json');nine=Path(meta9['run'])
for prefix,count in [('checkpoint7-upgrade',34),('checkpoint7-cli',3)]:
 folder=max((nine/'container').glob(prefix+'-*'),key=lambda p:int(p.name.rsplit('-',1)[1]));cases('Unchanged '+prefix+' full rehearsal',folder/'results.json',count);check(prefix+' actual command exits zero',read(nine/(folder.name+'.json'))['exit_code']==0)
for prefix,count in [('checkpoint8-api',30),('checkpoint8-sql',9),('checkpoint8-browser',12),('checkpoint8-upgrade',12)]:
 folder=max((run/'container').glob(prefix+'-*'),key=lambda p:int(p.name.rsplit('-',1)[1]));test_attempts[prefix]=folder.name;cases(prefix+' actual academic scenarios',folder/'results.json',count);check(prefix+' actual command exits zero',read(run/(folder.name+'.json'))['exit_code']==0)
 if prefix=='checkpoint8-browser':
  rows=read(folder/'results.json')['results'];check('Four academic browser scenarios in every engine',all(sum(r['engine']==engine for r in rows)==4 for engine in ['chromium','firefox','webkit']))
 if prefix=='checkpoint8-upgrade':
  inputs=read(run/(folder.name+'-inputs.json'))['source_sha256'];check('Exact executed upgrade PHP and migration inputs still match current sources',all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in inputs.items()));
  custody=read(folder/'custody.json');check('Original nine-version database unchanged through revision upgrade rehearsals',custody['source_unchanged']);check('Dedicated failed and recovery schemas are retained',set(custody['schemas'])=={'work','restore','invalid','partial','recover'})
for kind,count in [('legacy7',3),('default',2)]:
 folder=max((run/'container').glob('checkpoint8-'+kind+'-restart-*'),key=lambda p:int(p.name.rsplit('-',1)[1]));cases(kind+' full database restart and history durability',folder/'results.json',count)
 for phase in ['before','coordinated','after']:check(kind+' coordinated restart '+phase,read(run/(folder.name+'-'+phase+'.json'))['exit_code']==0)
schema=read(run/(label+'-schema.json'));check('Actual default database has all ten exact migration receipts',schema['matched'] and schema['migrations']=={r['version']:r['sha256']for r in manifest['migrations']})
check('Actual default key is unique over school exam student',len(schema['index'])==3 and [r['COLUMN_NAME']for r in schema['index']]==['school_id','exam_id','student_id'] and all(int(r['NON_UNIQUE'])==0 for r in schema['index']))
check('Actual default grade groups remain unique',schema['duplicate_groups']==0)
for name in ['checkpoint8-php-syntax','checkpoint8-node-syntax','checkpoint8-browser-syntax','checkpoint8-orchestration-syntax']:
 receipts=[p for p in run.glob(name+'-*.json')if re.fullmatch(re.escape(name)+r'-\d+\.json',p.name)];latest=max(receipts,key=lambda p:int(p.stem.rsplit('-',1)[1]))if receipts else None;check(name+' passed on final inputs',latest is not None and read(latest)['exit_code']==0)
syntax_logs=[p for p in run.glob('checkpoint8-orchestration-syntax-*.log')if re.fullmatch(r'checkpoint8-orchestration-syntax-\d+\.log',p.name)];syntax=read(max(syntax_logs,key=lambda p:int(p.stem.rsplit('-',1)[1])));check('Parsed host orchestration bytes remain unchanged',all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in syntax.items()));
completion=completed('checkpoint8-regression-completion-*.json','checkpoint6-regression-1.json',3);check('Final regression evidence retains earlier receipts and unchanged runtime with all three grade stages passing',completion['runtime_unchanged'] and len(completion['stages'])==3 and all(s['exit_code']==0 for s in completion['stages']) and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in completion['runtime_sha256'].items()));
focused=completed('candidate-focused-completion-*.json','candidate-focused-verification.json');check('Final focused academic evidence preserves receipts and passes every actual command',focused['status']=='PASS' and focused['runtime_unchanged'] and all(s['exit_code']==0 for s in focused['stages']));
record={'checkpoint':'8','status':'PASS'if all(c['status']=='PASS'for c in checks)else'FAIL','scope':'Bounded local synthetic technical integrity checks; separate unchanged seven/nine schema lanes and additive ten-version implementation. Publication, corrections, rollover and non-exam rubric policy remain unaccepted. No production or provider access/deployment.','checks':checks,'test_attempts':test_attempts,'canonical_versions':10,'policy_blockers':['result-publication-and-visibility','historical-corrections-and-enrollment','normal-grade-edit-audit-and-retention','non-exam-identity-rubric-weighting','historical-labels-and-rollover','class-ranking-ties'],'release_ready':False,'deployed':False}
(run/'gates').mkdir(exist_ok=True)
with(run/'gates'/(label+'.json')).open('x')as f:json.dump(record,f,indent=2)
print(json.dumps({'status':record['status'],'checks':len(checks),'failed':[c['name']for c in checks if c['status']!='PASS']},indent=2))
raise SystemExit(0 if record['status']=='PASS'else 1)
