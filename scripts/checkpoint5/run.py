"""Numbered isolated workflow tests; no historical evidence replacement."""
from pathlib import Path
import re,sys
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or action not in ['fixtures','modals','api','browser']:raise SystemExit('Invalid synthetic scope')
number=1
while(run/('checkpoint5-'+action+'-'+str(number)+'.log')).exists():number+=1
name='checkpoint5-'+action+'-'+str(number)
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps']
if action=='fixtures':command+=['tests','php','scripts/checkpoint5/fixtures.php']
else:
    (run/'container'/name).mkdir(exist_ok=False)
    command+=['-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+name,'tests','node','scripts/checkpoint5/'+action+'.mjs']
raise SystemExit(capture(run,name,command))
