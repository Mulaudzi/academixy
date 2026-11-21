"""Wait for the exact init container, including an already-exited retained bootstrap."""
import json
from pathlib import Path
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint path')
compose=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml']
ids=subprocess.check_output(compose+['ps','-a','-q','init'],cwd=root,text=True).split()
if len(ids)!=1:raise SystemExit('Expected exactly one init container')
result=subprocess.run(['docker','wait',ids[0]],capture_output=True,text=True,cwd=root)
if result.returncode:raise SystemExit('Could not wait for init container')
code=int(result.stdout.strip())
print(json.dumps({'init_container':ids[0],'container_exit_code':code,'completed':True}))
raise SystemExit(code)
