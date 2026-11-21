"""Exclusive receipts for bounded synthetic academic lifecycle checks."""
from pathlib import Path
import re,sys
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or action not in ['fixtures','api','sql','browser']:raise SystemExit('Invalid isolated scope')
n=1
while(run/('checkpoint8-'+action+'-'+str(n)+'.log')).exists():n+=1
label='checkpoint8-'+action+'-'+str(n);(run/'container'/label).mkdir(exist_ok=False)
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-v',str(root/'scripts/checkpoint8')+':/workspace/scripts/checkpoint8:ro','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'tests']
command+=['php' if action in ['fixtures','sql'] else 'node','scripts/checkpoint8/'+action+('.php' if action in ['fixtures','sql'] else '.mjs')]
raise SystemExit(capture(run,label,command))
