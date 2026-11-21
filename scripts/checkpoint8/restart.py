"""Coordinated retained-volume restart; snapshots all latest seven/nine/ten rehearsal schemas."""
from pathlib import Path
import json,re,subprocess,sys,shutil
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();kind=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or kind not in ['legacy7','default']:raise SystemExit('Invalid scope')
if kind=='legacy7':
 meta=json.loads((run/'legacy7-provenance.json').read_text());source=Path(meta['source']);target=Path(meta['run'])
else:source=root;target=run
project='academixy-checkpoint-'+target.name.lower();n=1
while(run/('checkpoint8-'+kind+'-restart-'+str(n)+'-before.json')).exists():n+=1
label='checkpoint8-'+kind+'-restart-'+str(n);runtime_label=run.name.lower()+'-'+kind+'-'+str(n)
base=['docker','compose','-p',project,'--env-file',str(target/'compose.env'),'-f',str(source/'docker/checkpoint/compose.yaml'),'run','--rm','--no-deps','-e','CHECKPOINT_RESTART_LABEL='+runtime_label,'-v',str(root/'scripts/checkpoint8')+':/opt/checkpoint8:ro','-v',str(root/'api/database')+':/opt/academixy/api/database:ro','init','php','/opt/checkpoint8/restart-proof.php']
for phase,command in [('before',base+['before']),('coordinated',[sys.executable,str(source/'scripts/checkpoint/run.py'),str(target),'restart']),('after',base+['after'])]:
 code=capture(run,label+'-'+phase,command)
 if code:raise SystemExit(code)
dest=run/'container'/label;dest.mkdir(exist_ok=False);shutil.copyfile(target/('runtime/checkpoint8-restart-'+runtime_label+'-results.json'),dest/'results.json')
