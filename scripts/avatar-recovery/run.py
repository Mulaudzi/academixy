"""One-shot real avatar COMMIT transport fault; root config worker restores in finally."""
from pathlib import Path
import hashlib,json,os,re,subprocess,sys,time,shutil
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/checkpoint'))
from capture import capture
run=Path(sys.argv[1]).resolve();phase=sys.argv[2]
assert run.parent==ROOT/'storage/checkpoints' and re.fullmatch(r'\d{8}T\d{6}Z',run.name) and phase in ['negative','fixed','browser']
assert not os.environ.get('DOCKER_HOST') and shutil.disk_usage(ROOT).free>=4*1024**3,'4GiB capacity margin required'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
initial=read(run/'initial-state.json');assert all(sha(ROOT/p)==h for p,h in initial['source_sha256'].items() if p.startswith(('api/','src/'))),'New snapshot/build required after application changes'
proof=read(run/'network-preparation-1.json');assert proof['docker_context']=='desktop-linux' and proof['docker_endpoint']=='npipe:////./pipe/dockerDesktopLinuxEngine'
compose=['docker','--context','desktop-linux','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml']
number=1
if phase=='browser' and (run/'avatar-recovery-browser-1.json').exists():
 assert read(run/'avatar-recovery-browser-1.json')['exit_code']!=0
 assert 'ERR_MODULE_NOT_FOUND' in (run/'avatar-recovery-browser-1.log').read_text(encoding='utf8')
 assert not (run/'container/avatar-recovery-browser-1/results.json').exists(),'Feature cases ran; use a fresh cohort'
 number=2
label='avatar-recovery-'+phase+'-'+str(number);out=run/'container'/label;out.mkdir(exist_ok=False)
mounted=run/('runtime/'+label);mounted.mkdir(exist_ok=False)
sources={}
for p in (ROOT/'scripts/avatar-recovery').iterdir():
 if p.is_file():
  sources[p.name]=sha(p);target=mounted/p.name
  if target.exists():assert sha(target)==sources[p.name],'Existing executed helper bytes must remain unchanged'
  else:
   with target.open('xb') as f:f.write(p.read_bytes())
(run/(label+'-inputs.json')).write_text(json.dumps(dict(sources=sources,initial_sha256=sha(run/'initial-state.json'),free_bytes=shutil.disk_usage(ROOT).free),indent=2),encoding='utf8')
if phase=='browser':
 cmd=compose+['--profile','verify','run','--rm','--no-deps','-v',str(mounted)+':/workspace/scripts/avatar-recovery:ro','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'tests','timeout','900','node','scripts/avatar-recovery/browser.mjs']
 sys.exit(capture(run,label,cmd))
worker_command=compose+['exec','-T','web','php','/runtime/'+mounted.name+'/config-worker.php']
log=(run/(label+'-worker.log')).open('xb');worker=subprocess.Popen(worker_command,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT)
control=run/'runtime/avatar-recovery-control';code=1
try:
 deadline=time.monotonic()+25
 while not(control/'ready.json').exists():
  assert worker.poll() is None and time.monotonic()<deadline,'Local config worker not ready'
  time.sleep(.1)
 cmd=compose+['--profile','verify','run','--rm','--no-deps','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'tests','timeout','180','node','/runtime/'+mounted.name+'/commit-ack.mjs',phase]
 code=capture(run,label,cmd)
finally:
 if control.is_dir():(control/'stop').write_text('Stop this owned local worker and restore exact generated config.\n',encoding='utf8')
 worker_code=worker.wait(timeout=25);log.close()
 state=control/'finished.json';restored=state.exists() and read(state)['restored_exact_original_config'] is True
 (run/(label+'-worker.json')).write_text(json.dumps(dict(command=worker_command,exit_code=worker_code,restored_exact_original_config=restored),indent=2),encoding='utf8')
 if worker_code or not restored:code=1
sys.exit(code)
