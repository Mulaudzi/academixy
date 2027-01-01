import { SetupChecklist } from './SetupChecklist';
import { chooseWorkspace, trackWorkspace, workspaceChoice } from '@/lib/rememberWorkspace';
import {Directory, Days, Face, Path, Ring, SchoolMap, picture, type Metrics, type Stop} from './CampusPictures'
import { StudentGrowth, type Growth } from './StudentGrowth';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, MessageSquare, Truck } from 'lucide-react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { ParentSchoolOverview } from '@/components/dashboard/roles/ParentSchoolOverview';
import { AcademicRecordActions } from '@/components/core/AcademicRecordActions';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/contexts/auth-state';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useRequestLease } from '@/hooks/useRequestLease';
import { schoolTerminology } from '@/lib/schoolProfile';
import api from '@/lib/api';

interface Block { ok: boolean; data: unknown }
interface HomeData { role: UserRole; date: string; blocks: Record<string, Block> }
interface HomeProps { data?: HomeData; error: boolean; retry: () => void; selection: string; select: (id: string) => void }
interface Person { id: number; first_name: string; last_name: string; class_name?: string }
interface Entry { id?: number; title: string; detail?: string; href?: string }
interface Schedule { day_of_week: string; start_time: string; end_time: string; room?: string; class_id: number; class_name: string; class_code: string; subject: string; subject_code: string }
interface Module { name: string; subject_code: string; progress: number | null }
interface Report { campuses?:{id:number;logo?:string;learners:number;teachers:number}[]; cards: [string, number][]; tables: { title:string; columns:string[]; rows:(string|number|null)[][] }[] }
const art = import.meta.env.BASE_URL + 'academixy-art/';
const time = (value: string) => value.slice(0,5);
const weekday = (date?: string) => date
  ? new Intl.DateTimeFormat('en-ZA',{weekday:'long',timeZone:'Africa/Johannesburg'}).format(new Date(date + 'T12:00:00+02:00')).toLowerCase() : '';
const displayName = (person: Person) => [person.first_name,person.last_name].filter(Boolean).join(' ');
const coursePath = (code: string, subject?: string, section?: string) =>
  '/dashboard/classes?' + new URLSearchParams({course:code,...(subject ? {module:subject} : {}),...(section ? {section} : {})});

function Value<T>({ home, name, children }: { home: HomeProps; name: string; children: (data: T) => ReactNode }) {
  const block = home.data?.blocks[name];
  if (home.error || (block && !block.ok)) return <div className="flex flex-wrap items-center gap-3">
    <img src={art+'something-broke.svg'} alt="" className="h-14 w-14" />
    <div><p role="alert" className="text-sm">This section could not load.</p>
      <Button variant="outline" size="sm" onClick={home.retry}>Try again</Button></div>
  </div>;
  if (!block) return <p role="status" className="text-sm text-muted-foreground">Loading…</p>;
  return <>{children(block.data as T)}</>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl border bg-card p-5 sm:p-6">
    <h2 className="mb-4 text-lg font-semibold">{title}</h2>
    {children}
  </section>;
}

function Action({ to, children }: { to: string; children: ReactNode }) {
  const { user } = useAuth();
  if (!canOpen(user,to)) return null;
  return <Button variant="outline" size="sm" asChild><Link to={to}>{children}</Link></Button>;
}

function Entries({ rows, empty }: { rows: Entry[]; empty: string }) {
  const { user } = useAuth();
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return <ul className="divide-y">{rows.map((item,index) =>
    <li key={item.id ?? index} className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0"><p className="break-words text-sm font-medium">{item.title}</p>
        {item.detail && <p className="break-words text-sm text-muted-foreground">{item.detail}</p>}</div>
      {item.href && canOpen(user,item.href) && <Link aria-label={'Open '+item.title} to={item.href} className="shrink-0 rounded p-1 text-primary"><ArrowRight className="h-4 w-4" /></Link>}
    </li>)}</ul>;
}

