import {useRef, useSyncExternalStore} from 'react';

/** UI-only serialization. An accepted write is not cancelled by route teardown. */
const owners=new Map<string,symbol>();
const listeners=new Set<()=>void>();
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
const notify=()=>{for(const listener of listeners)listener();};
export function useProfileMutation(kind:string){
  const held=useRef(false);
  const busy=useSyncExternalStore(subscribe,()=>owners.has(kind),()=>false);
  return {busy,owns:()=>held.current,pending:()=>owners.has(kind),acquire:()=>{
    if(owners.has(kind))return null;
    const owner=Symbol(kind);held.current=true;owners.set(kind,owner);notify();
    return ()=>{if(owners.get(kind)===owner){held.current=false;owners.delete(kind);notify();}};
  }};
}
