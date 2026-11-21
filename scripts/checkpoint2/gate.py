"""Phase 2A exit gate: static quality failures remain reported separately, never suppressed."""
import hashlib
import json
from pathlib import Path
import re
import sys

root=Path(__file__).resolve().parents[2]
run=Path(sys.argv[1]).resolve()
attempt=sys.argv[2]
storage=sys.argv[3]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'phase2a-\d+',attempt) or not re.fullmatch(r'storage-\d+\.json',storage):
    raise SystemExit('Invalid checkpoint gate inputs')
out=run/'container'/attempt
checks=[]
def check(name,ok,detail=None):
    checks.append({'name':name,'status':'PASS' if ok else 'FAIL','detail':detail})
def read(path):
    return json.loads(path.read_text())
stages=read(out/'run-phase2a.json')['results']
required=['phase2a-migrate','phase2a-core-fixtures','phase2a-fixtures','php-syntax','php-mail','build','core-runner','built-browser','apache-boundaries','phase2a-fixtures-refresh','phase2a-security']
for name in required:
    result=next((r for r in stages if r['name']==name),None)
    check('Required stage '+name,result is not None and result['exit_code']==0,result)
coreStages=read(out/'core-verification-run.json')['results']
check('Unchanged original runner completed all 17 stages',len(coreStages)==17 and all(r['status']=='PASS' for r in coreStages))
total=passed=0
for path in sorted(out.glob('core-*.json'))+[out/'smoke-results.json']:
    if path.name=='core-verification-run.json':continue
    data=read(path)
    for case in data.get('results',[]):
        total+=1
        passed+=int(case.get('status')=='PASS' or (case.get('status')==200 and case.get('success') is True))
check('All 213 original API/browser assertions pass',total==213 and passed==213,{'total':total,'passed':passed})
for name,path in [('Security and permission HTTP matrix',out/'checkpoint-2a-security.json'),('Default/configured private storage',run/'container'/storage),('Apache and isolation boundaries',out/'apache-boundaries.json')]:
    cases=read(path)['results']
    check(name,bool(cases) and all(c['status']=='PASS' for c in cases),{'total':len(cases),'failed':[c for c in cases if c['status']!='PASS']})
baseline=read(run/'checkpoint2-baseline.json')['sha256']
protected={p:digest for p,digest in baseline.items() if p.startswith(('docs/audits/','scripts/local/'))}
changed=[p for p,digest in protected.items() if not (root/p).is_file() or hashlib.sha256((root/p).read_bytes()).hexdigest()!=digest]
check('Historical reports and original assertion source preserved',not changed,{'protected_files':len(protected),'changed':changed})
result={'phase':'2A','status':'PASS' if all(c['status']=='PASS' for c in checks) else 'FAIL','scope':'Security/storage gate only; does not waive TypeScript, lint, dependency, finance, payroll processing or communications delivery blockers','attempt':attempt,'storage_receipt':storage,'checks':checks,'all_repository_stages':stages}
target=run/'gates'/f'{attempt}-{Path(storage).stem}.json';target.parent.mkdir(exist_ok=True)
with target.open('x',encoding='utf-8') as f:json.dump(result,f,indent=2)
print(json.dumps(result,indent=2))
raise SystemExit(0 if result['status']=='PASS' else 1)
