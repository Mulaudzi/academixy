"""Numbered, marked synthetic recovery suites; preserves every previous receipt and volume."""
from pathlib import Path
import hashlib,json,os,re,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();action=sys.argv[2]
actions={'readback':['node','scripts/storage-recovery/readback.mjs'],'bootstrap':['php','scripts/checkpoint3/fixtures.php'],'quality':['node','scripts/storage-recovery/quality.mjs'],'identity':['node','scripts/storage-recovery/identity.mjs'],'fixtures':['php','scripts/storage-recovery/fixtures.php'],'api':['node','scripts/storage-recovery/api.mjs'],'browser':['node','scripts/storage-recovery/browser.mjs'],'controlled':['node','scripts/storage-recovery/controlled.mjs']}
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or action not in actions:raise SystemExit('Exact local run/action required')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
snapshot=json.loads((run/'initial-state.json').read_text(encoding='utf-8-sig'))
if any(sha(ROOT/p)!=h for p,h in snapshot['source_sha256'].items()if p.startswith(('api/','src/'))):raise SystemExit('Application changed; preserve run and create new snapshot/build')
proof=json.loads((run/'network-preparation-1.json').read_text(encoding='utf8'))
if proof['docker_endpoint']not in {'npipe:////./pipe/dockerDesktopLinuxEngine','npipe:////./pipe/docker_engine'}:raise SystemExit('Local engine required')
docker=['docker','--context',proof['docker_context']];compose=docker+['compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml']
n=1
while any((run/(f'storage-recovery-{action}-{n}'+suffix)).exists()for suffix in ['.json','.log','-inputs.json']):n+=1
label=f'storage-recovery-{action}-{n}';out=run/'container'/label;out.mkdir(exist_ok=False)
if action in ['api','fixtures','bootstrap']and n!=1:raise SystemExit('One-shot mutation matrix/fixtures; preserve earlier claims, use fresh run')
sources={p.relative_to(ROOT).as_posix():sha(p)for p in (ROOT/'scripts/storage-recovery').glob('*')if p.is_file()}
with(run/(label+'-inputs.json')).open('x',encoding='utf8')as f:json.dump({'initial_snapshot_sha256':sha(run/'initial-state.json'),'mounted_source_sha256':sources,'scope':'Exact marked synthetic API/private storage only; no deployment or real data'},f,indent=2)
cmd=compose+['--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'-e','ACADEMIXY_STORAGE_FAULTS=isolated-reviewed-v1','-v',str(ROOT/'scripts/storage-recovery')+':/workspace/scripts/storage-recovery:ro']
if action in ['controlled','quality']:cmd+=['-v',str(ROOT/'tests/private-docs/harness.tsx')+':/workspace/tests/private-docs/harness.tsx:ro']
if action=='quality':cmd+=['-v',str(ROOT/'scripts/private-docs')+':/workspace/scripts/private-docs:ro']
cmd+=['tests','timeout','900',*actions[action]]
worker=None;log=None;worker_code=None;code=1
try:
 if action=='api':
  target=run/'runtime/storage-config-worker.php'
  with target.open('xb')as f:f.write((ROOT/'scripts/storage-recovery/config-worker.php').read_bytes())
  control=run/'runtime/storage-recovery-control';control.mkdir(exist_ok=False)
  worker_command=compose+['exec','-T','-e','ACADEMIXY_STORAGE_FAULTS=isolated-reviewed-v1','web','php','/runtime/storage-config-worker.php']
  log=(run/'storage-config-worker-1.log').open('xb');worker=subprocess.Popen(worker_command,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT)
  until=time.monotonic()+20
  while not(control/'ready.json').exists():
   if worker.poll()is not None or time.monotonic()>until:raise RuntimeError('Guarded config worker did not become ready')
   time.sleep(.1)
 code=capture(run,label,cmd)
finally:
 if worker is not None:
  stop=run/'runtime/storage-recovery-control/stop'
  if not stop.exists():stop.write_text('End only this synthetic fault worker; restore exact generated configuration.\n',encoding='utf8')
  worker_code=worker.wait(timeout=20);log.close()
  state=run/'runtime/storage-recovery-control/finished.json';restored=state.is_file()and json.loads(state.read_text(encoding='utf8')).get('restored_exact_original_config')is True
  with(run/'storage-config-worker-1.json').open('x',encoding='utf8')as f:json.dump({'command':worker_command,'exit_code':worker_code,'restored_exact_original_config':restored,'source_sha256':sha(ROOT/'scripts/storage-recovery/config-worker.php')},f,indent=2)
  if worker_code or not restored:code=1
raise SystemExit(code)
