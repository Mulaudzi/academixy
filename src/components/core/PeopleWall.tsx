import {FamilyContacts} from '@/components/chat/FamilyContacts'
import {useEffect,useState,type ReactNode} from 'react'
import {useAuth} from '@/contexts/AuthContext'
import {canAct,canOpen} from '@/config/navigationAccess'
import api from '@/lib/api'
import {Face,Days} from '@/components/dashboard/CampusPictures'
import {Sheet,SheetContent,SheetTitle} from '@/components/ui/sheet'
import {Button} from '@/components/ui/button'
import {rowsFrom,type Row} from './resourceRows'

const name=(r:Row)=>[r.first_name,r.last_name].filter(Boolean).join(' ')||String(r.name||'Profile')
export function PeopleWall({rows,students,actions}:{rows:Row[],students:boolean,actions:(r:Row)=>ReactNode}){
 const {user}=useAuth()
 const [group,filter]=useState('')
 const [selected,select]=useState<Row>()
 const person=selected&&rows.find(row=>row.id===selected.id)
 const [marks,setMarks]=useState<Row[]>()
 const [alerts,setAlerts]=useState<number[]>()
 const groups=[...new Set(rows.map(r=>String(r.class_name||'')).filter(Boolean))]
 const visible=group&&groups.includes(group)?rows.filter(r=>r.class_name===group):rows
 const care=students&&canAct(user,'inbox:care')&&['admin','teacher','driver'].includes(user?.role||'')
 const showGrades=students&&canOpen(user,'/dashboard/grades')
 useEffect(()=>{
   if(!care)return
   const ctl=new AbortController()
   api.get<{critical_ids:number[]}>('/learner-care?indicators=1',{signal:ctl.signal})
     .then(res=>{if(!ctl.signal.aborted)setAlerts(res.data.critical_ids)})
     .catch(()=>{if(!ctl.signal.aborted)setAlerts(undefined)})
   return ()=>ctl.abort()
 },[care])
 useEffect(()=>{
   if(!person||!showGrades)return
   const ctl=new AbortController()
   api.get('/grades?student_id='+person.id,{signal:ctl.signal})
    .then(res=>{if(!ctl.signal.aborted)setMarks(rowsFrom(res).filter(r=>Number(r.student_id)===Number(person.id)))})
    .catch(()=>{if(!ctl.signal.aborted)setMarks(undefined)})
   return ()=>ctl.abort()
 },[person,showGrades])
 const heart=(r:Row)=>alerts?.includes(Number(r.id))?<span aria-label="Critical care alert" className="text-red-600">&#9829; Critical alert</span>:null
 return <>
  {groups.length>0&&<div className="flex flex-wrap gap-2">{['',...groups].map(g=><Button key={g} variant={g===group?'default':'outline'} aria-pressed={g===group} onClick={()=>filter(g)}>{g||'All on this page'} ({g?rows.filter(r=>r.class_name===g).length:rows.length})</Button>)}</div>}
  {care&&!alerts&&<p role="status">Care indicators unavailable. Check learner care before relying on this list.</p>}
  <div className="grid grid-cols-[repeat(auto-fill,minmax(145px,1fr))] gap-3" aria-label="Faces">
   {visible.map(r=>{
    const days=r.register_days as {date:string,status:string}[]|undefined
    const rate=days?.length?Math.round(100*days.filter(d=>['present','late','half_day'].includes(d.status)).length/days.length):null
    return <button key={String(r.id)} onClick={()=>{setMarks(undefined);select(r)}} className="space-y-2 rounded-2xl border bg-card p-3 hover:border-primary hover:shadow-md">
     <span className="mx-auto block w-fit rounded-full p-1" style={{background:rate===null?'#d7dfde':'conic-gradient(#20b780 '+rate+'%, #ffc497 0)'}}><Face id={Number(r.id)}/></span>
     <strong className="block break-words">{name(r)}</strong>
     <span className="block text-sm text-muted-foreground">{String(r.class_name||r.department||r.status||'')}</span>
     {rate!==null&&<small>{rate}% attended</small>} {heart(r)}
    </button>
   })}
  </div>
  <Sheet open={!!person} onOpenChange={v=>{if(!v)select(undefined)}}><SheetContent className="space-y-5 overflow-auto">
   {person&&<><Face id={Number(person.id)}/><SheetTitle>{name(person)}</SheetTitle>
   <p>{String(person.class_name||person.department||person.status||'')}</p>
   {heart(person)}
   {students&&person.status==='active'&&canAct(user,'chat:read')&&canAct(user,'chat:send')&&['admin','teacher','master'].includes(user?.role||'')&&
      <details onToggle={e=>{if(e.currentTarget.open)e.currentTarget.querySelector('button')?.focus()}}>
        <summary className="cursor-pointer rounded-xl bg-primary p-3 text-primary-foreground">Message home</summary>
        <FamilyContacts learner={String(person.id)} onOpened={()=>select(undefined)}/>
      </details>}
   {Array.isArray(person.register_days)&&<section><h3>Last ten register days</h3>{person.register_days.length?<Days rows={person.register_days}/>:<p>No marks recorded</p>}</section>}
   {showGrades&&<section><h3>Marks</h3>{marks===undefined?'No marks loaded':marks.length?marks.map((m,i)=><p key={i}>{String(m.subject_name||'Assessment')} &middot; {m.percentage==null?'Pending':String(m.percentage)+'%'}</p>):'No results yet'}</section>}
   <div className="flex flex-wrap items-center gap-3">{actions(person)}</div></>}
  </SheetContent></Sheet>
 </>
}
