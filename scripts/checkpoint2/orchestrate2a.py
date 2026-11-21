"""Detached, receipt-backed 2A execution; never starts 2B or deletes a volume."""
from pathlib import Path
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2]
run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not (run/'checkpoint2-baseline.json').exists():
    raise SystemExit('A separately prepared checkpoint2 baseline is required')
stages=[]
number=len(list(run.glob('orchestration-2a-*.json')))+1
target=run/f'orchestration-2a-{number}.json'
def execute(action):
    command=[sys.executable,'scripts/checkpoint/run.py',str(run),action]
    result=subprocess.run(command,cwd=root)
    stages.append({'action':action,'command':command,'exit_code':result.returncode})
    target.write_text(json.dumps({'status':'RUNNING','stages':stages},indent=2))
    return result.returncode
for action in ['build','up']:
    if execute(action):raise SystemExit('Infrastructure action failed; no phase gate passed')
execute('phase2a')  # Includes still-failing out-of-scope quality gates; retain its actual exit code.
execute('storage')
attempt=max((run/'container').glob('phase2a-*'),key=lambda p:int(p.name.rsplit('-',1)[1])).name
storage=max((run/'container').glob('storage-*.json'),key=lambda p:int(p.stem.rsplit('-',1)[1])).name
command=[sys.executable,'scripts/checkpoint2/gate.py',str(run),attempt,storage]
result=subprocess.run(command,cwd=root)
stages.append({'action':'2A exit gate','command':command,'exit_code':result.returncode})
target.write_text(json.dumps({'status':'PASS' if result.returncode==0 else 'FAIL','stages':stages},indent=2))
raise SystemExit(result.returncode)
