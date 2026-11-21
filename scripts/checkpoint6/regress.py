"""Run every preserved checkpoint4 regression before new workflow acceptance."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
number=1
while(run/('checkpoint6-regression-'+str(number)+'.json')).exists():number+=1
dest=run/('checkpoint6-regression-'+str(number)+'.json');stages=[]
commands=[['scripts/checkpoint5/regress.py',str(run)]]+[['scripts/checkpoint6/run.py',str(run),a]for a in ['fixtures','api','integrity','browser']]
with dest.open('x')as f:json.dump({'status':'RUNNING','stages':[]},f)
for args in commands:
    command=[sys.executable,*args];r=subprocess.run(command,cwd=root);stages.append({'command':command,'exit_code':r.returncode})
    dest.write_text(json.dumps({'status':'FAILED'if r.returncode else'RUNNING','stages':stages},indent=2),encoding='utf-8')
    if r.returncode:raise SystemExit(r.returncode)
dest.write_text(json.dumps({'status':'PASS','stages':stages},indent=2),encoding='utf-8')
