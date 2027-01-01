import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { acceptsSchoolPdf } from '@/lib/schoolPdf';
import { PrivatePdfDialog } from '@/components/core/PrivatePdfDialog';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, {saveDownload} from '@/lib/api';
import { useSchoolData } from '@/hooks/useSchoolData';

export interface Evidence {file_key:string;label:string;bytes:number;withdraw?:boolean}
type FileGroup={id:number;revision?:number;files:Evidence[];can_attach:boolean};
type Props={task:FileGroup;refresh:()=>Promise<void>;employment?:boolean};

export function EmploymentFiles({employee}:{employee?:number}){
  const {data,feedback,load}=useSchoolData<FileGroup>('employment/files'+(employee?'?employee='+employee:''));
  return <>{feedback}{data&&<TaskEvidence task={data} refresh={load} employment/>}</>;
}

export function TaskEvidence({task,refresh,employment=false}:Props){
  const path=employment?'/operations/employment/document':'/operations/work/evidence';
  const [remove,setRemove]=useState<Evidence>();
  const token=api.getToken();
  const begin=useRequestLease(JSON.stringify([path,task.id,token]));
  const [error,setError]=useState('');
  const [pending,setPending]=useState('');
  const [file,setFile]=useState<File>();
  const [preview,setPreview]=useState<{file:Blob;title:string}>();
  const [receipt,setReceipt]=useState('');
  async function perform(message:string,fn:(signal:AbortSignal,current:()=>boolean)=>Promise<void>){
    if(pending||!token||token!==api.getToken())return;
    const lease=begin();
    const current=()=>lease.current()&&api.getToken()===token;
    setPending(message); setReceipt(''); setError('');
    try {await fn(lease.signal,current);}
    catch(e){if(current())setError(e instanceof Error?e.message:'Could not complete this operation.');}
    finally {if(current())setPending('');lease.finish();}
  }
  function upload(){
    if(!file)return;
    void perform('Uploading and checking the PDF…',async(signal,current)=>{
      const body=new FormData();
      if(employment)body.set('employee',String(task.id));
      else {body.set('task',String(task.id));body.set('revision',String(task.revision));}
      body.set('file',file);
      const result=await api.post<{replayed:boolean}>(path,body,{signal});
      if(current()){
        setReceipt(result.data.replayed?'This PDF is already attached.':'PDF attached.');
        setFile(undefined);await refresh();
      }
    });
  }
  function open(row:Evidence,download:boolean){
    void perform('Checking access…',async(signal,current)=>{
      const query=new URLSearchParams({file:row.file_key});
      if(employment)query.set('employee',String(task.id));
      const response=await fetch(api.getBaseUrl()+path+'?'+query,{
        headers:{Authorization:'Bearer '+token},signal,cache:'no-store',redirect:'error'});
      if(!response.ok||!response.headers.get('Content-Type')?.startsWith('application/pdf'))throw new Error('This file is no longer available to you. Refresh this page.');
      const blob=await response.blob();
      if(!current())return;
      if(blob.size!==Number(row.bytes))throw new Error('Incomplete download. Try again.');
      if(!download){setPreview({file:blob,title:row.label});return;}
      saveDownload(blob,row.label);
    });
  }
  function withdraw(row:Evidence){
    void perform('Withdrawing shared access…',async(signal,current)=>{
      await api.put(path,{employee:task.id,file:row.file_key},{signal});
      if(current()){setRemove(undefined);setPreview(undefined);setReceipt('Document withdrawn.');await refresh();}
    });
  }
  if(!task.can_attach&&!task.files.length)return employment?<p>No shared employment documents.</p>:null;
  return <details className="space-y-3" open={employment||undefined}>
    <summary className="cursor-pointer text-sm font-medium">{employment?'Employment documents':'Supporting documents'} ({task.files.length})</summary>
    {employment&&<p className="text-sm text-muted-foreground">Only this employee, the school owner and authorised HR staff can open these documents. Use this folder for employment records only. Leave out medical and learner records. Each employee can share up to ten PDFs of 2 MB each.</p>}
    {task.files.map(row=><div key={row.file_key} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
      <span className="min-w-0 flex-1 break-all text-sm">{row.label} · {Math.ceil(row.bytes/1024)} KB</span>
      <Button type="button" variant="outline" size="sm" disabled={!!pending} onClick={()=>open(row,false)}>View</Button>
      <Button type="button" variant="outline" size="sm" disabled={!!pending} onClick={()=>open(row,true)}>Download</Button>
      {employment&&row.withdraw&&<Button type="button" size="sm" variant="ghost" disabled={!!pending} onClick={()=>setRemove(row)}>Withdraw</Button>}
    </div>)}
    {remove&&<div className="rounded-lg border p-3 text-sm space-y-2">
      <p>Withdraw access to <strong className="break-all">{remove.label}</strong> for everyone? The school retains the original. You will need a revised file to share it again.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="destructive" disabled={!!pending} onClick={()=>withdraw(remove)}>Confirm withdrawal</Button>
        <Button type="button" size="sm" variant="outline" disabled={!!pending} onClick={()=>setRemove(undefined)}>Cancel</Button>
      </div>
    </div>}
    {task.can_attach&&task.files.length<10&&<>
      {!employment&&<p className="text-sm text-muted-foreground">Only task participants can read these PDFs. Up to 2 MB each, ten per task. Attachments stay in the task history.</p>}
      <input className="block w-full min-w-0 max-w-full text-sm" type="file" aria-label={employment?'Select employment PDF':'Select evidence PDF'} accept=".pdf,application/pdf" disabled={!!pending} onChange={e=>{
        const next=e.target.files?.[0];e.target.value='';setReceipt('');
        const valid=!!next&&acceptsSchoolPdf(next);
        setFile(valid?next:undefined);setError(valid||!next?'':'Choose a PDF up to 2 MB.');
      }}/>
      {file&&<div className="flex flex-wrap items-center gap-2 text-sm"><span className="break-all">{file.name}</span><Button size="sm" type="button" onClick={upload} disabled={!!pending}>{error?'Retry attachment':'Attach PDF'}</Button></div>}
    </>}
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <div role="status" className="text-sm">{pending&&<progress className="block w-full"/>}{pending||receipt}</div>
    <PrivatePdfDialog value={preview} close={()=>setPreview(undefined)}/>
  </details>;
}
