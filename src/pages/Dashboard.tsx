import {useEffect,useMemo,useState,type ComponentType} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,BookOpen,CalendarDays,CheckCircle2,ClipboardCheck,FileText,GraduationCap,Library,School,SquareCheckBig,Users,UserRoundCheck} from 'lucide-react';
import {DashboardLayout} from '@/components/dashboard/DashboardLayout';
import {Card,CardContent,CardDescription,CardHeader,CardTitle} from '@/components/ui/card';
import {Progress} from '@/components/ui/progress';
import {Badge} from '@/components/ui/badge';
import {useAuth} from '@/contexts/AuthContext';
import {rowsFrom,type Row} from '@/components/core/resourceRows';
import api from '@/lib/api';
import {useRequestLease} from '@/hooks/useRequestLease';
import {schoolTerminology} from '@/lib/schoolProfile';

type CoreSummary={counts:Record<string,number>;by_grade:{grade:string|null;students:number|string}[];attendance_by_day:{date:string;present:number|string;total:number|string}[];average_grade:number|null;scope:string;generated_at:string};
type Metric={key:string;label:string;value:number|string;description:string;icon:ComponentType<{className?:string}>;href?:string};
const leadershipRoles=new Set(['admin','master','developer','owner','teacher']);

export default function Dashboard(){
  const{user,currentSchoolId,currentViewRole}=useAuth();const token=api.getToken();
  const scope=JSON.stringify([user?.id,user?.role,currentSchoolId,currentViewRole,token]);
  return user&&token?<ScopedDashboard key={scope} scope={scope} token={token}/>:null;
}

