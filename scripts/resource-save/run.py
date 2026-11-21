"""Numbered synthetic-only save-race checks; retains every earlier receipt."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or action not in ['controlled','browser','font-readiness']:
 raise SystemExit('Registered isolated action required')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
snapshot=json.loads((run/'initial-state.json').read_text(encoding='utf-8-sig'))
assert all(sha(root/f)==h for f,h in snapshot['source_sha256'].items()if f.startswith(('api/','src/')))
n=1
while (run/f'resource-save-{action}-{n}.json').exists()or(run/f'resource-save-{action}-{n}.log').exists():n+=1
label=f'resource-save-{action}-{n}';(run/'container'/label).mkdir(exist_ok=False)
inputs={p.relative_to(root).as_posix():sha(p)for p in(root/'scripts/resource-save').glob('*')if p.is_file()}
helper=root/'scripts/local/wait-for-document-ready.mjs'
if action=='font-readiness':
 assert helper.is_file()
 inputs[helper.relative_to(root).as_posix()]=sha(helper)
with(run/(label+'-inputs.json')).open('x',encoding='utf8')as f:json.dump({'image_initial_state_sha256':sha(run/'initial-state.json'),'mounted_source_sha256':inputs},f,indent=2)
cmd=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'-v',str(root/'scripts/resource-save')+':/workspace/scripts/resource-save:ro']
if action=='font-readiness':cmd+=['-v',str(helper)+':/workspace/scripts/local/wait-for-document-ready.mjs:ro']
cmd+=['tests']
args=['node','scripts/resource-save/'+action+'.mjs']
raise SystemExit(capture(run,label,cmd+['timeout','900',*args]))
