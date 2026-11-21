import http from 'node:http';
import {mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
await mkdir('/captures',{recursive:true});
http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json');
 if(req.method==='GET'&&req.url==='/health'){res.end(JSON.stringify({status:'ok',delivery:false}));return;}
 if(req.method==='GET'&&req.url==='/captures'){const files=(await readdir('/captures')).filter(f=>f.endsWith('.json'));res.end(JSON.stringify(await Promise.all(files.map(f=>readFile('/captures/'+f,'utf8').then(JSON.parse)))));return;}
 if(req.method!=='POST'||!['/mail','/sms'].includes(req.url)){res.writeHead(404).end('{}');return;}
 try{
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>65536)throw Error('Too large');}
  const data=JSON.parse(raw);if(data.checkpoint!=='synthetic-only')throw Error('Synthetic marker required');
  if(req.url==='/mail'&&!String(data.to).endsWith('.test'))throw Error('Only test recipients accepted');
  if(req.url==='/sms'&&!String(data.to).startsWith('+270000'))throw Error('Only synthetic phone namespace accepted');
  const id=crypto.randomUUID();await writeFile('/captures/'+id+'.json',JSON.stringify({id,channel:req.url.slice(1),captured_at:new Date().toISOString(),delivered:false,...data}));
  res.end(JSON.stringify({id,status:'captured',delivered:false}));
 }catch(e){res.writeHead(422).end(JSON.stringify({error:e.message}));}
}).listen(8025,'0.0.0.0');