function Messages({ home }: { home: HomeProps }) {
  return <Panel title="Messages"><Value<{ id:number; title:string; seen:number }[]> home={home} name="messages">{items =>
    <><div>{items.length?items.map(item=><div key={item.id} className="dayJob">
      <img src={picture('no-messages')} alt=""/><span>{item.title}</span>{!item.seen&&<b>Unread</b>}</div>):<div className="dayJob"><img alt="" src={picture('no-messages')}/>No notifications yet.</div>}</div>
      <div className="mt-4 flex flex-wrap gap-2"><Action to="/dashboard/school-inbox"><MessageSquare className="mr-1 h-4 w-4" />School inbox</Action>
        <Action to="/dashboard/notifications">Notifications</Action></div></>}</Value></Panel>;
}

function moduleArt(name: string, index: number) {
  if (/code|comput|program|software|technol/i.test(name)) return 'subject-code.svg';
  if (/math|statistic/i.test(name)) return 'subject-maths.svg';
  if (/science|chem|biology|physics/i.test(name)) return 'subject-science.svg';
  if (/writ|liter|english|language/i.test(name)) return 'subject-writing.svg';
  if (/business|econom|account/i.test(name)) return 'subject-business.svg';
  return ['subject-geography.svg','subject-art.svg','subject-sport.svg'][index%3];
}

function StudentHome(home: HomeProps) {
  const { user } = useAuth();
  const terms = schoolTerminology(user?.school_type);
  return <>
    <Value<{ enrolment: {code:string;name:string}|null; growth?:Growth; modules:Module[]; schedule:Schedule[]; live:boolean }>
      home={home} name="learning">{({enrolment,modules,schedule,live,growth})=>{
        const date = home.data?.date;
        const now = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Johannesburg',hourCycle:'h23'}).format(new Date());
        const stops:Stop[]=[]
        if(enrolment){
          if(live)stops.push({title:'Join live class',art:'no-live-class',to:coursePath(enrolment.code,undefined,'live'),next:true})
          const slots=schedule.filter(slot=>slot.day_of_week===weekday(date)).sort((a,b)=>a.start_time.localeCompare(b.start_time))
          slots.forEach((slot,i)=>{
            const prev=slots[i-1]
            if(prev&&prev.end_time<slot.start_time)stops.push({title:'Free time',art:'subject-sport',when:time(prev.end_time),to:coursePath(enrolment.code,undefined,'timetable')})
            stops.push({title:slot.subject,when:time(slot.start_time)+(slot.room?' '+slot.room:''),art:moduleArt(slot.subject,i).slice(0,-4),to:coursePath(enrolment.code,slot.subject_code),next:!stops.some(s=>s.next)&&time(slot.end_time)>now})
          })
          const due=home.data?.blocks.due?.data as {title:string;due_date:string;subject_code:string}[]|undefined
          due?.filter(a=>a.due_date.slice(0,10)===date).forEach(a=>stops.push({title:a.title,when:'Due today',art:'no-assignments',to:coursePath(enrolment.code,a.subject_code,'assignments')}))
        }
        if(!stops.length)stops.push({title:'No lessons today',art:'no-class-today',to:enrolment?coursePath(enrolment.code,undefined,'timetable'):'/dashboard/classes'})
        return <>
          <section className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
            <Path stops={stops}/>
            {growth && enrolment && date && <StudentGrowth growth={growth} date={date} type={user?.school_type ?? undefined}
              scope={JSON.stringify([user?.school_id,user?.id,user?.school_test_role_active,enrolment.code])} />}
          </section>
          <Panel title={'My '+terms.subjectPlural.toLowerCase()}>
            {enrolment && <p className="mb-3 text-sm text-muted-foreground">{enrolment.name}</p>}
            {enrolment && modules.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {modules.map((module,index)=><Link to={coursePath(enrolment.code,module.subject_code)} key={module.subject_code}
                className="module-card overflow-hidden rounded-xl border bg-background hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <div className={['bg-emerald-100','bg-sky-100','bg-violet-100'][index%3]+' flex h-28 items-center justify-center'}>
                  <img src={picture(moduleArt(module.name,index).slice(0,-4))} alt="" className="h-20 w-24 object-contain" />
                </div>
                <div className="space-y-2 p-3"><strong className="text-sm">{module.name}</strong>
                  {module.progress!==null && <Progress value={module.progress} aria-label={module.name+' materials and assignments completed'} />}
                </div>
              </Link>)}
            </div> : <p className="text-sm text-muted-foreground">No {terms.subjectPlural.toLowerCase()} are assigned yet.</p>}
          </Panel>
        </>;
      }}</Value>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Due next"><Value<{title:string;due_date:string;subject:string;class_code:string;subject_code:string}[]> home={home} name="due">{rows=>
        <Entries rows={rows.map(row=>({title:row.title,detail:row.subject+' · '+row.due_date.slice(0,10),
          href:coursePath(row.class_code,row.subject_code,'assignments')}))} empty="Nothing is due." />}</Value></Panel>
      <Messages home={home}/>
    </div>
  </>;
}

