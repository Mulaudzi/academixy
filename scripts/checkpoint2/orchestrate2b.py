"""Execute 2B only after a recorded passing 2A gate; preserve failed schemas/volumes."""
from pathlib import Path
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint path')
gates=list((run/'gates').glob('phase2a-*.json'))
if not any(json.loads(p.read_text())['status']=='PASS' for p in gates):raise SystemExit('2A has not passed; 2B refused')
stages=[];number=len(list(run.glob('orchestration-2b-*.json')))+1;target=run/f'orchestration-2b-{number}.json'
def execute(action,required=True):
    command=[sys.executable,'scripts/checkpoint/run.py',str(run),action];r=subprocess.run(command,cwd=root)
    stages.append({'action':action,'command':command,'exit_code':r.returncode});target.write_text(json.dumps({'status':'RUNNING','stages':stages},indent=2))
    if required and r.returncode:raise SystemExit('Required 2B action failed; data and receipts retained: '+action)
    return r.returncode
for action in ['build','down','up','migration-tests','upgrade-main','recover-main']:execute(action)
execute('phase2b',False) # Quality/business failures remain red; scoped results must be gated separately.
execute('storage')
execute('inspect')
target.write_text(json.dumps({'status':'AWAITING_EXPLICIT_2B_EXIT_GATE','stages':stages},indent=2))
