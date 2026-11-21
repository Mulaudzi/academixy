"""Read-only live vendor provenance and PHP parser compatibility; not advisory clearance."""
from pathlib import Path
import hashlib,json,re,subprocess,sys,datetime
ROOT=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid checkpoint')
label=sys.argv[2] if len(sys.argv)>2 else 'vendor-runtime-proof'
if not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid proof label')
project='academixy-checkpoint-'+run.name.lower()
php=r'''$out=[];$files=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator('/opt/academixy/api/vendor',FilesystemIterator::SKIP_DOTS))as$p){if(!$p->isFile())continue;$name='api/vendor/'.substr($p->getPathname(),strlen('/opt/academixy/api/vendor/'));$out[$name]=hash_file('sha256',$p->getPathname());if($p->getExtension()==='php')$files[$name]=$p->getPathname();}$syntax=[];foreach($files as$name=>$file){$proc=proc_open([PHP_BINARY,'-l',$file],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);if(!is_resource($proc))exit(1);fclose($pipes[0]);$message=stream_get_contents($pipes[1]).stream_get_contents($pipes[2]);fclose($pipes[1]);fclose($pipes[2]);$code=proc_close($proc);$syntax[]=['file'=>$name,'exit_code'=>$code,'message'=>$code?$message:null];}ksort($out);echo json_encode(['sha256'=>$out,'php_version'=>PHP_VERSION,'syntax'=>$syntax],JSON_THROW_ON_ERROR);'''
command=['docker','exec',project+'-web-1','php','-r',php]
p=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,encoding='utf8',errors='replace')
if p.returncode:raise SystemExit('Read-only vendor proof command failed')
data=json.loads(p.stdout);expected=json.loads((ROOT/'storage/checkpoints/autonomous-php-vendor-review-20261113T004749Z/vendor-source-manifest.json').read_text(encoding='utf8'))
host={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest()for name in expected};drift=[name for name in set(expected)|set(data['sha256'])if expected.get(name)!=data['sha256'].get(name)or host.get(name)!=expected.get(name)];failed=[r for r in data['syntax']if r['exit_code']!=0]
record={'status':'PASS'if not(drift or failed)else'FAIL','scope':'Live214file provenance and PHP syntax only; unmaintained6.x/advisory graph/mailer gates remain OPEN','at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'command':command,'tool_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'files':len(expected),'drift':drift,'syntax_files':len(data['syntax']),'syntax_failures':failed,'php_version':data['php_version'],'live_sha256':data['sha256'],'source_sha256':host}
with(run/(label+'.json')).open('x',encoding='utf8')as f:json.dump(record,f,indent=2)
print(json.dumps({k:record[k]for k in ['status','files','drift','syntax_files','syntax_failures','php_version','scope']}));raise SystemExit(record['status']!='PASS')
