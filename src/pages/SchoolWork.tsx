import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, card, field, grid } from '@/components/operations/SchoolPanel';
import { useAuth } from '@/contexts/AuthContext';
import { canAct, canOpen } from '@/config/navigationAccess';
import { TaskEvidence, type Evidence } from '@/components/operations/TaskEvidence';
import LegacyTasks from './Tasks';

type Person={id:number;name:string;direction:string};
type Task={files:Evidence[];can_attach:boolean;frozen:boolean;id:number;title:string;description:string;created_by:number;recipient:number;direction:string;priority:string;due_date:string;
  recipient_first:string;recipient_last:string;sender_first:string;sender_last:string;stage:string;overdue:boolean;revision:number;
  actions:string[];notes:{author:number;action_name:string;comment:string;created_on:string}[];parent_task:number|null};
type Board={items:Task[];recipients:Person[];me:number;create:boolean};
const labels:Record<string,string>={request:'Ask supervisor',assignment:'Assign to direct report',collaboration:'Invite colleague',personal:'Personal reminder',
  submit:'Submit evidence',accept:'Accept',clarify:'Ask for details',decline:'Decline',approve:'Approve',return:'Request changes',withdraw:'Withdraw',
  comment:'Comment',start:'Start work',resubmit:'Reply and resubmit',in_progress:'In progress',review:'Awaiting review',requested:'Awaiting response'};
const label=(key:string)=>labels[key]||key.charAt(0).toUpperCase()+key.slice(1);

