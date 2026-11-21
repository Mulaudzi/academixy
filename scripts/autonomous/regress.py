"""Run preserved regressions using the source-verified cached browser image, without a cold rebuild."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid isolated scope')
number=1
while(run/'container'/('phase3a-'+str(number))).exists():number+=1
label='phase3a-'+str(number)
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ATTEMPT='+label,'tests','node','scripts/checkpoint/container-runner.mjs','--phase3a']
code=capture(run,'cached-'+label,command)
stages=[{'action':label,'exit_code':code,'command':command}]
for action in ['storage','migration-tests','inspect']:
 cmd=[sys.executable,'scripts/checkpoint/run.py',str(run),action];r=subprocess.run(cmd,cwd=root);stages.append({'action':action,'exit_code':r.returncode,'command':cmd})
with (run/('autonomous-regression-'+label+'.json')).open('x') as f:json.dump({'scope':'Preserved assertions, fresh source on verified cached browser stack; canonical cold apt build interruption documented separately','stages':stages},f,indent=2)
raise SystemExit(0 if all(s['exit_code']==0 for s in stages) else 1)
