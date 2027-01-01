import { useSchoolRecipient } from '@/hooks/useSchoolRecipient';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Download, MapPin } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen } from '@/config/navigationAccess';
import { Button } from '@/components/ui/button';
import { useConfirmAction } from '@/components/ui/confirm-action';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, card, field, grid } from '@/components/operations/SchoolPanel';

type Contact={id:number;role:string;name:string;children?:{code:string;name:string}[]};
type Guest={first_name:string;last_name:string;response:string};
type Meeting=Guest & {meeting_key:string;title:string;agenda:string;venue:string;starts_at:string;duration:number;mine:boolean;
  cancelled:boolean;revision:number;people?:Guest[]};
type Schedule={items:Meeting[];contacts:Contact[];host:boolean;respond:boolean};
const captions:Record<string,string>={accept:'Going',decline:'Declined',maybe:'Maybe',invited:'Awaiting response'};
const stamp=(row:Meeting)=>new Date(row.starts_at.replace(' ','T')+'+02:00');
const display=new Intl.DateTimeFormat('en-ZA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Johannesburg'});

function downloadCalendar(row:Meeting){
  const escape=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&');
  const utc=(d:Date)=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const start=stamp(row);
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Academixy//Meetings//EN','BEGIN:VEVENT',
    'UID:'+row.meeting_key+'@academixy.com','SEQUENCE:'+row.revision,'DTSTAMP:'+utc(new Date()),'DTSTART:'+utc(start),
    'DTEND:'+utc(new Date(start.getTime()+row.duration*60000)),'SUMMARY:'+escape(row.title),'LOCATION:'+escape(row.venue),
    'END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=href; link.download='academixy-meeting.ics'; link.click();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}

function TimeFields({item}:{item?:Meeting}){
  return <div className={grid}>
    <label>Start time (South Africa)<input required type="datetime-local" className={field} name="starts_at" defaultValue={item?.starts_at.replace(' ','T').slice(0,16)}/></label>
    <label>Minutes<input required type="number" min={5} max={480} defaultValue={item?.duration??30} className={field} name="duration"/></label>
    <label className="md:col-span-2">Venue or meeting link<input required name="venue" maxLength={300} className={field} defaultValue={item?.venue}/></label>
  </div>;
}

function MeetingCalendar(){
  const {user}=useAuth();
  const {data,busy,save,feedback,load}=useSchoolData<Schedule>('meetings');
  const confirm=useConfirmAction();
  const [when,setWhen]=useState('Upcoming');
  const [date,setDate]=useState('');
  const [editing,setEditing]=useState('');
  const [query,setQuery]=useState('');
  const [ids,setIds]=useState<number[]>([]);
  const [child,setChild]=useState('');
  const children=ids.length===1?data?.contacts.find(x=>x.id===ids[0])?.children:undefined;
  useSchoolRecipient(data?.host?data.contacts:undefined,(id,code)=>{
    setEditing('new');setIds([id]);setChild(data?.contacts.find(x=>x.id===id)?.children?.find(x=>x.code===code)?.code??'');
  });
  if(!data)return feedback;
  function schedule(form:HTMLFormElement){
    const values=new FormData(form);
    return {...Object.fromEntries(values),duration:Number(values.get('duration'))};
  }
  function action(row:Meeting,key:string,values={}){
    void save('meetings',{meeting_key:row.meeting_key,revision:Number(row.revision),action:key,...values},'Meeting updated.','post',()=>setEditing(''));
  }
  const list=data.items.filter(m=>(!date||m.starts_at.startsWith(date))&&(when==='All'||
    (when==='Cancelled'?m.cancelled:!m.cancelled&&(when==='Upcoming'?stamp(m).getTime()+m.duration*60000>Date.now():
    when==='Invitations'?!m.mine&&m.response==='invited'&&stamp(m).getTime()>Date.now():stamp(m).getTime()+m.duration*60000<=Date.now()))));
  return <>
    <div className="flex flex-wrap gap-2 items-center">
      {data.host&&<Button onClick={()=>setEditing(editing==='new'?'':'new')}><CalendarPlus className="size-4 mr-2"/>{editing==='new'?'Close form':'Schedule meeting'}</Button>}
      <Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button>
    </div>
    {feedback}
    {data.host&&editing==='new'&&<form className={card} onSubmit={e=>{
      e.preventDefault();
      void save('meetings',{...schedule(e.currentTarget),action:'create',participants:ids,child},'Invitations added to the school calendar.','post',()=>{
        setEditing('');setIds([]);setChild('');setQuery('');setDate('');setWhen('Upcoming');
      });
    }}>
      <h2 className="text-xl font-semibold">New meeting</h2>
      <label className="block">Meeting title<input className={field} name="title" required maxLength={140}/></label>
      <TimeFields/>
      <label className="block">Agenda shared with guests<textarea className={field} name="agenda" maxLength={4000}/></label>
      <fieldset className="space-y-2">
        <legend className="font-semibold">Invite people · {ids.length} selected</legend>
        <p className="text-sm text-muted-foreground">Only you can see the guest list. Invite each family separately for private discussions.</p>
        <input type="search" placeholder="Search by name or role" aria-label="Find guests" className={field} value={query} onChange={e=>setQuery(e.target.value)}/>
        <div className="grid gap-2 max-h-52 overflow-y-auto sm:grid-cols-2">{data.contacts.filter(c=>ids.includes(c.id)||(c.name+' '+c.role).toLowerCase().includes(query.trim().toLowerCase())).map(c=>
          <label key={c.id} className="flex items-center gap-2 rounded-lg border p-2"><input type="checkbox" checked={ids.includes(c.id)}
            disabled={!ids.includes(c.id)&&ids.length>=100} onChange={e=>{setChild('');setIds(e.target.checked?[...ids,c.id]:ids.filter(i=>i!==c.id));}}/>{c.name} · {c.role}</label>)}</div>
        {!data.contacts.length&&<p>No eligible guests are linked to this school.</p>}
      </fieldset>
      {!!children?.length&&<label className="block">Show on this guardian’s family planner
        <select className={field} value={child} onChange={e=>setChild(e.target.value)}>
          <option value="">Meeting invitations only</option>
          {children.map(c=><option value={c.code} key={c.code}>{c.name}</option>)}
        </select><span className="text-xs text-muted-foreground">Choose one learner for a private family meeting. Adding another guest clears this choice.</span>
      </label>}
      <Button disabled={busy||!ids.length}>Invite in Academixy</Button>
    </form>}
    <div className="flex flex-wrap items-center gap-2" aria-label="Calendar filters">
      {['Upcoming','Invitations','Past','Cancelled','All'].map(k=><Button key={k} variant={k===when?'default':'outline'} aria-pressed={k===when} onClick={()=>setWhen(k)}>{k}</Button>)}
      <input type="date" className={field+' max-w-48'} aria-label="Filter by date" value={date} onChange={e=>setDate(e.target.value)}/>
      {date&&<Button variant="ghost" onClick={()=>setDate('')}>Clear date</Button>}
    </div>
    {!list.length&&<p className={card}>No meetings in this view.</p>}
    {list.map(row=>{
      const future=stamp(row).getTime()>Date.now();
      return <article className={card+' break-words'} key={row.meeting_key}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><p className="text-sm font-medium text-primary">{display.format(stamp(row))} · {row.duration} min</p>
            <h2 className="text-xl font-semibold">{row.title}</h2>
            <p className="text-sm text-muted-foreground">Hosted by {row.mine?'you':row.first_name+' '+row.last_name}</p>
          </div>
          <strong>{row.cancelled?'Cancelled':row.mine?'Organiser':captions[row.response]}</strong>
        </div>
        <p><MapPin className="inline size-4 mr-2"/>{row.venue}</p>
        {row.agenda&&<p className="whitespace-pre-wrap">{row.agenda}</p>}
        {row.people&&<details><summary className="cursor-pointer">Guest responses ({row.people.length})</summary>
          {row.people.map((p,i)=><p key={i}>{p.first_name} {p.last_name} · {captions[p.response]}</p>)}</details>}
        {!row.cancelled&&<div className="flex flex-wrap gap-2">
          {future&&!row.mine&&data.respond&&['accept','maybe','decline'].map(k=><Button key={k} disabled={busy||row.response===k} variant={k==='accept'?'default':'outline'} onClick={()=>action(row,k)}>{k==='accept'?'Accept':k==='maybe'?'Maybe':'Decline'}</Button>)}
          {future&&<Button variant="outline" onClick={()=>downloadCalendar(row)}><Download className="mr-2 size-4"/>Calendar file</Button>}
          {row.mine&&data.host&&future&&<>
            <Button variant="outline" onClick={()=>setEditing(editing===row.meeting_key?'':row.meeting_key)}>Reschedule</Button>
            <Button variant="ghost" disabled={busy} onClick={async()=>{if(await confirm({title:'Cancel this meeting?',description:'Guests will see the cancellation in Academixy.',action:'Cancel meeting',destructive:true}))action(row,'cancel');}}>Cancel meeting</Button>
          </>}
          {row.mine&&canOpen(user,'/dashboard/tasks')&&<Button asChild variant="outline"><Link to={'/dashboard/tasks?meeting='+row.meeting_key}>Add follow-up task</Link></Button>}
        </div>}
        {!row.cancelled&&row.mine&&data.host&&editing===row.meeting_key&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();action(row,'reschedule',schedule(e.currentTarget));}}>
          <TimeFields item={row}/><Button disabled={busy}>Save and ask guests to respond again</Button>
        </form>}
      </article>;
    })}
  </>;
}

export default function Meetings(){
  return <SchoolPanel title="Meetings" subtitle="Your school calendar and invitations. Times are shown in South African time."><MeetingCalendar/></SchoolPanel>;
}
