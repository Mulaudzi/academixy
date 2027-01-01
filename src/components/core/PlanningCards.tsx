import api from '@/lib/api'
import {useAuth} from '@/contexts/AuthContext'
import {useState,type ReactNode} from 'react'
import {defaultCover} from '../academics/courseArt'
import type {Row} from './resourceRows'

type Props={rows:Row[],actions:(row:Row)=>ReactNode}
const dateKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Johannesburg'})
const art:Record<string,string>={academic:'writing',sports:'sport',cultural:'art',meeting:'business',holiday:'geography',exam:'maths',other:'science'}
export function EventsMonth({rows,actions,add,answer,breaks}:{add?:(date:string)=>void,answer:(r:Row,v:boolean)=>Promise<void>,breaks:Row[]}&Props){
 const {user}=useAuth()
 const [prompt,preview]=useState<{id:unknown,count:number}>()
 const [notice,report]=useState('')
 async function remind(r:Row){
   lock(true);warn('');report('')
   try{
     const confirm=prompt?.id===r.id
     const {data}=await api.post<{count:number}>('/school-announcements/tools',{action:confirm?'event-remind':'event-preview',event:r.id,count:prompt?.count})
     if(confirm||!data.count){report(confirm?'In-app reminders sent.':'Everyone has replied.');preview(undefined)}
     else preview({id:r.id,count:data.count})
   }catch(e){preview(undefined);warn(e instanceof Error?e.message:'Unable to check replies.')}
   finally{lock(false)}
 }
 const now=today()
 const [day,pick]=useState(now)
 const [busy,lock]=useState(false)
 const [error,warn]=useState('')
 const date=new Date(day+'T12:00:00')
 const start=new Date(date.getFullYear(),date.getMonth(),1)
 const offset=(start.getDay()+6)%7
 const upcoming=rows.filter(r=>['scheduled','ongoing'].includes(String(r.status))&&String(r.end_date||r.start_date)>=now).sort((a,b)=>String(a.start_date).localeCompare(String(b.start_date)))
 const matches=(d:string)=>rows.filter(r=>String(r.start_date)<=d&&String(r.end_date||r.start_date)>=d)
 const selected=matches(day)
 function advance(delta:number){pick(dateKey(new Date(date.getFullYear(),date.getMonth()+delta,1)))}
 const card=(r:Row)=>{
   const days=Math.ceil((Date.parse(String(r.start_date))-Date.parse(now))/86400000)
   return <article key={String(r.id)} className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4">
    <img alt="" className="w-20" src={defaultCover({name:'',campus_art:art[String(r.event_type)]})}/>
    <div className="min-w-0 flex-1 basis-48 break-words"><strong className="text-xl">{String(r.title)}</strong>
     <p>{String(r.start_date)} {String(r.start_time||'').slice(0,5)} &middot; {String(r.location||r.event_type)}</p>
     <p>{String(r.description||'')}</p><p>{upcoming.includes(r)?(days<=0?'Today':days===1?'Tomorrow':days+' days to go'):String(r.status)} &middot; {Number(r.coming)} attending</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">{upcoming.includes(r)&&[true,false].map(v=><button key={String(v)} disabled={busy} className="rounded-lg border p-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground" aria-pressed={String(r.my_answer)===String(+v)} onClick={async()=>{
      lock(true);warn('')
      try{await answer(r,v)}catch(e){warn(e instanceof Error?e.message:'Unable to save your reply.')}finally{lock(false)}
    }}>{v?'Going':'Cannot attend'}</button>)}
    {upcoming.includes(r)&&Number(r.is_public)===1&&Array.isArray(r.target_audience)&&!r.target_audience.length&&['admin','owner'].includes(user?.role??'')&&<>
     <button disabled={busy} className="rounded-lg border p-2" onClick={()=>void remind(r)}>{prompt&&prompt.id===r.id?'Send in-app reminder to '+prompt.count+' school members':'Ask the rest'}</button>
     {prompt&&prompt.id===r.id&&<button onClick={()=>preview(undefined)}>Cancel</button>}</>}
    {actions(r)}</div>
   </article>
 }
 return <section className="space-y-3">
   {notice&&<p role="status">{notice}</p>}
   {error&&<p role="alert">{error}</p>}
   {upcoming[0]&&<div className="rounded-2xl bg-pink-100 p-3"><h2 className="mb-2 font-semibold text-pink-950">Up next</h2>{card(upcoming[0])}</div>}
   <div className="flex flex-wrap items-center justify-between gap-2"><button onClick={()=>advance(-1)}>Previous month</button>
    <h2 className="text-xl font-bold">{date.toLocaleDateString('en-ZA',{month:'long',year:'numeric'})}</h2>
    <button onClick={()=>advance(1)}>Next month</button></div>
   <div className="grid grid-cols-7 gap-1">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(s=><strong className="text-center text-xs" key={s}>{s}</strong>)}
    {Array.from({length:42},(_,i)=>{
      const d=new Date(start.getFullYear(),start.getMonth(),1+i-offset),key=dateKey(d)
      const items=matches(key)
      const holiday=breaks.some(b=>key>String(b.ends)&&key<String(b.next_start))
      return <button key={key} aria-label={key+(holiday?' School break':'')+' '+items.map(r=>r.title).join(', ')} aria-pressed={day===key} onClick={()=>{pick(key);if(!items.length)add?.(key)}}
        className={'min-h-16 min-w-0 rounded-lg border p-1 text-left text-sm aria-pressed:ring-2 sm:min-h-24 '+(holiday?'bg-amber-100 text-amber-950':key===now?'bg-pink-200 text-pink-950':d.getMonth()===date.getMonth()?'bg-card':'bg-muted text-muted-foreground')}>
        {d.getDate()}{holiday&&<small className="hidden sm:block">Break</small>}
        {items.slice(0,2).map(r=><span className="flex items-center gap-1" key={String(r.id)}><img className="w-6" alt="" src={defaultCover({name:'',campus_art:art[String(r.event_type)]})}/><span className="hidden truncate md:inline">{String(r.title)}</span></span>)}
        {items.length>2&&<span>+{items.length-2}</span>}</button>
    })}
   </div>
   <div className="flex gap-3"><button onClick={()=>pick(now)}>Today</button>{add&&<button className="rounded-lg border p-2" onClick={()=>add(day)}>Add on {day}</button>}</div>
   {selected.filter(r=>r!==upcoming[0]).map(card)}
 </section>
}

