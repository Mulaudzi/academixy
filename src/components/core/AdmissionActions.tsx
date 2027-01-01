import { AdmissionConversations } from '@/components/chat/AdmissionConversations';
import { canAct } from '@/config/navigationAccess';
import {useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import api from '@/lib/api';
import type {Row} from './resourceRows';

const statuses=['pending','under_review','interview_scheduled','accepted','rejected','waitlisted'];
export function AdmissionActions({record,reload}:{record:Row;reload:()=>Promise<void>}) {
  const {user,currentSchoolId}=useAuth();
  const school=currentSchoolId??user?.school_id;
  if(!user||!canAct(user, 'admissions:review')||!['admin','master','developer','owner'].includes(user.role)||(record.school_id!=null&&Number(record.school_id)!==school))return null;
  const scope=JSON.stringify([user.id,school,user.role,record.id,record.status,record.updated_at]);
  return <ScopedAdmission key={scope} record={record} reload={reload} scope={scope}
    canMessage={['owner','admin','master'].includes(user.role) && !user.school_test_role_active}/>;
}
function ScopedAdmission({record,reload,scope,canMessage}:{record:Row;reload:()=>Promise<void>;scope:string;canMessage:boolean}) {
  const begin=useRequestLease(scope);
  const session=useRef<ReturnType<typeof begin>|null>(null),ready=useRef(false),writing=useRef(false);
  const [messageOpen,setMessageOpen]=useState(false);
  const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[loadFailed,setLoadFailed]=useState(false);
  const [status,setStatus]=useState(String(record.status)),[currentStatus,setCurrentStatus]=useState(String(record.status)),[notes,setNotes]=useState('');
  const [error,setError]=useState(''),[rowError,setRowError]=useState(''),[pending,setPending]=useState<'review'|'enroll'|null>(null),[saving,setSaving]=useState(false);
  function close(){session.current?.cancel();session.current=null;ready.current=false;setOpen(false);setNotes('');setError('');setLoading(false);setSaving(false);setLoadFailed(false);}
  async function show(){
    const lease=begin('modal');if(!lease.current())return;session.current=lease;ready.current=false;
    setOpen(true);setLoading(true);setLoadFailed(false);setError('');setNotes('');setSaving(false);
    try{
      const response=await api.get<Row>(`/admissions/${record.id}`,{signal:lease.signal});if(!lease.current())return;
      const loaded=response.data;
      if(!loaded||(!statuses.includes(String(loaded.status))&&loaded.status!=='enrolled'))throw Error('Application status could not be loaded');
      if(String(loaded.id)!==String(record.id)&&loaded.admission_code!==record.id)throw Error('Application response did not match this record');
      setStatus(String(loaded.status));setCurrentStatus(String(loaded.status));ready.current=loaded.status!=='enrolled';
    }catch(e){if(lease.current()){setLoadFailed(true);setError(e instanceof Error?e.message:'Unable to load application');}}
    finally{if(lease.current())setLoading(false);}
  }
  async function refresh(){
    const lease=begin('refresh');if(!lease.current())return;
    try{await reload();}catch{if(lease.current())setRowError('The change was saved, but the list could not be refreshed. Refresh the page.');}finally{lease.finish();}
  }
  async function save(e:React.FormEvent){
    e.preventDefault();const modal=session.current;if(!modal?.current()||!ready.current||writing.current)return;
    if(!statuses.includes(status)){setError('Choose a valid application status');return;}
    const write=begin('write');if(!write.current())return;writing.current=true;setPending('review');setSaving(true);setError('');
    try{
      const response=await api.put<Row>(`/admissions/${record.id}/status`,{status,notes});
      if(!modal.current())return;setCurrentStatus(typeof response.data?.status==='string'?response.data.status:status);close();await refresh();
    }catch(e){if(modal.current())setError(e instanceof Error?e.message:'Unable to confirm review; refresh before retrying');}
    finally{writing.current=false;if(write.current())setPending(null);if(modal.current())setSaving(false);write.finish();}
  }
  async function enroll(){
    if(writing.current||currentStatus!=='accepted')return;
    const write=begin('write');if(!write.current())return;writing.current=true;setPending('enroll');setRowError('');
    try{await api.post(`/admissions/${record.id}/enroll`,{});if(!write.current())return;setCurrentStatus('enrolled');await refresh();}
    catch(e){if(write.current())setRowError(e instanceof Error?e.message:'Unable to confirm enrollment; refresh before retrying');}
    finally{writing.current=false;if(write.current())setPending(null);write.finish();}
  }
  return <>
    <Button size="sm" variant="outline" disabled={currentStatus==='enrolled'||pending==='enroll'} onClick={()=>void show()}>{['pending','under_review','interview_scheduled'].includes(currentStatus)?'Meet them':'Review'}</Button>
    {currentStatus==='accepted'&&<Button size="sm" disabled={pending!==null||open} onClick={()=>void enroll()}>Enroll student</Button>}
    {canMessage&&<Button size="sm" variant="outline" onClick={()=>setMessageOpen(true)}>Message applicant</Button>}
    <Dialog open={messageOpen} onOpenChange={setMessageOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Message applicant</DialogTitle></DialogHeader>
        {messageOpen && <AdmissionConversations application={String(record.id)} />}
      </DialogContent>
    </Dialog>
    {rowError&&<p role="alert">{rowError}</p>}
    <Dialog open={open} onOpenChange={next=>{if(!next)close();}}><DialogContent><DialogHeader><DialogTitle>Review application</DialogTitle></DialogHeader>
      {loading&&<p role="status">Loading current application…</p>}
      {currentStatus==='enrolled'&&!loading&&<p>This application has already been enrolled.</p>}
      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={loading||loadFailed||saving||currentStatus==='enrolled'} className="space-y-4">
          <label htmlFor="admission-status">Status</label><select id="admission-status" className="w-full border p-2 bg-background" value={status} onChange={e=>setStatus(e.target.value)}>{(status==='enrolled'?[...statuses,'enrolled']:statuses).map(s=><option key={s}>{s}</option>)}</select>
          <label htmlFor="admission-notes">Notes</label><textarea id="admission-notes" className="w-full border p-2 bg-background" value={notes} onChange={e=>setNotes(e.target.value)}/>
        </fieldset>
        {error&&<p role="alert">{error}</p>}{loadFailed&&<Button type="button" variant="outline" onClick={()=>void show()}>Retry</Button>}
        <Button type="submit" disabled={pending!==null||loading||loadFailed||currentStatus==='enrolled'}>Save review</Button>
      </form>
    </DialogContent></Dialog>
  </>;
}
