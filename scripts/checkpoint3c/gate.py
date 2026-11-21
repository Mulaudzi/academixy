"""Checkpoint 3C acceptance using only this checkpoint starting snapshot and named evidence."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];label=sys.argv[3];focused=sys.argv[4];browser=sys.argv[5] if len(sys.argv)>5 else None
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
before=read(run/'initial-state.json')['source_sha256'];protected={p:h for p,h in before.items()if p.startswith(('docs/audits/','scripts/local/','api/database/'))};changed=[p for p,h in protected.items()if not(root/p).exists()or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('Historical reports, original assertions and migrations unchanged',not changed,{'protected_files':len(protected),'changed':changed})
original=read(run/'original-test-sources.json');check('Original test/config sources byte-preserved in private archive',all(hashlib.sha256((run/'original-test-sources'/p).read_bytes()).hexdigest()==h for p,h in original.items()),{'files':len(original)})
proof=read(run/(label+'-source-proof.json'));check('Running web API matches current source',proof['matched']and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':len(proof['runtime_sha256']),'drift':proof['drift']})
proof=read(run/(label+'-image-source-proof.json'));check('Current app/test sources match built runner inputs',proof['matched']and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in proof['host_sha256'].items()),{'files':proof['files'],'drift':proof['drift']})

audit=read(run/'dependency-audit-final.log')['metadata']['vulnerabilities'];check('Locked dependency audit has zero advisories',audit['total']==0,audit)
for name in ['host-typecheck-final','host-lint-verified-3']:check(name,read(run/(name+'.json'))['exit_code']==0)
lint_before=read(run/'baseline-lint.log');lint_after=read(run/'host-lint-verified-3.log')
warnings=lambda rows:[(str(Path(r['filePath']).relative_to(root)).replace('\\','/'),m['ruleId'],m['message']) for r in rows for m in r['messages'] if m['severity']==1]
wb,wa=warnings(lint_before),warnings(lint_after)
check('Lint inputs retained, no errors or new warnings',set(r['filePath'] for r in lint_before)<=set(r['filePath'] for r in lint_after) and sum(r['errorCount'] for r in lint_after)==0 and set(wa)<=set(wb),{'before':len(wb),'after':len(wa)})
deferred={'src/components/transportation/AdminPayrollDashboard.tsx':1,'src/pages/BulkMessaging.tsx':1,'src/pages/Communications/Contacts.tsx':1,'src/pages/Invoices.tsx':1,'src/pages/Payroll.tsx':2,'src/pages/developer/AutomatedTestDashboard.tsx':1}
actual={p:sum(x[0]==p and x[1]=='react-hooks/exhaustive-deps' for x in wa) for p in deferred}
check('Exactly six repaired hook warnings, seven explicitly deferred, fourteen Fast Refresh unchanged',sum(x[1]=='react-hooks/exhaustive-deps' for x in wb)==13 and sum(x[1]=='react-hooks/exhaustive-deps' for x in wa)==7 and actual==deferred and sum(x[1]=='react-refresh/only-export-components' for x in wa)==14,actual)
check('ESLint rules and application/tooling compiler options unchanged',all(hashlib.sha256((root/p).read_bytes()).hexdigest()==before[p] for p in ['eslint.config.js','tsconfig.app.json','tsconfig.node.json']))
config_before=read(run/'original-source/tsconfig.checkpoint.json');config_after=read(root/'tsconfig.checkpoint.json')
check('Test compiler remains strict with additive harness include and Vite types',all(v==config_after['compilerOptions'].get(k) for k,v in config_before['compilerOptions'].items() if k!='types') and set(config_before['include'])<=set(config_after['include']) and set(config_before['compilerOptions'].get('types',[]))<=set(config_after['compilerOptions'].get('types',[])))
api_allowed={'api/controllers/AttendanceController.php','api/controllers/TimetableController.php','api/controllers/UserManagementController.php','api/index.php','api/services/MultiSchoolUserService.php'}
api_changed={p for p,h in before.items() if p.startswith('api/') and hashlib.sha256((root/p).read_bytes()).hexdigest()!=h}
check('Existing backend changes restricted to five reviewed security/concurrency files',api_changed==api_allowed,sorted(api_changed))
excluded={p:h for p,h in before.items() if re.search(r'(?:Accounting|FeeStructures|Invoices|Payments|Payroll|BulkMessaging|Communications/|NotificationLogs|Templates|components/chat/)',p) and p.startswith(('src/','api/'))}
check('Excluded finance/payroll/messaging source byte-preserved',all((root/p).exists() and hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in excluded.items()),{'files':len(excluded)})
check('Dependency manifests unchanged since zero-advisory baseline',all(hashlib.sha256((root/p).read_bytes()).hexdigest()==before[p] for p in ['package.json','package-lock.json']))
for name in ['app','tooling','tests','lint']:check('Final built runner quality '+name,read(run/('final-container-'+name+'-5.json'))['exit_code']==0)
compat=read(run/'regression-inputs-before-harness-export-image-source-proof.json')
check('Full regression app payload unchanged; standalone fixes and stronger readiness observer independently retested',compat['drift']==['tests/lifecycle/harness.tsx'] and all(hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in compat['image_sha256'].items() if p not in ['tests/lifecycle/harness.tsx','src/components/testing/SystemStatusDashboard.tsx','tests/profile_validation.test.ts','tsconfig.checkpoint.json','src/components/transportation/ParentDashboard.tsx','src/components/transportation/DriverDashboard.tsx','scripts/checkpoint3c/lifecycle.mjs']))
asset_proof=read(run/'compiled-asset-proof-tested.json');check('Complete served and final compiled frontend asset graph byte-identical',asset_proof['matched'] and asset_proof['files']==64)
encoding_errors=[]
for directory in ['src','tests']:
 for p in (root/directory).rglob('*'):
  if p.suffix in ['.ts','.tsx']:
   try:p.read_text(encoding='utf-8')
   except UnicodeDecodeError:encoding_errors.append(str(p.relative_to(root)))
check('Every frontend/test source is valid UTF-8',not encoding_errors,encoding_errors)
check('Final built runner lint retains only 21 documented warnings','21 problems (0 errors, 21 warnings)' in (run/'final-container-lint-5.log').read_text(encoding='utf-8'))
check('Unchanged transitive dependencies retain compatibility',read(run/'dependency-compat-final.json')['exit_code']==0)
for name,filename,count in [('Lifecycle component/unit evidence','lifecycle-results.json',9),('Role change real HTTP/SQL','role-probe-after.json',1),('Selected API actions and real SQL','action-results.json',12),('Real frontend cancellation/validation/save/interruption','browser-actions-results.json',4)]:cases(name,run/'container'/focused/filename,count)
parent_before=read(run/'container/parent-mutation-before/lifecycle-results.json')['results'];check('Late parent mutation success reproduced before its response fence',len(parent_before)==9 and len([r for r in parent_before if r['status']=='FAIL'])==1 and any(r['status']=='FAIL' and r['name'].startswith('Parent polling') for r in parent_before))
cases('Unpatched baseline role-regrant defect genuinely reproduced',run/'container/baseline-role-retry/role-probe-before.json',1)
check('Focused runner stages all succeed',all(s['exit_code']==0 for s in read(run/'container'/focused/'runner.json')['stages']))
failed_stages=[s['name'] for s in stages if s['exit_code']!=0]
check('Every non-browser regression stage succeeds',not [s for s in failed_stages if s!='playwright-browsers'],failed_stages)
if browser:
 check('Complete retained 108-case browser suite with validated readiness observer succeeds',read(run/(browser+'.json'))['exit_code']==0 and read(run/(browser+'.json'))['command'][-3:]==['node','node_modules/@playwright/test/cli.js','test'])
 repeated=read(run/'container/browser-diagnose-2/playwright-results.json')['stats'];check('Original Firefox console assertion plus equivalent 500ms request quiet and stronger form checks pass three times',repeated.get('expected')==3 and all(repeated.get(k,0)==0 for k in ['unexpected','skipped','flaky']) and read(run/'browser-diagnose-2.json')['exit_code']==0,repeated)
 readiness=read(run/'container/readiness-contract-2/playwright-results.json')['stats'];check('Real held-request readiness semantics verified in all three engines',readiness.get('expected')==3 and all(readiness.get(k,0)==0 for k in ['unexpected','skipped','flaky']) and read(run/'readiness-contract-2.json')['exit_code']==0,readiness)
 check('Every existing test body/assertion and global browser configuration preserved except validated readiness wait',read(run/'readiness-contract-proof.json')['passed'])
 check('Initial browser failure preserved with trace and honest diagnosis',(run/'browser-failure-diagnosis.json').is_file() and read(out/'playwright-results.json')['stats']['unexpected']>=1)
else:check('Original browser runner stage succeeds',not failed_stages)

orchestration=max(run.glob('orchestration-finalize-*.json'),key=lambda p:p.stat().st_mtime)
check('Independent orchestration completed; only original browser-bearing phase may require its complete rerun',read(orchestration)['status']=='AWAITING_REVIEW' and all(s['exit_code']==0 or (browser and s['action']=='phase3a') for s in read(orchestration)['stages']))
result={'checkpoint':'3C','status':'PASS' if all(c['status']=='PASS' for c in checks) else 'FAIL','scope':'Bounded local synthetic hook and selected nonfinancial action acceptance only; no finance, payroll, messaging, staging, production or deployment acceptance','attempt':attempt,'focused_attempt':focused,'browser_attempt':browser or attempt,'checks':checks,'raw_stage_results':stages,'release_ready':False,'deployed':False}
dest=run/'gates';dest.mkdir(exist_ok=True)
with (dest/(label+'-exit.json')).open('x') as f:json.dump(result,f,indent=2)
print(json.dumps({'status':result['status'],'failed':[c['name'] for c in checks if c['status']!='PASS']},indent=2));raise SystemExit(0 if result['status']=='PASS' else 1)
