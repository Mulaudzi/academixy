"""Coordinated lifecycle readback for this batch only; no discarded database or volume."""
from pathlib import Path
import json,re,subprocess,sys,shutil
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();kind=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or kind not in ['compat','constrained']:raise SystemExit('Invalid scope')
if kind=='compat':
 meta=json.loads((run/'legacy-provenance.json').read_text());source=Path(meta['source_root']);target=Path(meta['run_root'])
 if json.loads((target/'checkpoint6-regression-1.json').read_text())['status']!='PASS':raise SystemExit('Completed compatibility regression required')
else:
 source=root;target=run
 if json.loads((run/'checkpoint6-regression-1.json').read_text())['status']!='PASS':raise SystemExit('Completed constrained regression required')
project='academixy-checkpoint-'+target.name.lower();base=['docker','compose','-p',project,'--env-file',str(target/'compose.env'),'-f',str(source/'docker/checkpoint/compose.yaml'),'run','--rm','--no-deps','-v',str(root/'scripts/checkpoint7')+':/opt/checkpoint7:ro','init','php','/opt/checkpoint7/restart-proof.php']
label='checkpoint7-'+kind+'-restart'
for phase,command in [('before',base+['before']),('coordinated',[sys.executable,str(source/'scripts/checkpoint/run.py'),str(target),'restart']),('after',base+['after'])]:
 code=capture(run,label+'-'+phase,command)
 if code:raise SystemExit(code)
dest=run/'container'/label;dest.mkdir(exist_ok=False);shutil.copyfile(target/'runtime/checkpoint7-restart-results.json',dest/'results.json')
