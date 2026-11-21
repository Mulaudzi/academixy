"""Fresh-candidate full regression gate. All failures/volumes retained; no production inputs."""
from pathlib import Path
import datetime, hashlib, json, re, subprocess, sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):
    raise SystemExit('Fresh isolated run required')
if (run/'checkpoint6-regression-1.json').exists() or (run/'runtime/workflow5-fixtures.json').exists():
    raise SystemExit('One-shot fresh runner: never replay initialized workflow fixtures')
actions=['assignment-browser','admissions-browser','assignment-total-input','assignment-contracts','admission-contracts','student-class-projection','student-search']
for action in actions:
    if not (ROOT/'scripts/workflowbatch'/(action+'.mjs')).is_file():
        raise SystemExit('Missing workflow test: '+action)
initial=json.loads((run/'initial-state.json').read_text(encoding='utf-8-sig'))
protected={p:h for p,h in initial['source_sha256'].items() if p.startswith(('api/','src/','public/','scripts/','docker/','tests/'))or p in ['package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json']}
def check_source():
    drift=[p for p,h in protected.items() if not(ROOT/p).is_file() or hashlib.sha256((ROOT/p).read_bytes()).hexdigest()!=h]
    if drift:raise RuntimeError('Frozen candidate changed: '+', '.join(drift))
check_source()
project='academixy-checkpoint-'+run.name.lower()
compose=['docker','compose','-p',project,'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml']
commands=[[sys.executable,'scripts/checkpoint6/regress.py',str(run)]]
# UI suites precede bulk synthetic API fixtures; no stale first-page catalogue assumption.
commands += [[sys.executable,'scripts/workflowbatch/run.py',str(run),action] for action in actions]
commands += [[sys.executable,'scripts/autonomous/verify-supported.py',str(run)],
             [sys.executable,'scripts/checkpoint8/restart.py',str(run),'default'],
             [sys.executable,'scripts/autonomous/vendor-proof.py',str(run),'workflow-vendor-readback'],
             [sys.executable,'scripts/autonomous/runtime-proof.py',str(run),'workflow-final'],
             ['docker','run','--rm','--network','bridge','--entrypoint','npm',project+'-tests','audit','--json']]
for helper in sorted((ROOT/'scripts/workflowbatch').glob('*.php')):
    commands.append(compose+['--profile','verify','run','--rm','--no-deps','-v',str(ROOT/'scripts/workflowbatch')+':/workspace/scripts/workflowbatch:ro','tests','php','-l','scripts/workflowbatch/'+helper.name])
state={'status':'RUNNING','scope':'Fresh frozen synthetic candidate; original regressions plus actual workflow tests; no finance/payroll/messaging implementation or deployment','started_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'protected_inputs_sha256':protected,'stages':[]}
path=run/'workflow-full-verification-1.json'
with path.open('x',encoding='utf8')as f:json.dump(state,f,indent=2)
for n,command in enumerate(commands,1):
    check_source()
    label='workflow-full-stage-'+str(n)
    code=capture(run,label,command)
    state['stages'].append({'label':label,'command':command,'exit_code':code})
    state['status']='FAILED'if code else'RUNNING'
    state['updated_at']=datetime.datetime.now(datetime.timezone.utc).isoformat()
    path.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
    if code:raise SystemExit(code)
check_source()
state['status']='PASS'
path.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
print('All current frozen-candidate regression stages passed. Services remain available for final evidence review; stop only this project without --volumes after admission.')
