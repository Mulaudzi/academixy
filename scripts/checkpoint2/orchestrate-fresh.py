from pathlib import Path
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not (run/'checkpoint2-parent.json').exists():raise SystemExit('A separate prepared fresh checkpoint is required')
stages=[];target=run/'fresh-orchestration.json'
for action in ['build','up','fresh-smoke','inspect','canonical-upgrade','inspect','down','status']:
    command=[sys.executable,'scripts/checkpoint/run.py',str(run),action];r=subprocess.run(command,cwd=root)
    stages.append({'action':action,'exit_code':r.returncode,'command':command});target.write_text(json.dumps({'status':'RUNNING','stages':stages},indent=2))
    if r.returncode:raise SystemExit('Fresh checkpoint failed; evidence and volume retained: '+action)
target.write_text(json.dumps({'status':'PASS','stages':stages},indent=2))
