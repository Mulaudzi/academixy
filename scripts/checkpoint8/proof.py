"""Hash current application/test inputs against canonical images and the running web service."""
from pathlib import Path
import hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();label=sys.argv[2]
if run.parent!=root/'storage/checkpoints' or not re.fullmatch(r'\d{8}T\d{6}Z',run.name) or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid scope')
project='academixy-checkpoint-'+run.name.lower()
def execute(command):
    r=subprocess.run(command,cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
    if r.returncode:raise SystemExit('Read-only image proof command failed')
    return r.stdout
def save(name,record):
    with(run/(label+'-'+name+'.json')).open('x',encoding='utf-8')as f:json.dump(record,f,indent=2)
    if record.get('matched') is False:raise SystemExit(name+' source drift')
js="""const fs=require('fs'),c=require('crypto'),out={};function walk(p){for(const f of fs.readdirSync(p,{withFileTypes:true})){if(f.name==='__pycache__'||f.name.startsWith('.env'))continue;const q=p+'/'+f.name;if(f.isDirectory())walk(q);else if(!/\\.(py|pyc)$/.test(q))out[q]=c.createHash('sha256').update(fs.readFileSync(q)).digest('hex');}}for(const p of ['src','public','tests','scripts/local','scripts/checkpoint','scripts/checkpoint2','scripts/checkpoint3','scripts/checkpoint3c','scripts/autonomous','scripts/checkpoint4','scripts/checkpoint5','scripts/checkpoint6','scripts/checkpoint7','scripts/checkpoint8','docker/checkpoint'])walk(p);for(const p of ['package.json','package-lock.json','index.html','vite.config.ts','playwright.config.ts','eslint.config.js','tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json','tailwind.config.ts','postcss.config.js'])out[p]=c.createHash('sha256').update(fs.readFileSync(p)).digest('hex');console.log(JSON.stringify(out));"""
command=['docker','run','--rm','--network','none','--entrypoint','node',project+'-tests','-e',js]
image=json.loads(execute(command));host={p:hashlib.sha256((root/p).read_bytes()).hexdigest()for p in image};drift=[p for p in image if image[p]!=host[p]]
for p in ['scripts/checkpoint4/resources.mjs','scripts/checkpoint4/browser.mjs','tests/resources/harness.tsx','tests/resources/tsconfig.json','scripts/checkpoint5/modals.mjs','scripts/checkpoint5/browser.mjs','scripts/checkpoint5/api.mjs','scripts/checkpoint5/fixtures.php','tests/workflows/harness.tsx','scripts/checkpoint6/api.mjs','scripts/checkpoint6/browser.mjs','scripts/checkpoint6/audit.php','scripts/checkpoint6/integrity.php','scripts/checkpoint6/probe.mjs','scripts/checkpoint7/upgrade-tests.php','scripts/checkpoint7/constrained-integrity.php','scripts/checkpoint7/reconcile.php','scripts/checkpoint7/cli-tests.php','scripts/checkpoint8/api.mjs','scripts/checkpoint8/browser.mjs','scripts/checkpoint8/compat-revisions.mjs','scripts/checkpoint8/sql.php','scripts/checkpoint8/upgrade.php','scripts/checkpoint8/fixtures.php','scripts/checkpoint8/deadlock-worker.php','scripts/checkpoint8/restart-proof.php']:
    if p not in image:drift.append(p)
save('image-source-proof',{'matched':not drift,'files':len(image),'drift':drift,'host_sha256':host,'image_sha256':image,'command':command,'scope':'Actual canonical runner inputs; Python orchestration is host-only and separately parsed'})
php='$out=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator("/opt/academixy/api"))as$p)if($p->isFile()&&$p->getExtension()==="php"&&strpos($p->getPathname(),"/vendor/")===false)$out["api/".substr($p->getPathname(),strlen("/opt/academixy/api/"))]=hash_file("sha256",$p->getPathname());echo json_encode($out);'
command=['docker','exec',project+'-web-1','php','-r',php]
runtime=json.loads(execute(command));host={p:hashlib.sha256((root/p).read_bytes()).hexdigest()for p in runtime};drift=[p for p in runtime if runtime[p]!=host[p]]
save('api-source-proof',{'matched':not drift,'files':len(host),'drift':drift,'host_sha256':host,'runtime_sha256':runtime,'command':command})
php=(root/'scripts/checkpoint7/schema-proof.php').read_text(encoding='utf-8').removeprefix('<?php').strip()
command=['docker','exec',project+'-web-1','php','-r',php]
data=json.loads(execute(command));data['matched']=data['manifest_sha256']==hashlib.sha256((root/'api/database/canonical-manifest.json').read_bytes()).hexdigest()
save('schema',data)
versions="""const{chromium,firefox,webkit}=require('playwright');(async()=>{const out={node:process.version,playwright:require('@playwright/test/package.json').version,browsers:{}};for(const[name,type]of Object.entries({chromium,firefox,webkit})){const b=await type.launch({headless:true,...(name==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});out.browsers[name]={version:b.version(),path:type.executablePath()};await b.close();}console.log(JSON.stringify(out));})();"""
data=json.loads(execute(['docker','run','--rm','--network','none','--entrypoint','node',project+'-tests','-e',versions]))
data['image_ids']={name:execute(['docker','image','inspect','--format','{{.Id}}',project+'-'+name]).strip()for name in ['web','tests']}
data['scope']='Canonical stack with current workflow source; established locked browser layers reused; no CachedRunner substitution or environment values'
save('runtime',data)
print('Runner/application source matched; live PHP matched; all three browser versions recorded')
