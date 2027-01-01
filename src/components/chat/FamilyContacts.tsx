import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { canAct } from '@/config/navigationAccess';
import api, { downloadLearningPdf, fetchPrivateFile } from '@/lib/api';

type Contact = { id: number; first_name: string; last_name: string; role: string; hours?: string; photo?: boolean };

type Card = { hours:string; share:boolean; photo:string|null };

function MyTeacherCard({scope,writable}:{scope:string;writable:boolean}){
  const begin=useRequestLease(scope);
  const [card,setCard]=useState<Card>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  async function update(save:boolean){
    const lease=begin('card');
    setBusy(true);
    setNotice('');
    try {
      const route='/chat/my-card';
      const {data}=save?await api.put<Card>(route,card,{signal:lease.signal}):await api.get<Card>(route,{signal:lease.signal});
      if(lease.current()){
        setCard(data);
        setNotice(save?'Saved.':'');
      }
    }catch(e){if(lease.current())setNotice(e instanceof Error?e.message:'Could not load your contact card.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }
  if(!writable)return null;
  return <section className="space-y-3 rounded-lg border bg-card p-4">
    <h2 className="font-semibold">My teaching contact card</h2>
    <p className="text-sm">Learners in your classes can see your name and office hours and message you here.</p>
    {card&&<fieldset disabled={busy} className="space-y-3">
      <label>Office hours<Input maxLength={120} placeholder="Tuesdays, 14:00–15:00" value={card.hours}
        onChange={e=>{setNotice('');setCard({...card,hours:e.target.value});}}/></label>
      {card.photo?<label className="flex items-center gap-2"><input type="checkbox" checked={card.share}
        onChange={e=>{setNotice('');setCard({...card,share:e.target.checked});}}/>Share my current profile photo with learners in my classes</label>
        :<p>Add a profile photo before choosing to share it.</p>}
      <p className="text-sm text-muted-foreground">To stop sharing, clear the checkbox and save. A replacement photo starts private.</p>
      <Button type="button" onClick={()=>void update(true)}>Save contact card</Button>
    </fieldset>}
    <Button type="button" variant="outline" disabled={busy} onClick={()=>void update(false)}>{card?'Reload card':'Edit contact card'}</Button>
    <p role="status">{notice}</p>
  </section>;
}

function Portrait({id}:{id:number}){
  const [src,setSrc]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    let url='';
    fetchPrivateFile('/chat/teacher-photo/'+id,'image/png',controller.signal).then(blob=>{
      if(!controller.signal.aborted){url=URL.createObjectURL(blob);setSrc(url);}
    }).catch(()=>setSrc(''));
    return ()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
  },[id]);
  return src?<img src={src} alt="" className="size-14 rounded-full object-cover"/>:null;
}

export function FamilyContacts({ learner,onOpened }: { learner?: string;onOpened?:()=>void }) {
  const { user } = useAuth();
  const scope=JSON.stringify([user?.id,user?.school_id,user?.role,learner]);
  if(user?.role==='student'&&!learner&&canAct(user,'chat:send'))
    return <Contacts key={scope} scope={scope} student parent={false} canSend tertiary={false}/>;
  const allowed=canAct(user,'chat:read') && ['parent','owner','admin','master','teacher'].includes(user?.role??'');
  if (!allowed) return null;
  return <>{user?.role==='teacher'&&!learner&&<MyTeacherCard key={'card'+scope} scope={scope} writable={canAct(user,'chat:send')}/>}
    <Contacts key={scope} scope={scope} onOpened={onOpened} learner={learner} parent={user?.role==='parent'}
    canSend={canAct(user,'chat:send')} tertiary={user?.school_type==='university'||user?.school_type==='college'}/></>;
}

function Contacts({scope,learner,parent,canSend,tertiary,student,onOpened}:{onOpened?:()=>void;student?:boolean;scope:string;learner?:string;parent:boolean;canSend:boolean;tertiary:boolean}){
  const begin=useRequestLease(scope);
  const [contacts,setContacts]=useState<Contact[]>();
  const [target,setTarget]=useState('');
  const [term,setTerm]=useState(1);
  const [year,setYear]=useState(new Date().getFullYear());
  const [sharing,setSharing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');

  async function load(){
    const lease=begin('contacts');setBusy(true);setError('');
    try{
      const {data}=await api.get<Contact[]>(student?'/chat/participants':'/chat/family-participants'+(learner?'?learner_id='+encodeURIComponent(learner):''),{signal:lease.signal});
      if(lease.current())setContacts(student?data.filter(c=>c.role==='teacher'||c.role==='admin'):data);
    }catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Could not load family contacts.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }
  async function open(sendReport:boolean, targetId=target){
    if(!targetId || !canSend || (sendReport&&!learner))return;
    const lease=begin('open');setError('');setMessage('');setBusy(true);
    try{
      const body={participant_ids:[Number(targetId)],...(learner?{learner_id:learner}:{})};
      const {data}=await api.post<{thread_id:number|string}>('/chat/threads',body,{signal:lease.signal});
      if(!lease.current())return;
      const id=Number(data.thread_id);
      if (!Number.isSafeInteger(id) || id<1) throw Error('The conversation could not be opened.');
      if(sendReport){
        await api.post('/chat/threads/'+id+'/academic-report',{learner_id:learner,term,year},{signal:lease.signal});
        if(!lease.current())return;
        setMessage('Academic record shared in the school conversation.');setSharing(false);
      }
      onOpened?.()
      window.dispatchEvent(new CustomEvent('academixy:open-chat',{detail:id}));
    }catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Could not open the family conversation.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }

  if(student)return <><section className="space-y-3 rounded-lg border bg-card p-4">
    <h2 className="font-semibold">My teachers</h2>
    <Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>{contacts?'Refresh teachers':'Show teachers'}</Button>
    {contacts?.filter(c=>c.role==='teacher').map(c=><div key={c.id} className="flex flex-wrap items-center gap-3">
      {c.photo&&<Portrait key={c.id} id={c.id}/>}
      <div className="flex-1"><strong>{c.first_name} {c.last_name}</strong>
        <p className="text-sm">Office hours · {c.hours||'Ask your teacher'}</p></div>
      <Button type="button" disabled={busy} onClick={()=>void open(false,String(c.id))}>Message</Button>
    </div>)}
    {contacts&&!contacts.some(c=>c.role==='teacher')&&<p>No teachers are assigned yet.</p>}
    {error&&<p role="alert">{error}</p>}
  </section>
  {contacts?.some(c=>c.role==='admin')&&<section className="space-y-3 rounded-lg border bg-card p-4">
    <h2 className="font-semibold">School office</h2>
    {contacts.filter(c=>c.role==='admin').map(c=><div className="flex flex-wrap items-center justify-between gap-2" key={c.id}>
      <span>{c.first_name} {c.last_name}</span>
      <Button disabled={busy} onClick={()=>void open(false,String(c.id))}>Message office</Button></div>)}
  </section>}</>;
  return <section className="space-y-3 rounded-lg border bg-card p-4">
    <h2 className="font-semibold">{learner?'Chat with parent':'Family conversations'}</h2>
    <p className="text-sm text-muted-foreground">{parent
      ? 'Message a teacher assigned to your child’s class or contact school support.'
      : 'Open a private school conversation with a parent or guardian linked to a learner.'}</p>
    {contacts===undefined?<Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>{busy?'Loading…':'Show contacts'}</Button>
      : contacts.length ? <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Contact<select className="ml-2 rounded border bg-background p-2" disabled={busy} value={target}
          onChange={event=>{setTarget(event.target.value);setSharing(false);}}>
          <option value="">Choose a contact</option>
          {contacts.map((contact,index)=><option key={contact.id+':'+index} value={contact.id}>{contact.first_name} {contact.last_name} · {contact.role}</option>)}
        </select></label>
        <Button type="button" disabled={busy||!target||!canSend} onClick={()=>void open(false)}>Open conversation</Button>
        {!!learner&&!parent&&<Button type="button" variant="outline" disabled={busy||!target||!canSend} onClick={()=>setSharing(true)}>
          {tertiary?'Share transcript':'Share academic report'}
        </Button>}
      </div> : <p>No linked contacts are available.</p>}
    {sharing&&<div className="space-y-2 rounded border p-3">
      <p>Review the recipient{tertiary?' and the transcript':' and reporting period'} before sending.</p>
      {!tertiary&&<div className="flex gap-3">
        <label>Term<select value={term} onChange={event=>setTerm(Number(event.target.value))} className="ml-2 rounded border bg-background p-2">
          {[1,2,3,4].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
        <label>Year<Input type="number" min={1900} max={new Date().getFullYear()+1} value={year||''} onChange={event=>setYear(Number(event.target.value))}/></label>
      </div>}
      <div className="flex gap-2"><Button type="button" disabled={busy||(!tertiary&&(year<1900||year>new Date().getFullYear()+1))} onClick={()=>void open(true)}>Send in chat</Button>
        <Button type="button" variant="outline" onClick={()=>setSharing(false)}>Cancel</Button></div>
    </div>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
  </section>;
}

export function SharedAcademicRecord({content}:{content:string}){
  const {user}=useAuth();
  const begin=useRequestLease(JSON.stringify([user?.id,user?.school_id,content]));
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const report=content.match(/^\[Academixy academic report:([1-9]\d*):([1-4]):(\d{4})\]$/);
  const transcript=content.match(/^\[Academixy academic transcript:([1-9]\d*)\]$/);
  if(!report&&!transcript)return <>{content}</>;
  async function download(){
    const lease=begin('academic-message');
    setBusy(true);setError('');
    const route=report?'/pdf/report-card/'+report[1]+'/'+report[2]+'?year='+report[3]:'/pdf/transcript/'+transcript?.[1];
    try{await downloadLearningPdf(route,report?'academic-report.pdf':'academic-transcript.pdf',lease.signal);}
    catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Could not download this record.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }
  return <span><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void download()}>
    {report?`Download report · Term ${report[2]} · ${report[3]}`:'Download Academic Transcript'}
  </Button>{error&&<small role="alert" className="block">{error}</small>}</span>;
}

