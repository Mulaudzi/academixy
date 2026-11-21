from pathlib import Path
import sys,json,hashlib,re,os,shutil
R=Path(__file__).resolve().parents[2];sys.path.insert(0,str(R/'scripts/checkpoint'));from capture import capture
B=Path(sys.argv[1]).resolve();action=sys.argv[2];mode=sys.argv[3]if len(sys.argv)==4 else '';assert not mode or(action=='browser'and mode=='delete-only');assert B.parent==R/'storage/checkpoints' and re.fullmatch(r'\d{8}T\d{6}Z',B.name) and action in ['controlled','browser']
assert not os.environ.get('DOCKER_HOST') and shutil.disk_usage(R).free>=4*1024**3
proof=json.loads((B/'network-preparation-1.json').read_text());assert proof['docker_context']=='desktop-linux' and proof['docker_endpoint']=='npipe:////./pipe/dockerDesktopLinuxEngine'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();initial=json.loads((B/'initial-state.json').read_text());assert all(sha(R/f)==h for f,h in initial['source_sha256'].items()if f.startswith(('api/','src/')))
n=1
while any((B/(f'profile-scope-{action}-{n}'+s)).exists()for s in ['.json','.log','-inputs.json']):n+=1
label=f'profile-scope-{action}-{n}';paths=list((R/'scripts/profile-scope').glob('*'))+list((R/'tests/profile-scope').glob('*'))+[R/'scripts/legacy-upload-recovery/trace.mjs'];(B/'container'/label).mkdir(exist_ok=False)
mounted=B/'runtime'/label; (mounted/'scripts').mkdir(parents=True,exist_ok=False);(mounted/'tests').mkdir(exist_ok=False)
for folder,target in [('scripts/profile-scope','scripts'),('tests/profile-scope','tests')]:
 for p in (R/folder).iterdir():
  if p.is_file():(mounted/target/p.name).write_bytes(p.read_bytes())
(mounted/'trace.mjs').write_bytes((R/'scripts/legacy-upload-recovery/trace.mjs').read_bytes())
(B/(label+'-inputs.json')).open('x',encoding='utf8').write(json.dumps({'selected_case_mode':mode or ('all39'if action=='browser'else'all102'),'initial_sha256':sha(B/'initial-state.json'),'source_sha256':{p.relative_to(R).as_posix():sha(p)for p in paths if p.is_file()}},indent=2))
cmd=['docker','--context','desktop-linux','compose','-p','academixy-checkpoint-'+B.name.lower(),'--env-file',str(B/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'-v',str(mounted/'scripts')+':/workspace/scripts/profile-scope:ro','-v',str(mounted/'tests')+':/workspace/tests/profile-scope:ro','-v',str(mounted/'trace.mjs')+':/workspace/scripts/legacy-upload-recovery/trace.mjs:ro','tests','timeout','1200','node','scripts/profile-scope/'+action+'.mjs'];
if mode:cmd.append(mode)
raise SystemExit(capture(B,label,cmd))
