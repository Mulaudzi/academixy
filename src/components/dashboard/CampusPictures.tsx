import {Link} from 'react-router-dom'
import {useAuth} from '@/contexts/AuthContext'
import {canOpen} from '@/config/navigationAccess'
import {menuForSession} from '@/config/roleMenuConfig'
import './campusHomes.css'

export const picture=(name:string)=>'/online-campus/'+name+'.svg'
export function Face({id}:{id:number}){
 const animal=['elephant','lion','rhino','zebra','hippo','giraffe','penguin','leopard','tortoise','meerkat'][id%10]
 return <img className="dayFace" src={picture(animal)} alt=""/>
}
export function Ring({value,total=100,label}:{value?:number|null,total?:number|null,label:string}){
 const valid=value!=null&&total!=null&&total>0&&Number.isFinite(+value)&&Number.isFinite(+total)
 const amount=valid?Math.min(100,Math.max(0,Math.round(100*value/total))):0
 return <div className="dayRing">
 <svg viewBox="0 0 100 100" aria-hidden="true">
 <circle cx="50" cy="50" r="42" stroke="currentColor" opacity=".13"/>
 <circle cx="50" cy="50" r="42" pathLength="100" strokeDasharray={amount+' 100'} transform="rotate(-90 50 50)" stroke="hsl(var(--school-link,var(--primary)))"/>
 <text x="50" y="56" textAnchor="middle" fill="currentColor" fontSize="20" fontWeight="bold">{valid?amount+'%':'N/A'}</text>
 </svg><strong>{label}</strong>{valid&&total!==100&&<small>{value} of {total}</small>}</div>
}
export function Days({rows}:{rows:{date:string,status:string}[]}){
 return <div className="flex flex-wrap gap-2 py-3" aria-label="Recent attendance">{rows.slice(0,10).reverse().map((day,i)=>
 <span key={i} title={day.date+' '+day.status} aria-label={day.date+' '+day.status}
 className={'rounded-full px-2 py-1 text-sm font-semibold '+(day.status==='present'?'bg-green-100 text-green-900':day.status==='absent'?'bg-red-100 text-red-900':'bg-yellow-100 text-yellow-900')}>
 {day.status.slice(0,1).toUpperCase()}</span>)}</div>
}
export type Stop={title:string,art:string,to:string,when?:string,next?:boolean}
export function Path({stops}:{stops:Stop[]}){
 const {user}=useAuth()
 return <div className="dayPath">{stops.filter(s=>canOpen(user,s.to)).map((s,i)=>
  <Link key={i} to={s.to} className={s.next?'dayNext':''}><img src={picture(s.art)} alt=""/>
  {s.when&&<span>{s.when}</span>}<strong>{s.title}</strong></Link>)}</div>
}
const directoryArt:Record<string,string>={
 students:'no-class-today',parents:'part-12-people',teachers:'subject-writing',staff:'part-12-people',drivers:'part-11-bus',
 transport:'part-11-bus',library:'library-empty',events:'no-events',grades:'no-results',assignments:'no-assignments',exams:'no-assessments',
 subjects:'subject-science',classes:'campus',attendance:'no-attendance',timetable:'no-events'
}
export function Directory({area}:{area:string}){
 const {user}=useAuth()
 const group=menuForSession(user).find(item=>item.href==='/dashboard?area='+area)
 return <div className="campusHome"><h1>{group?.label??'Unavailable'}</h1>
 <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{group?.children?.map(({href,label})=>
 <Link className="flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary hover:bg-muted" key={href} to={href!}>
   <img className="h-12 w-12 object-contain" src={picture(directoryArt[href!.split('?')[0].split('/')[2]]??'folder-empty')} alt=""/>
   <strong>{label}</strong><span aria-hidden="true" className="ml-auto text-primary">&rarr;</span></Link>)}</div>
 <Link className="inline-block py-4 underline" to="/dashboard">Back to home</Link></div>
}
const layerNames=['ground','class','office','trees1','library','field','live','post','baobab','road','bus','people']
type Pins={registers:number|null,requests:number|null,applications:number|null,unscheduled:number|null,replies:{recipients:number,replies:number}}
export type Metrics={here?:number,scheduled?:number,trips?:number,live?:number,punctuality?:{total:number,timely:number}}
export function SchoolMap({needs:n,stats}:{needs:Pins,stats:Metrics}){
 const {user}=useAuth()
 const remaining=Number(n.replies.recipients)-Number(n.replies.replies)
 const pins:[string,string,string,number|null|undefined,number,number][]=[
  ['class','Missing','attendance',n.registers,78,35],['office','Waiting','admissions',n.applications,50,15],
  ['live','Live','classroom',stats.live,72,62],['post','Replies due','school-inbox',remaining,17,46],
  ['bus','On route','transport',stats.trips,42,70],['library','Library','library',null,29,31],
  ['field','Events','events',null,51,52],['baobab','Reports','reports',null,22,59]]
 const jobs:[number|null,string,string,string][]=[
  [n.registers,'Missing registers','attendance','no-attendance'],[n.applications,'Waiting applications','admissions','subject-writing'],
  [n.requests,'Guardian requests','school-inbox','no-messages'],[n.unscheduled,'Timetable gaps','timetable','no-class-today'],
  [remaining,'Replies due','school-inbox','no-messages']]
 const actions=jobs.filter(([v,,url])=>Number(v)>0&&canOpen(user,'/dashboard/'+url)).slice(0,4)
 return <>
 <p className="text-lg">{n.registers==null?'Check the campus for updates.':Number(n.registers)===0?'No outstanding registers right now.':Number(n.registers)===1?'One room still needs a register.':n.registers+' rooms still need registers.'}</p>
 <div className="dayMapGrid"><div className="dayMap">{layerNames.map((name,i)=>
 <img key={name} className={name==='class'&&Number(n.registers)>0?'opacity-50':''} src={picture('part-'+String(i+1).padStart(2,'0')+'-'+name)} alt=""/>)}
 <svg className="dayRoof" viewBox="90 -70 1110 930" aria-hidden="true"><polygon points="1066.1,441.0 1037.5,457.5 1037.5,502.5 1066.1,486.0" fill={n.registers!=null&&Number(n.registers)===0&&Number(stats.scheduled)>0?'#FFC93C':'hsl(var(--primary))'} opacity="1"/><polygon points="829.7,208.5 1063.5,343.5 1118.0,363.0 884.2,228.0" fill="hsl(var(--primary))" opacity="0.85"/><polygon points="829.7,208.5 1063.5,343.5 1008.9,426.0 775.1,291.0" fill="hsl(var(--primary))" opacity="1"/><polygon points="1063.5,343.5 1008.9,426.0 1118.0,363.0" fill="hsl(var(--primary))" opacity="0.7"/><polygon points="590.6,244.5 624.4,264.0 624.4,315.0 590.6,295.5" fill="hsl(var(--primary))" opacity="0.5"/></svg>
 {pins.map(([key,title,url,value,x,y])=>canOpen(user,'/dashboard/'+url)&&<Link key={key} to={'/dashboard/'+url} style={{left:x+'%',top:y+'%'}}>{title} {value??''}</Link>)}</div>
 <div><h2>Needs you</h2>{actions.length?actions.map(([v,label,url,img])=>
 <Link className="dayJob" key={label} to={'/dashboard/'+url}><img src={picture(img)} alt=""/><span>{label} ({v})</span><b>Open</b></Link>):
 <img src={picture('all-done')} className="mx-auto w-32" alt="Nothing outstanding"/>}</div></div></>
}