function ParentHome(home: HomeProps) {
  const { user } = useAuth();
  const token = api.getToken();
  const children = home.data?.blocks.children?.data as { selected:number|null; selected_code?:string; restricted?:boolean; history?:boolean } | undefined;
  return <>
    <Panel title="Choose a learner"><Value<{children:(Person&{marks:{subject:string;percentage:number}[];days:{date:string;status:string}[];boarded:boolean})[];selected:number|null;restricted?:boolean}> home={home} name="children">{block=>
      block.children.length ? <><div className="dayGrid">{block.children.map(child=>
        <button key={child.id} className="dayTile bg-background aria-pressed:ring-2 ring-primary" aria-pressed={Number(block.selected)===Number(child.id)}
        onClick={()=>{if(block.selected!==child.id)home.select(String(child.id))}}>
          <Face id={child.id}/><b>{displayName(child)}</b><span>{child.class_name}</span>
          {child.boarded&&<strong>On the bus</strong>}
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
            {child.marks.map((mark,i)=><Ring key={i} value={mark.percentage} label={mark.subject}/>)}
          </div><Days rows={child.days}/>
          {Number(block.selected)===Number(child.id)?'Viewing details':'See details'}
        </button>)}</div>
        {block.restricted && <p role="alert" className="mt-3">Choose a learner linked to your account.</p>}</>
        : <p className="text-sm text-muted-foreground">No learners are linked to this account yet.</p>}</Value></Panel>
    {children?.selected && <div className="grid gap-4 lg:grid-cols-3">
      <Panel title="Marks by subject"><Value<{id:number;subject:string;percentage:number}[]> home={home} name="marks">{marks=>{
        const latest = marks.filter((mark,index)=>marks.findIndex(item=>item.subject===mark.subject)===index);
        return latest.length?<div className="grid grid-cols-2 gap-4">{latest.map(m=><Ring key={m.id} value={m.percentage} label={m.subject}/>)}</div>:<p>No marks are shared yet.</p>
      }}</Value>{children.history && <div className="mt-4"><AcademicRecordActions student={children.selected_code??String(children.selected)}/></div>}</Panel>
      <Panel title="Attendance"><Value<{date:string;status:string}[]> home={home} name="attendance">{rows=>
        <><Days rows={rows}/><Entries empty="No attendance is available to your account." rows={rows.map(item=>({title:item.date,detail:item.status.replace(/_/g,' ')}))}/></>}</Value></Panel>
      <Panel title="Health and safety"><Value<{record_type:string;record_date:string}[]> home={home} name="health">{rows=>
        <Entries empty="No health records are available to your account." rows={rows.map(item=>({title:item.record_type,detail:item.record_date}))}/>}</Value></Panel>
    </div>}
    <div className="flex flex-wrap gap-2"><Action to={'/dashboard/my-family'+(children?.selected_code?'?child='+encodeURIComponent(children.selected_code):'')}>Family planner</Action><Action to="/dashboard/school-inbox">Send absence note</Action><Action to="/dashboard/school-inbox">Message the school</Action></div>
    {user && token && children?.selected_code && canOpen(user,'/dashboard/school-inbox') &&
      <ParentSchoolOverview key={children.selected_code} scope={JSON.stringify([user.id,user.school_id,user.role])} token={token} studentCode={children.selected_code}/>}
  </>;
}

