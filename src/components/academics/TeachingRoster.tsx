import { useState } from 'react';
import { CalendarPlus, MessageSquare, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen } from '@/config/navigationAccess';
import { Button } from '@/components/ui/button';
import { useSchoolData } from '@/hooks/useSchoolData';
import { field } from '@/components/operations/SchoolPanel';

type Contact={id:number;name:string;role:string};
type Roster={school:number;can_meet:boolean;can_write:boolean;items:{id:number;student_code:string;name:string;guardians:Contact[];account?:Contact}[]};

function People({query}:{query:string}){
  const {user}=useAuth();
  const {data,feedback}=useSchoolData<Roster>('teaching?'+query);
  const [filter,setFilter]=useState('');
  if(!data)return feedback;
  const {school,can_meet,can_write}=data;
  function actions(person:Contact,child?:string){
    const state={school,recipient:person.id,child};
    return <div className="flex flex-wrap items-center gap-2" key={person.id}>
      {child&&<span>{person.name}</span>}
      {can_meet&&canOpen(user,'/dashboard/meetings')&&<Button variant="outline" size="sm" asChild>
        <Link state={state} to="/dashboard/meetings" aria-label={'Invite '+person.name+' to a meeting'}><CalendarPlus className="mr-1 size-4"/>Meet</Link></Button>}
      {can_write&&canOpen(user,'/dashboard/communications-centre')&&<Button variant="outline" size="sm" asChild>
        <Link state={state} to="/dashboard/communications-centre" aria-label={'Message '+person.name}><MessageSquare className="mr-1 size-4"/>Message</Link></Button>}
    </div>;
  }
  const items=data.items.filter(x=>(x.name+' '+x.guardians.map(c=>c.name).join(' ')).toLowerCase().includes(filter.trim().toLowerCase()));
  return <div className="mt-4 space-y-3">
    {feedback}
    <input className={field} type="search" onChange={e=>setFilter(e.target.value)} placeholder="Find a learner or guardian" aria-label="Search class list"/>
    <p className="text-sm text-muted-foreground">{items.length} of {data.items.length} learners · A learner can be enrolled without a login. Invitations and messages require an active school account.</p>
    {items.map(x=><div className="grid gap-3 border-t pt-3 sm:grid-cols-2" key={x.id}>
      <div className="space-y-2">
        {canOpen(user,'/dashboard/students/'+x.id)?<Link className="font-semibold underline" to={'/dashboard/students/'+x.id}>{x.name}</Link>:<strong>{x.name}</strong>}
        {x.account?actions(x.account):<p className="text-sm text-muted-foreground">No learner login linked</p>}
      </div>
      <div className="space-y-2 text-sm"><span className="text-muted-foreground">{x.guardians.length?'Guardian contacts':'No linked guardian account'}</span>
        {x.guardians.map(g=>actions(g,x.student_code))}
      </div>
    </div>)}
  </div>;
}

export function TeachingRoster({classCode,subjectCode}:{classCode:string;subjectCode:string}){
  const [open,setOpen]=useState(false);
  const {user}=useAuth();
  const query=new URLSearchParams({class_code:classCode,subject_code:subjectCode}).toString();
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" aria-expanded={open} onClick={()=>setOpen(!open)}><Users className="mr-2 size-4"/>Class list and guardians</Button>
      {canOpen(user,'/dashboard/tasks')&&<Button asChild variant="ghost"><Link to="/dashboard/tasks">My work</Link></Button>}
      {canOpen(user,'/dashboard/meetings')&&<Button asChild variant="ghost"><Link to="/dashboard/meetings">Meetings</Link></Button>}
      {canOpen(user,'/dashboard/work-reports')&&<Button asChild variant="ghost"><Link to={'/dashboard/work-reports?kind=class&'+query}>Class reports</Link></Button>}
    </div>
    {open&&<section className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Class list and guardians</h2>
      <People key={query} query={query}/></section>}
  </div>;
}