function BoardView(){
  const {data,busy,save,feedback,load}=useSchoolData<Board>('work');
  const [params,setParams]=useSearchParams();
  const {user}=useAuth();
  const [filter,setFilter]=useState('All');
  const [search,setSearch]=useState('');
  const [target,setTarget]=useState(0);
  const [parent,setParent]=useState<number>();
  const [editing,setEditing]=useState(!!params.get('meeting'));
  if(!data)return feedback;
  const people=[{id:data.me,name:'Me',direction:'personal'},...data.recipients].filter(p=>!parent||['request','assignment'].includes(p.direction));
  const person=people.find(p=>p.id===target)||people[0];
  const filters:Record<string,(item:Task)=>boolean>={
    All:()=>true,'My work':t=>t.recipient===data.me,'Assigned by me':t=>t.created_by===data.me&&t.direction==='assignment',
    Requests:t=>['request','collaboration'].includes(t.direction),'Awaiting approval':t=>t.stage==='review',
    Overdue:t=>t.overdue,Completed:t=>t.stage==='completed',
  };
  const tasks=data.items.filter(t=>filters[filter](t)&&[t.title,t.description,t.recipient_first,t.recipient_last,t.sender_first,t.sender_last].join(' ').toLowerCase().includes(search.toLowerCase()));
  function close(){setEditing(false);setParent(undefined);setTarget(0);setParams({},{replace:true});}
  return <>{feedback}
    <div className="flex flex-wrap gap-2">
      {data.create&&<Button onClick={()=>editing?close():setEditing(true)}>{editing?'Close form':'New task or request'}</Button>}
      <Button variant="outline" onClick={()=>void load()}>Refresh</Button>
      {canOpen(user,'/dashboard/work-reports')&&<Button asChild variant="outline"><Link to="/dashboard/work-reports?kind=work">My work report</Link></Button>}
      {canOpen(user,'/dashboard/work-documents')&&<Button asChild variant="outline"><Link to="/dashboard/work-documents">My work documents</Link></Button>}
      {canAct(user,'read:/tasks')&&<Button asChild variant="outline"><Link to="?previous=1">Earlier tasks</Link></Button>}
    </div>
    {editing&&data.create&&person&&<form className={card} onSubmit={e=>{
      e.preventDefault();const form=new FormData(e.currentTarget);
      void save('work',{...Object.fromEntries(form),direction:person.direction,recipient:person.id,parent_task:parent,meeting_key:params.get('meeting')},'Saved to Tasks.','post',()=>{close();setFilter('All');setSearch('');});
    }}>
      <h2 className="text-lg font-semibold">{parent?'Follow-up for task #'+parent:params.get('meeting')?'Meeting follow-up':'Create work'}</h2>
      <label>Who should do it?<select className={field} value={person.id} onChange={e=>setTarget(Number(e.target.value))}>
        {people.map(p=><option key={p.id} value={p.id}>{label(p.direction)} · {p.name}</option>)}</select></label>
      {people.length===1&&person.direction==='personal'&&<p className="text-sm">Ask your school owner to set up your reporting line under Organisation & access to send requests or assignments.</p>}
      <label className="block">Task title<input required name="title" maxLength={160} className={field}/></label>
      <label className="block">Instructions<textarea name="description" maxLength={5000} className={field}/></label>
      <div className={grid}><label>Due date<input type="date" name="due_date" required className={field}/></label>
        <label>Priority<select name="priority" defaultValue="medium" className={field}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div>
      <Button disabled={busy}>{label(person.direction)}</Button>
    </form>}
    <div className="flex flex-wrap gap-1">{Object.entries(filters).map(([key,match])=><Button key={key} variant={filter===key?'default':'outline'} size="sm" aria-pressed={filter===key} onClick={()=>setFilter(key)}>{key} · {data.items.filter(match).length}</Button>)}</div>
    <input type="search" className={field} aria-label="Find tasks" placeholder="Search tasks and people" value={search} onChange={e=>setSearch(e.target.value)}/>
    {!tasks.length&&<p className={card}>No tasks in this view.</p>}
    <div className={grid}>{tasks.map(t=><article key={t.id} className={card+' break-words'}>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span>#{t.id} · {t.direction} · {t.priority} priority</span><strong className={t.overdue?'text-destructive':'text-primary'}>{label(t.stage)} {t.overdue&&'· Overdue'}</strong>
      </div>
      <h2 className="text-lg font-semibold">{t.title}</h2>
      <p className="text-sm">{t.sender_first} {t.sender_last} → {t.recipient_first} {t.recipient_last} · Due {t.due_date}</p>
      <p className="whitespace-pre-wrap">{t.description}</p>
      {t.parent_task&&<p className="text-sm">Follow-up to #{t.parent_task}</p>}
      {t.frozen?<p className="text-sm text-muted-foreground">The reporting relationship has changed. Ask the school owner to review this handover.</p>:<TaskEvidence task={t} refresh={load}/>}
      {t.notes.length>0&&<details><summary className="cursor-pointer text-sm font-medium">Updates and evidence ({t.notes.length})</summary>
        {t.notes.map((n,index)=><div className="mt-2 border-l-2 pl-3 text-sm" key={index}><p>{n.author===data.me?'You':n.author===t.created_by?t.sender_first:t.recipient_first} · {n.action_name} · {n.created_on} UTC</p><p className="whitespace-pre-wrap">{n.comment}</p></div>)}</details>}
      {t.actions.length>0&&<form key={t.revision} className="space-y-2" onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);
        void save('work',{task:t.id,action:f.get('action'),comment:f.get('comment'),revision:t.revision},'Task updated.','put');
      }}>
        <label>Update or completion evidence<textarea name="comment" className={field} maxLength={2000}/></label>
        <div className="flex flex-wrap gap-2"><select name="action" aria-label={'Update '+t.title} className={field+' flex-1'}>{t.actions.map(a=><option key={a} value={a}>{label(a)}</option>)}</select>
          <Button disabled={busy}>Save update</Button></div>
        {t.recipient===data.me&&t.actions.includes('submit')&&data.recipients.some(p=>p.direction!=='collaboration')&&
          <Button type="button" variant="outline" onClick={()=>{setParent(t.id);setTarget(0);setEditing(true);window.scrollTo(0,0);}}>Create linked follow-up</Button>}
      </form>}
    </article>)}</div>
  </>;
}

export default function SchoolWork(){
  const [query]=useSearchParams();
  const {user}=useAuth();
  if(!canAct(user,'work:board')||(query.get('previous')&&canAct(user,'read:/tasks')))return <LegacyTasks/>;
  return <SchoolPanel title="Tasks" subtitle="Assign work one step down, send a request one step up, or invite a colleague to collaborate."><BoardView/></SchoolPanel>;
}