function TeacherHome(home:HomeProps){
  const averages=(home.data?.blocks.averages?.data??[]) as {class_code:string;score:number}[]
  return <>
    <Path stops={[
      {title:'Take register',to:'/dashboard/attendance',art:'no-attendance'},
      {title:'Mark',to:'/dashboard/assignments',art:'no-assessments'},
      {title:'Go live',to:'/dashboard/classroom',art:'no-live-class'},
      {title:'Add files',to:'/dashboard/classes',art:'folder-empty'}
    ]}/>
    <Value<{name:string;class_code:string}[]> home={home} name="courses">{rows=>
      rows.length?<div className="dayGrid">{rows.map((item,i)=><Link className="dayTile" key={item.class_code} to={coursePath(item.class_code)}>
        <img alt="" src={picture(moduleArt(item.name,i).slice(0,-4))}/><strong>{item.name}</strong>
        <Ring value={averages.find(a=>a.class_code===item.class_code)?.score} label="Class average"/>
      </Link>)}</div>:<p>No classes assigned yet.</p>}</Value>
    <div className="grid gap-4 lg:grid-cols-2">
    <Panel title="Today"><Value<Schedule[]> home={home} name="schedule">{schedule=>
      <Entries rows={schedule.filter(slot=>slot.day_of_week===weekday(home.data?.date)).map(slot=>({
        title:slot.subject+' '+slot.class_name,detail:time(slot.start_time)+' to '+time(slot.end_time)+(slot.room?' '+slot.room:''),
        href:coursePath(slot.class_code,slot.subject_code)}))} empty="No classes scheduled today."/>}</Value></Panel>
    <Panel title="To mark"><Value<{title:string;submitted_at:string;assignment_id:number}[]> home={home} name="marking">{rows=>
      <Entries rows={rows.map(item=>({title:item.title,detail:item.submitted_at.slice(0,10),href:'/dashboard/assignments'}))} empty="Nothing is waiting to be marked."/>}</Value></Panel>
    <Panel title="Who needs you?"><Value<(Person&{student_id:number;percentage?:number;absences?:number;days?:{date:string;status:string}[]})[]> home={home} name="checkins">{rows=>
      rows.length?rows.map(item=><Link className="dayJob" key={item.student_id} to={'/dashboard/students/'+item.student_id}>
        <Face id={item.student_id}/><div><b>{displayName(item)}</b>
        {item.absences&&<p>{item.absences} consecutive absences</p>}
        {item.percentage!=null&&<p>Latest mark {item.percentage}%</p>}
        {item.days&&<Days rows={item.days}/>}</div></Link>):<p>No students need a check-in.</p>}</Value></Panel>
    <Messages home={home}/>
    </div></>
}

function Activity({home}: {home:HomeProps}) {
  const {user}=useAuth();
  if (!canOpen(user,'/dashboard/activity/full')) return null;
  return <Panel title="Latest activity"><Value<{id:number;action_label:string;user_name:string}[]> home={home} name="activity">{rows=>
    <Entries rows={rows.map(row=>({id:row.id,title:row.action_label,detail:row.user_name,href:'/dashboard/activity/full'}))} empty="No activity recorded."/>}</Value></Panel>;
}

function AdminHome(home:HomeProps){
  const stats=(home.data?.blocks.campus?.data??{}) as Metrics
  const totals=home.data?.blocks.totals?.data as {students:number}|undefined
  return <>
    <Value<{applications:number|null;requests:number|null;registers:number|null;unscheduled:number|null;replies:{replies:number;recipients:number}}> home={home} name="needs">{needs=>
      <>
      <div className="overviewMetrics grid grid-cols-2 gap-3 md:grid-cols-4">
        <Ring label="Students here" total={totals?.students??null} value={stats.here}/>
        <Ring label="Registers taken" total={stats.scheduled??null} value={stats.scheduled!=null&&needs.registers!=null?stats.scheduled-needs.registers:null}/>
        <Ring label="Replies received" total={needs.replies.recipients} value={needs.replies.replies}/>
        <Ring label="On-time starts" value={stats.punctuality?.timely} total={stats.punctuality?.total??null}/>
      </div><SchoolMap needs={needs} stats={stats}/></>}</Value>
    <Activity home={home}/>
  </>
}

