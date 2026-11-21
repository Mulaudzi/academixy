"""Canonical-image regressions and prior focused suites, no cached-image substitution."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
number=1
while (run/('checkpoint4-regression-'+str(number)+'.json')).exists():number+=1
target=run/('checkpoint4-regression-'+str(number)+'.json')
stages=[]
commands=[['scripts/checkpoint/run.py',str(run),action]for action in ['up','phase3a','storage','migration-tests','inspect','phase3c']]
commands += [['scripts/autonomous/run.py',str(run),action]for action in ['avatar-api','avatar-browser']]
commands += [['scripts/checkpoint3c/supplemental.py',str(run),'archive']]
commands += [['scripts/checkpoint4/photo-failure.py',str(run)],['scripts/checkpoint4/capture-guards.py',str(run)],['scripts/checkpoint3c/supplemental.py',str(run),'readiness-contract-1']]
commands += [['scripts/checkpoint4/run.py',str(run),action]for action in ['resources','browser']]
with target.open('x',encoding='utf-8')as f:json.dump({'status':'RUNNING','stages':[]},f)
for args in commands:
    command=[sys.executable,*args];r=subprocess.run(command,cwd=root)
    stages.append({'command':command,'exit_code':r.returncode})
    target.write_text(json.dumps({'status':'FAILED'if r.returncode else'RUNNING','stages':stages},indent=2),encoding='utf-8')
    if r.returncode:raise SystemExit(r.returncode)
target.write_text(json.dumps({'status':'PASS','stages':stages},indent=2),encoding='utf-8')
