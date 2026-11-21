"""Repeat the complete corrected integrity suite and execute remaining browser cases; retain prior failures."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
target=run/'checkpoint6-recovery-2.json';stages=[]
with target.open('x')as f:json.dump({'status':'RUNNING','stages':[]},f)
for action in ['integrity','browser']:
 command=[sys.executable,'scripts/checkpoint6/run.py',str(run),action];result=subprocess.run(command,cwd=root);stages.append({'command':command,'exit_code':result.returncode})
 target.write_text(json.dumps({'status':'FAILED'if result.returncode else'RUNNING','stages':stages},indent=2),encoding='utf8')
 if result.returncode:raise SystemExit(result.returncode)
target.write_text(json.dumps({'status':'PASS','stages':stages},indent=2),encoding='utf8')
