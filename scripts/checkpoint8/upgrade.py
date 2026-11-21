"""Apply the additive revision successor only to new backed-up nine-version clones."""
from pathlib import Path
import json,re,sys,shutil,hashlib
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
meta=json.loads((run/'legacy7-provenance.json').read_text());legacy=Path(meta['run']);source=Path(meta['source'])
if not(legacy/'runtime/checkpoint7-upgrade-latest.json').exists():raise SystemExit('Prior nine-version reconciliation rehearsal required')
n=1
while(run/('checkpoint8-upgrade-'+str(n)+'.log')).exists():n+=1
label='checkpoint8-upgrade-'+str(n);(run/'container'/label).mkdir(exist_ok=False)
command=['docker','compose','-p',meta['project'],'--env-file',str(legacy/'compose.env'),'-f',str(source/'docker/checkpoint/compose.yaml'),'run','--rm','--no-deps','-v',str(root/'api/database')+':/opt/academixy/api/database:ro','-v',str(root/'scripts/checkpoint8')+':/opt/checkpoint8:ro','init','php','/opt/checkpoint8/upgrade.php']
inputs={}
for path in list((root/'api/database').rglob('*'))+[root/'scripts/checkpoint8/upgrade.php']:
 if path.is_file():inputs[path.relative_to(root).as_posix()]=hashlib.sha256(path.read_bytes()).hexdigest()
with(run/(label+'-inputs.json')).open('x')as f:json.dump({'source_sha256':inputs,'scope':'Exact readonly mounted migration and PHP rehearsal inputs before command execution'},f,indent=2)
code=capture(run,label,command)
pointer=legacy/'runtime/checkpoint8-upgrade-latest.json'
if pointer.exists():
 record=json.loads(pointer.read_text())
 for key,name in record.items():shutil.copyfile(legacy/'runtime'/name,run/'container'/label/('results.json'if key=='results_file'else'custody.json'))
raise SystemExit(code)
