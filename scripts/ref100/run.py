"""Exclusive numbered synthetic evidence. Never replaces the autonomous engine's state."""
from pathlib import Path
import hashlib,json,re,sys,secrets
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
actions={'bootstrap-local':['php','scripts/local/security-fixtures.php'],'bootstrap-actors':['php','scripts/checkpoint3/fixtures.php'],'fixtures':['php','scripts/ref100/fixtures.php'],'api':['node','scripts/ref100/reference-api.mjs'],'browser':['node','scripts/ref100/reference-browser.mjs'],'helper-unit':['node','scripts/ref100/helper-contracts.mjs'],'lifecycle':['node','scripts/ref100/lifecycle.mjs']}
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or action not in actions:raise SystemExit('Exact synthetic run/action required')
assert(ROOT/actions[action][1]).is_file()
n=1
while(run/f'ref100-{action}-{n}.json').exists()or(run/f'ref100-{action}-{n}.log').exists():n+=1
label=f'ref100-{action}-{n}';(run/'container'/label).mkdir(exist_ok=False)
inputs={p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes()).hexdigest()for base in ['api','src','scripts/ref100','tests/ref100']for p in(ROOT/base).rglob('*')if p.is_file()and not any(x in ['vendor','__pycache__','uploads']for x in p.parts)and not p.name.startswith('.env')}
with(run/(label+'-inputs.json')).open('x',encoding='utf8')as f:json.dump(inputs,f,indent=2)
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'-v',str(ROOT/'scripts/ref100')+':/workspace/scripts/ref100:ro']
if action=='helper-unit' and (run/'candidate/src/lib/referenceChoices.ts').is_file():command+=['-e','REFERENCE_SOURCE_PATH=/candidate/src/lib/referenceChoices.ts','-v',str(run/'candidate')+':/candidate:ro']
command+=['tests','timeout','900',*actions[action]]
if action=='fixtures':
    if(run/'runtime/ref100-fixture-claim.json').exists()or(run/'runtime/ref100-fixtures.json').exists():raise SystemExit('One-shot fixture claim exists; preserved and refused')
    nonce=secrets.token_hex(12);command.append(nonce)
    with(run/(label+'-fixture-nonce.json')).open('x',encoding='utf8')as f:json.dump({'nonce':nonce,'scope':'Unique synthetic namespace only, not a credential'},f,indent=2)
raise SystemExit(capture(run,label,command))
