from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();label=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid proof inputs')
script='''$root="/opt/academixy/api";$map=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root)) as $p){$name=$p->getPathname();if($p->isFile()&&str_ends_with($name,".php")&&!str_contains($name,"/vendor/")&&!str_contains($name,"/uploads/"))$map["api/".substr($name,strlen($root)+1)]=hash_file("sha256",$name);}ksort($map);echo json_encode($map);'''
command=['docker','exec','academixy-checkpoint-'+run.name.lower()+'-web-1','php','-r',script]
result=subprocess.run(command,capture_output=True,text=True)
if result.returncode:raise SystemExit('Runtime source proof failed')
runtime=json.loads(result.stdout);host={p.as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in (root/'api').rglob('*.php') if 'vendor' not in p.parts and 'uploads' not in p.parts}
# Convert absolute host paths to repository relative names.
host={str(Path(p).relative_to(root)).replace('\\','/'):v for p,v in host.items()}
drift=sorted(set(host)^set(runtime)|{p for p in set(host)&set(runtime) if host[p]!=runtime[p]})
proof={'label':label,'scope':'First-party API PHP, host source versus running Apache image; no environment values','runtime_sha256':runtime,'host_sha256':host,'drift':drift,'matched':not drift}
with (run/(label+'-source-proof.json')).open('x') as f:json.dump(proof,f,indent=2)
print(label+': '+str(len(runtime))+' API PHP files; runtime drift '+str(len(drift)))
raise SystemExit(bool(drift))
