import assert from'node:assert/strict';import fs from'node:fs';import{randomUUID}from'node:crypto';import{fault}from'../legacy-upload-recovery/protocol.mjs';
export async function verifyReplayFaults({actor,out,base,headers,sql,directory}){
 const results=[];
 for(const mode of ['lost-ack-error','lost-ack','before-commit']){
  const names=[0,1,2].map(i=>'REPLAY-FAULT-'+process.env.CHECKPOINT_RUN+'-'+mode+'-'+i+'-'+randomUUID()+'.txt'),bytes=names.map(n=>Buffer.from('Exact durable replay '+n)),key=randomUUID();
  try{
   const form=new FormData();for(const[k,v]of Object.entries({entity_type:'user',entity_id:actor.id,file_category:'document',access_level:'private'}))form.set(k,String(v));names.forEach((n,i)=>form.append('files[]',new Blob([bytes[i]],{type:'text/plain'}),n));const request=new Request('http://synthetic.invalid',{method:'POST',body:form});const body=Buffer.from(await request.arrayBuffer()),type=request.headers.get('content-type');
   const send=async()=>{const r=await fetch(base+'/uploads/batch',{method:'POST',headers:{...headers,'Content-Type':type,'Idempotency-Key':key,Connection:'close'},body});return{status:r.status,body:await r.json()};};
   const first=await fault({directory,out,label:'replay-'+mode,mode,target:2,expected:bytes,action:send});
   assert.equal(first.response.status,503);assert.deepEqual(first.response.body.data.map(r=>r.outcome),['COMMITTED','OUTCOME_UNKNOWN','NOT_STARTED']);assert.equal(first.commits,2);
   const counts=()=>names.map(name=>sql('SELECT id,file_path FROM uploaded_files WHERE school_id=? AND user_id=? AND file_name=?',[actor.school,actor.id,name]));const before=counts(),files=new Set(fs.readdirSync(directory));
   const replay=await send();assert.equal(replay.status,503);assert.deepEqual(replay.body.data.map(r=>r.outcome),['COMMITTED',mode==='before-commit'?'OUTCOME_UNKNOWN':'COMMITTED','NOT_STARTED']);
   assert.deepEqual(counts(),before);assert.deepEqual(new Set(fs.readdirSync(directory)),files);assert.deepEqual(before.map(r=>r.length),[1,mode==='before-commit'?0:1,0]);
   for(const rows of before)for(const row of rows)assert.equal(sql("SELECT id FROM audit_logs WHERE entity_type='uploaded_file' AND entity_id=? AND action='uploaded'",[row.id]).length,1);
   results.push({mode,status:'PASS',first_outcomes:first.response.body.data.map(r=>r.outcome),replay_outcomes:replay.body.data.map(r=>r.outcome),no_new_effects:true});
  }catch(error){results.push({mode,status:'FAIL',error_class:error.name,message:error.message.slice(0,350)});}
  fs.writeFileSync(out+'/replay-fault-results.json',JSON.stringify({scope:'Real MariaDB COMMIT transport faults and explicit same-identity replay; suffix never resumes',results},null,2));console.log(results.at(-1).status+' durable batch replay '+mode);
 }
 assert.equal(results.length,3);assert.ok(results.every(r=>r.status==='PASS'),'All replay fault cases must pass');
}
