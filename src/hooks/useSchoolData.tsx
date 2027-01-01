import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import api from '@/lib/api';

export function useSchoolData<T>(path:string) {
  const {user,currentSchoolId}=useAuth();
  const scope=JSON.stringify([user?.id,user?.role,currentSchoolId,api.getToken(),path]);
  const lease=useRequestLease(scope);
  const [state,setState]=useState<{scope:string;value:T}>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const writing=useRef<AbortSignal | null>(null);
  const load=useCallback(async()=>{
    const slot=lease('read');
    setError('');
    try {
      const result=await api.get<T>('/operations/'+path,{signal:slot.signal});
      if (slot.current()) setState({scope,value:result.data});
    } catch (e) {
      if (slot.current()) { setState(undefined); setError(e instanceof Error?e.message:'Cannot load this page.'); }
    } finally {slot.finish();}
  },[path,lease,scope]);
  useEffect(()=>{
    // A changed search or school aborts the old lease. The new view must
    // not inherit the previous write's busy flag or confirmation.
    setNotice('');
    setBusy(false);
    void load();
  },[load]);
  const save=useCallback(async (route:string,body:unknown,message:string,method:'put'|'post'='post',onSuccess?:(result:unknown)=>void) => {
    if(writing.current && !writing.current.aborted) return;
    const slot=lease('write');
    if (!slot.current()) return;
    writing.current=slot.signal;
    setBusy(true); setError(''); setNotice('');
    try {
      const result=await api[method]('/operations/'+route,body,{signal:slot.signal});
      if(slot.current()) {
        setNotice(message);
        onSuccess?.(result.data);
        await load();
      }
    } catch(e) {
      if(slot.current()) setError(e instanceof Error?e.message:'Could not save the change.');
    } finally {
      if(slot.current()) setBusy(false);
      if(writing.current===slot.signal) writing.current=null;
      slot.finish();
    }
  },[lease,load]);
  const data=state?.scope===scope?state.value:undefined;
  const feedback=error?<div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive p-3 text-destructive">{error}
      <Button variant="outline" type="button" onClick={()=>void load()}>Refresh</Button></div>
    :<div role="status" className="text-sm text-muted-foreground">{busy?'Saving…':!data?'Loading…':notice}</div>;
  return {data,busy,save,load,feedback};
}
