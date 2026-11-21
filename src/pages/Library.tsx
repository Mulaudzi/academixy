import { useEffect, useRef, useState } from 'react';
import { useRequestLease } from '@/hooks/useRequestLease';
import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { rowsFrom, type Row } from '@/components/core/resourceRows';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
// Library-only UI capabilities mirror RBACMiddleware; owner aliases master on the server.
const libraryEditors=['admin','master','developer','owner','staff'];
const libraryDeleters=['admin','master','developer','owner'];
const fields:Field[]=[{key:'title',label:'Title',required:true},{key:'author',label:'Author'},{key:'isbn',label:'ISBN'},{key:'total_copies',label:'Copies',type:'number',required:true,default:'1'},{key:'category',label:'Category'},{key:'location',label:'Location'}];
function IssueButton({book,changed}:{book:Row;changed:()=>void}) {
 const {user,currentSchoolId,currentViewRole}=useAuth();const token=api.getToken();
 const scope=JSON.stringify([user?.id,user?.role,currentSchoolId,currentViewRole,token,book.id,book.title,book.available_copies]);
 return user&&token?<ScopedIssueButton key={scope} book={book} changed={changed} scope={scope} token={token} school={currentSchoolId}/>:null;
}
function ScopedIssueButton({book,changed,scope,token,school}:{book:Row;changed:()=>void;scope:string;token:string;school:number}) {
 const begin=useRequestLease(scope),session=useRef<ReturnType<typeof begin>|null>(null),ready=useRef(false),writing=useRef(false);
 const [open,setOpen]=useState(false),[students,setStudents]=useState<Row[]>([]),[student,setStudent]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 function close(){session.current?.cancel();session.current=null;ready.current=false;writing.current=false;setOpen(false);setStudents([]);setStudent('');setError('');setBusy(false);setLoading(false);}
 async function show(){
  const lease=begin('borrowers');if(!lease.current()||api.getToken()!==token){lease.finish();return;}session.current=lease;ready.current=false;writing.current=false;
  setOpen(true);setStudents([]);setStudent('');setError('');setBusy(false);setLoading(true);
  try{
   const all:Row[]=[],seen=new Set<number>();let expectedTotal:number|null=null;
   for(let page=1;;page++){
    const response=await api.get(`/library/borrowers?limit=100&page=${page}`,{signal:lease.signal});if(!lease.current()||api.getToken()!==token)return;
    const meta=(response as unknown as {meta?:{total?:unknown;page?:unknown;limit?:unknown;pages?:unknown}}).meta;
    const total=Number(meta?.total),limit=Number(meta?.limit),pages=Number(meta?.pages);
    if(!meta||Number(meta.page)!==page||!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(limit)||limit<1||pages!==Math.ceil(total/limit))throw new Error('Borrower pagination is invalid; reload before issuing');
    if(expectedTotal!==null&&expectedTotal!==total)throw new Error('Borrower list changed; reload before issuing');expectedTotal=total;
    const rows=rowsFrom(response);if(rows.length>limit)throw new Error('Borrower pagination is invalid; reload before issuing');let added=0;
    for(const row of rows){const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1||(row.school_id!=null&&Number(row.school_id)!==school))throw new Error('Borrower list is invalid; reload before issuing');if(!seen.has(id)){seen.add(id);all.push(row);added++;}}
    if(page>=Math.max(1,pages))break;if(added===0)throw new Error('Borrower pages repeated; reload before issuing');
   }
   if(all.length!==expectedTotal)throw new Error('Borrower list is incomplete; reload before issuing');
   if(!lease.current()||api.getToken()!==token)return;setStudents(all);ready.current=true;
  }catch(e){if(lease.current()&&api.getToken()===token){setStudents([]);setError(e instanceof Error?e.message:'Unable to load borrowers');}}
  finally{if(lease.current())setLoading(false);}
 }
 async function issue(e:React.FormEvent){
  e.preventDefault();const lease=session.current;
  if(!lease?.current()||!ready.current||writing.current||api.getToken()!==token)return;
  const id=Number(student);if(!students.some(row=>Number(row.id)===id)){setError('Select a loaded student borrower');return;}
  writing.current=true;setBusy(true);setError('');
  try{await api.post('/library/issue',{book_id:book.id,student_id:id,borrower_type:'student'});if(!lease.current()||api.getToken()!==token)return;close();changed();}
  catch(e){if(lease.current()&&api.getToken()===token)setError(e instanceof Error?e.message:'Unable to issue');}
  finally{if(lease.current()){writing.current=false;setBusy(false);}}
 }
 return <><Button size="sm" disabled={Number(book.available_copies)<1} onClick={()=>void show()}>Issue</Button><Dialog open={open} onOpenChange={next=>{if(!next)close();}}><DialogContent><DialogHeader><DialogTitle>Issue {String(book.title)}</DialogTitle></DialogHeader><form onSubmit={issue} className="space-y-4"><label htmlFor="borrower">Student borrower</label><select id="borrower" required disabled={loading||busy||!ready.current} value={student} onChange={e=>setStudent(e.target.value)} className="w-full p-2 border rounded bg-background"><option value="">Select student?</option>{students.map(s=><option key={String(s.id)} value={String(s.id)}>{String(s.first_name)} {String(s.last_name)} #{String(s.id)}</option>)}</select>{loading&&<p role="status">Loading borrowers…</p>}{error&&<p role="alert">{error}</p>}{error&&!ready.current&&<Button type="button" onClick={()=>void show()} disabled={loading}>Retry borrowers</Button>}<Button disabled={busy||loading||!ready.current||!student} type="submit">Confirm issue</Button></form></DialogContent></Dialog></>;
}
function Loans({changed}:{changed:()=>void}){const{user}=useAuth();const[rows,setRows]=useState<Row[]>([]);const[error,setError]=useState('');useEffect(()=>{api.get('/library/issues').then(r=>setRows(rowsFrom(r))).catch(e=>setError(e.message));},[]);async function giveBack(row:Row){try{await api.post('/library/return/'+row.id,{});changed();}catch(e){setError(e instanceof Error?e.message:'Unable to return');}}return <details><summary className="cursor-pointer font-semibold">Loans and returns</summary>{error&&<p role="alert">{error}</p>}<table className="w-full text-sm"><thead><tr><th>Book</th><th>Student</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(row=><tr key={String(row.id)}><td>{String(row.title)}</td><td>{String(row.student_name??'')}</td><td>{String(row.due_date)}</td><td>{String(row.status)}</td><td>{row.status==='issued'&&libraryEditors.includes(user?.role??'')&&<Button size="sm" onClick={()=>void giveBack(row)}>Return</Button>}</td></tr>)}</tbody></table></details>;}
export default function Library(){const{user}=useAuth();const[version,setVersion]=useState(0);const changed=()=>setVersion(v=>v+1);return <ResourcePage key={version} title="Library" endpoint="/library/books" fields={fields} createRoles={libraryEditors} editRoles={libraryEditors} deleteRoles={libraryDeleters} columns={[{key:'title',label:'Title'},{key:'author',label:'Author'},{key:'total_copies',label:'Copies'},{key:'available_copies',label:'Available'}]} headerExtra={<Loans changed={changed}/>} actions={row=>libraryEditors.includes(user?.role??'')?<IssueButton book={row} changed={changed}/>:null}/>;}
