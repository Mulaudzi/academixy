"""Read-only exact source/image/served-asset identity. No database values or env output."""
from pathlib import Path
import hashlib,json,re,subprocess,sys,datetime
ROOT=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();label=sys.argv[2]
if run.parent!=ROOT/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid scope')
project='academixy-checkpoint-'+run.name.lower()
def execute(command):
 r=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,encoding='utf8',errors='replace')
 if r.returncode:raise RuntimeError('Read-only proof failed: '+r.stderr[-1000:])
 return r.stdout
js=r"""const fs=require('fs'),c=require('crypto'),out={};function walk(p){for(const f of fs.readdirSync(p,{withFileTypes:true})){if(f.name==='__pycache__'||f.name==='vendor'||f.name.startsWith('.env'))continue;const q=p+'/'+f.name;if(f.isDirectory())walk(q);else if(!/\.(py|pyc)$/.test(q))out[q]=c.createHash('sha256').update(fs.readFileSync(q)).digest('hex');}}for(const p of ['api','src','public','tests','scripts','docker/checkpoint'])walk(p);for(const p of ['package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json','tailwind.config.ts','postcss.config.js'])out[p]=c.createHash('sha256').update(fs.readFileSync(p)).digest('hex');console.log(JSON.stringify(out));"""
image=json.loads(execute(['docker','run','--rm','--network','none','--entrypoint','node',project+'-tests','-e',js]));host={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest()for p in image};drift=[p for p in image if image[p]!=host[p]]
# New engine actions explicitly mount this directory read-only; record those overlays,
# rather than representing changed test scripts as byte-identical baked image inputs.
overlays={p:{'image':image[p],'host':host[p]}for p in drift if p.startswith('scripts/autonomous/')}
unsafe=[p for p in drift if p not in overlays]
php='$out=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator("/opt/academixy/api"))as$p)if($p->isFile()&&$p->getExtension()==="php"&&strpos($p->getPathname(),"/vendor/")===false)$out["api/".substr($p->getPathname(),strlen("/opt/academixy/api/"))]=hash_file("sha256",$p->getPathname());echo json_encode($out);'
live=json.loads(execute(['docker','exec',project+'-web-1','php','-r',php]));live_drift=[p for p,h in live.items()if hashlib.sha256((ROOT/p).read_bytes()).hexdigest()!=h]
assets=r"""const fs=require('fs'),c=require('crypto'),out={};function walk(p,prefix){for(const f of fs.readdirSync(p,{withFileTypes:true})){const q=p+'/'+f.name;if(f.isDirectory())walk(q,prefix);else out[q.slice(prefix.length+1)]=c.createHash('sha256').update(fs.readFileSync(q)).digest('hex');}}walk('/workspace/dist','/workspace/dist');console.log(JSON.stringify(out));"""
built=json.loads(execute(['docker','run','--rm','--network','none','--entrypoint','node',project+'-tests','-e',assets]))
php='$out=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator("/var/www/html",FilesystemIterator::SKIP_DOTS))as$p)if($p->isFile())$out[substr($p->getPathname(),strlen("/var/www/html/"))]=hash_file("sha256",$p->getPathname());echo json_encode($out);'
served=json.loads(execute(['docker','exec',project+'-web-1','php','-r',php]));asset_drift=sorted(set(built)^set(served))+[p for p in built if p in served and built[p]!=served[p]]
initial=json.loads((run/'initial-state.json').read_text(encoding='utf8'));pinpaths=[p for p in initial['source_sha256']if p.startswith('api/database/')];pins={p:initial['source_sha256'][p]for p in pinpaths};pin_drift=[p for p,h in pins.items()if hashlib.sha256((ROOT/p).read_bytes()).hexdigest()!=h]
versions=r"""const{chromium,firefox,webkit}=require('playwright');(async()=>{const out={node:process.version,playwright:require('@playwright/test/package.json').version,browsers:{}};for(const[name,type]of Object.entries({chromium,firefox,webkit})){const b=await type.launch({headless:true});out.browsers[name]=b.version();await b.close();}console.log(JSON.stringify(out));})();"""
record={'status':'PASS'if not(unsafe or live_drift or asset_drift or pin_drift)else'FAIL','at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Exact canonical runtime sources and full served compiled asset graph; new test script overlays explicitly separated','image_source_sha256':image,'current_source_sha256':host,'new_test_overlays':overlays,'unexpected_source_drift':unsafe,'live_php_files':len(live),'live_php_sha256':live,'live_php_drift':live_drift,'asset_files':len(built),'assets_matched':not asset_drift,'asset_drift':asset_drift,'compiled_asset_sha256':built,'canonical_inputs_unchanged':not pin_drift,'pin_drift':pin_drift,'versions':json.loads(execute(['docker','run','--rm','--network','none','--entrypoint','node',project+'-tests','-e',versions])),'image_ids':{name:execute(['docker','image','inspect','--format','{{.Id}}',project+'-'+name]).strip()for name in ['web','tests']}}
with(run/(label+'-runtime-proof.json')).open('x',encoding='utf8')as f:json.dump(record,f,indent=2)
print(json.dumps({k:record[k]for k in ['status','unexpected_source_drift','live_php_files','live_php_drift','asset_files','assets_matched','canonical_inputs_unchanged','versions']}))
raise SystemExit(record['status']!='PASS')
