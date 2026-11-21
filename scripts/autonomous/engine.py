from pathlib import Path
import datetime,hashlib,json,subprocess,sys,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Isolated checkpoint path required')
action=sys.argv[2]
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify']
allowed={'people-import':['node','scripts/autonomous/people-import.mjs'],'bootstrap-targets':['node','scripts/autonomous/bootstrap-targets.mjs'],'policy-fixtures':['php','scripts/checkpoint3/fixtures.php'],'security-api':['node','scripts/autonomous/security-api.mjs'],'attendance-scope':['node','scripts/autonomous/attendance-scope.mjs'],'library-integrity':['node','scripts/autonomous/library-integrity.mjs'],'library-contracts':['node','scripts/autonomous/library-contracts.mjs'],'library-browser':['node','scripts/autonomous/library-browser.mjs'],'library-overdue-scope':['node','scripts/autonomous/library-overdue-scope.mjs'],'library-delete-contract':['node','scripts/autonomous/library-delete-contract.mjs'],'library-borrower-contracts':['node','scripts/autonomous/library-borrower-contracts.mjs'],'library-picker-large':['node','scripts/autonomous/library-picker-large.mjs'],'library-picker-races':['node','scripts/autonomous/library-picker-races.mjs'],'library-role-browser':['node','scripts/autonomous/library-role-browser.mjs'],'security-probe':['node','scripts/autonomous/security-api.mjs','--probe'],'exports-browser':['node','scripts/autonomous/exports-boundary-run.mjs'],'exports-real-browser':['node','scripts/autonomous/exports-real-browser.mjs'],'reports-browser':['node','scripts/autonomous/reports-browser.mjs'],'resource-privacy':['node','scripts/autonomous/resource-privacy.mjs'],'csv-safety':['node','scripts/autonomous/csv-safety.mjs'],'dashboard-browser':['node','scripts/autonomous/dashboard-browser.mjs'],'quality-audit':['npm','audit','--json'],'academic-api':['node','scripts/checkpoint8/api.mjs'],'academic-sql':['php','scripts/checkpoint8/sql.php'],'academic-browser':['node','scripts/checkpoint8/browser.mjs']}
allowed['driver-incidents']=['node','scripts/autonomous/driver-incidents.mjs']
allowed['driver-documents']=['node','scripts/autonomous/driver-documents.mjs']
if action not in allowed:raise SystemExit('Unknown bounded action')
n=1
while (run/f'engine-{action}-{n}.log').exists():n+=1
label=f'engine-{action}-{n}';(run/'container'/label).mkdir(exist_ok=False)
command=compose+['run','--rm','--no-deps','-v',str(ROOT/'scripts/autonomous')+':/workspace/scripts/autonomous:ro','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'tests','timeout','900s']+allowed[action]
inputs={}
for folder in ['api','src','tests','scripts/autonomous']:
 for p in (ROOT/folder).rglob('*'):
  if p.is_file() and not any(part in ['vendor','__pycache__','uploads'] for part in p.parts) and not p.name.startswith('.env'):
   inputs[p.relative_to(ROOT).as_posix()]=hashlib.sha256(p.read_bytes()).hexdigest()
with(run/(label+'-inputs.json')).open('x',encoding='utf8')as f:json.dump(inputs,f,indent=2)
code=capture(run,label,command)
statepath=run/'development-state.json'
state=json.loads(statepath.read_text(encoding='utf8')) if statepath.exists() else {'milestone':'A: non-policy security and academic readiness','owner':'root','safe_boundary':'Only isolated synthetic local development; no publication implementation without ratification; no finance/payroll/messaging business implementation; no staging/production/deployment','policy_approvals':0,'completed':[],'receipts':[],'blockers':['42 academic publication/grading/privacy decisions have no owner ratification'],'independent_acceptance':'OPEN'}
state['updated_at']=datetime.datetime.now(datetime.timezone.utc).isoformat();state['current_workstream']=action;state['receipts'].append({'receipt':label+'.json','exit_code':code});state['next_eligible_task']='Inspect current receipt, repair genuine defect or continue independent regression';state['resume']='Read AUTONOMOUS-DEVELOPMENT-STATE.md and this state, verify source hashes and project marker, inspect all failed receipts before resuming. Never reset existing volumes or reuse old green evidence for changed inputs.'
statepath.write_text(json.dumps(state,indent=2)+'\n',encoding='utf8')
raise SystemExit(code)
