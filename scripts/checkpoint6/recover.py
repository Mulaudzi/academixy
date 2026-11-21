"""Run every preserved checkpoint4 regression before new workflow acceptance."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
target=run/'checkpoint6-recovery-1.json'
if target.exists():raise SystemExit('Recovery evidence already exists')
original=json.loads((run/'checkpoint6-regression-1.json').read_text())
if original['status']!='FAILED':raise SystemExit('Preserved failed original required')
stages=[]
commands=[['scripts/checkpoint/run.py',str(run),'phase3c']]
commands += [['scripts/autonomous/run.py',str(run),a]for a in ['avatar-api','avatar-browser']]
commands += [['scripts/checkpoint3c/supplemental.py',str(run),'archive'],['scripts/checkpoint4/photo-failure.py',str(run)],['scripts/checkpoint4/capture-guards.py',str(run)],['scripts/checkpoint3c/supplemental.py',str(run),'readiness-contract-1']]
commands += [['scripts/checkpoint4/run.py',str(run),a]for a in ['resources','browser']]
commands += [['scripts/checkpoint5/run.py',str(run),a]for a in ['fixtures','api','modals','browser']]
commands += [['scripts/checkpoint6/run.py',str(run),a]for a in ['fixtures','api','integrity','browser']]
with target.open('x')as f:json.dump({'status':'RUNNING','stages':[]},f)
for args in commands:
 command=[sys.executable,*args];result=subprocess.run(command,cwd=root);stages.append({'command':command,'exit_code':result.returncode})
 target.write_text(json.dumps({'status':'FAILED'if result.returncode else'RUNNING','stages':stages},indent=2),encoding='utf8')
 if result.returncode:raise SystemExit(result.returncode)
target.write_text(json.dumps({'status':'PASS','stages':stages},indent=2),encoding='utf8')
