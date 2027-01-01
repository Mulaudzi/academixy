import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '@/contexts/AuthContext'
import {canAct,canOpen} from '@/config/navigationAccess'
import api from '@/lib/api'
import {Button} from '@/components/ui/button'
import {picture} from './CampusPictures'

export type Folder='announcements'|'requests'|'inbox'|'alerts'|'chat'
type Entry={id?:number;notice_code?:string;request_code?:string;student_code?:string;title?:string;learner?:string;kind?:string;
  type?:string;name?:string;read?:boolean;message?:string;details?:string;last_message?:string;last_message_at?:string;unread_count?:number;
  published_at?:string;created_at?:string;scheduled_at?:string;status?:string;decision?:string}
type Source={key:Folder;label:string;url:string;art:string}
type Line={source:Source;item:Entry;time:string}
const sources:Source[]=[
 {key:'announcements',label:'Announcement',url:'/school-announcements',art:'no-messages'},
 {key:'requests',label:'Guardian request',url:'/guardian-requests',art:'subject-writing'},
 {key:'inbox',label:'Trip slip',url:'/school-notices',art:'no-transport'},
 {key:'alerts',label:'Notification',url:'/notifications',art:'no-events'},
 {key:'chat',label:'Private chat',url:'/chat/threads',art:'meerkat'}]
