import {Face} from '@/components/dashboard/CampusPictures'
import {defaultCover,subjects} from './courseArt'
import { EmptyState } from '@/components/ui/EmptyState';
import { ModuleMaterials } from './ModuleMaterials';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardList, FileText, Film, ImagePlus, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { fetchPrivateFile, saveDownload } from '@/lib/api';
import { schoolTerminology } from '@/lib/schoolProfile';
import { LearningWorkspace } from '@/pages/ClassLearning';
import { CourseAttendance } from './CourseAttendance';
import { OnlineAssessments } from './OnlineAssessments';
import { TeachingRoster } from './TeachingRoster';
import { CourseGuide } from './CourseGuide';

type Module = { subject_code: string; name: string; credits?: number | null; nqf_level?: number | null; study_period?: string | null };
type Photo = { id: string; url: string; name: string; credit: string };
type Group = { portraits?:number[]; campus_art?:string; occupied?:number; capacity?:number; coordinator?:string; class_code: string; name: string; grade?: string; academic_year?: string; cover?: Photo; modules: Module[] };
type RecordRow = Record<string,string|number|null>;
type Recording = { code: string; title: string; byte_count: number; created_at: string };
type Workspace = {
  educators?:string[];
  modules: Module[]; available_modules: Module[]; can_link: boolean; can_manage: boolean;
  timetable: RecordRow[]; assignments: RecordRow[]; assessments: RecordRow[];
  results: RecordRow[]; online_results: RecordRow[]; attendance: RecordRow[]; recordings: Recording[]; unsplash: boolean;
};

const tabs = [
  ['guide','Subject guide',FileText], ['content','Content',BookOpen], ['timetable','Timetable',CalendarDays], ['live','Live classroom',Video],
  ['assessments','Assessments',ClipboardList], ['assignments','Assignments',FileText],
  ['results','Results',CheckCircle2], ['attendance','Attendance',CalendarDays],
] as const;
type Tab = typeof tabs[number][0];
const field='w-full rounded-lg border bg-background px-3 py-2 text-sm';
const panel='rounded-xl border bg-card p-4 sm:p-6';
const path=(classCode: string)=>'/academics/courses/'+encodeURIComponent(classCode);
const message=(error: unknown)=>error instanceof Error ? error.message : 'The workspace could not complete that action.';

function Credit({photo}: {photo: Photo}) {
  return <span className="text-xs text-muted-foreground">Photo by <a className="underline" href={photo.credit} target="_blank" rel="noreferrer">{photo.name}</a> on{' '}
    <a className="underline" href="https://unsplash.com/?utm_source=academixy&utm_medium=referral" target="_blank" rel="noreferrer">Unsplash</a></span>;
}

export function AcademicCourses() {
  const {user,currentSchoolId}=useAuth();
  return <CourseDirectory key={JSON.stringify([user?.id,user?.role,currentSchoolId,api.getToken()])}/>;
}