export function AssessmentRoad({rows,actions}:Props){
 const now=today()
 const when=(r:Row)=>String(r.date||r.due_date||'')
 const sorted=[...rows].sort((a,b)=>when(a).localeCompare(when(b)))
 const index=sorted.findIndex(r=>when(r)>=now)
 const marker=<h2 className="rounded-full bg-orange-100 px-4 py-2 font-bold text-orange-950">Today &middot; {now}</h2>
 return <section className="ml-2 space-y-4 border-l-4 border-orange-300 pl-4">
  {!rows.length&&<p>No assessments here yet.</p>}
  {sorted.map((r,i)=>{
    const marked=Number(r.results_count??r.graded_count??0),total=Number(r.roster_count??r.submissions_count??0)
    const stage=marked>0&&total>0&&marked>=total?3:marked>0?2:r.status==='completed'||Number(r.submissions_count)>0?1:0
    return <div key={String(r.id)} className="space-y-4">{i===index&&marker}
      <article data-assessment className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4">
       <img alt="" className="w-16" src={defaultCover({name:String(r.subject_name||r.title||r.name)})}/>
       <div className="min-w-0 flex-1 basis-60"><span>{when(r)} &middot; {String(r.status||'').replace(/_/g,' ')}</span>
        <h3 className="break-words text-lg font-bold">{String(r.name||r.title)}</h3><p>{[r.class_name,r.subject_name].filter(Boolean).join(' / ')}{r.total_marks!=null&&<> &middot; {Number(r.total_marks)} marks</>}</p>
        {r.status!=='cancelled'&&(r.results_count!=null||r.graded_count!=null)&&<ol className="mt-3 flex flex-wrap gap-2 text-xs">{['Planned','Written','Marking','Released'].map((s,n)=><li key={s} aria-current={stage===n?'step':undefined} className={'rounded-full px-2 py-1 '+(stage===n?'bg-orange-200 font-bold text-orange-950':'bg-muted')}>{s}</li>)}</ol>}
       </div>
       {(r.results_count!=null||r.graded_count!=null)&&<div className="text-center text-sm"><div className="mx-auto grid h-16 w-16 place-items-center rounded-full" style={{background:'conic-gradient(#ee843e '+(total?Math.min(100,marked*100/total):0)+'%,#e4e7eb 0)'}}><strong className="grid h-12 w-12 place-items-center rounded-full bg-card">{marked}/{total}</strong></div>Marked</div>}
       <div className="flex flex-wrap gap-2">{actions(r)}</div>
      </article></div>
  })}{index===-1&&marker}
 </section>
}
