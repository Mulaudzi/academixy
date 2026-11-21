"""Compare the application and test inputs in the built runner image with current files."""
from pathlib import Path
import hashlib,json,re,subprocess,sys
root=Path(__file__).resolve().parents[2];run=Path(sys.argv[1]).resolve();label=sys.argv[2]
if run.parent!=root/'storage/checkpoints'or not re.fullmatch(r'\d{8}T\d{6}Z',run.name)or not re.fullmatch(r'[a-z0-9-]+',label):raise SystemExit('Invalid source proof scope')
script="""const fs=require('fs'),crypto=require('crypto'),path=require('path'),out={};function walk(p){for(const f of fs.readdirSync(p,{withFileTypes:true})){const q=path.join(p,f.name);if(f.isDirectory())walk(q);else out[q]=crypto.createHash('sha256').update(fs.readFileSync(q)).digest('hex');}}for(const p of ['src','public','tests'])walk(p);for(const p of ['tsconfig.app.json','tsconfig.node.json','tsconfig.checkpoint.json','eslint.config.js','scripts/checkpoint/container-runner.mjs','index.html','package.json','package-lock.json','playwright.config.ts','vite.config.ts','tailwind.config.ts','scripts/checkpoint3/fixtures.php','scripts/checkpoint3/contracts.mjs','scripts/checkpoint3/db-read.php','scripts/checkpoint3/malformed-json.mjs','scripts/checkpoint3/archive-extra.mjs','scripts/checkpoint3c/runner.mjs','scripts/checkpoint3c/lifecycle.mjs','scripts/checkpoint3c/role-probe.mjs','scripts/checkpoint3c/actions.mjs','scripts/checkpoint3c/browser-actions.mjs','scripts/checkpoint3c/membership-fixture.php','scripts/checkpoint3c/readiness.spec.ts','scripts/checkpoint3c/playwright.config.ts'])out[p]=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');console.log(JSON.stringify(out));"""
command=['docker','compose','-p','academixy-checkpoint-'+run.name.lower(),'--env-file',str(run/'compose.env'),'-f','docker/checkpoint/compose.yaml','--profile','verify','run','--rm','--no-deps','tests','node','-e',script]
r=subprocess.run(command,cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace')
if r.returncode:raise SystemExit('Runner source proof failed')
image=json.loads(r.stdout);host={p:hashlib.sha256((root/p).read_bytes()).hexdigest()for p in image};drift=[p for p in image if image[p]!=host[p]]
result={'scope':'First-party frontend inputs, complete test source/config, and the actually executed DB/fixture/contract helpers in the built runner image; web PHP separately proven','matched':not drift,'files':len(image),'drift':drift,'image_sha256':image,'host_sha256':host,'command':command}
with(run/(label+'-image-source-proof.json')).open('x')as f:json.dump(result,f,indent=2)
print(str(len(image))+' app/test source files; '+str(len(drift))+' drift')
raise SystemExit(0 if not drift else 1)
