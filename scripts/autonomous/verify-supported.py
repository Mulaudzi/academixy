"""Full original chain admission, then bounded nonfinancial supported-workflow evidence."""
from pathlib import Path
import ast,hashlib,json,re,subprocess,sys,datetime
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Isolated run required')
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
if read(run/'checkpoint6-regression-1.json')['status']!='PASS':raise SystemExit('The complete original recursive regression must pass first; failed runs stay failed')
assert not(run/'runtime/checkpoint8-fixtures.json').exists(),'Original academic fixtures already initialized; inspect the earlier run'
label='supported-workflows-1';dest=run/(label+'.json');stages=[]
state={'status':'RUNNING','scope':'Exact current local candidate; explicit unit versus real API/SQL/browser groups; no finance/payroll/messaging implementation, publication ratification or deployment','stages':stages}
with dest.open('x',encoding='utf8')as f:json.dump(state,f,indent=2)
commands=[[sys.executable,'scripts/checkpoint8/run.py',str(run),a]for a in ['fixtures','api','sql','browser']]
actions=['security-api','attendance-scope','library-integrity','library-contracts','library-overdue-scope','library-borrower-contracts','library-delete-contract','library-browser','library-picker-large','library-role-browser','library-picker-races','resource-privacy','exports-browser','exports-real-browser','reports-browser','dashboard-browser','csv-safety']
commands += [[sys.executable,'scripts/autonomous/engine.py',str(run),a]for a in actions]
tree=ast.parse((ROOT/'scripts/autonomous/engine.py').read_text(encoding='utf-8-sig'))
registry=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='allowed' for t in n.targets))
missing=[a for a in actions if a not in registry]
if missing:raise SystemExit('Missing bounded dispatcher actions before executing any stage: '+','.join(missing))
for n,command in enumerate(commands,1):
 code=capture(run,label+'-'+str(n),command);stages.append({'command':command,'exit_code':code});state['status']='FAILED'if code else'RUNNING';state['updated_at']=datetime.datetime.now(datetime.timezone.utc).isoformat();dest.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
 if code:raise SystemExit(code)
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml']
command=compose+['run','--rm','--no-deps','-v',str(ROOT/'scripts/autonomous/restore-candidate.php')+':/opt/checkpoint/restore-candidate.php:ro','init','php','/opt/checkpoint/restore-candidate.php']
with(run/'candidate-restore-input.json').open('x',encoding='utf8')as f:json.dump({'source_file':'scripts/autonomous/restore-candidate.php','sha256':hashlib.sha256((ROOT/'scripts/autonomous/restore-candidate.php').read_bytes()).hexdigest(),'scope':'New independent empty schema only; no database deletion/reset'},f,indent=2)
code=capture(run,'candidate-restore-1',command);stages.append({'command':command,'exit_code':code});state['status']='FAIL'if code else'PASS';dest.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
raise SystemExit(code)
