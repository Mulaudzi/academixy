import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CalendarDays, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen } from '@/config/navigationAccess';
import { Button } from '@/components/ui/button';
import { AcademicRecordActions } from '@/components/core/AcademicRecordActions';
import { ModuleMaterials } from '@/components/academics/ModuleMaterials';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, field, card, grid } from '@/components/operations/SchoolPanel';

type Family={
  link:null|{name:string;ticket:string;accepted:boolean;expires:string};
  children:{name:string;group?:string;code:string}[];
  selection:string|null;shared:boolean;tertiary:boolean;
  marks?:{subject:string;assessment:string;term:number;academic_year:number;percentage:string;remarks?:string}[];
  results?:{title:string;score:number;maximum:number;feedback?:string}[];
  days?:{date:string;status:string}[];
  dates?:{day:string;kind:string;title:string}[];
  schedule?:{day_of_week:string;start_time:string;end_time:string;subject:string;room?:string}[];
  subjects?:{code:string;name:string}[];
};

function Child({family:f}:{family:Family}){
  const {user}=useAuth();
  const [subject,setSubject]=useState('');
  const selected=f.children.find(x=>x.code===f.selection);
  const recent=f.marks?.[0];
  if(!selected)return null;
  if(!f.shared)return <p className={card}>Academic information for {selected.name} needs permission from the learner. The school can help with sharing.</p>;
  const active=f.subjects?.find(x=>x.code===subject);
  return <section className="space-y-4 break-words" aria-label="Selected learner">
    <h2 className="text-xl font-semibold">{selected.name} <span className="font-normal text-muted-foreground">{selected.group}</span></h2>
    <div className={grid}>
      <article className={card}><h3 className="flex gap-2 items-center font-semibold"><CalendarDays className="size-5 text-primary"/>Coming up</h3>
        {f.dates?.length?<ol className="divide-y max-h-72 overflow-auto">{f.dates.map((date,i)=><li key={i} className="py-2">
          <span className="text-sm text-muted-foreground">{date.kind} · {date.day.slice(0,16)}</span><div>{date.title}</div>
        </li>)}</ol>:<p>No upcoming dates for this learner.</p>}
        {canOpen(user,'/dashboard/meetings')&&<Button variant="outline" asChild><Link to="/dashboard/meetings">My invitations</Link></Button>}
      </article>
      {f.schedule&&<article className={card}><h3 className="font-semibold">Class timetable</h3>
        {f.schedule.length?<ol className="space-y-2 max-h-72 overflow-auto">{f.schedule.map((t,i)=><li key={i}>
          <span className="text-sm capitalize text-muted-foreground">{t.day_of_week} · {t.start_time.slice(0,5)} – {t.end_time.slice(0,5)}</span>
          <div>{t.subject} {t.room&&' · '+t.room}</div>
        </li>)}</ol>:<p>No current timetable is shared yet.</p>}
      </article>}
    </div>
    {f.marks&&<article className={card}><h3 className="font-semibold">Released results</h3>
      <AcademicRecordActions student={selected.code} family={{tertiary:f.tertiary,year:recent&&Number(recent.academic_year),term:recent&&Number(recent.term)}}/>
      <div className="max-h-80 divide-y overflow-auto">
        {f.marks.map((m,i)=><div className="py-3" key={i}>
          <div className="flex gap-2 justify-between"><span>{m.subject}{m.assessment&&' · '+m.assessment}</span><strong>{Number(m.percentage)}%</strong></div>
          <p className="text-sm text-muted-foreground">{m.academic_year}{m.term?' · Term '+m.term:''}</p>
          {m.remarks&&<p>{m.remarks}</p>}
        </div>)}
        {f.results?.map((m,i)=><div key={'r'+i} className="py-3">
          <div className="flex gap-2 justify-between"><span>{m.title}</span><strong>{Number(m.score)} / {Number(m.maximum)}</strong></div>
          {m.feedback&&<p>{m.feedback}</p>}
        </div>)}
        {!f.marks.length&&!f.results?.length&&<p>No results have been shared yet.</p>}
      </div>
    </article>}
    {f.days&&<article className={card}><h3 className="font-semibold">Recent attendance</h3>
      {f.days.length?<ul className="flex flex-wrap gap-2">{f.days.map((d,i)=><li key={i} className="rounded-xl border px-3 py-2">
        <div className="text-xs text-muted-foreground">{d.date}</div><span className="capitalize">{d.status.replace(/_/g,' ')}</span>
      </li>)}</ul>:<p>No attendance recorded yet.</p>}
    </article>}
    {!!f.subjects?.length&&<article className={card}><h3 className="flex gap-2 items-center font-semibold"><BookOpen className="size-5 text-primary"/>Books shared with families</h3>
      <label className="block max-w-md">{f.tertiary?'Module':'Subject'}
        <select className={field} value={subject} onChange={e=>setSubject(e.target.value)}>
          <option value="">Choose a subject to see books</option>
          {f.subjects.map(s=><option value={s.code} key={s.code}>{s.name}</option>)}
        </select>
      </label>
      {active&&<ModuleMaterials key={active.code} endpoint={'/operations/family-books/'+selected.code} code={active.code} booksOnly/>}
    </article>}
  </section>;
}

