"""Final scoped tests for strengthened standalone lifecycle and readiness cases."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
if json.loads((run/'orchestration-finalize-2.json').read_text(encoding='utf-8'))['status']!='AWAITING_REVIEW':raise SystemExit('Finish complete browser invocation first')
target=run/'orchestration-post-1.json'
if target.exists():raise SystemExit('Preserve existing evidence')
stages=[]
for helper,action in [('scripts/checkpoint3c/supplemental.py','quality-5'),('scripts/checkpoint/run.py','phase3c'),('scripts/checkpoint3c/supplemental.py','readiness-contract-2')]:
 command=[sys.executable,helper,str(run),action];r=subprocess.run(command,cwd=root);stages.append({'action':action,'command':command,'exit_code':r.returncode})
 target.write_text(json.dumps({'status':'FAILED' if r.returncode else 'RUNNING','stages':stages},indent=2),encoding='utf-8')
 if r.returncode:raise SystemExit('Final scoped check failed; retain artifacts')
target.write_text(json.dumps({'status':'AWAITING_REVIEW','stages':stages},indent=2),encoding='utf-8')
