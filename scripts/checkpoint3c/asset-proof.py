"""Prove that source fixes to the standalone harness did not alter the tested browser payload."""
from pathlib import Path
import json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve()
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name):raise SystemExit('Invalid scope')
project='academixy-checkpoint-'+run.name.lower()
php='$base="/var/www/html/";$out=["index.html"=>hash_file("sha256",$base."index.html")];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($base."assets"))as$p)if($p->isFile())$out[substr($p->getPathname(),strlen($base))]=hash_file("sha256",$p->getPathname());ksort($out);echo json_encode($out);'
node="const fs=require('fs'),c=require('crypto'),out={};function hash(p){return c.createHash('sha256').update(fs.readFileSync('dist/'+p)).digest('hex');}function walk(p){for(const f of fs.readdirSync('dist/'+p,{withFileTypes:true})){const q=p+'/'+f.name;if(f.isDirectory())walk(q);else out[q]=hash(q);}}out['index.html']=hash('index.html');walk('assets');console.log(JSON.stringify(out));"
commands=[['docker','exec',project+'-web-1','php','-r',php],['docker','compose','-p',project,'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','tests','node','-e',node]]
maps=[]
for cmd in commands:
 r=subprocess.run(cmd,cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
 if r.returncode:raise SystemExit('Asset proof command failed')
 maps.append(json.loads(r.stdout))
result={'matched':maps[0]==maps[1],'scope':'Exact index and entire assets graph served during original core/browser regressions versus final rebuilt runner frontend; standalone SystemStatus text/harness fixes must not change the executable main app','files':len(maps[0]),'original_served_sha256':maps[0],'final_built_sha256':maps[1],'commands':commands}
with (run/(sys.argv[2] if len(sys.argv)>2 else 'compiled-asset-proof.json')).open('x') as f:json.dump(result,f,indent=2)
print(json.dumps({'matched':result['matched'],'files':result['files']}));raise SystemExit(0 if result['matched'] else 1)
