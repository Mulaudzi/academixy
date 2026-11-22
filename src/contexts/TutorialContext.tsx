import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {useNavigate} from 'react-router-dom';
import {ChevronLeft,ChevronRight,X} from 'lucide-react';
import {tutorials,type Tutorial} from '@/lib/tutorials';
import {Button} from '@/components/ui/button';
import {TutorialContext,type TutorialState} from '@/contexts/tutorial-state';
import {useAuth} from '@/contexts/AuthContext';
const storageKey='academixy_active_tutorial_v1';

function restored():TutorialState{
 try{
  const value=JSON.parse(sessionStorage.getItem(storageKey)??'null');
  const tutorial=value&&Number.isInteger(value.tutorialId)?tutorials.find(item=>item.id===value.tutorialId):null;
  if(tutorial&&Number.isInteger(value.step)&&value.step>=0&&value.step<tutorial.steps.length&&Number.isInteger(value.userId)&&Number.isInteger(value.schoolId)&&tutorial.roles.includes(value.role))return value;
 }catch{return null;}
 return null;
}

export function TutorialProvider({children}:{children:ReactNode}){
 const navigate=useNavigate();const{user,currentViewRole,currentSchoolId,isLoading}=useAuth();const[state,setState]=useState<TutorialState>(restored);
 const tutorial=useMemo(()=>tutorials.find(item=>item.id===state?.tutorialId&&item.roles.includes(currentViewRole))??null,[currentViewRole,state?.tutorialId]);
 const step=tutorial&&state?tutorial.steps[state.step]??null:null;
 useEffect(()=>{if(state&&!isLoading&&(!user||!tutorial||state.userId!==user.id||state.schoolId!==currentSchoolId||state.role!==currentViewRole))setState(null);},[state,user,tutorial,isLoading,currentSchoolId,currentViewRole]);
 useEffect(()=>{if(state)sessionStorage.setItem(storageKey,JSON.stringify(state));else sessionStorage.removeItem(storageKey);},[state]);
 const value={active:state,start:(item:Tutorial)=>{if(user&&item.roles.includes(currentViewRole))setState({tutorialId:item.id,step:0,userId:user.id,schoolId:currentSchoolId,role:currentViewRole});},close:()=>setState(null)};
 const move=(offset:number)=>setState(current=>current&&tutorial?{...current,step:Math.max(0,Math.min(tutorial.steps.length-1,current.step+offset))}:current);
 const act=()=>{
  if(!step||!tutorial)return;
  navigate(step.path);
  if(state.step<tutorial.steps.length-1)move(1);
 };
 return <TutorialContext.Provider value={value}>{children}{!isLoading&&tutorial&&state&&step&&<aside role="dialog" aria-label="Active tutorial" className="fixed bottom-4 right-4 z-[70] w-[min(24rem,calc(100vw-2rem))] rounded-xl border bg-background shadow-2xl">
  <header className="rounded-t-xl bg-primary p-4 text-primary-foreground"><div className="flex items-start justify-between gap-3"><div><p className="text-xs opacity-80">{tutorial.icon} {tutorial.title}</p><h2 className="font-semibold">{step.title}</h2></div><button aria-label="Close tutorial" onClick={()=>setState(null)} className="rounded p-1 hover:bg-white/20"><X size={18}/></button></div><p className="mt-2 text-xs opacity-80">Step {state.step+1} of {tutorial.steps.length}</p></header>
  <div className="space-y-3 p-4"><p className="text-sm text-muted-foreground">{step.content}</p><Button className="w-full" onClick={act}>{step.action}{state.step<tutorial.steps.length-1&&<ChevronRight className="ml-1 h-4 w-4"/>}</Button><p className="text-xs text-muted-foreground" aria-live="polite">Actions open the relevant page and keep this tutorial active.</p><div className="flex gap-2"><Button variant="outline" className="flex-1" disabled={state.step===0} onClick={()=>move(-1)}><ChevronLeft className="mr-1 h-4 w-4"/>Previous</Button>{state.step===tutorial.steps.length-1?<Button className="flex-1" onClick={()=>setState(null)}>Complete</Button>:<Button variant="outline" className="flex-1" onClick={()=>move(1)}>Next<ChevronRight className="ml-1 h-4 w-4"/></Button>}</div></div>
 </aside>}</TutorialContext.Provider>;
}