function CourseDirectory() {
  const {user}=useAuth();
  const terms=schoolTerminology(user?.school_type);
  const bySubject=['student','teacher'].includes(user?.role??'');
  const directoryLabel=bySubject?terms.subjectPlural:terms.classPlural;
  const [params,setParams]=useSearchParams();
  const classCode=params.get('course')??'';
  const subjectCode=params.get('module')??'';
  const tab: Tab=tabs.find(([key])=>key===params.get('section'))?.[0]??'content';
  const [groups,setGroups]=useState<Group[]>();
  const [filter,setFilter]=useState('');
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  const begin=useRequestLease('academic-directory');
  useEffect(()=>{
    const request=begin('courses');
    void api.get<Group[]>('/academics/courses',{signal:request.signal})
      .then(({data})=>{if(request.current()) {setGroups(data);setError('');}})
      .catch(problem=>{if(request.current())setError(message(problem));});
    return request.cancel;
  },[begin,revision]);
  const group=groups?.find(item=>item.class_code===classCode);
  const update=(course:string, module:string, section:Tab)=>{
    setParams(course?{course,...(module?{module}:{}),section}:{});
  };
  if (classCode && group) {
    return <CourseSpace key={classCode+':'+subjectCode} group={group} subjectCode={subjectCode} tab={tab} indexRefresh={():void=>setRevision(n=>n+1)}
      choose={(module,section)=>update(classCode,module,section)} back={()=>update('','','content')}/>;
  }
  const cards=groups?.flatMap(item=>bySubject && item.modules.length ?
    item.modules.map(m=>({...item,className:item.name,name:m.name,modules:[m]})) : [{...item,className:item.name}]);
  const results=cards?.filter(item=>[item.name,item.className,item.grade,item.academic_year,...item.modules.map(module=>module.name)]
    .join(' ').toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()));
  const grades=new Map<string,NonNullable<typeof results>>();
  for(const row of results??[]){
    const value=String(row.grade??'').trim().replace(/^grade\s*/i,'');
    const grade=value?'Grade '+value:'Grade not set';
    grades.set(grade,[...(grades.get(grade)??[]),row]);
  }
  return <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-8">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{directoryLabel}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Open {directoryLabel.toLowerCase()} to find teaching materials, schedules and work.</p>
      </div>
      {canAct(user,'create:/classes') && <Button variant="outline" asChild><Link to="/dashboard/classes?directory=1">Manage {terms.classPlural.toLowerCase()}</Link></Button>}
    </div>
    <label className="block max-w-md"><span className="sr-only">Search {directoryLabel.toLowerCase()}</span><input type="search"
      className={field} value={filter} placeholder={`Search ${terms.classPlural.toLowerCase()} or ${terms.subjectPlural.toLowerCase()}`} onChange={e=>setFilter(e.target.value)}/></label>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!groups && !error && <p role="status">Loading {directoryLabel.toLowerCase()}…</p>}
    {groups && classCode && !group && <p role="status">That {terms.classSingular.toLowerCase()} is unavailable in this workspace.</p>}
    {results?.length===0 && <EmptyState kind={filter?'search':'content'} title={directoryLabel}
      detail={filter?'No matching results.':`No ${directoryLabel.toLowerCase()} are assigned to you yet.`}
      action={filter?'Clear search':'Refresh'} onAction={()=>filter?setFilter(''):setRevision(n=>n+1)}/>}
    {Array.from(grades).sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true})).map(([grade,rows])=><section key={grade} className="space-y-3"><h2 className="text-xl font-semibold">{grade}</h2>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((item,index)=><article className="relative overflow-hidden rounded-xl border bg-card shadow-sm" key={item.class_code+item.modules[0]?.subject_code}>
        <button type="button" className="block w-full text-left after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={()=>update(item.class_code,bySubject?item.modules[0]?.subject_code??'':'','content')}>
          <img className="aspect-[3/1] w-full bg-[#C9B6F2] object-contain" src={item.cover?.url??distinctCover(rows,index)} alt="" loading="lazy" referrerPolicy="no-referrer"/>
          <span className="flex min-h-11 items-center justify-between gap-3 px-4 pt-3 text-lg font-semibold">
            <span>{item.name}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true"/>
          </span>
        </button>
        <div className="space-y-2 px-4 pb-4">
          <p className="text-sm text-muted-foreground">{[bySubject?item.className:null,item.academic_year,`${item.modules.length} ${(item.modules.length===1?terms.subjectSingular:terms.subjectPlural).toLowerCase()}`].filter(Boolean).join(' · ')}</p>
          {!!item.portraits?.length&&<div aria-label="Class portraits" className="flex items-center -space-x-1.5 [&_img]:h-9 [&_img]:w-9 [&_img]:border-2 [&_img]:border-card">
            {item.portraits.map((animal,i)=><Face key={i} id={animal}/>)}
            {Number(item.occupied)>item.portraits.length&&<small className="pl-4">+{Number(item.occupied)-item.portraits.length}</small>}
          </div>}
          {item.coordinator&&<p className="text-sm">Led by {item.coordinator}</p>}
          {Number(item.capacity)>0&&<div className="text-sm"><span>{item.occupied} of {item.capacity} seats filled</span>
            <progress aria-label="Seats filled" className="block w-full accent-primary" max={Number(item.capacity)} value={Number(item.occupied)}/></div>}
          {item.cover && <div className="relative"><Credit photo={item.cover}/></div>}
          {bySubject && item.modules.length>0 && <button className="relative text-sm underline" onClick={()=>update(item.class_code,'','content')}>Shared class materials</button>}
          {!bySubject&&item.modules.length>0 && <ul className="relative space-y-1 border-t pt-2 text-sm">{item.modules.map((module,i)=><li key={module.subject_code} className="rounded border-l-8" style={{borderColor:["#3bbd83","#e99851","#9381dd","#369bc4"][i%4]}}>
            <button className="w-full rounded px-2 py-1.5 text-left hover:bg-muted" onClick={()=>update(item.class_code,module.subject_code,'content')}>{module.name}</button>
          </li>)}</ul>}
        </div>
      </article>)}
    </div></section>)}
  </main>;
}

