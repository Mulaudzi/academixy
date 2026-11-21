"""Numbered isolated mutation tests; preserves all earlier evidence and volumes."""
from pathlib import Path
import hashlib,json,re,sys
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or action not in ['controlled','browser']:raise SystemExit('Registered synthetic action required')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
snapshot=json.loads((run/'initial-state.json').read_text(encoding='utf-8-sig'))
assert all(sha(root/f)==h for f,h in snapshot['source_sha256'].items()if f.startswith(('api/','src/')))
n=1
while any((run/(f'resource-mutation-{action}-{n}'+s)).exists()for s in ['.json','.log','-inputs.json']):n+=1
label=f'resource-mutation-{action}-{n}';(run/'container'/label).mkdir(exist_ok=False)
paths=list((root/'scripts/resource-mutation').glob('*.mjs'))+[root/'scripts/resource-mutation/run.py',root/'tests/resources/harness.tsx']
with(run/(label+'-inputs.json')).open('x',encoding='utf8')as f:json.dump({'initial_snapshot_sha256':sha(run/'initial-state.json'),'mounted_source_sha256':{p.relative_to(root).as_posix():sha(p)for p in paths}},f,indent=2)
cmd=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'-v',str(root/'scripts/resource-mutation')+':/workspace/scripts/resource-mutation:ro']
if action=='controlled':cmd+=['-v',str(root/'tests/resources/harness.tsx')+':/workspace/tests/resources/harness.tsx:ro']
cmd+=['tests','timeout','900','node','scripts/resource-mutation/'+action+'.mjs']
raise SystemExit(capture(run,label,cmd))
