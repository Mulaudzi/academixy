"""Checkpoint 3B acceptance: independent real regression gates, no quality waiver hidden as green."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];label=sys.argv[3]
if run.parent!=root/'storage/checkpoints'or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or not re.fullmatch(r'phase3a-\d+',attempt)or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid gate input')
def read(p):return json.loads(p.read_text(encoding='utf-8'))
checks=[]
def check(name,ok,detail=None):checks.append({'name':name,'status':'PASS'if ok else'FAIL','detail':detail})
def cases(name,p,expected=None):
 rows=read(p)['results'];check(name,bool(rows)and all(r['status']=='PASS'for r in rows)and(expected is None or len(rows)==expected),{'total':len(rows),'failed':[r for r in rows if r['status']!='PASS']})
out=run/'container'/attempt;stages=read(out/'run-phase3a.json')['results']
required=['typescript','tooling-typescript','test-typescript','lint','php-syntax','legacy-browser-discovery','php-mail','build','core-runner','built-browser','apache-boundaries','launch-readonly','phase2b-security','phase2b-crud','phase3a-fixtures','phase3a-contracts','phase3a-malformed-json','playwright-browsers']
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
pw=read(out/'playwright-results.json');stats=pw['stats'];check('All 108 browser tests, no skipped/flaky/interrupted tests',stats.get('expected')==108 and all(stats.get(k,0)==0 for k in ['unexpected','skipped','flaky']),stats)
discovery=(out/'legacy-browser-discovery.log').read_text(encoding='utf-8');check('Discovery includes every configured engine',all('['+b+']'in discovery for b in ['chromium','firefox','webkit'])and'Total: 108 tests in 2 files'in discovery)
before=read(run/'initial-state.json')['source_sha256'];protected={p:h for p,h in before.items()if p.startswith(('docs/audits/','scripts/local/','api/database/'))};changed=[p for p,h in protected.items()if not(root/p).exists()or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('Historical reports, original assertions and migrations unchanged',not changed,{'protected_files':len(protected),'changed':changed})
original=read(run/'original-test-sources.json');check('Original test/config sources byte-preserved in private archive',all(hashlib.sha256((run/'original-test-sources'/p).read_bytes()).hexdigest()==h for p,h in original.items()),{'files':len(original)})
proof=read(run/(label+'-source-proof.json'));check('Running web API matches current source',proof['matched']and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':len(proof['runtime_sha256']),'drift':proof['drift']})
proof=read(run/(label+'-image-source-proof.json'));check('Current app/test sources match built runner inputs',proof['matched']and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':proof['files'],'drift':proof['drift']})
audit=read(run/'dependency-audit-final.log')['metadata']['vulnerabilities'];check('Locked dependency audit has no advisories',audit['total']==0,audit)
check('Host full typecheck succeeds',read(run/'host-typecheck-verified.json')['exit_code']==0)
check('Host lint succeeds without rule suppression',read(run/'host-lint-verified.json')['exit_code']==0)
check('Every original source lint input remains checked, with no new warnings',read(run/'lint-input-coverage.json')['passed']and read(run/'lint-input-coverage.json')['warnings']==27)
check('All configured container stages succeeded',bool(stages)and all(row['exit_code']==0 for row in stages))
orchestration=max(run.glob('orchestration-verify-*.json'),key=lambda p:p.stat().st_mtime)
check('All independent orchestration actions succeeded',all(row['exit_code']==0 for row in read(orchestration)['stages'])and read(orchestration)['status']=='AWAITING_REVIEW')
focused=read(run/'container/webkit-readiness-1/playwright-results.json')['stats']
check('Focused WebKit CRUD repeated three times without skips or retries',focused.get('expected')==3 and all(focused.get(k,0)==0 for k in ['unexpected','skipped','flaky']),focused)
check('Excluded business request contracts unchanged',read(run/'excluded-business-request-contracts.json')['passed'])
check('Cross-major transitive dependency compatibility',read(run/'dependency-compat.json')['exit_code']==0)
check('Backend application source unchanged in this static-quality batch',all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in before.items()if p.startswith('api/')))
compiler_before=(root/'tsconfig.app.json').read_text(encoding='utf-8').replace('"noImplicitAny": true','"noImplicitAny": false')
check('Application compiler options only strengthen noImplicitAny',any(hashlib.sha256(text.encode()).hexdigest()==before['tsconfig.app.json']for text in [compiler_before,compiler_before.replace('\n','\r\n')]))
check('ESLint rules unchanged; only generated storage evidence excluded',(root/'eslint.config.js').read_text(encoding='utf-8').replace('ignores: [\"dist\", \"storage/**\"]','ignores: [\"dist\"]')==(run/'original-source/eslint.config.js').read_text(encoding='utf-8'))
result={'checkpoint':'3B','status':'PASS'if all(c['status']=='PASS'for c in checks)else'FAIL','scope':'Local synthetic application/API/browser contracts only; no finance/payroll/messaging acceptance, staging access or deployment','attempt':attempt,'checks':checks,'raw_stage_results':stages,'release_ready':False}
dest=run/'gates';dest.mkdir(exist_ok=True)
with(dest/(attempt+'-exit.json')).open('x')as f:json.dump(result,f,indent=2)
print(json.dumps({'status':result['status'],'failed':[r['name']for r in checks if r['status']!='PASS']},indent=2));raise SystemExit(0 if result['status']=='PASS'else 1)
