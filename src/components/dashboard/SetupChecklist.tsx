import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ListChecks } from 'lucide-react';
import type { User } from '@/contexts/auth-state';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useSchoolData } from '@/hooks/useSchoolData';

type Step = [path:string, label:string, hint:string];
type Setup = { steps: {label:string; detail:string; done:boolean; optional:boolean; path:string}[] };

const starts: Record<User['role'], Step[]> = {
  owner: [['/schools','Review your schools','Check the campus list. Open your campus from My schools to finish school setup.'],
    ['/subscriptions','Check your plan','Review the plan and trial dates for each school.']],
  master: [['/school-groups','Review school groups','Check which campuses belong to your group.']],
  admin: [['/organisation','Review staff access','Check the supervisor and responsibilities for each appointment.']],
  teacher: [['/classes','Check your teaching groups','Confirm the roster and subjects before marking attendance.'],
    ['/timetable','Review your timetable','Check lesson times and report any clashes.']],
  parent: [['/my-family','Check your family links','Check each child and their timetable. Ask the school about missing links.'],
    ['/grades','Find released results','Select a child to check their marks.']],
  student: [['/classes','Find your classes','Open a subject and locate your learning materials.'],
    ['/assignments','Check upcoming assignments','Review deadlines and submission instructions.']],
  driver: [['/transport?view=vehicles','Check your vehicle','Confirm the vehicle assigned to your route.'],
    ['/passengers','Review your passenger list','Check your assigned learners before boarding.']],
  staff: [['/tasks','Check assigned tasks','Review your responsibilities and deadlines.']],
  developer: [['?view=integrations','Check integrations','Review service availability before testing workflows.']],
};

function SchoolProgress(){
  const {data,feedback}=useSchoolData<Setup>('setup');
  if(!data)return feedback;
  const pending=data.steps.filter(step=>!step.done);
  if(!pending.length)return null;
  const essentials=pending.filter(step=>!step.optional);
  const next=essentials[0]??pending[0];
  return <div className="mb-3 rounded-xl bg-primary/10 p-3 text-sm">
    <Link className="font-semibold underline" to="/dashboard/school-setup">
      School setup · {essentials.length?essentials.length+' essentials remaining':pending.length+' optional steps remaining'}
    </Link>
    <p className="mt-1">{next.label} · {next.detail}</p>
    <details className="mt-1"><summary className="cursor-pointer">All outstanding steps</summary>
      <ul className="list-disc pl-5">{pending.map(s=><li key={s.label}>{s.label}{s.optional?' (optional)':''} — {s.detail}</li>)}</ul>
    </details>
  </div>;
}

export function SetupChecklist({user}:{user:User}){
  const key='academixy:setup:v1:'+JSON.stringify([user.id,user.school_id,user.role,!!user.school_test_role_active,!!user.platform_owner_workspace]);
  return <section aria-label="Getting started" className="rounded-2xl border bg-card p-4 text-card-foreground">
    {canOpen(user,'/dashboard/school-setup')&&<SchoolProgress/>}
    <Personal key={key} storageKey={key} user={user}/>
  </section>;
}

function Personal({storageKey,user}:{storageKey:string;user:User}){
  const [saved,setSaved]=useState(true);
  const [done,setDone]=useState<string[]>(()=>{
    try {
      const values=JSON.parse(localStorage.getItem(storageKey)??'[]');
      return Array.isArray(values)?values.filter(v=>typeof v==='string'):[];
    }catch{return [];}
  });
  const steps:Step[]=[...starts[user.role],
    ['/'+user.role+'-profile','Review your profile','Check your contact details and picture.'],
    ['/communications-centre','Review contact choices','Check your preferences for school updates.'],
    ['/work-reports','Find your reports','Choose a report and review its filters before downloading.'],
  ];
  if(canAct(user,'settings:roles'))steps.unshift(['/settings?tab=roles','Review roles and permissions','Check the rights attached to each role.']);
  const visible=steps.filter(([path])=>canOpen(user,'/dashboard'+path));
  visible.push(['/help-center','Explore Help','Open a guided tutorial for your workspace.']);
  const remaining=visible.filter(([id])=>!done.includes(id)).length;
  const [expanded,setExpanded]=useState(remaining>0);
  function toggle(id:string){
    const next=done.includes(id)?done.filter(item=>item!==id):[...done,id];
    setDone(next);
    try{localStorage.setItem(storageKey,JSON.stringify(next));setSaved(true);}catch{setSaved(false);}
  }
  return <>
    <button type="button" aria-expanded={expanded} className="flex w-full flex-wrap items-center gap-2 text-left" onClick={()=>setExpanded(!expanded)}>
      <ListChecks className="size-5 text-primary"/><strong>Your setup</strong>
      <span className="text-sm">{remaining?remaining+' remaining':'Complete'}</span>
      <span className="ml-auto text-sm underline">{expanded?'Collapse':'Review'}</span>
    </button>
    {expanded&&<>
      <progress className="my-2 block h-2 w-full accent-primary" aria-label="Personal setup" value={visible.length-remaining} max={visible.length}/>
      <p className="text-sm text-muted-foreground">Tick each step after you review it. Your ticks stay in this browser for this workspace.</p>
      {!saved&&<p role="alert">Your browser could not save these ticks.</p>}
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.map(([path,label,hint])=>
        <li key={path} className="flex items-start gap-3 rounded-xl border p-3 text-sm">
          <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" aria-label={'Reviewed '+label} checked={done.includes(path)} onChange={()=>toggle(path)}/>
          <div><Link className="font-medium hover:underline" to={path==='/help-center'?path:'/dashboard'+path}>{label} <ArrowUpRight className="inline size-4"/></Link>
          {!done.includes(path)&&<p className="mt-1 text-muted-foreground">{hint}</p>}</div>
        </li>)}</ul>
    </>}
  </>;
}
