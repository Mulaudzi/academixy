"""Independent final quality, focused and unchanged browser checks; preserve earlier failures."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
target=run/'orchestration-finalize-2.json'
if target.exists():raise SystemExit('Existing evidence preserved')
stages=[]
for helper,action in [('scripts/checkpoint3c/supplemental.py','quality-3'),('scripts/checkpoint/run.py','phase3c'),('scripts/checkpoint3c/supplemental.py','readiness-contract-1'),('scripts/checkpoint3c/supplemental.py','browser-diagnose-2'),('scripts/checkpoint3c/supplemental.py','browser-suite-repeat-1'),('scripts/checkpoint3c/supplemental.py','archive')]:
 command=[sys.executable,helper,str(run),action];r=subprocess.run(command,cwd=root);stages.append({'action':action,'command':command,'exit_code':r.returncode})
 target.write_text(json.dumps({'status':'FAILED' if r.returncode else 'RUNNING','stages':stages},indent=2),encoding='utf-8')
 if r.returncode:raise SystemExit('Final check failed; preserve artifacts and volume')
target.write_text(json.dumps({'status':'AWAITING_REVIEW','stages':stages},indent=2),encoding='utf-8')