function distinctCover(items: Group[],index:number){
  // Preserve explicit cover choices. Vary only neighbouring automatic suggestions.
  let previous=''
  for(let i=0;i<=index;i++){
    const item=items[i]
    const current=item.cover?.url??defaultCover(item)
    previous=(!item.cover&&!item.campus_art&&previous===current)
      ? '/academixy-art/subject-'+subjects.filter(x=>!current.endsWith('-'+x+'.svg'))[i%(subjects.length-1)]+'.svg'
      :current
  }
  return previous
}

function CourseSpace({group,subjectCode,tab,choose,back,indexRefresh}: {
  group: Group; subjectCode: string; tab: Tab; choose: (subject: string, tab: Tab)=>void; back: ()=>void; indexRefresh: ()=>void;
}) {
  const {user}=useAuth();
  const terms=schoolTerminology(user?.school_type);
  const tertiary=user?.school_type==='college'||user?.school_type==='university';
  const endpoint=path(group.class_code);
  const [top,setTop]=useState(64)
  useEffect(()=>{
    const header=document.querySelector<HTMLElement>('[data-workspace-header]')
    if(!header)return
    const measure=()=>setTop(header.offsetHeight)
    const observer=new ResizeObserver(measure)
    measure()
    observer.observe(header)
    return ()=>observer.disconnect()
  },[])
  const [details,setDetails]=useState<Workspace>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const [showCover,setShowCover]=useState(false);
  const [video,setVideo]=useState<{url:string;title:string}>();
  const begin=useRequestLease(group.class_code+':'+subjectCode);
  useEffect(()=>()=>{if(video)URL.revokeObjectURL(video.url);},[video]);
  useEffect(()=>{
    const request=begin('course');
    setError('');
    void api.get<Workspace>(endpoint+'?'+new URLSearchParams({subject_code:subjectCode}),{signal:request.signal})
      .then(({data})=>{if(request.current())setDetails(data);})
      .catch(problem=>{if(request.current())setError(message(problem));});
    return request.cancel;
  },[begin,endpoint,subjectCode,revision,tab]);
  async function action(work: (signal:AbortSignal)=>Promise<void>) {
    if (busy) return;
    const request=begin('action');
    setBusy(true);setError('');setNotice('');
    try {await work(request.signal);}
    catch(problem){if(request.current())setError(message(problem));}
    finally {if(request.current())setBusy(false);request.finish();}
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget;
    const body=new FormData(form);
    body.set('subject_code',subjectCode);
    void action(async signal=>{
      await api.post(endpoint+'/recording',body,{signal});
      if (signal.aborted) return;
      form.reset();
      setNotice('Recording published to this class.');
      setRevision(n=>n+1);
    });
  }
  const module=(details?.modules??group.modules).find(item=>item.subject_code===subjectCode);
  const recordings=(preview:boolean)=>details&&<section className={panel+' space-y-4'}>
        <h2 className="flex items-center gap-2 text-xl font-semibold"><Film className="h-5 w-5"/>Lesson recordings</h2>
        {details.recordings.length===0 && <p className="text-sm text-muted-foreground">No recordings have been published here.</p>}
        <ul className="divide-y">{details.recordings.map(item=><li key={item.code} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span>{item.title}</span><div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={()=>void action(async signal=>{
              const blob=await fetchPrivateFile('/academics/recordings/'+item.code,'video/mp4',signal);
              if (!signal.aborted)setVideo({url:URL.createObjectURL(blob),title:item.title});
            })}>Watch</Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={()=>void action(async signal=>{
              const blob=await fetchPrivateFile('/academics/recordings/'+item.code,'video/mp4',signal);
              if (!signal.aborted)saveDownload(blob,'lesson-recording.mp4');
            })}>Download</Button>
          </div>
        </li>)}</ul>
        {video&&<div className="space-y-2"><div className="flex justify-between gap-2"><h3>{video.title}</h3><Button variant="outline" onClick={()=>setVideo(undefined)}>Close recording</Button></div>
          <video className="max-h-[65vh] w-full rounded-lg bg-black" controls src={video.url} aria-label={video.title}/></div>}
        {details.can_manage && !preview && <form onSubmit={upload} className="grid items-end gap-3 border-t pt-4 md:grid-cols-3">
          <label className="space-y-1"><span>Recording title</span><input className={field} required name="title" maxLength={120}/></label>
          <label className="space-y-1"><span>MP4 recording</span><input className={field} required type="file" name="recording" accept="video/mp4,.mp4"/></label>
          <Button disabled={busy}>Publish recording</Button>
        </form>}
      </section>;
  const assignmentParams=new URLSearchParams({class_code:group.class_code,...(subjectCode?{subject_code:subjectCode}:{})});
  return <main className="mx-auto max-w-7xl space-y-5 px-4 pb-10 pt-6 sm:px-8">
    <nav aria-label="Class sections" style={{top}} className="sticky z-20 flex gap-1 overflow-x-auto rounded-xl border bg-card p-1.5">
      {tabs.map(([key,label,Icon])=><button key={key} aria-current={tab===key?'page':undefined} onClick={()=>choose(subjectCode,key)}
        className={'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium '+(tab===key?'bg-primary text-primary-foreground':'text-muted-foreground hover:bg-muted')}>
        <Icon className="h-4 w-4" aria-hidden="true"/>{label}
      </button>)}
    </nav>
    <div data-module-hero className="group relative isolate overflow-hidden rounded-2xl bg-[#C9B6F2]">
      <div className={'relative h-72 sm:h-[360px] '+(!group.cover?'bg-[#bbead2]':'')}>
        {group.cover&&<img aria-hidden="true" src={group.cover.url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl motion-safe:transition-transform motion-safe:group-hover:-translate-x-2" referrerPolicy="no-referrer"/>}
        <img src={group.cover?.url??defaultCover(group,module?.name)} alt="" className={'absolute inset-0 h-full w-full object-contain p-5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.06] motion-safe:group-hover:rotate-[0.5deg] '+(!group.cover?'pt-14 md:pl-[50%] md:pt-5':'')} referrerPolicy="no-referrer"/>
        {!group.cover&&<div className="absolute inset-y-16 left-7 hidden w-[44%] flex-col justify-center overflow-auto text-[#17322c] md:flex">
          <strong className="break-words text-3xl font-bold">{module?.name??group.name}</strong>
          <p>{[module?.study_period,details?.educators?.join(', ')].filter(Boolean).join(' / ')}</p>
        </div>}
        <button className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-sm text-white" onClick={back}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true"/>{['student','teacher'].includes(user?.role??'')?terms.subjectPlural:terms.classPlural}
        </button>
      </div>
      <div className="relative flex flex-wrap items-end justify-between gap-2 bg-black/85 p-4 text-white">
        <div><h1 className={group.cover?"text-2xl font-semibold":"text-2xl font-semibold md:sr-only"}>{module?.name??group.name}</h1>
        <p className="text-sm">{[group.grade,module?.subject_code??group.class_code,module&&group.name,details?.educators?.join(', '),module?.study_period,module?.credits!=null&&module.credits+' credits',module?.nqf_level&&'NQF '+module.nqf_level].filter(Boolean).join(' · ')}</p></div>
        {group.cover&&<span className="[&>span]:text-white"><Credit photo={group.cover}/></span>}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      {user?.role!=='student'&&      <label className="flex grow flex-wrap items-center gap-2 sm:grow-0">{terms.subjectSingular}
        <select className={field+' max-w-64'} value={subjectCode} onChange={event=>choose(event.target.value,tab)}>
          <option value="">All {terms.subjectPlural.toLowerCase()}</option>
          {(details?.modules??group.modules).map(item=><option key={item.subject_code} value={item.subject_code}>{item.name}</option>)}
        </select>
      </label>}
      {details?.can_manage && <Button variant="outline" onClick={()=>setShowCover(v=>!v)}><ImagePlus className="h-4 w-4"/>Class image</Button>}

    </div>
    {details?.can_manage&&canAct(user,'teaching:roster')&&<TeachingRoster classCode={group.class_code} subjectCode={subjectCode}/>}
    {showCover && details && <CoverPicker endpoint={endpoint} enabled={details.unsplash} title={group.name} onSaved={()=>{
      setShowCover(false);indexRefresh();setNotice('Class image saved.');
    }}/>}
    {details?.can_link && tab==='content' && <details className={panel}>
      <summary className="cursor-pointer font-medium">Manage {terms.subjectPlural.toLowerCase()}</summary>
      <ModuleMapping terms={terms} tertiary={tertiary} modules={details.modules} available={details.available_modules} onSave={input=>void action(async signal=>{
        await api.post(endpoint+'/module',input,{signal});
        if(!signal.aborted){setRevision(n=>n+1);indexRefresh();setNotice(`${terms.subjectSingular} saved.`);}
      })} busy={busy}/>
      {canOpen(user,'/dashboard/subjects')&&<Link className="inline-block pt-3 text-sm text-primary underline" to="/dashboard/subjects">Manage the {terms.subjectSingular.toLowerCase()} catalogue</Link>}
    </details>}

    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {!details && !error && <p role="status">Loading workspace…</p>}
    {details && <>
      {tab==='content'&&subjectCode&&<ModuleMaterials endpoint={endpoint+'/materials'} code={subjectCode}>{recordings}</ModuleMaterials>}
      {(tab==='content'||tab==='live') && (tab==='content'||canOpen(user,'/dashboard/classroom')) &&
        <LearningWorkspace key={tab+':'+subjectCode} scope={group.class_code+':'+subjectCode+':'+tab}
          classCode={group.class_code} subjectCode={subjectCode} panel={tab} canManage={details.can_manage}/>}
      {tab==='live' && !canOpen(user,'/dashboard/classroom') && <p className={panel}>Live lessons are unavailable to this account.</p>}
      {tab==='content'&&!subjectCode&&recordings(false)}
      {tab==='assessments'&&<OnlineAssessments classCode={group.class_code} subjectCode={subjectCode} canManage={details.can_manage}/>}
      {tab==='assignments'&&canOpen(user,'/dashboard/assignments')&&<Button variant="outline" asChild><Link to={'/dashboard/assignments?'+assignmentParams}>Open assignments for this {terms.classSingular.toLowerCase()}</Link></Button>}
      {tab==='attendance'&&subjectCode&&<p className="text-sm text-muted-foreground">These attendance records cover the whole {terms.classSingular.toLowerCase()}.</p>}
      {tab==='attendance'&&details.can_manage&&canAct(user,'create:/attendance')&&
        <CourseAttendance classCode={group.class_code} onSaved={():void=>setRevision(n=>n+1)}/>}
      {tab==='timetable'&&<WeekGrid rows={details.timetable} download={(year,term)=>void action(async signal=>{
        const file=await fetchPrivateFile(endpoint+'?format=timetable-pdf&year='+encodeURIComponent(year)+'&term='+encodeURIComponent(term),'application/pdf',signal);
        if(!signal.aborted)saveDownload(file,'timetable.pdf');
      })}/>}
      {tab==='timetable'&&subjectCode&&details.can_manage&&user?.role==='teacher'&&canAct(user,'create:/assignments')&&
        <form className={panel+' flex flex-wrap items-end gap-3'} onSubmit={event=>{
          event.preventDefault();
          const body=Object.fromEntries(new FormData(event.currentTarget));
          void action(async signal=>{
            await api.post(endpoint+'/time',{...body,subject_code:subjectCode},{signal});
            if(!signal.aborted){setRevision(n=>n+1);setNotice('Class time saved.');}
          });
        }}>
          <label>Day<select className={field} name="day_of_week">{week.map(day=><option key={day} value={day}>{day}</option>)}</select></label>
          <label>Start<input className={field} type="time" name="start_time" required/></label>
          <label>End<input className={field} type="time" name="end_time" required/></label>
          <label>Room or Online<input className={field} name="room" required maxLength={50}/></label>
          <label>Year<input className={field} name="academic_year" type="number" min="2000" max="2100" required defaultValue={new Date().getFullYear()}/></label>
          <label>{tertiary?'Semester':'Term'}<select className={field} name="term">{(tertiary?[1,2]:[1,2,3,4]).map(n=><option key={n}>{n}</option>)}</select></label>
          <Button disabled={busy}>Add class time</Button>
        </form>}
      {tab==='timetable'&&canOpen(user,'/dashboard/timetable')&&details.can_manage&&<Button variant="outline" asChild><Link to={'/dashboard/timetable?'+assignmentParams}>Manage timetable</Link></Button>}
      {tab==='assessments'&&canOpen(user,'/dashboard/exams')&&details.can_manage&&<Button variant="outline" asChild><Link to={'/dashboard/exams?'+assignmentParams}>Manage scheduled assessments</Link></Button>}
      {tab==='results'&&canOpen(user,'/dashboard/grades')&&details.can_manage&&<Button variant="outline" asChild><Link to={'/dashboard/grades?'+assignmentParams}>Open gradebook</Link></Button>}
      {tab==='results' && <WorkspaceTable refresh={()=>setRevision(n=>n+1)} tab="online_results" rows={details.online_results}/>}
      {tab==='guide' && (!module?<p>Choose a {terms.subjectSingular.toLowerCase()} above to open its guide.</p>:
        <CourseGuide endpoint={endpoint+'/guide'} code={subjectCode}/>)}
      {tab!=='timetable' && tab!=='guide' && tab!=='content' && tab!=='live' && <WorkspaceTable refresh={()=>setRevision(n=>n+1)} tab={tab} rows={details[tab]}/>}
    </>}
  </main>;
}

const columns = {
  online_results:[['student','Learner'],['title','Online assessment'],['subject','Subject / module'],['marks','Marks'],['max_marks','Maximum'],['status','Status']],
  timetable:[['day_of_week','Day'],['start_time','Starts'],['end_time','Ends'],['subject','Subject / module'],['room','Room'],['term','Term']],
  assessments:[['name','Scheduled assessment'],['subject','Subject / module'],['date','Date'],['total_marks','Maximum'],['status','Status']],
  assignments:[['title','Assignment'],['subject','Subject / module'],['due_date','Due date'],['total_marks','Maximum'],['status','Status']],
  results:[['student','Learner'],['subject','Subject / module'],['exam','Assessment'],['marks_obtained','Marks'],['percentage','Percentage']],
  attendance:[['student','Learner'],['date','Date'],['status','Status'],['period','Period']],
} as const;

const week=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
function WeekGrid({rows,download}:{rows:RecordRow[];download:(year:string,term:string)=>void}){
  const periods=Array.from(new Set(rows.map(row=>row.academic_year+' · Period '+row.term))).sort();
  const [selected,setSelected]=useState('');
  const period=periods.includes(selected)?selected:periods[0];
  const slots=rows.filter(row=>row.academic_year+' · Period '+row.term===period);
  const [day,setDay]=useState('');
  const active=day||String(slots[0]?.day_of_week??'monday');
  if(!rows.length)return <p>No timetable entries available yet.</p>;
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <select className={field+' max-w-64'} aria-label="Academic period" value={period} onChange={e=>{setSelected(e.target.value);setDay('');}}>
        {periods.map(p=><option key={p}>{p}</option>)}</select>
      <Button variant="outline" onClick={()=>download(String(slots[0].academic_year),String(slots[0].term))}>Download timetable PDF</Button>
      <select className={field+' capitalize lg:hidden'} aria-label="Day to display" value={active} onChange={e=>setDay(e.target.value)}>
        {week.map(d=><option key={d}>{d}</option>)}</select>
    </div>
    <div className="grid gap-2 lg:grid-cols-7">{week.map(d=><div key={d} className={'min-w-0 rounded-xl border p-2 '+(d===active?'':'hidden lg:block')}>
      <h3 className="mb-2 font-semibold capitalize">{d}</h3>
      {slots.filter(row=>row.day_of_week===d).map((row,i)=><div key={i} className="mb-2 break-words rounded-lg bg-muted p-2 text-sm">
        <strong>{String(row.start_time).slice(0,5)} – {String(row.end_time).slice(0,5)}</strong>
        <p>{row.subject}</p><p>{row.room}</p></div>)}
      {!slots.some(row=>row.day_of_week===d)&&<p className="text-xs text-muted-foreground">No classes</p>}
    </div>)}</div>
  </section>;
}

function displayValue(key:string,value:RecordRow[string]) {
  if(value==null) return '—';
  const raw=String(value);
  if(key==='status'||key==='period') return raw.replace(/_/g,' ').replace(/^./,first=>first.toUpperCase());
  if(key==='date'||key==='due_date') return raw.replace(/^(\d{4})-(\d{2})-(\d{2})/,'$3/$2/$1');
  return raw;
}

function WorkspaceTable({tab,rows,refresh}: {refresh:()=>void;tab:keyof typeof columns;rows:RecordRow[]}) {
  return <section className={panel+' space-y-4'}>
    <h2 className="text-xl font-semibold">{tab==='assessments'?'Scheduled assessments':tab==='online_results'?'Online assessment results':tabs.find(([key])=>key===tab)?.[1]}</h2>
    {!rows.length?<EmptyState kind={tab==="online_results"?"results":tab} title="Nothing here yet" detail="No records to display." action="Refresh" onAction={refresh}/>:<div className="overflow-auto">
      <table className="w-full text-left text-sm"><thead className="border-b text-muted-foreground">
        <tr>{columns[tab].map(([key,label])=><th className="px-3 py-2" scope="col" key={key}>{label}</th>)}</tr>
      </thead><tbody>{rows.map((row,index)=><tr className="border-b last:border-0" key={index}>
        {columns[tab].map(([key])=><td className="px-3 py-2" key={key}>{displayValue(key,row[key])}</td>)}
      </tr>)}</tbody></table>
    </div>}
  </section>;
}

function ModuleMapping({terms,tertiary,modules,available,busy,onSave}: {terms:ReturnType<typeof schoolTerminology>;tertiary:boolean;modules:Module[];available:Module[];busy:boolean;onSave:(input:unknown)=>void}) {
  const [selected,setSelected]=useState('');
  const current=modules.find(item=>item.subject_code===selected);
  return <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={e=>{
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    onSave({subject_code:selected,credits:form.get('credits')?Number(form.get('credits')):null,
      nqf_level:form.get('level')?Number(form.get('level')):null,study_period:String(form.get('period')??'')||null});
  }}>
    <label>{terms.subjectSingular}<select className={field} required value={selected} onChange={e=>setSelected(e.target.value)}>
      <option value="">Choose {terms.subjectSingular.toLowerCase()}</option>
      {available.map(item=><option key={item.subject_code} value={item.subject_code}>{item.name}</option>)}
    </select></label>
    {tertiary&&<div className="flex flex-wrap gap-3" key={selected}>
      <label className="w-24">Credits<input className={field} type="number" name="credits" min="0" max="360" defaultValue={current?.credits??''}/></label>
      <label className="w-24">NQF level<input className={field} type="number" name="level" min="1" max="10" defaultValue={current?.nqf_level??''}/></label>
      <label>Study period<input className={field} name="period" maxLength={40} defaultValue={current?.study_period??''}/></label>
    </div>}
    <Button disabled={busy||!selected}>Save {terms.subjectSingular.toLowerCase()}</Button>
  </form>;
}

function CoverPicker({endpoint,enabled,title,onSaved}: {endpoint:string;enabled:boolean;title:string;onSaved:()=>void}) {
  const [query,setQuery]=useState(title);
  const [photos,setPhotos]=useState<Photo[]>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const begin=useRequestLease(endpoint);
  async function work(action:(signal:AbortSignal)=>Promise<void>) {
    if (busy) return;
    const request=begin('cover');
    setBusy(true);setError('');
    try{await action(request.signal);}catch(problem){if(request.current())setError(message(problem));}
    finally{if(request.current())setBusy(false);request.finish();}
  }
  const save=(id:string|null):void=>void work(async signal=>{
    await api.put(endpoint+'/cover',{id},{signal});
    if (!signal.aborted)onSaved();
  });
  return <section className={panel+' space-y-3'}>
    <h2 className="font-semibold">Class image</h2>
    <Button variant="outline" disabled={busy} onClick={()=>save(null)}>Use default image</Button>
    {enabled?<form className="flex flex-wrap items-end gap-2" onSubmit={event=>{
      event.preventDefault();
      void work(async signal=>{
        const response=await api.get<Photo[]>(endpoint+'/cover-search?'+new URLSearchParams({query:query.trim()}),{signal});
        if (!signal.aborted)setPhotos(response.data);
      });
    }}><label className="grow">Search Unsplash<input className={field} value={query} onChange={e=>setQuery(e.target.value)} minLength={2} maxLength={90} required/></label>
      <Button disabled={busy}>Search</Button></form>:<p className="text-sm text-muted-foreground">Unsplash search is unavailable in this workspace.</p>}
    {error&&<p className="text-destructive" role="alert">{error}</p>}
    {photos?.length===0&&<p>No results found.</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      {photos?.map(photo=><div key={photo.id} className="space-y-2 overflow-hidden rounded-lg border p-2">
        <img src={photo.url} alt="" className="aspect-video w-full rounded object-cover" loading="lazy" referrerPolicy="no-referrer"/>
        <Credit photo={photo}/><Button className="w-full" variant="outline" disabled={busy} onClick={()=>save(photo.id)}>Use this image</Button>
      </div>)}
    </div>
  </section>;
}
