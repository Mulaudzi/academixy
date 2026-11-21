"""Numbered local synthetic resource checks, retaining all previous attempts."""
from pathlib import Path
import re,sys
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or action not in ['resources','browser']:
    raise SystemExit('Invalid isolated action')
number=1
while (run/'container'/('checkpoint4-'+action+'-'+str(number))).exists():number+=1
name='checkpoint4-'+action+'-'+str(number)
(run/'container'/name).mkdir(exist_ok=False)
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+name,'tests','node','scripts/checkpoint4/'+action+'.mjs']
raise SystemExit(capture(run,name,command))
