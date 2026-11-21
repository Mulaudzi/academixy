"""Complete the unchanged passing prefix after one precisely identified test expectation defect."""
from pathlib import Path
import hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
if read(run/'checkpoint5-regression-1.json')['status']!='PASS'or read(run/'checkpoint6-fixtures-1.json')['exit_code']!=0:raise SystemExit('Unchanged complete preceding chain and fixtures required')
failed=[r for r in read(run/'container/checkpoint6-api-1/results.json')['results']if r['status']!='PASS']
if len(failed)!=1 or failed[0]['name']!='Legacy create and modal upsert serialize against the same exam lock'or'55.00000000000001'not in failed[0]['message']:raise SystemExit('Only the independently confirmed decimal expectation failure permits this continuation')
initial=read(run/'initial-state.json')['source_sha256'];runtime={p:h for p,h in initial.items()if p.startswith(('api/','src/','public/','docker/'))or p in ['package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json']};drift=[p for p,h in runtime.items()if hashlib.sha256((root/p).read_bytes()).hexdigest()!=h]
if drift:raise SystemExit('Application/runtime changed; a new complete fresh run is required')
n=1
while(run/('checkpoint8-regression-completion-'+str(n)+'.json')).exists():n+=1
path=run/('checkpoint8-regression-completion-'+str(n)+'.json');record={'status':'RUNNING','prefix':'checkpoint5-regression-1.json','original_failed_api':'container/checkpoint6-api-1/results.json','reason':'Stored 55.00 is correct; expected value used an unrounded binary float. Use independently specified 44/80=55.00 and 45/80=56.25. Application/runtime bytes unchanged; rerun all 22 cases plus remaining SQL/browser checks.','runtime_unchanged':not drift,'runtime_sha256':runtime,'stages':[]}
with path.open('x')as f:json.dump(record,f,indent=2)
for action in ['api','integrity','browser']:
 command=[sys.executable,'scripts/checkpoint6/run.py',str(run),action];r=subprocess.run(command,cwd=root);record['stages'].append({'command':command,'exit_code':r.returncode});record['status']='FAILED'if r.returncode else'RUNNING';path.write_text(json.dumps(record,indent=2),encoding='utf-8')
 if r.returncode:raise SystemExit(r.returncode)
record['status']='PASS';path.write_text(json.dumps(record,indent=2),encoding='utf-8');print('All 22 grade API cases and remaining SQL/browser regressions passed; original failed receipt preserved')
