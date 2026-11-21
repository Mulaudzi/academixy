"""Upgrade only new synthetic clones of the completed frozen compatibility database."""
from pathlib import Path
import json,re,sys,shutil
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]if len(sys.argv)>2 else'upgrade'
if action not in ['upgrade','cli']:raise SystemExit('Unknown action')
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid batch scope')
provenance=json.loads((run/'legacy-provenance.json').read_text());source=Path(provenance['source_root']);legacy=Path(provenance['run_root'])
if json.loads((legacy/'checkpoint6-regression-1.json').read_text())['status']!='PASS':raise SystemExit('Unchanged compatibility regressions must finish first')
project='academixy-checkpoint-'+legacy.name.lower()
command=['docker','compose','-p',project,'--env-file',str(legacy/'compose.env'),'-f',str(source/'docker/checkpoint/compose.yaml'),'run','--rm','--no-deps']
for host,target in [(root/'scripts/checkpoint7','/opt/checkpoint7'),(root/'api/database/migrations','/opt/academixy/api/database/migrations'),(root/'api/database/canonical-manifest.json','/opt/academixy/api/database/canonical-manifest.json'),(root/'api/services/GradeReconciler.php','/opt/academixy/api/services/GradeReconciler.php')]:command+=['-v',str(host)+':'+target+':ro']
command+=['init','php','/opt/checkpoint7/'+('upgrade-tests.php'if action=='upgrade'else'cli-tests.php')]
number=1
while (run/('checkpoint7-'+action+'-'+str(number)+'.log')).exists():number+=1
label='checkpoint7-'+action+'-'+str(number)
code=capture(run,label,command)
if action=='cli':
 dest=run/'container'/label;dest.mkdir(exist_ok=False);result=legacy/'runtime/checkpoint7-cli-results.json'
 if result.exists():shutil.copyfile(result,dest/'results.json')
 raise SystemExit(code)
pointer=legacy/'runtime/checkpoint7-upgrade-latest.json'
if pointer.exists():
 meta=json.loads(pointer.read_text());dest=run/'container'/label;dest.mkdir(exist_ok=False)
 for key,name in meta.items():shutil.copyfile(legacy/'runtime'/name,dest/('results.json'if key=='results_file'else'custody.json'))
raise SystemExit(code)
