"""Resume only the never-launched suite after an explicit dispatcher registration repair."""
from pathlib import Path
import hashlib,json,re,sys,datetime
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid isolated run')
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
prior=read(run/'supported-workflows-1.json');assert prior['status']=='FAILED' and prior['stages'][-1]['command'][-1]=='library-picker-races'
assert all(s['exit_code']==0 for s in prior['stages'][:-1]) and 'Unknown bounded action' in (run/'supported-workflows-1-15.log').read_text()
assert read(run/'checkpoint6-regression-1.json')['status']=='PASS'
inputs=read(run/'engine-library-role-browser-1-inputs.json');protected={p:h for p,h in inputs.items()if p.startswith(('api/','src/','tests/'))or(p.startswith('scripts/autonomous/')and p.endswith('.mjs'))}
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in protected.items()),'Application or test source changed; new complete candidate required'
base=read(run/'initial-state.json')['source_sha256'];configuration={p:h for p,h in base.items()if p.startswith(('docker/','api/database/'))or p in ['package.json','package-lock.json','playwright.config.ts','vite.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json','scripts/checkpoint3c/lifecycle.mjs']}
assert all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in configuration.items())
label='supported-dispatch-continuation-1';dest=run/(label+'.json');state={'status':'RUNNING','scope':'Original failed dispatcher launch retained; source/test/stack inputs unchanged; all preceding14commands passed; no suite was disabled or skipped','passed_prefix':'supported-workflows-1.json','protected_inputs_sha256':protected,'stages':[]}
with dest.open('x',encoding='utf8')as f:json.dump(state,f,indent=2)
commands=[[sys.executable,'scripts/autonomous/engine.py',str(run),a]for a in ['library-picker-races','resource-privacy','exports-browser','exports-real-browser','reports-browser','dashboard-browser','csv-safety']]
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml']
mount=['-v',str(ROOT/'scripts/autonomous/restore-candidate.php')+':/opt/checkpoint/restore-candidate.php:ro']
commands += [compose+['run','--rm','--no-deps']+mount+['init','php','-l','/opt/checkpoint/restore-candidate.php'],compose+['run','--rm','--no-deps']+mount+['init','php','/opt/checkpoint/restore-candidate.php']]
with(run/'candidate-restore-input.json').open('x',encoding='utf8')as f:json.dump({'file':'scripts/autonomous/restore-candidate.php','sha256':hashlib.sha256((ROOT/'scripts/autonomous/restore-candidate.php').read_bytes()).hexdigest(),'scope':'Read-only source snapshot; only a new empty clone and newly created private file-copy target'},f,indent=2)
for n,command in enumerate(commands,1):
 code=capture(run,label+'-'+str(n),command);state['stages'].append({'command':command,'exit_code':code});state['status']='FAILED'if code else'RUNNING';state['updated_at']=datetime.datetime.now(datetime.timezone.utc).isoformat();dest.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
 if code:raise SystemExit(code)
state['status']='PASS';dest.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8');print('All remaining suites and new independent data/media restore passed; failed launch receipt preserved')
