import {useEffect,useState} from 'react'
import {Face,picture} from '@/components/dashboard/CampusPictures'
import type {Row} from './resourceRows'

const lanes=[
 {value:'pending',label:'To do',color:'bg-amber-100'},
 {value:'in_progress',label:'Doing',color:'bg-sky-100'},
 {value:'completed',label:'Done',color:'bg-emerald-100'}
]
const lane=(row:Row)=>row.status==='overdue'?'pending':String(row.status)
function deadline(row:Row,now:number) {
 const due=row.due_date?Date.parse(row.due_date+'T'+(row.due_time||'23:59:59')+'+02:00'):NaN
 const start=Date.parse(String(row.created_at??'').replace(' ','T')+'+02:00')
 const remaining=due-now
 const done=row.status==='completed'
 const late=!done&&(row.status==='overdue'||remaining<0)
 const days=Math.ceil(remaining/86400000)
 const label=done?'Done':late?'Late':!Number.isFinite(due)?'No due date':days<=1?'Due within 24h':days+' days left'
 const fraction=done||late?1:Math.min(1,Math.max(0,remaining/Math.max(1,due-start)))
 return {due,late,label,percent:Number.isFinite(fraction)?fraction*100:0}
}
export function TaskBoard({rows,edit,move,locked}:{rows:Row[],edit?:(row:Row)=>void,move?:(row:Row,status:string)=>void,locked:boolean}){
 const [filter,select]=useState('')
 const [now,tick]=useState(Date.now)
 useEffect(()=>{const id=window.setInterval(()=>tick(Date.now()),60000);return()=>clearInterval(id)},[])
 const people=new Map(rows.map(r=>[String(r.assignee_id??0),String(r.assignee_name||'Unassigned')]))
 const visible=rows.filter(r=>!people.has(filter)||String(r.assignee_id??0)===filter)
 return <section aria-label="Task board" className="space-y-4">
  <div className="flex flex-wrap gap-2">
   {[['','All'],...people.entries()].map(([id,name])=><button type="button" key={id} aria-pressed={filter===id||(!id&&!people.has(filter))}
     className="flex items-center gap-2 rounded-full border bg-card px-3 py-2 text-sm aria-pressed:ring-2 [&_img]:h-7 [&_img]:w-7" onClick={()=>select(id)}>
    {!!Number(id)&&<Face id={Number(id)}/>}{name}</button>)}
  </div>
  <div className="grid gap-4 lg:grid-cols-3">{lanes.map(({label,color,value})=>{
   const tasks=visible.filter(r=>lane(r)===value).map(r=>({r,...deadline(r,now)}))
   tasks.sort((a,b)=>Number(b.late)-Number(a.late)||a.due-b.due)
   return <section key={value} aria-label={label} className={color+' min-w-0 space-y-3 rounded-2xl p-3'}
     onDragOver={e=>{if(move&&!locked&&e.dataTransfer.types.includes('application/x-academixy-task'))e.preventDefault()}}
     onDrop={e=>{
       e.preventDefault()
       const target=visible.find(r=>String(r.id)===e.dataTransfer.getData('application/x-academixy-task'))
       if(!locked&&target&&lane(target)!==value)move?.(target,value)
     }}>
    <h2 className="flex justify-between font-bold text-slate-900">{label}<span className="rounded-lg bg-white px-2">{tasks.length}</span></h2>
    {!tasks.length&&<div className="rounded-xl border border-dashed border-slate-400 p-4 text-center text-slate-800">
     <img alt="" className="mx-auto h-24" src={picture(value==='completed'?'all-done':'no-assignments')}/>{move?'Drop a task here':'No tasks here'}</div>}
    {tasks.map(({r,label,late,percent})=><article key={String(r.id)} className="space-y-3 rounded-xl bg-card p-3 text-card-foreground shadow-sm"
       draggable={!!move&&!locked} onDragStart={e=>e.dataTransfer.setData('application/x-academixy-task',String(r.id))}>
      <div className="flex items-center gap-2"><img alt="" className="h-12 w-12" draggable={false} src={picture(value==='completed'?'all-done':late?'no-attendance':value==='in_progress'?'subject-writing':'no-guide')}/>
      <h3 className="min-w-0 break-words font-semibold">{String(r.title)}</h3></div>
      <div className="flex flex-wrap items-center gap-2 text-sm [&_img]:h-8 [&_img]:w-8">
       {!!r.assignee_id&&<Face id={Number(r.assignee_id)}/>}<span>{String(r.assignee_name||'Unassigned')}</span>
       <span className="ml-auto">{label}</span><span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-full" style={{background:'conic-gradient('+(late?'#ed4747':'#159761')+' '+percent+'%,#dee5e7 0)'}}><span className="h-5 w-5 rounded-full bg-card"/></span>
      </div>
      {!!r.due_date&&<p className="text-xs">Due {String(r.due_date)} {String(r.due_time??'').slice(0,5)}</p>}
      {move&&<div className="flex flex-wrap items-center gap-2">
       <select aria-label={'Move '+r.title} disabled={locked} className="min-h-10 rounded-lg border bg-background px-2" value={value} onChange={e=>move(r,e.target.value)}>
        {lanes.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select>
       <button disabled={locked} className="underline" onClick={()=>edit?.(r)}>Edit</button>
      </div>}
    </article>)}
   </section>
  })}</div>
 </section>
}
