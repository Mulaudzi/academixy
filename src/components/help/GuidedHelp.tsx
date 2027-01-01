import {useEffect,useState} from 'react'
import {Link,useLocation} from 'react-router-dom'
import {useAuth} from '@/contexts/AuthContext'
import {canAct,canOpen} from '@/config/navigationAccess'
import {picture} from '@/components/dashboard/CampusPictures'
import {Button} from '@/components/ui/button'

const inbox='/dashboard/school-inbox'
const home='/dashboard'
const guides=[
 ['Read messages','no-messages',inbox,'[data-guide="refresh"]','Open Messages','Refresh inbox','Choose a message to read or reply'],
 ['Contact my school','meerkat',inbox,'[data-guide="chat"]','Open Messages','Choose Private chat','Open contacts and choose the office or a teacher'],
 ['Review trip slips','no-transport',inbox,'[data-guide="trips"]','Open Messages','Choose Trip slip','Check the trip date and reply deadline'],
 ['Find absence notes','no-attendance',inbox,'[data-guide="absence"]','Open Messages','Choose Absence notes','Check the learner and dates on the request'],
 ['Find an announcement','subject-writing',inbox,'[data-guide="announcements"]','Open Messages','Choose Announcements','Read the latest news and check for a reply date'],
 ['Check updates','no-events',home,'[aria-label="Communications and notifications"]','Find the bell','Open your notifications','Select an update to read it'],
 ['Find a page','no-search-results',home,'[aria-label="Search workspace"]','Open your dashboard','Type the page name in search','Choose a matching page'],
 ['Switch appearance','baobab-5-bloom',home,'[aria-label="Toggle appearance"]','Find the sun or moon','Press it to change the theme','Press again to switch back'],
 ['Open a guide','no-guide','/help-center','[data-guide="library"]','Open Help','Choose User Guides','Search for a task and open its walkthrough'],
 ['Find answers','no-content-backpack','/help-center','[data-guide="faq"]','Open Help','Choose FAQs','Open a question to see its answer'],
 ['Call support','meerkat','/help-center','[data-guide="phone"]','Open Help','Check the phone number','Tap to open your dialler'],
 ['Email support','subject-writing','/help-center','[data-guide="email"]','Open Help','Choose Email Academixy','Describe the problem without private details']
]
export function GuidedHelp(){
 const {user}=useAuth()
 const [choice,select]=useState('')
 const allowed=guides.filter(([, ,path,target])=>canOpen(user,path)&&
   (!target.includes('chat')||canAct(user,'chat:read'))&&(!target.includes('trips')||canAct(user,'inbox:slips'))&&
   (!target.includes('absence')||canAct(user,'inbox:guardian'))&&(!target.includes('notifications')||canOpen(user,'/dashboard/notifications'))).slice(0,6)
 const current=allowed.find(([name])=>choice===name)
 return <section className="space-y-5">
  <h1 className="text-3xl font-bold">What do you need help with?</h1>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{allowed.map(([name,art])=>
    <button key={name} aria-pressed={name===choice} className="rounded-2xl border bg-card p-3 font-semibold aria-pressed:ring-2 aria-pressed:ring-primary" onClick={()=>select(name)}>
     <img className="mx-auto h-24" alt="" src={picture(art)}/>{name}</button>)}</div>
  {current&&<div className="rounded-2xl bg-muted p-4" aria-live="polite">
   <ol className="mb-4 grid gap-3 sm:grid-cols-3">{current.slice(4).map((text,i)=><li key={text}>
    <img className="h-16" alt="" src={picture(['campus',current[1],'all-done'][i])}/>{i+1}. {text}</li>)}</ol>
   <Button asChild><Link to={current[2]} state={{guide:choice}}>Show me on the real page</Link></Button></div>}
 </section>
}

export function GuideSpotlight(){
 const {state,pathname,key}=useLocation()
 useEffect(()=>{
  const guide=guides.find(([name,,path])=>name===state?.guide&&path===pathname)
  if(!guide)return
  let target:HTMLElement|null=null
  const observer=new MutationObserver(find)
  function find(){
    const el=document.querySelector<HTMLElement>(guide![3])
    if(!el?.getClientRects().length)return
    observer.disconnect()
    target=el
    el.dataset.spotlight='true'
    el.scrollIntoView({block:'center'})
    el.focus({preventScroll:true})
  }
  function clear(){observer.disconnect();if(target)delete target.dataset.spotlight}
  observer.observe(document.body,{subtree:true,childList:true})
  find()
  const timer=setTimeout(clear,15000)
  return ()=>{clearTimeout(timer);clear()}
 },[state,pathname,key])
 return <style>{'[data-spotlight="true"]{outline:4px solid #ffb300!important;outline-offset:4px;box-shadow:0 0 0 9px #482600!important}'}</style>
}