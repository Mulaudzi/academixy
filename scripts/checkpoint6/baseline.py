"""Reproduce archived legacy writer only in this synthetic web container; always restore exact current bytes."""
from pathlib import Path
import hashlib,json,re,subprocess,sys,time,urllib.request
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
if json.loads((run/'checkpoint6-recovery-3.json').read_text())['status']!='PASS':raise SystemExit('Completed sequential regression required')
project='academixy-checkpoint-'+run.name.lower();web=project+'-web-1';path='api/controllers/GradeController.php';sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();first=root/'storage/checkpoints'/json.loads((run/'batch-provenance.json').read_text())['batch_start_run'];old=first/'original-source'/path
if sha(old)!=json.loads((run/'batch-starting-state.json').read_text())['source_sha256'][path]:raise SystemExit('Archived original drift')
compose=['docker','compose','-p',project,'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps']
# Refuse overlap with an executing own-project test container.
names=subprocess.check_output(['docker','ps','--filter','label=com.docker.compose.project='+project,'--format','{{.Names}}'],text=True)
if '-tests-run-'in names:raise SystemExit('Active tests must finish first')
def command(name,args):
 if capture(run,name,args):raise RuntimeError('Controlled probe command failed: '+name)
def ready():
    command('legacy2-internal-health-'+str(time.time_ns()),['docker','exec',web,'php','-r',"exit(@file_get_contents('http://127.0.0.1:8095/api/health')===false?1:0);"])
def phase(mode):
 folder='legacy2-probe-'+mode;(run/'container'/folder).mkdir(exist_ok=False)
 command(folder,compose+['-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+folder,'tests','node','scripts/checkpoint6/probe.mjs',mode])
record={'archived_sha256':sha(old),'current_sha256':sha(root/path),'scope':'Only current synthetic container GradeController bytes replaced; no host source or production changes'}
try:
 command('legacy2-install-archived',['docker','cp',str(old),web+':/opt/academixy/'+path])
 command('legacy2-restart-archived',[sys.executable,'scripts/checkpoint/run.py',str(run),'restart']);ready();phase('before')
finally:
 command('legacy2-restore-current',['docker','cp',str(root/path),web+':/opt/academixy/'+path])
 command('legacy2-restart-current',[sys.executable,'scripts/checkpoint/run.py',str(run),'restart']);ready()
actual=subprocess.check_output(['docker','exec',web,'php','-r','echo hash_file("sha256","/opt/academixy/'+path+'");'],text=True).strip()
record['restored_exactly']=actual==record['current_sha256']
with(run/'legacy2-source-restoration.json').open('x')as f:json.dump(record,f,indent=2)
if not record['restored_exactly']:raise SystemExit('Restore drift')
phase('after')
