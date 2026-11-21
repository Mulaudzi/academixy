"""Complete the bounded candidate verification after its full independent regression chain."""
from pathlib import Path
import json,re,sys,time,subprocess
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
while True:
 completions=list(run.glob('checkpoint8-regression-completion-*.json'));path=max(completions,key=lambda p:int(p.stem.rsplit('-',1)[1]))if completions else run/'checkpoint6-regression-1.json';status=json.loads(path.read_text())['status']
 if status=='FAILED':raise SystemExit('Candidate full regression failed; investigate without replacing its evidence')
 if status=='PASS':break
 time.sleep(5)
stages=[]
commands=[[sys.executable,'scripts/checkpoint/run.py',str(run),'build']]+[[sys.executable,'scripts/checkpoint8/run.py',str(run),action]for action in ['fixtures','api','sql','browser']]+[[sys.executable,'scripts/checkpoint8/restart.py',str(run),'default'],[sys.executable,'scripts/checkpoint8/proof.py',str(run),'checkpoint8-final-1'],[sys.executable,'scripts/checkpoint3c/asset-proof.py',str(run),'checkpoint8-final-1-assets.json']]
for command in commands:
 r=subprocess.run(command,cwd=root);stages.append({'command':command,'exit_code':r.returncode})
 (run/'candidate-focused-verification.json').write_text(json.dumps({'status':'FAILED'if r.returncode else'RUNNING','stages':stages},indent=2))
 if r.returncode:raise SystemExit(r.returncode)
(run/'candidate-focused-verification.json').write_text(json.dumps({'status':'PASS','stages':stages},indent=2))
