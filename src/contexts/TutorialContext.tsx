import { canOpen } from '@/config/navigationAccess';
import {useCallback,useEffect,useMemo,useState,type ReactNode} from 'react';
import {useNavigate} from 'react-router-dom';
import {BookOpen,ChevronLeft,ChevronRight,X} from 'lucide-react';
import {tutorialById,tutorials,tutorialsForRole,type Tutorial} from '@/lib/tutorials';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {TutorialContext,type TutorialState} from '@/contexts/tutorial-state';
import {useAuth} from '@/contexts/AuthContext';
import api from '@/lib/api';
const storageKey='academixy_active_tutorial_v2';

function restored():TutorialState{
 try{const value=JSON.parse(sessionStorage.getItem(storageKey)??'null');const tutorial=value&&Number.isInteger(value.tutorialId)?tutorials.find(item=>item.id===value.tutorialId):null;if(tutorial&&Number.isInteger(value.step)&&value.step>=0&&value.step<tutorial.steps.length&&Number.isInteger(value.userId)&&Number.isInteger(value.schoolId)&&typeof value.role==='string'&&tutorial.roles.includes(value.role))return value;}catch{return null;}
 return null;
}

export function TutorialProvider({children}:{children:ReactNode}){
 const navigate=useNavigate();const{user,currentViewRole,currentSchoolId,isLoading}=useAuth();const[state,setState]=useState<TutorialState>(restored);
 const[invite,setInvite]=useState<Tutorial|null>(null);const[progressReady,setProgressReady]=useState(false);
 const[saveWarning,setSaveWarning]=useState(false);const userId=user?.id;const isTestRole=user?.school_test_role_active===true;
 const schoolType=user?.school_type;const available=useMemo(()=>tutorialsForRole(currentViewRole,schoolType),[currentViewRole,schoolType]);
 const tutorial=state?tutorialById(state.tutorialId,currentViewRole,schoolType):null;const step=tutorial&&state?tutorial.steps[state.step]??null:null;
 const persist=useCallback((item:Tutorial,position:number,status:'active'|'completed'|'skipped')=>{if(isTestRole)return;setSaveWarning(false);void api.saveTutorialProgress({tutorial_key:item.key,step:position,status}).then(()=>setSaveWarning(false)).catch(()=>setSaveWarning(true));},[isTestRole]);

 useEffect(()=>{if(isLoading||!userId||isTestRole)return;let current=true;setProgressReady(false);setInvite(null);setSaveWarning(false);void api.getTutorialProgress().then(response=>{if(!current)return;const saved=response.data.tutorials;const active=available.find(item=>saved[item.key]?.status==='active');const intro=available.find(item=>item.key==='student-quick-start')??available.find(item=>item.key==='getting-started')??null;if(active){const position=Math.min(active.steps.length-1,Math.max(0,saved[active.key].step));setState({tutorialId:active.id,step:position,userId,schoolId:currentSchoolId,role:currentViewRole});}else if(intro&&!saved[intro.key])setInvite(intro);setProgressReady(true);}).catch(()=>{if(current){setProgressReady(true);setSaveWarning(true);}});return()=>{current=false;};},[available,currentSchoolId,currentViewRole,isLoading,isTestRole,userId]);
 useEffect(()=>{if(state&&!isLoading&&(!user||!tutorial||state.userId!==user.id||state.schoolId!==currentSchoolId||state.role!==currentViewRole))setState(null);},[state,user,tutorial,isLoading,currentSchoolId,currentViewRole]);
 useEffect(()=>{try{if(state)sessionStorage.setItem(storageKey,JSON.stringify(state));else sessionStorage.removeItem(storageKey);}catch{/* Account-backed progress remains authoritative when browser storage is unavailable. */}},[state]);
 const start=(item:Tutorial)=>{if(!userId||!item.roles.includes(currentViewRole))return;setInvite(null);setState({tutorialId:item.id,step:0,userId,schoolId:currentSchoolId,role:currentViewRole});persist(item,0,'active');};
 const close=()=>setState(null);
 const move=(offset:number)=>setState(current=>{if(!current||!tutorial)return current;const position=Math.max(0,Math.min(tutorial.steps.length-1,current.step+offset));persist(tutorial,position,'active');return{...current,step:position};});
 const act=()=>{if(!step||!tutorial||!state||!canOpen(user,step.path))return;navigate(step.path);if(state.step<tutorial.steps.length-1)move(1);};
 const complete=()=>{if(tutorial&&state)persist(tutorial,state.step,'completed');setState(null);};
 const skipInvite=()=>{if(invite)persist(invite,0,'skipped');setInvite(null);};
 const value={active:state,start,close};
 return <TutorialContext.Provider value={value}>{children}
  {!isLoading&&!isTestRole&&progressReady&&invite&&!state&&<Dialog open onOpenChange={open=>{if(!open)skipInvite();}}><DialogContent><DialogHeader><DialogTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-primary"/>Welcome—would you like a quick tour?</DialogTitle><DialogDescription>{invite.description}. The guide follows you between pages, and your progress is saved to your account.</DialogDescription></DialogHeader><div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={skipInvite}>Not now</Button><Button onClick={()=>start(invite)}>Start tutorial</Button></div></DialogContent></Dialog>}
  {!isLoading&&tutorial&&state&&step&&<aside role="dialog" aria-label="Active tutorial" className="fixed bottom-4 right-4 z-[70] w-[min(24rem,calc(100vw-2rem))] rounded-xl border bg-background shadow-2xl">
   <header className="rounded-t-xl bg-primary p-4 text-primary-foreground"><div className="flex items-start justify-between gap-3"><div><p className="text-xs opacity-80">{tutorial.icon} {tutorial.title}</p><h2 className="font-semibold">{step.title}</h2></div><button aria-label="Pause tutorial" onClick={close} className="rounded p-1 hover:bg-white/20"><X size={18}/></button></div><p className="mt-2 text-xs opacity-80">Step {state.step+1} of {tutorial.steps.length}</p></header>
   <div className="space-y-3 p-4"><p className="text-sm text-muted-foreground">{step.content}</p>{canOpen(user,step.path)&&<Button className="w-full" onClick={act}>{step.action}{state.step<tutorial.steps.length-1&&<ChevronRight className="ml-1 h-4 w-4"/>}</Button>}<p className="text-xs text-muted-foreground" aria-live="polite">{saveWarning?'This device kept your current step, but account sync failed. Your next tutorial action will retry.':'Actions open the relevant page and keep this tutorial active. Progress is saved to your account.'}</p><div className="flex gap-2"><Button variant="outline" className="flex-1" disabled={state.step===0} onClick={()=>move(-1)}><ChevronLeft className="mr-1 h-4 w-4"/>Previous</Button>{state.step===tutorial.steps.length-1?<Button className="flex-1" onClick={complete}>Complete</Button>:<Button variant="outline" className="flex-1" onClick={()=>move(1)}>Next<ChevronRight className="ml-1 h-4 w-4"/></Button>}</div></div>
  </aside>}
 </TutorialContext.Provider>;
}
