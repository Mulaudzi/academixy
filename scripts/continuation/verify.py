"""Fresh frozen source: original regressions plus every continuation acceptance group."""
from pathlib import Path
import datetime,hashlib,json,re,subprocess,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints'or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Exact newly prepared isolated run required')
if any((run/p).exists()for p in ['workflow-full-verification-1.json','runtime/ref100-fixture-claim.json','runtime/workflow5-fixtures.json','runtime/documents-restore-latest.json','runtime/security-fixtures.json','runtime/checkpoint3-accounts.json']):raise SystemExit('Fresh one-shot runner only; preserve initialized evidence and create a new run')
initial=json.loads((run/'initial-state.json').read_text(encoding='utf-8-sig'))
top={'.dockerignore','package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tailwind.config.ts','postcss.config.js','tsconfig.json','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json'}
def eligible(name):return '.env'not in Path(name).name and '__pycache__'not in Path(name).parts and(name.startswith(('api/','src/','public/','scripts/','docker/','tests/'))or name in top)
protected={p:h for p,h in initial['source_sha256'].items()if eligible(p)}
def freeze():
 names=set(subprocess.check_output(['git','ls-files','-co','--exclude-standard'],cwd=ROOT,text=True).splitlines())
 current={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest()for p in names if eligible(p)and(ROOT/p).is_file()}
 drift=sorted(set(current)^set(protected))+[p for p in protected if p in current and protected[p]!=current[p]]
 if drift:raise RuntimeError('Frozen execution source changed: '+','.join(drift))
freeze()
commands=[[sys.executable,'scripts/workflowbatch/verify.py',str(run)]]
commands += [[sys.executable,'scripts/ref100/run.py',str(run),action]for action in ['fixtures','api','helper-unit','lifecycle','browser']]
commands += [[sys.executable,'scripts/continuation/run.py',str(run),action]for action in ['legacy-readiness','expiry-mobile','lookups','documents-faults','documents-lifecycle','documents-browser','manual-lint','manual-runner']]
commands += [[sys.executable,'scripts/resource-save/run.py',str(run),action]for action in ['font-readiness','controlled','browser']]
commands += [[sys.executable,'scripts/resource-mutation/run.py',str(run),action]for action in ['controlled','browser']]
commands += [[sys.executable,'scripts/continuation/run.py',str(run),'documents-restore']]
commands += [[sys.executable,'scripts/autonomous/runtime-proof.py',str(run),'continuation-final']]
state={'status':'RUNNING','started_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Frozen fresh synthetic Docker only; original regressions plus typed real/controlled continuation groups. No deployment/real data/providers or excluded business implementation.','protected_inputs_sha256':protected,'stages':[]}
path=run/'continuation-full-verification-1.json'
with path.open('x',encoding='utf8')as f:json.dump(state,f,indent=2)
for number,command in enumerate(commands,1):
 freeze();label='continuation-full-stage-'+str(number);code=capture(run,label,command)
 state['stages'].append({'label':label,'command':command,'exit_code':code});state['status']='FAILED'if code else'RUNNING';state['updated_at']=datetime.datetime.now(datetime.timezone.utc).isoformat();path.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
 if code:raise SystemExit(code)
freeze();state['status']='PASS';path.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
print('All frozen original and continuation checks passed. Independent admission and scoped down without volumes remain required.')
