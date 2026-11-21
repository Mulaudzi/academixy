"""Numbered local-only integration evidence; never replaces engine state or existing evidence."""
from pathlib import Path
import hashlib,json,re,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
actions={
 'legacy-readiness':['node','scripts/local/network-quiet-contracts.mjs'],
 'documents-api':['node','scripts/private-docs/contracts.mjs'],
 'documents-faults':['node','scripts/private-docs/contracts.mjs'],
 'documents-browser':['node','scripts/private-docs/browser.mjs'],
 'documents-lifecycle':['node','scripts/private-docs/lifecycle.mjs'],
 'lookups':['node','scripts/collections/contracts.mjs'],
 'manual-runner':['node','scripts/manual-dashboard/driver.mjs'],
 'manual-lint':['node','node_modules/eslint/bin/eslint.js','scripts/manual-dashboard'],
 'expiry-mobile':['node','scripts/ref100-expiry/expiry-mobile.mjs'],
 'documents-restore':['php','/opt/checkpoint/documents-restore.php'],
 'php-settings':['php','-r',"echo json_encode(['sapi'=>PHP_SAPI,'upload_max_filesize'=>ini_get('upload_max_filesize'),'post_max_size'=>ini_get('post_max_size'),'memory_limit'=>ini_get('memory_limit')]);"],
}
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or action not in actions:raise SystemExit('Exact isolated checkpoint and registered action required')
required=ROOT/'scripts/private-docs/restore-current.php'if action=='documents-restore'else ROOT/actions[action][1]if action not in ['php-settings','manual-lint']else None
if required is not None and not required.is_file():raise SystemExit('Registered source file missing; refusing Docker mount')
initial=json.loads((run/'initial-state.json').read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
app={p:h for p,h in initial['source_sha256'].items()if p.startswith(('api/','src/'))}
drift=[p for p,h in app.items()if not(ROOT/p).is_file()or sha(ROOT/p)!=h]
if drift:raise SystemExit('Application differs from this built candidate: '+','.join(drift))
n=1
while any((run/(f'continuation-{action}-{n}'+suffix)).exists()for suffix in ['.json','.log','-inputs.json'])or(run/'container'/f'continuation-{action}-{n}').exists():n+=1
label=f'continuation-{action}-{n}';(run/'container'/label).mkdir(exist_ok=False)
inputs={}
for folder in ['scripts/private-docs','scripts/collections','scripts/ref100-expiry','tests/private-docs','scripts/continuation','docker/checkpoint','scripts/manual-dashboard']:
 for p in(ROOT/folder).rglob('*'):
  if p.is_file()and '__pycache__'not in p.parts and not p.name.startswith('.env'):inputs[p.relative_to(ROOT).as_posix()]=sha(p)
for name in ['observe-network-quiet.mjs','network-quiet-contracts.mjs','core-learning-browser.mjs']:
 p=ROOT/'scripts/local'/name
 if p.is_file():inputs[p.relative_to(ROOT).as_posix()]=sha(p)
with(run/(label+'-inputs.json')).open('x',encoding='utf8')as f:json.dump({'image_initial_state_sha256':sha(run/'initial-state.json'),'application_sha256':app,'mounted_or_orchestration_source_sha256':inputs,'scope':'Synthetic local Docker only; reviewed scoped faults/new empty restore targets; no real data or deployment'},f,indent=2)
cmd=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps']
if action=='documents-restore':
 cmd+=['-v',str(ROOT/'scripts/private-docs/restore-current.php')+':/opt/checkpoint/documents-restore.php:ro','init',*actions[action]]
else:
 cmd+=['-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'-e','PRIVATE_UPLOAD_PATH=/private/uploads']
 if action=='documents-faults':cmd+=['-e','ACADEMIXY_DOCUMENT_FAULTS=reviewed-scoped-v1']
 for folder in ['scripts/private-docs','scripts/collections','scripts/ref100-expiry','tests/private-docs','scripts/manual-dashboard']:
  if(ROOT/folder).is_dir():cmd+=['-v',str(ROOT/folder)+':/workspace/'+folder+':ro']
 cmd+=['tests','timeout','900',*actions[action]]
raise SystemExit(capture(run,label,cmd))
