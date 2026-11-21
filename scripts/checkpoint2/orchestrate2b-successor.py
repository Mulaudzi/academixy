from pathlib import Path
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint path')
if not any(json.loads(p.read_text())['status']=='PASS'for p in(run/'gates').glob('phase2a-*.json')):raise SystemExit('2A gate required')
stages=[];target=run/'orchestration-2b-successor.json'
for action in ['build','down','up','migration-tests','upgrade-successor','recover-main','phase2b','storage','inspect']:
    command=[sys.executable,'scripts/checkpoint/run.py',str(run),action];r=subprocess.run(command,cwd=root)
    stages.append({'action':action,'exit_code':r.returncode,'command':command});target.write_text(json.dumps({'status':'RUNNING','stages':stages},indent=2))
    if r.returncode and action!='phase2b':raise SystemExit('Required action failed; data and receipts retained: '+action)
target.write_text(json.dumps({'status':'AWAITING_EXPLICIT_2B_EXIT_GATE','stages':stages},indent=2))