function StaffHome(home: HomeProps) {
  return <div className="grid gap-4 lg:grid-cols-2">
    <Panel title="My tasks"><img src={picture('no-assignments')} className="float-right w-24" alt=""/><Action to="/dashboard/tasks">Open task board</Action><Value<{id:number;title:string;due_date?:string;status:string}[]> home={home} name="tasks">{rows=>
      <Entries empty="No tasks assigned." rows={rows.map(row=>({id:row.id,title:row.title,detail:row.due_date??row.status.replace(/_/g,' '),href:'/dashboard/tasks'}))}/>}</Value></Panel>
    <Panel title="School desks"><Path stops={[{title:'Library desk',art:'library-empty',to:'/dashboard/library'},{title:'Transport desk',art:'no-transport',to:'/dashboard/transport'}]}/></Panel>
    <Panel title="Next events"><Value<{title:string;start_date:string}[]> home={home} name="events">{rows=>
      <Entries empty="No upcoming events." rows={rows.map(row=>({title:row.title,detail:row.start_date,href:'/dashboard/events'}))}/>}</Value></Panel>
    <Messages home={home}/>
  </div>;
}

interface TodayRoute {
  planned_departure?:string; route_name:string; vehicle_number:string; date:string; route_id:number; vehicle_id:number;
  writable:boolean; trip:number|null; stops:string[]; roster:(Person & {stop:number|null;stop_index:number|null})[];
}

