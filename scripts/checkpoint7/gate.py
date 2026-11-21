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
check('All 102 runtime PHP files pass syntax validation','102 runtime PHP files; 0 failed'in(out/'php-syntax.log').read_text(encoding='utf8'))
audit=read(run/'dependency-audit.log')['metadata']['vulnerabilities'];check('Fresh locked dependency audit has zero advisories',audit['total']==0,audit)
check('Lint has zero errors and retained warnings','21 problems (0 errors, 21 warnings)'in(out/'lint.log').read_text(encoding='utf8'))
check('Canonical default build succeeds',read(run/'docker-build-1.json')['exit_code']==0)
check('Complete constrained regression chain succeeds',read(run/'checkpoint6-regression-1.json')['status']=='PASS')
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
before=read(run/'batch-starting-state.json')['source_sha256'];allowed={'.gitattributes','.dockerignore','docker/checkpoint/Dockerfile','api/database/canonical-manifest.json','api/services/GradeIntegrity.php','scripts/checkpoint2/migration-tests.php','scripts/checkpoint3/contracts.mjs','scripts/checkpoint5/fixtures.php','scripts/checkpoint5/api.mjs','scripts/checkpoint6/api.mjs','scripts/checkpoint6/integrity.php'}
protected={p:h for p,h in before.items()if p not in allowed and '__pycache__'not in p and not p.endswith('.pyc')}
drift=[p for p,h in protected.items()if not(root/p).is_file()or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('Only eleven scoped existing inputs changed; all other code evidence and seven pinned migrations preserved',not drift,{'protected':len(protected),'drift':drift})
first=root/'storage/checkpoints'/read(run/'batch-provenance.json')['batch_start_run'];legacy_meta=read(first/'legacy-provenance.json');legacy=Path(legacy_meta['run_root']);frozen=Path(legacy_meta['source_root'])
for folder in [run,first]:
 archive=read(folder/'original-source-manifest.json');check('Exact original archive preserved '+folder.name,all(hashlib.sha256((folder/'original-source'/p).read_bytes()).hexdigest()==h for p,h in archive.items()),{'files':len(archive)})
check('Frozen compatibility source is exactly the original batch input',all(hashlib.sha256((frozen/p).read_bytes()).hexdigest()==h for p,h in legacy_meta['source_archive_sha256'].items()))
check('Whole original regression chain passed unchanged on legacy seven-version schema',read(legacy/'checkpoint6-regression-1.json')['status']=='PASS')
old_manifest=read(first/'original-source/api/database/canonical-manifest.json');manifest=read(root/'api/database/canonical-manifest.json')
check('Exactly two append-only successors preserve all seven original manifest entries',len(manifest['migrations'])==9 and manifest['migrations'][:7]==old_manifest['migrations'] and manifest['baseline_contract_sha256']==old_manifest['baseline_contract_sha256'])
check('Every canonical migration file matches its pinned hash',all(hashlib.sha256((root/'api/database'/r['file']).read_bytes()).hexdigest()==r['sha256']for r in manifest['migrations']))
attrs=(run/'migration-attributes.log').read_text(encoding='utf8');check('New migration bytes are protected from checkout normalization',read(run/'migration-attributes.json')['exit_code']==0 and all('api/database/migrations/'+name+': text: unset'in attrs for name in ['20261112_grade_archive.php','20261112_grade_identity.php']))
latest=max((first/'container').glob('checkpoint7-upgrade-*'),key=lambda p:int(p.name.rsplit('-',1)[1]));cases('Clone reconciliation migration concurrency and recovery rehearsal',latest/'results.json',34)
check('Clone rehearsal actual command exits zero',read(first/(latest.name+'.json'))['exit_code']==0)
custody=read(latest/'custody.json');check('Source database unchanged and explicit archive plan applied',custody['source_unchanged']and custody['applied']['superseded_rows_archived']==2 and len(custody['applied']['journal_ids'])==2,custody)
cli=max((first/'container').glob('checkpoint7-cli-*'),key=lambda p:int(p.name.rsplit('-',1)[1]));cases('Separate CLI plan refusal and exact-file application',cli/'results.json',3);check('CLI rehearsal command exits zero',read(first/(cli.name+'.json'))['exit_code']==0)
cases('Latest rehearsal clone restart durability',first/'container/checkpoint7-compat-restart/results.json',3)
cases('Default constrained database restart durability',run/'container/checkpoint7-constrained-restart/results.json',2)
for kind,folder in [('compat',first),('constrained',run)]:
 for phase in ['before','coordinated','after']:check(kind+' coordinated restart '+phase,read(folder/('checkpoint7-'+kind+'-restart-'+phase+'.json'))['exit_code']==0)
schema=read(run/(label+'-schema.json'));check('Actual constrained default schema has all nine exact migration receipts',schema['matched'] and schema['migrations']=={r['version']:r['sha256']for r in manifest['migrations']})
check('Actual default grade key is unique over school exam student',len(schema['index'])==3 and [r['COLUMN_NAME']for r in schema['index']]==['school_id','exam_id','student_id']and all(int(r['NON_UNIQUE'])==0 for r in schema['index']))
check('Constrained full-regression database has no duplicate grade groups',schema['duplicate_groups']==0)
audit=read(run/'container/checkpoint6-api-1/grade-integrity-report.json');check('Read-only API suite reports enforced index without invalid context or duplicate rows',audit['unique_index_enforced']and audit['unique_index_preflight']=='ENFORCED'and audit['duplicate_groups']==[]and audit['invalid_exam_grade_ids']==[])
record={'checkpoint':'7','status':'PASS'if all(c['status']=='PASS'for c in checks)else'FAIL','scope':'Explicit synthetic clone reconciliation with complete original snapshots and restore proof, canonical archive/unique/ownership successors, unchanged legacy compatibility and full constrained-schema regressions. No real-school reconciliation or deployment.','checks':checks,'test_attempts':test_attempts,'raw_stages':stages,'compatibility_run':str(legacy),'clone_custody':custody,'canonical_versions':9,'release_ready':False,'deployed':False}
(run/'gates').mkdir(exist_ok=True)
with(run/'gates'/(label+'.json')).open('x')as f:json.dump(record,f,indent=2)
print(json.dumps({'status':record['status'],'failed':[c['name']for c in checks if c['status']!='PASS']},indent=2))
raise SystemExit(0 if record['status']=='PASS'else 1)
