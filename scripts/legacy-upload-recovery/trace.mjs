import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
export async function saveTrace(context,name,secrets,out){
 const raw='/tmp/legacy-upload-'+process.pid+'.zip';
 try{await context.tracing.stop({path:raw});const r=spawnSync('python3',['-c',String.raw`import sys,json,zipfile,io,base64,re,urllib.parse
x=json.load(sys.stdin);secrets=[s.encode() for s in x['secrets'] if s]
for s in list(secrets):secrets.extend([base64.b64encode(s),base64.urlsafe_b64encode(s),urllib.parse.quote_from_bytes(s).encode()])
b=io.BytesIO();jwt=rb'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+'
with zipfile.ZipFile(x['raw']) as source,zipfile.ZipFile(b,'w',compression=zipfile.ZIP_DEFLATED) as target:
 for e in source.infolist():
  data=source.read(e.filename)
  for s in secrets:data=data.replace(s,b'[REDACTED-SYNTHETIC-SECRET]')
  data=re.sub(jwt,b'[REDACTED-SYNTHETIC-JWT]',data)
  assert not re.search(jwt,data)
  for candidate in re.findall(rb'[A-Za-z0-9_+/=-]{24,}',data):
   try:decoded=base64.urlsafe_b64decode(candidate+b'='*((-len(candidate))%4))
   except Exception:continue
   assert not re.search(jwt,decoded),'Encoded JWT remains'
  assert not any(s in data for s in secrets)
  target.writestr(e,data)
with open(x['target'],'xb') as f:f.write(b.getvalue())
`],{input:JSON.stringify({raw,target:out+'/'+name+'-trace.zip',secrets}),encoding:'utf8'});assertResult(r);
 }finally{if(fs.existsSync(raw))fs.unlinkSync(raw);}
}
function assertResult(r){if(r.status!==0)throw Error('Trace sanitization failed: '+r.stderr);}
