"""Final local 2B gate. Retains prior failures and never waives in-scope assertions."""
from pathlib import Path
import hashlib
import json
import re
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();attempt=sys.argv[2];fresh_name=sys.argv[3]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'phase2b-\d+',attempt) or not re.fullmatch(r'\d{8}T\d{6}Z',fresh_name):raise SystemExit('Invalid gate input')
fresh=run.parent/fresh_name;out=run/'container'/attempt;checks=[]
def read(p):return json.loads(p.read_text())
def check(name,ok,detail=None):checks.append({'name':name,'status':'PASS' if ok else 'FAIL','detail':detail})
def cases(name,path):
    data=read(path);rows=data['results'];check(name,bool(rows) and all(r['status']=='PASS' for r in rows),{'total':len(rows),'failed':[r for r in rows if r['status']!='PASS']})
gates=[read(p)for p in(run/'gates').glob('phase2a-*.json')];check('2A passed before 2B',any(g['status']=='PASS'for g in gates))
stages=read(out/'run-phase2b.json')['results']
for name in ['php-syntax','php-mail','build','core-runner','built-browser','apache-boundaries','phase2b-module-fixtures','phase2b-security','phase2b-crud']:
    r=next((r for r in stages if r['name']==name),None);check(name,r is not None and r['exit_code']==0,r)
hostSyntax=read(run/'host-final-php-syntax.json')['results'];check('Host API and checkpoint PHP helper syntax',bool(hostSyntax)and all(r['exit_code']==0 for r in hostSyntax),{'total':len(hostSyntax)})
coreStages=read(out/'core-verification-run.json')['results'];check('Original core runner completed all 17 stages',len(coreStages)==17 and all(r['status']=='PASS'for r in coreStages))
total=passed=0
for p in list(out.glob('core-*.json'))+[out/'smoke-results.json']:
    if p.name=='core-verification-run.json':continue
    for r in read(p).get('results',[]):total+=1;passed+=int(r.get('status')=='PASS' or(r.get('status')==200 and r.get('success') is True))
check('Full 213-assertion regression',total==213 and passed==213,{'total':total,'passed':passed})
cases('Canonical-schema authorization and permission HTTP matrix',out/'checkpoint-2b-security.json')
cases('Real CRUD, IDOR, bulk and retired-tool boundaries',out/'checkpoint-2b-crud.json')
cases('Apache/storage/provider-capture boundaries',out/'apache-boundaries.json')
if int(attempt.rsplit('-',1)[1])>=3:
    navigation=read(out/'launch-readonly.json')['results']
    for name in ['Administrator read-only page ../communications/contacts','Administrator read-only page ../communications/campaigns','Administrator read-only page ../communications/credits']:
        row=next((r for r in navigation if r['name']==name),None)
        check('Server-selected tenant UI contract: '+name,row is not None and row['status']=='PASS',row)
storage=max((run/'container').glob('storage-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1]));cases('Configured/default private storage regression',storage)
units=sorted((run/'runtime').glob('checkpoint-2b-migration-tests-*.json'),key=lambda p:p.stat().st_mtime);cases('Fresh/upgrade/drift/interruption/restore/DDL privilege scenarios',units[-1])
upgrades=[read(p)for p in(run/'runtime').glob('checkpoint-2b-main-upgrade-*.json')];check('Original checkpoint data survived initial canonical upgrade',bool(upgrades) and all(r['original_rows_preserved']for r in upgrades),[{'original_tables':r['original_tables'],'original_rows':r['original_rows'],'canonical_tables':r['migration']['tables']}for r in upgrades])
successors=[read(p)for p in(run/'runtime').glob('checkpoint-2b-successor-upgrade-*.json')];check('Successor preserved original rows and migration receipts',bool(successors) and all(r['all_original_rows_and_receipts_preserved']for r in successors))
recoveries=[read(p)for p in(run/'runtime').glob('checkpoint-2b-recovery-*.json')];latest=recoveries[-1] if recoveries else None
check('Actual checkpoint database and private bytes restored to a new target',bool(recoveries) and all(r['restore']['verified'] and r['all_original_rows_preserved'] for r in recoveries),[{'tables':r['restore']['tables'],'rows':r['restore']['rows'],'private_files_restored':r['private_files_restored'],'activated':r['activated']}for r in recoveries])
manifest=read(root/'api/database/canonical-manifest.json');drift=[]
for e in manifest['migrations']:
    for file,digest in {e['file']:e['sha256'],**e.get('dependencies',{})}.items():
        if hashlib.sha256((root/'api/database'/file).read_bytes()).hexdigest()!=digest:drift.append(file)
check('All versioned migration and dependency checksums match',not drift,{'versions':[e['version']for e in manifest['migrations']],'drift':drift})
cases('Git preserves exact migration and provenance bytes',run/'git-byte-preservation.json')
f=read(fresh/'fresh-orchestration.json');check('Separate fresh Docker initialization, smoke, repeat migration and teardown',f['status']=='PASS',f)
bootstrap=read(fresh/'runtime/bootstrap.json');check('Fresh Docker bootstrap applies every pinned version',bootstrap['migrations']=={e['version']:e['sha256']for e in manifest['migrations']}, {'tables':bootstrap['tables'],'versions':list(bootstrap['migrations'])})
freshOut=fresh/'container/fresh-smoke-1';cases('Fresh compiled-browser/API smoke',freshOut/'smoke-results.json');cases('Fresh Apache boundaries',freshOut/'apache-boundaries.json')
lifecycles=sorted(run.glob('checkpoint2-lifecycle-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1]));lifecycle=read(lifecycles[-1]);check('Canonical Docker lifecycle/restart preserves data',lifecycle['passed']and lifecycle.get('regression_attempt','phase2b-2')==attempt,lifecycle)
proof_label='phase2b-complete'if int(attempt.rsplit('-',1)[1])>=4 else'phase2b-ui-final'if int(attempt.rsplit('-',1)[1])>=3 else'phase2b-final'
proof=read(run/(proof_label+'-source-proof.json'));check('Final running API exactly matches current source',proof['matched'],{'files':len(proof['runtime_sha256']),'drift':proof['drift']})
baseline=read(run/'checkpoint2-baseline.json')['sha256'];protected={p:h for p,h in baseline.items()if p.startswith(('docs/audits/','scripts/local/'))};changed=[p for p,h in protected.items()if not(root/p).is_file()or hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
check('Prior evidence and original assertion sources unchanged',not changed,{'protected_files':len(protected),'changed':changed})
result={'phase':'2B','status':'PASS'if all(c['status']=='PASS'for c in checks)else'FAIL','scope':'Local synthetic migration/security/storage integrity only; no staging/production readiness or deployment','attempt':attempt,'fresh_run':fresh_name,'checks':checks,'repository_stage_results':stages,'remaining_release_blockers':['Credential exposure requires hosting credential rotation; not authorized/performed','TypeScript, lint, original Playwright discovery and dependency advisories','Finance/accounting/payment business correctness','Payroll processing rules and reconciliation','Communications delivery, settlement, worker and provider acceptance','Unverified hosting/runtime, accessibility, performance and full product action coverage']}
target=run/'gates'/(attempt+'-exit.json')
with target.open('x')as f:json.dump(result,f,indent=2)
print(json.dumps({'phase':'2B','status':result['status'],'failed':[c for c in checks if c['status']=='FAIL']},indent=2))
raise SystemExit(0 if result['status']=='PASS'else 1)
