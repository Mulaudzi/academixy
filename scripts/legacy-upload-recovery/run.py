"""One-shot synthetic legacy/batch probes. Never reset fixtures or overwrite receipts."""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys,time
R=Path(__file__).resolve().parents[2];sys.path.insert(0,str(R/'scripts/checkpoint'))
from capture import capture
B=Path(sys.argv[1]).resolve();phase=sys.argv[2]
assert B.parent==R/'storage/checkpoints' and re.fullmatch(r'\d{8}T\d{6}Z',B.name) and phase in ['negative','fixed','browser']
assert not os.environ.get('DOCKER_HOST') and shutil.disk_usage(R).free>=4*1024**3
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert all(sha(R/p)==h for p,h in read(B/'initial-state.json')['source_sha256'].items() if p.startswith(('api/','src/')))
proof=read(B/'network-preparation-1.json');assert proof['docker_context']=='desktop-linux' and proof['docker_endpoint']=='npipe:////./pipe/dockerDesktopLinuxEngine'
compose=['docker','--context','desktop-linux','compose','-p','academixy-checkpoint-'+B.name.lower(),'--env-file',str(B/'compose.env'),'-f','docker/checkpoint/compose.yaml']
label='legacy-upload-'+phase+'-1';out=B/'container'/label;out.mkdir(exist_ok=False);mounted=B/'runtime'/label;mounted.mkdir(exist_ok=False)
sources={}
for p in (R/'scripts/legacy-upload-recovery').iterdir():
 if p.is_file():sources[p.name]=sha(p);(mounted/p.name).write_bytes(p.read_bytes())
support=R/'scripts/storage-recovery/fault.php';sources['support:scripts/storage-recovery/fault.php']=sha(support);(mounted/'storage-fault.php').write_bytes(support.read_bytes())
(B/(label+'-inputs.json')).write_text(json.dumps(dict(sources=sources,initial_sha256=sha(B/'initial-state.json'),free_bytes=shutil.disk_usage(R).free),indent=2),encoding='utf8')
control=B/'runtime'/label/'control';control_arg='LEGACY_UPLOAD_CONTROL=/runtime/'+label+'/control'
worker_command=compose+['exec','-T','-e',control_arg,'web','php','/runtime/'+label+'/config-worker.php']
log=(B/(label+'-worker.log')).open('xb');worker=subprocess.Popen(worker_command,cwd=R,stdout=log,stderr=subprocess.STDOUT);code=1
try:
 end=time.monotonic()+25
 while not(control/'ready.json').exists():
  assert worker.poll() is None and time.monotonic()<end,'Local worker not ready';time.sleep(.1)
 command=compose+['--profile','verify','run','--rm','--no-deps','-v',str(mounted)+':/workspace/scripts/legacy-upload-recovery:ro','-v',str(mounted/'storage-fault.php')+':/workspace/scripts/storage-recovery/fault.php:ro','-e',control_arg,'-e','ACADEMIXY_STORAGE_FAULTS=isolated-reviewed-v1','-e','CHECKPOINT_ARTIFACT_DIR=/artifacts/'+label,'tests','timeout','600','node','scripts/legacy-upload-recovery/'+('browser.mjs' if phase=='browser' else 'api.mjs'),phase]
 code=capture(B,label,command)
finally:
 if control.is_dir():(control/'stop').write_text('Restore only exact generated local configuration.\n',encoding='utf8')
 result=worker.wait(timeout=25);log.close();finished=control/'finished.json';restored=finished.exists() and read(finished)['restored_exact_original_config'] is True
 (B/(label+'-worker.json')).write_text(json.dumps(dict(command=worker_command,exit_code=result,restored_exact_original_config=restored),indent=2),encoding='utf8')
 if result or not restored:code=1
raise SystemExit(code)
