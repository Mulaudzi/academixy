"""Numbered local-only synthetic runners; never reuse an artifact output directory."""
from pathlib import Path
import re,sys
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or action not in ['avatar-api','avatar-browser']:raise SystemExit('Invalid isolated action')
number=1
while (run/'container'/(action+'-'+str(number))).exists():number+=1
name=action+'-'+str(number);(run/'container'/name).mkdir(exist_ok=False)
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+name,'tests','node','scripts/autonomous/'+action+'.mjs']
if (run/(name+'.log')).exists() or (run/(name+'.json')).exists():raise SystemExit('Existing receipts preserved')
raise SystemExit(capture(run,name,command))