function Planner(){
  const {user}=useAuth();
  const [params,select]=useSearchParams();
  const navigate=useNavigate();
  const child=params.get('child');
  const {data,load,feedback,save,busy}=useSchoolData<Family>('family'+(child?'?child='+encodeURIComponent(child):''));
  const [checked,setChecked]=useState(false);
  const link=data?.link;
  const isStaff=user?.role!=='parent';
  return <>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" asChild><Link to="/dashboard"><ArrowLeft className="size-4 mr-2"/>{isStaff?'Back to work':'My children'}</Link></Button>
      <Button variant="outline" disabled={busy} onClick={()=>void load()}><RefreshCw className="size-4 mr-2"/>Refresh</Button>
      {child&&!data&&<Button variant="outline" onClick={()=>select({})}>Show linked learners</Button>}
      {!isStaff&&canOpen(user,'/dashboard/school-inbox')&&<Button variant="outline" asChild><Link to="/dashboard/school-inbox">Message the school</Link></Button>}
    </div>
    {feedback}
    {link&&!link.accepted&&<section className={card}>
      <h2 className="font-semibold">Review your guardian link</h2>
      <p>Your school has linked a guardian record for <strong>{link.name}</strong>. Confirm by {link.expires} to open your family view. This keeps your staff responsibilities separate.</p>
      <label className="flex gap-2"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>This is my guardian record.</label>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy||!checked} onClick={()=>void save('family-links',{action:'accept',checked,ticket:link.ticket},'Family link confirmed.')}>Accept family link</Button>
        <Button variant="outline" disabled={busy} onClick={()=>void save('family-links',{action:'remove',ticket:link.ticket},'Declined.','post',()=>navigate('/dashboard',{replace:true}))}>Decline</Button>
      </div>
    </section>}
    {data&&(!link||link.accepted)&&(data.children.length?<><div className="flex flex-wrap gap-2" aria-label="Choose a learner">
      {data.children.map(s=><Button key={s.code} className="whitespace-normal h-auto break-words" aria-pressed={data.selection===s.code}
        variant={data.selection===s.code?'default':'outline'} onClick={()=>select({child:s.code})}>{s.name}</Button>)}
    </div><Child key={data.selection} family={data}/></>:<p className={card}>No active learners linked yet. Ask the school to check the guardian record.</p>)}
  </>;
}

export default function MyFamily(){
  return <SchoolPanel title="Family planner" subtitle="Check each child’s timetable, upcoming work and results. Private school meetings only appear here when you are invited for this child.">
    <Planner/>
  </SchoolPanel>;
}
