import {useEffect,useState,type ReactNode} from 'react'
import {usesCourseWorkspace} from '@/lib/schoolProfile'
import {Link} from 'react-router-dom'
import {Face,picture} from '@/components/dashboard/CampusPictures'
import {useAuth} from '@/contexts/AuthContext'
import {canAct,canOpen} from '@/config/navigationAccess'
import {Button} from '@/components/ui/button'
import api from '@/lib/api'
import type {Row} from './resourceRows'
import './collections.css'

type Props={rows:Row[];actions:(row:Row)=>ReactNode}
const text=(v:unknown)=>String(v??'').replace(/_/g,' ')
const name=(r:Row)=>[r.first_name,r.last_name].filter(Boolean).join(' ')
const person=(r:Row)=>String(r.student_id??r.id)
const face=(r:Row)=><Face id={Number(person(r))||0}/>
const art=(id:string)=><img className="collectionArt" alt="" src={picture(id)}/>
function group(rows:Row[],key:(r:Row)=>string){
 const groups=new Map<string,Row[]>()
 for(const r of rows){const k=key(r);if(!groups.has(k))groups.set(k,[]);groups.get(k)!.push(r)}
 return [...groups]
}
function expand(title:ReactNode,body:ReactNode,r:Row,actions:Props['actions']){
 return <details key={String(r.id)} className="collectionItem">
   <summary data-phase-action>{title}</summary>
   <div className="space-y-2 py-2">{body}<div className="flex flex-wrap gap-2">{actions(r)}</div></div>
 </details>
}
export function AdmissionsBoard({rows,actions}:Props){
 const steps=[['New','pending','under_review'],['Meeting','interview_scheduled'],['Offer','accepted'],['Joined','enrolled'],['Waiting list','waitlisted'],['Not accepted','rejected']]
 const other=rows.filter(r=>!steps.some(([, ...states])=>states.includes(String(r.status))))
 if(other.length)steps.push(['Review',...other.map(r=>String(r.status))])
 return <div className="admissionFlow">{steps.map(([label,...states])=>{
  const people=rows.filter(r=>states.includes(String(r.status)))
  return <section key={label}><h2>{label} ({people.length})</h2>
  {people.map(r=>expand(<>{face(r)}{name(r)}</>,<><p>{text(r.status)}</p><p>{text(r.grade_applying)}</p></>,r,actions))}
  </section>
 })}</div>
}
export function ActivityStory({rows}:Props){
 const [who,filter]=useState('')
 const actor=(r:Row)=>text(r.user_name)||'System'
 const choices=group(rows,actor)
 return <div><label>Filter by person <select className="rounded-xl bg-card px-3" value={who} onChange={e=>filter(e.target.value)}>
 <option value="">All people on this page</option>{choices.map(([key])=><option key={key}>{key}</option>)}</select></label>
 {rows.filter(r=>!who||actor(r)===who).map((r,i)=><article className="storyLine" key={i}>
 <Face id={Number(r.user_id)||actor(r).length}/><div><strong>{actor(r)}</strong> {text(r.action_label||r.action||'recorded a change').toLowerCase()}
 {Boolean(r.entity_label) && !text(r.action_label).toLowerCase().includes(text(r.entity_label).toLowerCase()) && r.entity_label!=='Type unavailable' ? ' '+text(r.entity_label).toLowerCase():null}
 {r.record!=null && <details><summary>Record details</summary><p>{text(r.entity_label)} #{String(r.record)}</p></details>}
 <p className="text-sm">{text(r.created_at).slice(0,16).replace('T',' ')}</p></div></article>)}</div>
}
export function HealthAlerts({rows,actions}:Props){
 return <div className="collectionGrid">{rows.map(r=>expand(<>{face(r)}<strong>{text(r.student_name)}</strong>
 <span>{text(r.record_type)}</span><span className="block underline">Open care plan</span></>,<>
 <p>{text(r.record_date)} &middot; {text(r.description)}</p>
 {['treatment','medication','notes'].map(k=>r[k]?<p key={k}><b className="capitalize">{k}</b> {text(r[k])}</p>:null)}
 {!r.treatment&&!r.medication&&!r.notes&&<p>No instructions recorded. Contact the school office.</p>}</>,r,actions))}</div>
}
export function Timeline({rows,actions}:Props){
 const [selected,pick]=useState('')
 const people=group(rows,person)
 const current=people.find(([id])=>id===selected)
 return <div><div className="flex flex-wrap gap-3">{people.map(([id,[r]])=>
  <button data-phase-action className="collectionItem" key={id} aria-pressed={selected===id} onClick={()=>pick(id===selected?'':id)}>{face(r)}{text(r.student_name)||'Learner'}</button>)}</div>
 {current?<ol className="ml-4 border-l-4 border-primary pl-4">{[...current[1]].sort((a,b)=>text(b.incident_date).localeCompare(text(a.incident_date))).map(r=>
 <li key={String(r.id)} className="my-3 rounded-xl bg-card p-4"><time>{text(r.incident_date)}</time>
 <h3>{text(r.category||r.incident_type)}</h3><p>{text(r.description)}</p><p>{text(r.action_taken)}</p>
 <div className="flex flex-wrap gap-2">{actions(r)}</div></li>)}</ol>:<p className="mt-4">Choose one learner to open their private timeline.</p>}</div>
}
function days(date:unknown){
 const today=new Date(Date.now()+7200000).toISOString().slice(0,10)
 return Math.ceil((Date.parse(String(date).slice(0,10))-Date.parse(today))/86400000)
}
export function OpportunityCards({rows,actions}:Props){
 return <div className="collectionGrid">{rows.map((r,i)=>{
 const d=days(r.closes_at)
 return expand(<>{art(['subject-code','subject-art','subject-business','subject-science'][i%4])}<strong>{text(r.title)}</strong>
 <span>{Number.isFinite(d)?d<0?'Closed':d===0?'Closes today':d+' days left':'No closing date'} &middot; {text(r.status)}</span></>,<><p>{text(r.description)}</p><p>{text(r.eligibility)}</p></>,r,actions)
 })}</div>
}
export function AlumniYears({rows,actions}:Props){
 const {user}=useAuth()
 function invite(year:string){
   const school=user?.school_name||'our school'
   const message=`Class of ${year}\n\nYou are invited to reconnect with ${school}. Come share memories of your year and help plan our next gathering. Please contact the school office to confirm your interest and receive the details.\n`
   const url=URL.createObjectURL(new Blob([message],{type:'text/plain;charset=utf-8'}))
   const link=document.createElement('a')
   link.href=url
   link.download='invitation-'+year+'.txt'
   link.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 return <div className="collectionGrid">{group(rows,r=>text(r.graduation_year)||'Year unknown').sort(([a],[b])=>b.localeCompare(a)).map(([year,people])=>
 <details className="yearPhoto" key={year}><summary data-phase-action><span className="flex flex-wrap justify-center">{people.slice(0,9).map(r=><span key={String(r.id)}>{face(r)}</span>)}</span>
 Class of {year} ({people.length})</summary>
 <Button variant="outline" onClick={()=>invite(year)}>Download invitation</Button>
 {people.map(r=>expand(name(r),<><p>{text(r.current_occupation)}</p><p>{String(r.email??'')}</p></>,r,actions))}</details>)}</div>
}
export function Neighbourhood({rows,actions}:Props){
 const {user}=useAuth()
 const add=canOpen(user,'/dashboard/schools')&&canAct(user,'create:/schools')
 return <div className="collectionGrid">{rows.map(r=>expand(<>{art('campus')}<strong>{text(r.name)}</strong>
 <span>{Number(r.member_schools??0)} {Number(r.member_schools)===1?'school':'schools'}</span></>,<><p>{text(r.city)} {text(r.province)} &middot; {text(r.subscription_tier)} &middot; {text(r.status)}</p>
 {add && r.status==='active' && <Link className="inline-flex min-h-11 items-center underline" to={'/dashboard/schools?group='+r.id}>Add school to this group</Link>}</>,r,actions))}</div>
}
export function Routes({rows,actions}:Props){
 const {user}=useAuth()
 return <div className="space-y-4">{rows.map(r=>{
 let stops:unknown=r.pickup_points
 if(typeof stops==='string'){try{stops=JSON.parse(stops)}catch{stops=String(stops).split(',')}}
 const points=Array.isArray(stops)?stops.map(s=>text(typeof s==='object'?s?.name||s?.label||s?.location:s)).filter(Boolean):[]
 return expand(<><strong>{text(r.route_name)} {r.distance_km!=null&&' / '+r.distance_km+' km'}</strong>
 <span className="routeRoad">{art('no-transport')}{points.map((p,i)=><span key={i}>{p}</span>)}</span>
 <span>{text(r.planned_departure).slice(0,5)} {r.vehicle_count!=null&&' / '+r.vehicle_count+(Number(r.vehicle_count)===1?' vehicle':' vehicles')}</span></>,<>
 <p>{text(r.description)}</p>{!points.length&&<p>No stops listed for this route.</p>}
 {user?.role==='driver'&&<Link className="underline" to="/dashboard">Open my route</Link>}</>,r,actions)
 })}</div>
}
export function Vehicles({rows,actions}:Props){
 return <div className="collectionGrid">{rows.map(r=>expand(<>{art('no-transport')}<strong>{text(r.vehicle_number)}</strong>
 {['insurance_expiry','fitness_expiry'].map(k=>days(r[k])<=30?<span className="rounded bg-amber-200 p-1 text-amber-950" key={k}>{text(k)} {text(r[k])}</span>:null)}
 <span>{text(r.route_name)}</span></>,<p>{text(r.capacity)} seats &middot; {text(r.status)}</p>,r,actions))}</div>
}
export function ClassPictures({rows,actions}:Props){
 const {user}=useAuth()
 return <div className="collectionGrid">{rows.map(r=>expand(<>{art('campus')}<strong>{text(r.name)}</strong>{text(r.teacher_name)}</>,<>
 <p>{text(r.grade)} {text(r.section)}</p>
 {canOpen(user,'/dashboard/classes')&&r.class_code&&usesCourseWorkspace(user)?
 <Link className="underline" to={'/dashboard/classes?course='+encodeURIComponent(String(r.class_code))}>Open class</Link>:null}</>,r,actions))}</div>
}
export function Spines({rows,actions}:Props){
 const {user}=useAuth()
 const [courses,setCourses]=useState<{name:string;modules:{subject_code:string}[]}[]>([])
 const [failed,warn]=useState(false)
 const allow=canOpen(user,'/dashboard/classes')&&usesCourseWorkspace(user)
 useEffect(()=>{
  if(!allow)return
  const ctrl=new AbortController()
  api.get<typeof courses>('/academics/courses',{signal:ctrl.signal}).then(({data})=>{if(!ctrl.signal.aborted)setCourses(data)}).catch(()=>{if(!ctrl.signal.aborted)warn(true)})
  return ()=>ctrl.abort()
 },[allow])
 const sets=courses.map(c=>({name:c.name,items:rows.filter(r=>c.modules.some(m=>m.subject_code===r.subject_code))}))
 sets.push({name:sets.length?'Other subjects':'Subjects and modules',items:rows.filter(r=>!sets.some(s=>s.items.includes(r)))})
 return <div>{failed&&<p role="alert">Class grouping is unavailable.</p>}{sets.map(({name,items},i)=>!items.length?null:<section key={i}>
 <h2>{name}</h2><div className="spines">{items.map(r=>expand(<strong>{text(r.name)}</strong>,<p>{text(r.description)}</p>,r,actions))}</div></section>)}</div>
}
function AttendanceHistory({rows,actions}:Props){
 return <div className="collectionGrid">{rows.map(r=>expand(<>{face(r)}<strong>{name(r)}</strong>{text(r.date)} &middot; {text(r.status)}</>,<p>{text(r.remarks)}</p>,r,actions))}</div>
}
const views:Record<string,[string,(props:Props)=>React.ReactElement]>={
 '/attendance':['History',AttendanceHistory],'/admissions':['Journey',AdmissionsBoard],'/health-records':['Care plans',HealthAlerts],'/discipline':['Timeline',Timeline],
 '/dashboard/activity':['Story',ActivityStory],'/transport/routes':['Map',Routes],'/transport/vehicles':['Fleet',Vehicles],
 '/opportunities':['Explore',OpportunityCards],'/alumni':['Years',AlumniYears],'/school-groups':['Campuses',Neighbourhood],
 '/classes':['Classrooms',ClassPictures],'/subjects':['Books',Spines]
}
export function collection(endpoint:string,title:string,refresh:()=>void){
 const config=views[endpoint]
 if(!config)return
 const [label,View]=config
 return {label,render:(rows:Row[],actions:Props['actions'])=><section data-tour="resource-list" className="campusCollection" data-area={endpoint}>
 {rows.length?<View rows={rows} actions={actions}/>:<div className="text-center">{art(endpoint.startsWith('/transport')?'no-transport':'no-search-results')}
 <p>No matching {title.toLowerCase()} on this page.</p><Button onClick={refresh}>Check again</Button></div>}</section>}
}
