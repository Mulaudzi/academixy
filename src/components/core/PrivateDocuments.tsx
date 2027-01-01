import { PrivatePdfDialog, type PrivatePdf } from '@/components/core/PrivatePdfDialog';
import { canAct } from '@/config/navigationAccess';
import { useConfirmAction } from "@/components/ui/confirm-action";
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';
import { rowsFrom, type Row } from '@/components/core/resourceRows';
import {journalKey,readUploadJournal,createUploadJournal,clearUploadJournal,sendUploadOperation,readUploadOperation,type UploadJournal} from '@/lib/uploadOperation';

type Operation = 'upload' | 'download' | 'delete' | 'reconcile';
export function PrivateDocuments({entityType,entityId}:{entityType:string;entityId:string|number}) {
 const {user,isLoading,currentSchoolId,currentViewRole}=useAuth();const token=api.getToken();
 const scope=JSON.stringify([user?.id,user?.role,currentSchoolId,currentViewRole,token,entityType,String(entityId)]);
 return !isLoading&&user&&token&&canAct(user,'uploads:read')?<ScopedDocuments key={scope} entityType={entityType} entityId={entityId} scope={scope} token={token} userId={user.id} role={user.role} storageKey={journalKey(user.id,currentSchoolId??user.school_id,entityType,entityId)}/>:null;
}
function ScopedDocuments({entityType,entityId,scope,token,userId,role,storageKey}:{entityType:string;entityId:string|number;scope:string;token:string;userId:number;role:string;storageKey:string}) {
  const confirmAction = useConfirmAction();
  const [preview,setPreview]=useState<PrivatePdf>();
  const { user } = useAuth();
  const mayUpload = canAct(user, 'uploads.create');
  const mayDelete = canAct(user, 'uploads.delete');
 const begin=useRequestLease(scope),pending=useRef<Operation|null>(null),inputId=useId();
 const [initialRecovery]=useState(()=>{try{return {record:readUploadJournal(storageKey),blocked:false};}catch{return {record:null,blocked:true};}});
 const [recovery,setRecovery]=useState<UploadJournal|null>(initialRecovery.record),[recoveryBlocked,setRecoveryBlocked]=useState(initialRecovery.blocked);
 const lastFile=useRef<File|null>(null);
 const [rows,setRows]=useState<Row[]>([]),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState<Operation|null>(null),[loading,setLoading]=useState(true),[ready,setReady]=useState(false);
 const load=useCallback(async()=>{
  const lease=begin('read');if(!lease.current()||api.getToken()!==token){lease.finish();return false;}
  setRows([]);setReady(false);setLoading(true);setError('');
  try{
   const response=await api.get(`/uploads/entity/${encodeURIComponent(entityType)}/${encodeURIComponent(String(entityId))}`,{signal:lease.signal});
   if(!lease.current()||api.getToken()!==token)return false;
   setRows(rowsFrom(response));setReady(true);return true;
  }catch(e){if(lease.current()&&api.getToken()===token){setRows([]);setReady(false);setError(e instanceof Error?e.message:'Unable to load documents');}return false;}
  finally{if(lease.current())setLoading(false);lease.finish();}
 },[begin,entityType,entityId,token]);
 useEffect(()=>{void load();},[load]);
 function start(kind:Operation){
  if(pending.current || (kind === 'upload' && !mayUpload) || (kind === 'delete' && !mayDelete))return null;const lease=begin('action');
  if(!lease.current()||api.getToken()!==token){lease.finish();return null;}
  pending.current=kind;setBusy(kind);setError('');setMessage('');return lease;
 }
 function finish(lease:ReturnType<typeof begin>){if(lease.current()){pending.current=null;setBusy(null);}lease.finish();}
 function current(lease:ReturnType<typeof begin>){
  if(!lease.current())return false;
  if(api.getToken()===token)return true;
  setRows([]);setReady(false);setError('Session changed; reload documents');return false;
 }
 function retainRecoveryError(){setRecoveryBlocked(true);setError('');}
 function settledRecovery(key:string){clearUploadJournal(storageKey,key);setRecovery(readUploadJournal(storageKey));lastFile.current=null;}
 async function upload(file:File,resume=false){
  const lease=start('upload');if(!lease)return;
  try{
   const existing=readUploadJournal(storageKey);
   if(existing&&!resume){setRecovery(existing);setError('An earlier upload may have completed. Check its status before starting another.');return;}
   if(resume&&(!existing||existing.key!==recovery?.key)){setError('Recovery identity changed; check its status first.');return;}
   const journal=existing??createUploadJournal(storageKey,file);setRecovery(journal);lastFile.current=file;
   const body=new FormData();body.set('entity_type',entityType);body.set('entity_id',String(entityId));body.set('file_category','document');body.set('access_level','private');body.set('operation_id',journal.key);body.set('file',file);
   // Closing/unmounting discards UI effects, not a dispatched server operation.
   const result=await sendUploadOperation(api.getBaseUrl(),token,body,journal.key);if(!current(lease))return;
   if(result.outcome==='COMMITTED'){
    settledRecovery(journal.key);await load();if(current(lease))setMessage(result.deleted?'Upload completed earlier; the document was deleted.':'Document uploaded');
   }else if(result.outcome.startsWith('FAILED_')){
    settledRecovery(journal.key);setError('Upload did not commit. You may choose a file again.');
   }else setError('Upload outcome is not confirmed. Check its status; do not start a replacement upload.');
  }catch{if(current(lease))retainRecoveryError();}
  finally{finish(lease);}
 }
 async function reconcile(){
  const lease=start('reconcile');if(!lease)return;
  try{
   const journal=readUploadJournal(storageKey);if(!journal){setRecovery(null);return;}
   const result=await readUploadOperation(api.getBaseUrl(),token,journal.key,lease.signal);if(!current(lease))return;
   if(result.outcome==='COMMITTED'){
    settledRecovery(journal.key);await load();if(current(lease))setMessage(result.deleted?'Upload completed earlier; the document was deleted.':'Document upload confirmed');
   }else if(result.outcome.startsWith('FAILED_')){
    settledRecovery(journal.key);setError('The server confirmed that this upload did not commit. You may choose a file again.');
   }else setError('Upload outcome remains uncertain. Keep this operation identity and check again, or explicitly resume the same upload.');
  }catch{if(current(lease))retainRecoveryError();}
  finally{finish(lease);}
 }
 async function download(row:Row,view=false){
  const lease=start('download');if(!lease)return;
  try{
   const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid document');
   // Use the server-owned ID, never a caller-supplied or external row URL with a bearer token.
   const response=await fetch(`${api.getBaseUrl()}/uploads/download/${id}`,{headers:{Authorization:`Bearer ${token}`},signal:lease.signal,cache:'no-store'});
   if(!current(lease))return;if(!response.ok)throw Error('Download refused');
   const type=response.headers.get('Content-Type')?.split(';',1)[0].trim().toLowerCase();
   if(typeof row.mime_type==='string'&&type!==row.mime_type.split(';',1)[0].trim().toLowerCase())throw Error('Download response did not match the selected document');
   const blob=await response.blob();if(!current(lease))return;
   if(view){if(type!=='application/pdf')throw Error('Only PDFs can be viewed here.');setPreview({file:blob,title:String(row.file_name)});return;}
   const url=URL.createObjectURL(blob);try{const a=document.createElement('a');a.href=url;a.download=String(row.file_name);document.body.appendChild(a);try{a.click();}finally{a.remove();}}finally{URL.revokeObjectURL(url);}
  }catch(e){if(current(lease))setError(e instanceof Error?e.message:'Download failed');}
  finally{finish(lease);}
 }
 async function remove(row:Row){
  if(pending.current||!await confirmAction({ title: 'Delete document?', description: 'This permanently removes the document.', action: 'Delete document', destructive: true }))return;if(pending.current)return;const lease=start('delete');if(!lease)return;
  try{const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid document');await api.delete('/uploads/'+id);if(!current(lease))return;await load();if(current(lease))setMessage('Document deleted');}
  catch(e){if(current(lease))setError(e instanceof Error?e.message:'Delete failed');}
  finally{finish(lease);}
 }
 const canDelete=(row:Row)=>mayDelete&&(['admin','master','owner','developer'].includes(role)||Number(row.uploaded_by)===userId);
 return <section className="space-y-4 border rounded-lg p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Private documents</h2><Button variant="outline" disabled={loading||!!busy} onClick={()=>void load()}>Refresh documents</Button></div>
  <PrivatePdfDialog value={preview} close={()=>setPreview(undefined)}/>
  {mayUpload&&<><label htmlFor={inputId}>Upload a document</label><p className="text-sm text-muted-foreground">PDF, text, JPEG, PNG, DOC or DOCX up to 50 MB each. Private to authorised viewers of this record.</p><input id={inputId} type="file" disabled={!ready||!!busy||!!recovery||recoveryBlocked} accept=".pdf,.txt,.jpg,.jpeg,.png,.doc,.docx" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/></>}
  {recoveryBlocked&&<p role="alert">Upload recovery record is unavailable. Do not resubmit this document.</p>}
  {mayUpload&&recovery&&<div className="space-y-2"><p role="status">An upload may still be pending: {recovery.name}. A missing response does not prove failure.</p><Button variant="outline" disabled={!!busy||recoveryBlocked} onClick={()=>void reconcile()}>Check upload status</Button>{lastFile.current&&<Button variant="outline" disabled={!!busy||recoveryBlocked} onClick={()=>{if(lastFile.current)void upload(lastFile.current,true);}}>Resume same upload</Button>}<label htmlFor={inputId+'-resume'}>Choose the same file to resume</label><input id={inputId+'-resume'} type="file" disabled={!!busy||recoveryBlocked} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void upload(file,true);}}/></div>}
  {loading&&<p role="status">Loading documents...</p>}{busy&&<p role="status"><progress className="block w-full"/>{busy==='upload'?'Uploading...':busy==='delete'?'Deleting...':busy==='reconcile'?'Checking upload status...':'Downloading...'}</p>}{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  {!ready&&!loading&&<Button variant="outline" disabled={!!busy} onClick={()=>void load()}>Retry documents</Button>}
  <ul>{rows.map(row=><li key={String(row.id)} className="flex flex-wrap gap-3 items-center py-2"><span className="break-all">{String(row.file_name)}</span>{row.mime_type==='application/pdf'&&<Button size="sm" variant="outline" disabled={!ready||!!busy} onClick={()=>void download(row,true)}>View PDF</Button>}<Button size="sm" variant="outline" disabled={!ready||!!busy} onClick={()=>void download(row)}>Download</Button>{canDelete(row)&&<Button size="sm" variant="outline" disabled={!ready||!!busy} onClick={()=>void remove(row)}>Delete</Button>}</li>)}</ul>{ready&&!rows.length&&<p>No documents uploaded.</p>}
 </section>;
}
