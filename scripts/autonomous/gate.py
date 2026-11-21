"""Checkpoint 3C acceptance using only this checkpoint starting snapshot and named evidence."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];label=sys.argv[3];focused='phase3c-1';browser=None
if run.parent!=root/'storage/checkpoints'or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or not re.fullmatch(r'phase3a-\d+',attempt)or not re.fullmatch(r'[a-z0-9-]+',label)or not re.fullmatch(r'phase3c-\d+',focused):raise SystemExit('Invalid gate input')
def read(p):return json.loads(p.read_text(encoding='utf-8'))
checks=[]
def check(name,ok,detail=None):checks.append({'name':name,'status':'PASS'if ok else'FAIL','detail':detail})
def cases(name,p,expected=None):
 rows=read(p)['results'];check(name,bool(rows)and all(r['status']=='PASS'for r in rows)and(expected is None or len(rows)==expected),{'total':len(rows),'failed':[r for r in rows if r['status']!='PASS']})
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
before=read(run/'initial-state.json')['source_sha256']
protected={p:h for p,h in before.items() if p.startswith(('docs/audits/','scripts/local/','tests/','api/database/')) and '__pycache__' not in p and not p.endswith('.pyc')}
changed=[p for p,h in protected.items() if not(root/p).is_file() or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('All historical reports, preserved tests and migrations unchanged',not changed,changed)
for config in ['package.json','package-lock.json','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json','eslint.config.js','playwright.config.ts']:
 check('Existing configuration unchanged '+config,hashlib.sha256((root/config).read_bytes()).hexdigest()==before[config])
audit=read(run/'dependency-audit.log')['metadata']['vulnerabilities'];check('Zero locked dependency advisories',audit['total']==0,audit)
check('All preserved regression stages exit zero',all(s['exit_code']==0 for s in stages))
check('Lint retains zero errors and 21 documented warnings','21 problems (0 errors, 21 warnings)' in (out/'lint.log').read_text(encoding='utf-8'))
cases('Nine-role private photo HTTP/SQL, formats, validation and concurrency',run/'container/avatar-api-2/avatar-api-results.json',20)
cases('Actual private-photo browser journeys and committed interruption',run/'container/avatar-browser-2/avatar-browser-results.json',9)
cases('Actual metadata failure preserves link/rows and cleans new file',run/'container/photo-failure-verify.json',1)
cases('Removing fixture trigger restores identical actual upload operation',run/'container/photo-failure-recover.json',1)
cases('Evidence cannot be overwritten or falsely record command success',run/'capture-guard-results.json',3)
for name,filename,count in [('Prior lifecycle regression','lifecycle-results.json',9),('Prior role invalidation','role-probe-after.json',1),('Prior selected action contracts','action-results.json',12),('Prior profile interruption/cancel/save','browser-actions-results.json',4)]:cases(name,run/'container'/focused/filename,count)
check('All prior focused runner stages succeed',all(s['exit_code']==0 for s in read(run/'container'/focused/'runner.json')['stages']))
for name in ['source','image-source']:
 proof=read(run/(label+'-'+name+'-proof.json'));check('Current '+name+' matches tested image and host',proof['matched'] and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':len(proof['host_sha256']),'drift':proof['drift']})
check('Complete live frontend assets match final verification image',read(run/'compiled-assets-verified.json')['matched'])
check('Independent storage/migration/inspection stages succeed',all(s['exit_code']==0 for s in read(run/'autonomous-regression-phase3a-1.json')['stages']))
check('Temporary failure trigger was removed',read(run/'photo-failure-remove-2.json')['exit_code']==0)
check('Build network configuration parses and deadline actually interrupts a child',read(run/'apt-bounds-config.json')['exit_code']==0 and read(run/'build-timeout-probe.json')['exit_code']==124)
record={'status':'PASS' if all(c['status']=='PASS' for c in checks) else 'FAIL','scope':'Local synthetic functional acceptance for the private-photo batch and evidence-tool hardening; no release/staging/production admission','checks':checks,'stages':stages,'source_label':label,'limitations':['Canonical cold browser dependency build interrupted due slow package transport; verified cached browser stack used with actual new GD module and current code','Cold timeout-hardened dependency path not rerun; configuration/cutoff verified without networking','No all-feature/role/UI certification beyond named scenarios','No finance/payroll/messaging implementation or real provider use'],'release_ready':False,'deployed':False}
dest=run/'gates';dest.mkdir(exist_ok=True)
with (dest/'autonomous-b1-verified.json').open('x') as f:json.dump(record,f,indent=2)
print(json.dumps({'status':record['status'],'failed':[c['name'] for c in checks if c['status']!='PASS']},indent=2));raise SystemExit(0 if record['status']=='PASS' else 1)
