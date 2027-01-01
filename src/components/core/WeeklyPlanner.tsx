import {useEffect,useState, type ReactNode} from 'react'
import api,{fetchPrivateFile, saveDownload} from '@/lib/api'
import {defaultCover} from '../academics/courseArt'
import {rowsFrom,type Row} from './resourceRows'

const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
const period=(r:Row)=>String(r.academic_year)+' / '+String(r.term)
const hh=(t:unknown)=>String(t).slice(0,5)
const filters={class_name:'Class',teacher_name:'Teacher',room:'Room'}
type Props={rows:Row[],actions:(r:Row)=>ReactNode,create?:(r:Row)=>void,move?:(r:Row,day:string)=>Promise<void>,tray:boolean}

export function WeeklyPlanner({rows,actions,create,move,tray}:Props){
 const [filter,setFilter]=useState('class_name')
 const [choice,choose]=useState('')
 const [selection,select]=useState('')
 const [error,warn]=useState('')
 const [busy,lock]=useState(false)
 const [modules,update]=useState<Row[]>([])
 const today=new Date().toLocaleDateString('en-ZA',{weekday:'long',timeZone:'Africa/Johannesburg'}).toLowerCase()
 const [phone,show]=useState(today)
 const periods=[...new Set(rows.map(period))].sort()
 const active=periods.includes(selection)?selection:periods.find(p=>Number(p.split(' / ')[0])>=new Date().getFullYear())??periods[periods.length-1]
 const slots=rows.filter(r=>period(r)===active)
 const choices=[...new Set(slots.map(r=>String(r[filter]||'Unspecified')))].sort()
 const shown=slots.filter(r=>!choices.includes(choice)||String(r[filter]||'Unspecified')===choice)
 useEffect(()=>{
   if(!tray)return
   const ctrl=new AbortController()
   api.get('/timetable?planning=1',{signal:ctrl.signal}).then(r=>{
     if(!ctrl.signal.aborted)update(rowsFrom(r))
   }).catch(()=>{if(!ctrl.signal.aborted)warn('Unable to load unscheduled classes.')})
   return ()=>ctrl.abort()
 },[tray])
 async function run(fn:()=>Promise<void>){
   if(busy)return
   lock(true);warn('')
   try{await fn()}catch(e){warn((e instanceof Error?e.message:'Schedule unavailable.')+' Try another time or choose a different room.')}
   finally{lock(false)}
 }
 const pending=modules.filter(m=>!slots.some(r=>Number(m.class_id)===Number(r.class_id)&&Number(m.subject_id)===Number(r.subject_id)))
 function start(r:Row,day:string){
   const [academic_year,term]=active?.split(' / ')??[new Date().getFullYear(),1]
   create?.({...r,day_of_week:day,academic_year,term})
 }
 const exports=new Map(shown.filter(r=>r.class_code).map(r=>[String(r.class_code),r]))
 return <section className="space-y-4" aria-label="Weekly planner">
  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-violet-100 p-3 text-violet-950">
    <strong>Today &middot; {new Date().toLocaleDateString('en-ZA',{weekday:'long',timeZone:'Africa/Johannesburg',day:'numeric',month:'short'})}</strong>
    {periods.map(p=><button key={p} className="rounded-lg bg-white px-3 py-2 aria-pressed:ring-2" aria-pressed={p===active} onClick={()=>select(p)}>{p.replace(' / ',' / Period ')}</button>)}
    <select className="rounded-lg bg-white p-2" aria-label="Group by" value={filter} onChange={e=>{setFilter(e.target.value);choose('')}}>
      {Object.entries(filters).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select>
    <select className="max-w-full rounded-lg bg-white p-2" aria-label="Show schedule for" value={choices.includes(choice)?choice:''} onChange={e=>choose(e.target.value)}>
      <option value="">All</option>{choices.map(c=><option key={c}>{c}</option>)}</select>
  </div>
  {pending.length>0&&<div className="rounded-xl border border-dashed p-4"><h2 className="font-semibold">Needs a time</h2><p>Drag onto a day or tap to set a time.</p>
    <div className="mt-2 flex flex-wrap gap-2">{pending.map((r,i)=><button key={i} draggable onDragStart={e=>e.dataTransfer.setData('application/x-module',String(i))} className="rounded-lg bg-muted p-2" onClick={()=>start(r,phone)}>{String(r.class_name)} / {String(r.subject_name)}</button>)}</div></div>}
  {error&&<p role="alert" className="rounded-xl border border-red-500 p-3 text-destructive">{error}</p>}
  <div className="flex justify-between xl:hidden">{days.map(day=><button key={day} onClick={()=>show(day)} aria-pressed={phone===day} className="rounded-lg p-2 capitalize aria-pressed:bg-primary aria-pressed:text-primary-foreground">{day.slice(0,3)}</button>)}</div>
  <div className="grid gap-2 xl:grid-cols-7">{days.map(day=><section aria-label={day} key={day}
    onDragOver={e=>{if(!busy&&(e.dataTransfer.types.includes('application/x-slot')||e.dataTransfer.types.includes('application/x-module')))e.preventDefault()}}
    onDrop={e=>{
      e.preventDefault()
      const index=e.dataTransfer.getData('application/x-module')
      if(index&&pending[+index])return start(pending[+index],day)
      const slot=shown.find(r=>String(r.id)===e.dataTransfer.getData('application/x-slot'))
      if(slot&&move&&slot.day_of_week!==day)void run(()=>move(slot,day))
    }}
    className={(phone===day?'block':'hidden')+' min-h-40 min-w-0 space-y-2 rounded-xl bg-muted/60 p-1 xl:block '+(today===day?'ring-2 ring-violet-400':'')}>
    <h3 className="py-2 text-center font-semibold capitalize">{day}</h3>
    {shown.filter(r=>r.day_of_week===day).map(r=><article key={String(r.id)} draggable={!!move&&!busy} onDragStart={e=>e.dataTransfer.setData('application/x-slot',String(r.id))}
      className="space-y-2 rounded-lg p-2 text-sm text-slate-950 [overflow-wrap:anywhere] [&_button]:max-w-full [&_button]:text-foreground"
      style={{backgroundColor:['#d9edff','#fbe2ef','#e9dfff','#daf8ea','#ffefc9'][Number(r.subject_id)%5]}}>
      <img draggable={false} className="h-12" alt="" src={defaultCover({name:String(r.subject_name)})}/>
      <strong>{hh(r.start_time)} - {hh(r.end_time)}</strong><h4 className="font-bold">{String(r.subject_name)}</h4>
      <p>{[r.class_name,r.teacher_name,r.room].filter(Boolean).join(' / ')}</p>
      <div className="flex flex-wrap gap-1">{actions(r)}</div></article>)}
    {create&&<button className="w-full rounded-lg border border-dashed py-2" onClick={()=>start({},day)}>+ Add</button>}
  </section>)}</div>
  <div className="flex flex-wrap gap-2">{[...exports].map(([code,r])=><button className="rounded-xl border p-3" key={code} disabled={busy} onClick={()=>void run(async()=>{
    const pdf=await fetchPrivateFile('/academics/courses/'+encodeURIComponent(code)+'?format=timetable-pdf&year='+Number(r.academic_year)+'&term='+Number(r.term),'application/pdf',new AbortController().signal)
    saveDownload(pdf,'timetable.pdf')
  })}>Download timetable PDF &middot; {String(r.class_name)}</button>)}</div>
 </section>
}