const keyOf=({source,item}:Line)=>[source.key,item.id??item.notice_code??item.request_code,item.student_code].join('/')
const title=(row:Entry)=>row.title||row.name||[row.learner,row.kind?.replace(/_/g,' ')].filter(Boolean).join(' / ')
export function MessageHistory({open,slips,requests}:{open:(key:Folder,id:string,mode?:string)=>void;slips:boolean;requests:boolean}){
 const {user}=useAuth()
 const [lines,setLines]=useState<Line[]>([])
 const [author,publish]=useState('')
 const [filter,search]=useState('')
 const [page,change]=useState(1)
 const [revision,refresh]=useState(0)
 const [more,setMore]=useState(false)
 const [busy,lock]=useState(true)
 const [errors,warn]=useState<string[]>([])
 const [read,mark]=useState<number[]>([])
 const [failed,fail]=useState(false)
 const chat=canAct(user,'chat:read'),alerts=canOpen(user,'/dashboard/notifications')
 const sync=user?.role==='student'
 useEffect(()=>{
   const ctrl=new AbortController()
   const signal=ctrl.signal
   const allowed={announcements:true,requests,inbox:slips,alerts,chat:chat&&page===1}
   lock(true);warn([])
   const failed:string[]=[]
   let next=false
   Promise.all(sources.filter(s=>allowed[s.key]).map(async source=>{
     try{
       const path=source.key==='chat'?source.url:source.url+'?limit=25&history_page='+page
       type Data=Entry[]|{choices?:unknown;can_publish?:boolean;requests?:Entry[],notices?:Entry[]}
       const {data}=sync&&source.key==='alerts'&&page===1?
        await api.post<Data>('/notifications/sync',{limit:25},{signal}):await api.get<Data>(path,{signal})
       if(!signal.aborted&&source.key==='announcements'&&!Array.isArray(data))publish(data.choices?(data.can_publish?'Tell everyone':'Tell my class'):'')
       const list=Array.isArray(data)?data:data.requests??data.notices
       if(!list)throw Error()
       if(list.length>=25&&source.key!=='chat')next=true
       return list.map(item=>({source,item,time:item.last_message_at||item.scheduled_at||item.published_at||item.created_at||''}))
     }catch{failed.push(source.label);return []}
   })).then(parts=>{
     if(signal.aborted)return
     const fresh=parts.flat()
     setLines(previous=>[...new Map([...(page===1?[]:previous),...fresh].map(line=>[keyOf(line),line])).values()].sort((a,b)=>b.time.localeCompare(a.time)))
     warn(failed);setMore(next);lock(false)
   })
   return ()=>ctrl.abort()
 },[chat,alerts,sync,slips,requests,page,revision])
 const visible=lines.filter(({item,source})=>[title(item),item.message,item.details,item.last_message,item.status,source.label].join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
 const actions:[string,string,Folder,string?][]=[]
 if(author)actions.push([author,'no-messages','announcements','none'],['Ask yes or no','subject-writing','announcements','quick'])
 if(slips)actions.push(['Trip slip','no-transport','inbox'])
 if(chat)actions.push(['Private chat','meerkat','chat'])
 if(requests)actions.push(['Absence notes','no-attendance','requests'])
 return <section aria-label="Combined inbox"  className="space-y-3">
   {!!actions.length&&<>
    <h2 className="text-xl font-bold">What do you want to send?</h2>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(115px,1fr))]">{actions.map(([name,art,key,mode])=>
      <button data-guide={key==='chat'?'chat':key==='requests'?'absence':key==='inbox'?'trips':undefined} key={name} className="rounded-2xl border bg-card p-3 font-semibold hover:ring-2 hover:ring-primary" onClick={()=>open(key,'',mode)}>
        <img className="mx-auto mb-2 h-20" src={picture(art)} alt=""/>{name}</button>)}</div></>}
   <div className="flex flex-wrap items-center gap-3"><h2 className="mr-auto text-xl font-bold">Inbox</h2>
    <input className="min-w-0 max-w-full rounded-xl border bg-card p-2" type="search" placeholder="Search loaded messages" aria-label="Search loaded messages" value={filter} onChange={e=>search(e.target.value)}/>
    <Button data-guide="refresh" variant="outline" disabled={busy} onClick={()=>{change(1);refresh(n=>n+1)}}>Refresh inbox</Button></div>
   {errors.length>0&&<p role="alert">Could not load {errors.join(', ')}. <button className="underline" onClick={()=>refresh(n=>n+1)}>Retry</button></p>}
   {failed&&<p role="alert">Could not mark the notification as read. Please try again.</p>}
   <div className="divide-y rounded-2xl border bg-card">
    {visible.map(({source,item,time})=>{
      const id=String(item.notice_code||item.request_code||item.id)
      const unread=source.key==='alerts'?!item.read&&!read.includes(Number(id)):!!item.unread_count
      return <article className="flex items-start gap-3 p-3 sm:p-5" key={keyOf({source,item,time})}>
        <img alt="" className="h-12 w-12 rounded-xl bg-emerald-50 p-1" src={picture(source.art)}/>
        <div className="min-w-0 flex-1 space-y-1 break-words">
          <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground"><span>{unread&&<b className="mr-2 text-primary">New</b>}{source.label} {item.status||item.decision}</span><time>{time.slice(0,16).replace('T',' ')}</time></div>
          <h3 className="font-semibold">{title(item)}</h3>
          {source.key==='alerts'?<>
            {item.message?.split('\n').map((line,i)=><p key={i}>{line.startsWith('Was: ')?<del>{line}</del>:line.startsWith('Now: ')?<strong>&rarr; {line}</strong>:line}</p>)}
            {item.type==='timetable'&&canOpen(user,'/dashboard/timetable')&&<Link className="mr-4 underline" to="/dashboard/timetable">See my week</Link>}
            {unread&&canAct(user,'notifications:write')&&<button className="underline" onClick={async()=>{try{fail(false);await api.markNotificationRead(Number(id));mark(old=>[...old,Number(id)])}catch{fail(true)}}}>Got it</button>}
          </>:<>
            <p className="line-clamp-2 text-sm text-muted-foreground">{item.last_message||item.details||item.learner}</p>
            <button className="py-2 text-sm font-semibold underline" onClick={()=>source.key==='chat'?window.dispatchEvent(new CustomEvent('academixy:open-chat',{detail:Number(id)})):open(source.key,id)}>Open {source.label.toLowerCase()}</button>
          </>}
        </div>
      </article>
    })}
    {!busy&&!visible.length&&<p className="p-5">{filter?'No matches in loaded history.':errors.length?'Some messages are unavailable.':'No messages yet.'}</p>}
   </div>
   {busy?<p role="status">Loading messages...</p>:more&&<Button disabled={!!errors.length} variant="outline" onClick={()=>change(n=>n+1)}>Load older messages</Button>}
 </section>
}