function ScopedDashboard({scope,token}:{scope:string;token:string}){
  const{user,currentSchoolId,availableSchools,switchSchool}=useAuth();
  const[summary,setSummary]=useState<CoreSummary|null>(null);const[records,setRecords]=useState<Row[]>([]);
  const[error,setError]=useState('');const[loading,setLoading]=useState(true);const begin=useRequestLease(scope);
  const role=user?.role??'';const terms=schoolTerminology(user?.school_type);
  const schoolName=availableSchools.find(s=>s.id===currentSchoolId)?.name??`School ${currentSchoolId}`;

  useEffect(()=>{
    const lease=begin();setSummary(null);setRecords([]);setError('');setLoading(true);
    async function load(){try{
      if(leadershipRoles.has(role)){
        const response=await api.get<CoreSummary>('/reports/core',{signal:lease.signal});
        if(lease.current()&&api.getToken()===token)setSummary(response.data);
      }else{
        const path=role==='staff'?'/tasks':role==='driver'?'/drivers':'/students';
        const response=await api.get(`${path}?limit=100`,{signal:lease.signal});
        if(lease.current()&&api.getToken()===token)setRecords(rowsFrom(response));
      }
    }catch(problem){if(lease.current()&&api.getToken()===token)setError(problem instanceof Error?problem.message:'Unable to load dashboard');}
    finally{if(lease.current())setLoading(false);lease.finish();}}
    void load();return()=>lease.cancel();
  },[begin,role,token]);

  const metrics=useMemo<Metric[]>(()=>{
    if(summary){const counts=summary.counts;return[
      {key:'students',label:terms.learnerPlural,value:counts.students??0,description:role==='teacher'?'In your assigned classes':'Active across this school',icon:GraduationCap,href:'/dashboard/students'},
      {key:'teachers',label:'Teachers',value:counts.teachers??0,description:'Teaching team',icon:Users,href:'/dashboard/teachers'},
      {key:'classes',label:terms.classPlural,value:counts.classes??0,description:role==='teacher'?'Within your scope':'Active learning groups',icon:School,href:'/dashboard/classes'},
      {key:'assignments',label:'Assignments',value:counts.assignments??0,description:'Recorded learning activities',icon:FileText,href:'/dashboard/assignments'},
    ];}
    if(role==='staff'){
      const completed=records.filter(row=>['done','completed','closed'].includes(String(row.status??'').toLowerCase())).length;
      return[
        {key:'tasks',label:'Visible tasks',value:records.length,description:'Assigned or available to you',icon:SquareCheckBig,href:'/dashboard/tasks'},
        {key:'completed',label:'Completed',value:completed,description:'Finished tasks in this view',icon:CheckCircle2,href:'/dashboard/tasks'},
        {key:'open',label:'Still open',value:Math.max(0,records.length-completed),description:'Tasks needing attention',icon:ClipboardCheck,href:'/dashboard/tasks'},
      ];
    }
    if(role==='driver')return[{key:'drivers',label:'Driver profiles',value:records.length,description:'Profiles available to your account',icon:UserRoundCheck,href:'/dashboard/driver-profile'}];
    return[{key:'linked',label:`Linked ${terms.learnerPlural.toLowerCase()}`,value:records.length,description:role==='parent'?'Learners connected to your account':'Your learner record',icon:GraduationCap,href:'/dashboard/students'}];
  },[records,role,summary,terms]);

  const latestAttendance=summary?.attendance_by_day.at(-1);
  const attendanceRate=latestAttendance&&Number(latestAttendance.total)>0?Math.round(Number(latestAttendance.present)/Number(latestAttendance.total)*100):null;
  const gradeTotal=summary?.by_grade.reduce((total,row)=>total+Number(row.students),0)??0;
  const quickLinks:[string,string,ComponentType<{className?:string}>][]=role==='driver'?[['My driver profile','driver-profile',UserRoundCheck]]:
    role==='staff'?[['My profile','staff-profile',UserRoundCheck],['Tasks','tasks',SquareCheckBig],['Library','library',Library],['Transport','transport',School],['Settings','settings',School]]:
    role==='student'||role==='parent'?[[terms.learnerPlural,'students',GraduationCap],['Assignments','assignments',FileText],['Attendance','attendance',ClipboardCheck],['Grades','grades',BookOpen],['Events','events',CalendarDays],['Settings','settings',School]]:
    [[terms.learnerPlural,'students',GraduationCap],[terms.classPlural,'classes',School],['Assignments','assignments',FileText],['Attendance','attendance',ClipboardCheck],['Grades','grades',BookOpen],['Events','events',CalendarDays],['Library','library',Library],['Settings','settings',School]];

  return <DashboardLayout><div className="space-y-6">
    <section className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/15 via-background to-secondary/20 p-6 shadow-sm md:p-8">
      <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/10 blur-3xl" aria-hidden="true"/>
      <div className="relative flex flex-wrap items-start justify-between gap-5">
        <div className="space-y-3"><Badge variant="secondary" className="capitalize">{role.replace(/_/g,' ')}</Badge><div><h1 className="text-3xl font-bold tracking-tight md:text-4xl">Welcome back, {user?.first_name}</h1><p className="mt-2 max-w-2xl text-muted-foreground">Here is the current picture for <span className="font-medium text-foreground">{schoolName}</span>. Figures are drawn from records your account is allowed to see.</p></div><p className="text-sm text-muted-foreground">{new Intl.DateTimeFormat(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date())}</p></div>
        {availableSchools.length>1&&<label className="space-y-1 text-sm font-medium"><span>Current school</span><select aria-label="Current school" className="block min-w-56 rounded-md border bg-background p-2.5" value={currentSchoolId} onChange={event=>void switchSchool(Number(event.target.value))}>{availableSchools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      </div>
    </section>

    {loading&&<div role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0,1,2,3].map(item=><div key={item} className="h-36 animate-pulse rounded-xl border bg-muted/50"/>)}</div>}
    {error&&<Card className="border-destructive/40"><CardContent className="pt-6"><p role="alert" className="font-medium text-destructive">Dashboard figures could not be loaded.</p><p className="mt-1 text-sm text-muted-foreground">{error}</p></CardContent></Card>}
    {!loading&&!error&&<section aria-labelledby="dashboard-overview"><div className="mb-3 flex items-end justify-between"><div><h2 id="dashboard-overview" className="text-xl font-semibold">Your overview</h2><p className="text-sm text-muted-foreground">{summary?.scope??'Your authorized records'}</p></div>{summary?.generated_at&&<span className="text-xs text-muted-foreground">Updated {new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}).format(new Date(summary.generated_at))}</span>}</div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(metric=>{const Icon=metric.icon;const content=<Card className="h-full transition hover:-translate-y-0.5 hover:shadow-md"><CardHeader className="flex-row items-start justify-between space-y-0 pb-3"><div><CardDescription>{metric.label}</CardDescription><CardTitle className="mt-2 text-3xl">{metric.value}</CardTitle></div><span className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon className="h-5 w-5"/></span></CardHeader><CardContent><p className="text-sm text-muted-foreground">{metric.description}</p></CardContent></Card>;return metric.href?<Link key={metric.key} to={metric.href} className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{content}</Link>:<div key={metric.key}>{content}</div>;})}</div></section>}

    {summary&&!error&&<section className="grid gap-4 lg:grid-cols-3" aria-label="Academic snapshot">
      <Card><CardHeader><CardTitle>Latest attendance</CardTitle><CardDescription>{latestAttendance?new Intl.DateTimeFormat().format(new Date(`${latestAttendance.date}T00:00:00`)):'No attendance has been recorded'}</CardDescription></CardHeader><CardContent>{attendanceRate===null?<p className="text-sm text-muted-foreground">Start recording attendance to see a live rate here.</p>:<div className="space-y-3"><div className="flex items-end justify-between"><strong className="text-3xl">{attendanceRate}%</strong><span className="text-sm text-muted-foreground">{Number(latestAttendance?.present)}/{Number(latestAttendance?.total)} present</span></div><Progress value={attendanceRate} aria-label={`Latest attendance ${attendanceRate}%`}/></div>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Average recorded grade</CardTitle><CardDescription>Across results available to your role</CardDescription></CardHeader><CardContent>{summary.average_grade===null?<p className="text-sm text-muted-foreground">No marks have been recorded yet.</p>:<div className="space-y-3"><strong className="text-3xl">{summary.average_grade}%</strong><Progress value={Math.min(100,Math.max(0,summary.average_grade))} aria-label={`Average recorded grade ${summary.average_grade}%`}/></div>}</CardContent></Card>
      <Card><CardHeader><CardTitle>{terms.learnerPlural} by grade</CardTitle><CardDescription>Distribution of active records</CardDescription></CardHeader><CardContent className="space-y-3">{summary.by_grade.length===0?<p className="text-sm text-muted-foreground">No grade placement data is available.</p>:summary.by_grade.slice(0,6).map(row=>{const value=Number(row.students);const percentage=gradeTotal?Math.round(value/gradeTotal*100):0;return <div key={row.grade??'unassigned'}><div className="mb-1 flex justify-between text-sm"><span>{row.grade||'Unassigned'}</span><span>{value}</span></div><Progress value={percentage} aria-label={`${row.grade||'Unassigned'} ${value} learners`}/></div>;})}</CardContent></Card>
    </section>}

    <section aria-labelledby="quick-actions"><h2 id="quick-actions" className="mb-3 text-xl font-semibold">Quick actions</h2><nav className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{quickLinks.map(([title,path,Icon])=><Link key={path} className="group flex items-center gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:bg-muted/40" to={`/dashboard/${path}`}><span className="rounded-lg bg-muted p-2 text-primary"><Icon className="h-5 w-5"/></span><span className="font-medium">{title}</span><ArrowRight className="ml-auto h-4 w-4 text-muted-foreground transition group-hover:translate-x-1"/></Link>)}</nav></section>

    {records.length>0&&<Card><CardHeader><CardTitle>{role==='staff'?'Recent tasks':role==='driver'?'Available driver profile':'Linked records'}</CardTitle><CardDescription>A preview of records available to this account</CardDescription></CardHeader><CardContent><ul className="divide-y">{records.slice(0,5).map(row=><li className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0" key={String(row.id)}><span>{String(row.title??`${row.first_name??''} ${row.last_name??''}`)}</span>{(row.status||row.class_name)&&<Badge variant="outline">{String(row.status??row.class_name)}</Badge>}</li>)}</ul></CardContent></Card>}
  </div></DashboardLayout>;
}
