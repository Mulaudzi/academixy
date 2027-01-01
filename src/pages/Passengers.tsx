import { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

type Passenger = { id:number; first_name:string; last_name:string; route_name:string };
export default function Passengers() {
  const {user}=useAuth();
  return <DashboardLayout><PassengerList key={String(user?.school_id)+':'+user?.id}/></DashboardLayout>;
}
function PassengerList() {
  const [rows,setRows]=useState<Passenger[]>();
  const [attempt,setAttempt]=useState(0);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const request=new AbortController();
    void api.get<Passenger[]>('/transport/passengers',{signal:request.signal})
      .then(({data})=>{if(!request.signal.aborted) setRows(data);})
      .catch(()=>{if(!request.signal.aborted) setError(true);});
    return ()=>request.abort();
  },[attempt]);
  return <section className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-semibold">Passengers</h1>
    {!rows&&!error&&<p role="status">Loading passengers…</p>}
    {error&&<div><p role="alert">Passengers could not load.</p><Button onClick={()=>{setError(false);setAttempt(value=>value+1);}}>Try again</Button></div>}
    {rows&&rows.length===0&&<p>No passengers are assigned to this vehicle.</p>}
    {rows&&rows.length>0&&<ul className="divide-y rounded-xl border bg-card px-5">{rows.map(person=><li key={person.id} className="py-3">
      <p className="font-medium">{person.first_name} {person.last_name}</p><p className="text-sm text-muted-foreground">{person.route_name}</p>
    </li>)}</ul>}
  </section>;
}