function TripPanel({route,reload}:{route:TodayRoute;reload:()=>void}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function change(action:'start'|'finish'|'board', stop?:number, student_id?:number) {
    if(busy) return;
    setBusy(true); setError('');
    try {
      await api.post('/transport/trips',{action,stop,student_id,trip:route.trip,date:route.date,
        route_id:Number(route.route_id),vehicle_id:Number(route.vehicle_id)});
      reload();
    } catch(e) { setError(e instanceof Error?e.message:'Could not save. Reload your route.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <div className="dayJob"><img src={picture('no-transport')} alt=""/><div><p className="font-medium">{route.route_name}</p><p className="text-sm text-muted-foreground">{route.vehicle_number} · {route.date}</p>{route.planned_departure&&<p>Departs at {time(route.planned_departure)}</p>}</div></div>
    <Ring label="Passengers boarded" value={route.roster.filter(p=>p.stop_index!=null).length} total={route.roster.length}/>
    {error&&<div role="alert">{error} <Button variant="outline" onClick={reload}>Reload route</Button></div>}
    {!route.writable?<p>This route is read-only.</p>:!route.stops.length?<p>Ask the transport desk to add pickup points.</p>:!route.trip?
      <Button disabled={busy} onClick={()=>change('start')}>Start trip</Button>:
      <p role="status">Trip in progress · {route.roster.filter(p=>p.stop_index!=null).length} boarded</p>}
    <ol className="tripLine">{route.stops.map((stop,index)=><li key={index} className="rounded-xl border p-3">
      <strong>{index+1}. {stop}</strong>
      {route.writable&&!!route.trip&&route.roster.filter(p=>p.stop_index!=null?Number(p.stop_index)===index:p.stop===index).map(p=>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2" key={p.id}><Face id={p.id}/>{displayName(p)}
          {p.stop_index!=null?<span>Boarded</span>:<Button disabled={busy} aria-label={'Board '+displayName(p)+' at '+stop} onClick={()=>change('board',index,Number(p.id))}>Board</Button>}
        </div>)}
    </li>)}</ol>
    {route.roster.some(p=>p.stop===-1)&&<p>Some pickup points do not match this route. Contact the transport desk.</p>}
    {route.writable&&!!route.trip&&<Button variant="outline" disabled={busy} onClick={()=>change('finish')}>Finish trip</Button>}
  </div>;
}

function DriverHome(home: HomeProps) {
  return <div className="grid gap-4 lg:grid-cols-2">
    <Panel title="Today’s route"><Value<TodayRoute|null> home={home} name="route">{route=>
      route ? <TripPanel route={route} reload={home.retry}/> : <p className="text-sm text-muted-foreground">No active route has been assigned.</p>}</Value>
      <div className="mt-4 flex flex-wrap gap-2"><Action to="/dashboard/transport?view=vehicles"><Truck className="mr-1 h-4 w-4"/>My vehicle</Action>
        <Action to="/dashboard/driver-profile">Report a problem</Action></div></Panel>
    <Panel title="Passengers"><Value<Person[]> home={home} name="passengers">{rows=>
      <><Entries empty="No passengers assigned." rows={rows.slice(0,6).map(row=>({id:row.id,title:displayName(row)}))}/>
        <div className="mt-4"><Action to="/dashboard/passengers">See all passengers</Action></div></>}</Value></Panel>
  </div>;
}

function SchoolCards({report,date,group=false}:{report:Report,date?:string,group?:boolean}){
 const {user}=useAuth()
 const [entering,busy]=useState(false)
 const [problem,fail]=useState('')
 async function enter(id:number){
   if(entering||user?.school_test_role_active||!user?.open_admin_schools?.some(s=>Number(s.id)===Number(id)))return
   busy(true)
   try{await api.openOwnerSchool(id);trackWorkspace(user.id,id);window.location.replace('/dashboard')}
   catch{fail('Unable to open this school. Check your access.');busy(false)}
 }
 const rows=report.tables[0]?.rows??[]
 return rows.length?<div className={group?'dayGrid':'grid gap-4'}>
   {!group&&<div className="grid gap-3 sm:grid-cols-3">
    {report.cards.map(([title,count])=><div key={title} className="rounded-2xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{title}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{count?.toLocaleString()??'—'}</p>
    </div>)}
   </div>}
   {rows.map(([name,plan,status,start,end,accounts],i)=>{
   const school=report.campuses?.[i]
   const days=date&&status==='Trial'&&end?Math.ceil((Date.parse(String(end).slice(0,10))-Date.parse(date))/86400000):NaN
   if(!group) return <article key={school?.id??i} className="grid items-center gap-5 rounded-2xl border bg-card p-5 md:grid-cols-[1fr_auto]">
     <div className="flex min-w-0 items-center gap-4">
       <img className="size-16 shrink-0 rounded-xl bg-muted object-contain p-1" alt="" src={school?.logo||picture('campus')}/>
       <div className="min-w-0">
         <h2 className="break-words">{name}</h2>
         <p className="text-sm text-muted-foreground">{school&&<>{school.learners} students · {school.teachers} educators · </>}{accounts} active accounts</p>
       </div>
     </div>
     <div className="flex flex-wrap items-center gap-4">
       <div className="text-sm"><strong>{plan}</strong> · {status}
         {Number.isFinite(days)&&<p className="text-muted-foreground">{Math.max(0,days)} trial days left</p>}</div>
       {school&&!user?.school_test_role_active&&user?.open_admin_schools?.some(s=>s.can_open_as_admin&&Number(s.id)===Number(school.id))&&
         <Button disabled={entering} onClick={()=>void enter(school.id)}>Open this campus</Button>}
     </div>
   </article>
   return <article key={i} className="dayTile schoolNeighbour">
     <div className="flex items-center gap-3">{school?.logo&&<img src={school.logo} alt="" className="h-14 w-14 object-contain"/>}<h2>{name}</h2></div>
     {school&&<p>{school.learners} students, {school.teachers} educators</p>}
     <img src={picture('campus')} alt=""/>
     <p>Attendance {plan??'unavailable'}</p><p>Marks {status??'unavailable'}</p><p>{start} open applications</p>
   </article>
 })}{problem&&<p role="alert">{problem}</p>}</div>:<p>No schools to show.</p>
}
function MasterHome(home:HomeProps){
 return <><Value<Report> home={home} name="schools">{report=><SchoolCards report={report} group/>}</Value><Action to="/dashboard/reports">Compare schools</Action></>
}
function RememberWorkspace({id, school, name}: {id:number; school:number|null; name:string}) {
  const [enabled,setEnabled]=useState(()=>workspaceChoice(id)!==null);
  const [failed,setFailed]=useState(false);
  return <div className="rounded-xl border bg-card px-4 py-3 text-sm">
    <label className="flex cursor-pointer items-center gap-3 font-semibold">
      <input type="checkbox" className="size-5 accent-primary" checked={enabled}
        onChange={event=>{
          const checked=event.currentTarget.checked;
          const ok=chooseWorkspace(id,school,checked);
          setFailed(!ok);
          if(ok)setEnabled(checked);
        }}/>
      Remember my last workspace
    </label>
    <p className="ml-8 mt-1 text-muted-foreground">{enabled
      ? 'Next sign-in on this browser will open '+name+'. Switching workspaces updates this choice.'
      : 'When off, sign-in opens your only eligible campus or lets you choose between campuses.'}</p>
    {failed&&<p role="alert">Your browser could not save this preference.</p>}
  </div>;
}

function PlatformLinks(){
 const {user}=useAuth()
 const links=[
   ['Schools','/dashboard/schools'],['Customers','/dashboard/customers'],['Plans','/dashboard/subscriptions'],
   ['Revenue','/dashboard/analytics/revenue'],['Growth','/dashboard/analytics/growth'],['Platform health','/dashboard/analytics/health'],
   ['Activity','/dashboard/activity/full'],['Settings','/dashboard/settings']
 ].filter(([,path])=>canOpen(user,path))
 return <nav aria-label="Platform tools" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
   {links.map(([title,path])=><Link key={path} to={path} className="flex items-center justify-between rounded-xl border bg-card p-4 font-medium hover:bg-muted">
     {title}<ArrowRight aria-hidden className="size-4 text-muted-foreground"/>
   </Link>)}
 </nav>
}

function OwnerHome(home:HomeProps){
 const recent=(home.data?.blocks.activity?.data as {action_label:string,created_at:string}[]|undefined)?.find(item=>item.created_at?.startsWith(home.data?.date??'')&&/^(created|updated|saved|added)\b/i.test(item.action_label))
 return <>
   <h2>My schools</h2>
   <Value<Report> home={home} name="schools">{report=><SchoolCards report={report} date={home.data?.date}/>}</Value>
   <Panel title="Is everything working?"><div className="flex flex-wrap gap-5">
     <span className="dayLamp" data-on={Boolean(home.data)}>{home.data?'Website online':'Checking website'}</span><span className="dayLamp" data-on={!!recent}>{recent?'Save recorded today at '+recent.created_at.slice(11,16):'No recent save confirmed'}</span>
     <Value<boolean> home={home} name="messaging">{on=><span className="dayLamp">SMS and email: {on?'Check settings':'Off'}</span>}</Value>
   </div></Panel>
   <PlatformLinks/>
   <Activity home={home}/>
 </>
}

function DeveloperHome(home: HomeProps) {
  const [search] = useSearchParams();
  const view = search.get('view');
  return <Panel title={view==='errors'?'Errors and logs':view==='integrations'?'Integrations':view==='test-roles'?'Test roles':'Service status'}>
    {view==='errors' ? <Value<{failures:{day:string;total:number}[]}> home={home} name="status">{data=>
      <Entries rows={data.failures.map(row=>({title:row.day,detail:row.total+' failed background events'}))} empty="No failed background events in the last seven days."/>}</Value>
      : view==='test-roles' ? <p className="text-sm text-muted-foreground">School test roles are managed from an authorised test school.</p>
      : view==='integrations' ? <Value<{integrations:Record<string,boolean>}> home={home} name="status">{data=>
        <Entries rows={Object.entries(data.integrations).map(([name,on])=>({title:name,detail:on?'Enabled':'Disabled'}))} empty="No integration status available."/>}</Value>
      : <Value<{status:string;checks:Record<string,{status:string}>}> home={home} name="status">{data=>
        <div className="dayGrid">{Object.entries(data.checks).map(([name,value])=><Link key={name} to="/dashboard?view=errors" className="dayTile"><img src={picture(value.status==='pass'?'all-done':'something-broke')} alt=""/><strong className="dayLamp" data-on={value.status==='pass'}>{name.replace(/_/g,' ')} {value.status==='pass'?'is available':'needs attention'}</strong></Link>)}</div>}</Value>}
  </Panel>;
}

const homes: Record<UserRole,(props:HomeProps)=>ReactNode> = {
  student:StudentHome,parent:ParentHome,teacher:TeacherHome,admin:AdminHome,staff:StaffHome,driver:DriverHome,
  master:MasterHome,owner:OwnerHome,developer:DeveloperHome,
};

export function WorkspaceHome() {
  const { user } = useAuth();
  const [query]=useSearchParams()
  if (!user) return null;
  const area=query.get('area')
  if(area)return <DashboardLayout><Directory area={area}/></DashboardLayout>
  const scope = JSON.stringify([user.id,user.role,user.school_id,user.school_test_role_active]);
  return <DashboardLayout><ScopedHome key={scope} scope={scope} role={user.role} name={user.first_name}/></DashboardLayout>;
}

function ScopedHome({scope,role,name}:{scope:string;role:UserRole;name:string}) {
  const {user} = useAuth();
  const [selection,select] = useState('');
  const [data,setData] = useState<HomeData>();
  const [error,setError] = useState(false);
  const [attempt,setAttempt] = useState(0);
  const leaseFor = useRequestLease(scope);
  useEffect(()=>{
    const lease = leaseFor();
    void api.request<HomeData>('/home/'+role,{params:selection ? {learner:selection} : undefined,signal:lease.signal})
      .then(({data:home})=>{if (lease.current()) setData(home);})
      .catch(()=>{if (lease.current()) setError(true);})
      .finally(lease.finish);
    return lease.cancel;
  },[role,selection,attempt,leaseFor]);
  function selectLearner(id:string) { setData(undefined);setError(false);select(id); }
  function retry() { setError(false);setData(undefined);setAttempt(value=>value+1); }
  const Home = homes[role];
  const overview = role==='owner'||role==='admin';
  const content = <Home data={data} error={error} retry={retry} selection={selection} select={selectLearner}/>;
  const agenda=data?.blocks.agenda?.data as {work?:{title:string;due_date:string;stage:string}[];meetings:{title:string;start:string}[]}|undefined;
  const work=canOpen(user,'/dashboard/tasks')?agenda?.work:null;
  const meetings=canOpen(user,'/dashboard/meetings')?agenda?.meetings:null;
  return <div className="campusHome mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-gradient-to-r from-primary/10 to-card px-5 py-6 sm:px-7">
      <div className="min-w-0">
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">{user?.platform_owner_workspace?'Academixy / Guymhan':user?.school_name}</p>
    <h1 className="text-3xl font-bold tracking-tight">{{student:'My day',teacher:'My day',admin:'Campus today',parent:'My children',owner:'Platform overview',master:'My schools',driver:'My route',staff:'My tasks',developer:'System status'}[role]}<span className="block pt-2 text-base font-normal tracking-normal text-muted-foreground">Welcome back, {name}</span></h1>
      </div>
      <div className="flex flex-wrap gap-2">
        {role==='admin'&&canOpen(user,'/dashboard/reports')&&<Button asChild><Link to="/dashboard/reports">School reports <ArrowRight className="ml-2 size-4"/></Link></Button>}
        {role==='admin'&&!user?.school_test_role_active&&canOpen(user,'/dashboard/settings')&&canAct(user,'settings:school')&&<Button asChild variant="outline"><Link to="/dashboard/settings?tab=school">School settings</Link></Button>}
        {user?.platform_owner_workspace&&canOpen(user,'/dashboard/customers')&&<Button asChild><Link to="/dashboard/customers">View customers <ArrowRight className="ml-2 size-4"/></Link></Button>}
      </div>
    </header>
    {user && <SetupChecklist user={user} />}
    {overview && content}
    {user && !user.school_test_role_active && (user.platform_owner_workspace || user.owner_school_workspace_active) &&
      <RememberWorkspace id={user.id} school={user.owner_school_workspace_active ? Number(user.school_id) : null}
        name={user.owner_school_workspace_active ? user.school_name || 'this campus' : 'Platform Management'} />}
    {user?.school_governance_owner && <nav aria-label="School governance" className="flex flex-wrap gap-3">
      <Button asChild variant="outline"><Link to={canOpen(user,'/dashboard/school-setup')?'/dashboard/school-setup':'/dashboard/settings?tab=setup'}>Set up your school</Link></Button>
      <Button asChild variant="outline"><Link to="/dashboard/settings?tab=approvals">Permissions and deletion approvals</Link></Button>
    </nav>}
    {(!!work?.length||!!meetings?.length)&&<div className="grid gap-3 md:grid-cols-2">
      {!!work?.length&&<Panel title="Next actions"><Entries empty="" rows={work.map(w=>({title:w.title,detail:(w.due_date<(data?.date||'')?'Overdue · ':'Due ')+w.due_date+' · '+w.stage.replace(/_/g,' '),href:'/dashboard/tasks'}))}/></Panel>}
      {!!meetings?.length&&<Panel title="Upcoming meetings"><Entries empty="" rows={meetings.map(m=>({title:m.title,detail:m.start+' SAST',href:'/dashboard/meetings'}))}/></Panel>}
    </div>}
    {!overview && content}
  </div>;
}
