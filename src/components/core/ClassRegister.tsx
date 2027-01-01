import {useEffect,useRef,useState} from 'react'
import api from '@/lib/api'
import {useAuth} from '@/contexts/AuthContext'
import {collectReferenceChoices,type ReferenceRecord} from '@/lib/referenceChoices'
import {Face} from '@/components/dashboard/CampusPictures'
import {Button} from '@/components/ui/button'
import {Dialog,DialogContent,DialogTitle} from '@/components/ui/dialog'
import './register.css'

const labels={present:'Here',late:'Late',absent:'Away',excused:'Excused',half_day:'Half day'}
type Mark=keyof typeof labels
type Child={id:number,first_name:string,last_name:string,status:Mark|null,remarks:string|null,attendance_id:number|null}
type Draft={student_id:number,status:Mark,remarks:string|null}
type Batch={class_id:number,date:string,attendance:Draft[],create_only:true}
const options=Object.keys(labels) as Mark[]
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Johannesburg'}).format(new Date())

export function ClassRegister({onSaved}:{onSaved:()=>unknown}){
 const {user}=useAuth()
 const key=JSON.stringify(['register-v1',user?.school_id,user?.id,user?.role,!!user?.school_test_role_active])
 const [pending,setPending]=useState<Batch|null>(()=>{try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}})
 const [group,setGroup]=useState(String(pending?.class_id??''))
 const [date,setDate]=useState(pending?.date??today)
 const [classes,setClasses]=useState<ReferenceRecord[]>([])
 const [rows,setRows]=useState<Child[]>([])
 const [note,setNote]=useState<Child|null>(null)
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 const [revision,refresh]=useState(0)
 const [online,setOnline]=useState(navigator.onLine)
 const lock=useRef(false)
 const token=useRef(api.getToken())
 const timer=useRef<number>()
 const long=useRef(false)
 const [dirty,setDirty]=useState(false)
 const [retry,setRetry]=useState(false)
 useEffect(()=>{
   const change=()=>setOnline(navigator.onLine)
   window.addEventListener('online',change)
   window.addEventListener('offline',change)
   return ()=>{window.clearTimeout(timer.current);window.removeEventListener('online',change);window.removeEventListener('offline',change)}
 },[])
 useEffect(()=>{
   const ctl=new AbortController()
   collectReferenceChoices('/classes',(path,signal)=>api.get(path,{signal}),{signal:ctl.signal,current:()=>!ctl.signal.aborted,schoolId:Number(user?.school_id)})
    .then(list=>{if(!ctl.signal.aborted){setClasses(list);setGroup(v=>v||String(list[0]?.id??''))}})
    .catch(()=>{if(!ctl.signal.aborted)setMessage('Unable to load classes. Refresh to retry.')})
   return ()=>ctl.abort()
 },[user?.school_id,revision])
 useEffect(()=>{
   if(!group||!date||pending)return
   const ctl=new AbortController()
   setRows([]);setBusy(true)
   api.request<{students:Child[]}>('/attendance/class/'+group,{params:{date},signal:ctl.signal}).then(res=>{
     if(!ctl.signal.aborted)setRows(res.data.students)
   }).catch(e=>{if(!ctl.signal.aborted)setMessage(e.message)}).finally(()=>{if(!ctl.signal.aborted)setBusy(false)})
   return ()=>ctl.abort()
 },[group,date,revision,pending])
 useEffect(()=>{
   if(!pending||!online||retry||lock.current||token.current!==api.getToken())return
   lock.current=true
   api.post('/attendance/bulk',pending).then(()=>{
     sessionStorage.removeItem(key)
     setPending(null);setDirty(false);setMessage('Register saved.');void onSaved()
   }).catch(e=>{setRetry(true);setMessage(e.message||'Unable to save. Check your connection.')})
   .finally(()=>{lock.current=false})
 },[pending,online,retry,key,onSaved])
 function save(){
   const batch:Batch={class_id:Number(group),date,create_only:true,attendance:[]}
   for(const r of rows)if(!r.attendance_id&&r.status)batch.attendance.push({student_id:r.id,status:r.status,remarks:r.remarks})
   if(!batch.attendance.length)return
   try{sessionStorage.setItem(key,JSON.stringify(batch))}
   catch{setMessage('Tab storage unavailable. Keep this register open.');return}
   setMessage('');setPending(batch)
 }
 function change(row:Child){
   setRows(old=>old.map(r=>r.id===row.id?row:r));setDirty(true);setMessage('')
 }
 function reset(){
   sessionStorage.removeItem(key);setPending(null);setRetry(false);setDirty(false);setMessage('');refresh(n=>n+1)
 }
 const missing=rows.some(r=>!r.status)
 const locked=busy||!!pending
 return <section aria-label="Class register" className="space-y-3">
   <div className="flex flex-wrap items-center gap-2">
     <select aria-label="Register class" className="max-w-full rounded-lg border bg-background p-2 font-bold" value={group} disabled={locked||dirty} onChange={e=>{setGroup(e.target.value);setMessage('')}}>
       {classes.map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}
     </select>
     <input aria-label="Register date" className="rounded-lg border bg-background p-2" type="date" value={date} disabled={locked||dirty} onChange={e=>{setDate(e.target.value);setMessage('')}}/>
     <Button variant="outline" disabled={locked||!missing} onClick={()=>{setRows(rows.map(r=>r.status?r:{...r,status:'present'}));setDirty(true);setMessage('')}}>Everyone is here</Button>
     <Button disabled={locked||!dirty||missing} onClick={save}>Save register</Button>
     {retry&&<Button disabled={!online} onClick={()=>setRetry(false)}>Retry save</Button>}
     {(retry||dirty&&!locked)&&<Button variant="outline" onClick={reset}>Discard and reload</Button>}
   </div>
   <p role="status">{pending&&!online?'Queued in this tab. Keep it open to send when online.':message||(pending?'Saving register...':busy?'Loading class...':!rows.length?'No active learners to mark.':!online?'Offline. Save to queue in this tab.':'Tap to cycle Here, Late and Away. Hold or choose Note for more options. Saved marks can be edited in the list below.')}</p>
   {!!rows.length&&<>
     <div className="rollCounts">{options.map((s,i)=>{
       const count=rows.filter(r=>r.status===s).length
       return i<3||count?<span key={s} data-mark={s}><b>{count}</b> {labels[s]}</span>:null
     })}</div>
     <div className="rollFaces">
       {rows.map(r=><div key={r.id} data-mark={r.status||''}>
         <button type="button" disabled={locked||!!r.attendance_id} aria-label={r.first_name+' '+r.last_name+' '+(r.status?labels[r.status]:'Unmarked')}
          onPointerDown={()=>{long.current=false;window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>{long.current=true;setNote(r)},550)}}
          onPointerUp={()=>window.clearTimeout(timer.current)} onPointerLeave={()=>window.clearTimeout(timer.current)} onPointerCancel={()=>window.clearTimeout(timer.current)}
          onContextMenu={e=>e.preventDefault()}
          onClick={e=>{if(long.current&&e.detail)return;change({...r,status:r.status==='present'?'late':r.status==='late'?'absent':'present'})}}>
           <Face id={r.id}/><strong>{r.first_name} {r.last_name}</strong>{r.status?labels[r.status]:'Unmarked'}
         </button>
         {!r.attendance_id&&<button disabled={locked} onClick={()=>setNote(r)} className="underline">{r.remarks?'Edit note':'Note'}</button>}
       </div>)}
     </div>
   </>}
   <Dialog open={!!note} onOpenChange={v=>{if(!v)setNote(null)}}><DialogContent>
     <DialogTitle>{note?.first_name} {note?.last_name}</DialogTitle>
     {note&&<><select className="rounded border bg-background p-2" aria-label="Attendance mark" value={note.status||'present'} onChange={e=>setNote({...note,status:e.target.value as Mark})}>
       {options.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select>
       <textarea className="rounded border bg-background p-2" aria-label="Register note" placeholder="Add a note" maxLength={500} value={note.remarks||''} onChange={e=>setNote({...note,remarks:e.target.value})}/>
       <Button onClick={()=>{change({...note,status:note.status||'present'});setNote(null)}}>Apply mark</Button></>}
   </DialogContent></Dialog>
 </section>
}
