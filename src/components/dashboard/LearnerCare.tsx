import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { useRequestLease } from '@/hooks/useRequestLease';

type Info = {
  learners: {id:number;name:string}[];
  links: {name:string;student_id:number;parent_id:number;granted:number}[];
  staff: {name:string;user_id:number;granted:number}[];
  alerts: {name:string;allergy:string;actionPlan:string}[];
  profile?: Record<string,string>;
  revision?: number;
  updated?: string;
  editable:boolean;
};
const fields = {allergy:'Allergies',severity:'Highest severity',actionPlan:'What to do in an emergency',
  conditions:'Health conditions',medicine:'Medicines',doctor:'Doctor and contact details',medicalAid:'Medical aid name',
  emergencyContacts:'Emergency contacts in calling order, one per line',diet:'Dietary needs',notes:'Notes for the school'};
const input='block w-full rounded-md border bg-background p-2';

export function LearnerCare({scope,sharingOnly=false}:{scope:string;sharingOnly?:boolean}) {
  const endpoint=sharingOnly?'/learner-sharing':'/learner-care';
  const begin=useRequestLease(scope);
  const [data,setData]=useState<Info>();
  const [id,select]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const load=useCallback(async(body?:object)=>{
    const lease=begin();
    setBusy(true);setError('');setSaved(false);
    try {
      if(body) await api.post(endpoint,body,{signal:lease.signal});
      const result=await api.get<Info>(endpoint+'?learner='+id,{signal:lease.signal});
      if(lease.current()){setData(result.data);setSaved(!!body);}
    } catch(e) {
      if(lease.current()){setData(undefined);setError(e instanceof Error?e.message:'Health information unavailable');}
    } finally {if(lease.current())setBusy(false);lease.finish();}
  },[begin,id,endpoint]);
  useEffect(()=>{void load();},[load]);
  return <section className="space-y-4 rounded-lg border p-4">
    <h2 className="text-xl font-semibold">{sharingOnly?'Family access':'Health and consent'}</h2>
    {sharingOnly && data && !data.links.length && <p>No eligible linked guardians.</p>}
    {error && <p role="alert">{error} <Button onClick={()=>{select(0);void load();}}>Refresh</Button></p>}
    {saved && <p role="status">Saved</p>}
    {busy && <p role="status">Loading…</p>}
    {data && <>
      {data.links.length>0 && <div>{!sharingOnly && <h3>Family access</h3>}<p>Allow a linked guardian to see your marks, attendance and shared health information. Withdraw access at any time.</p>
        {data.links.map(l=><Button className="m-1" key={l.parent_id} disabled={busy || !data.editable} onClick={()=>void load({action:'share',learner:Number(l.student_id),target:Number(l.parent_id),grant:!Number(l.granted)})}>
          {Number(l.granted)?'Withdraw access for':'Share with'} {l.name}</Button>)}</div>}
      {data.staff.length>0 && <details><summary>School nurse access</summary><p>Assign only the designated school nurse. This grants access to all learner health profiles.</p>
        {data.staff.map(s=><Button className="m-1" variant="outline" key={s.user_id} disabled={busy || !data.editable}
          onClick={()=>void load({action:'nurse',target:Number(s.user_id),grant:!Number(s.granted)})}>{Number(s.granted)?'Remove':'Grant'} nurse access · {s.name}</Button>)}</details>}
      {data.alerts.map((a,i)=><div className="rounded border border-destructive p-3" key={i}><strong>{a.name} · Severe allergy</strong><p>{a.allergy}</p><p>{a.actionPlan}</p></div>)}
      {!sharingOnly && !data.learners.length && !data.alerts.length && <p>No health information available for this role.</p>}
      {data.learners.length>0 && <label>Learner<select className={input} value={id} disabled={busy} onChange={e=>{setData(undefined);select(Number(e.target.value));}}>
        <option value={0}>Choose a learner</option>{data.learners.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
      {!!id && <form key={id+'-'+data.revision} onSubmit={e=>{
        e.preventDefault();const form=new FormData(e.currentTarget);
        void load({action:'save',learner:id,consent:form.has('consent'),revision:data.revision??0,
          profile:Object.fromEntries(Object.keys(fields).map(k=>[k,form.get(k)]))});
      }}>
        {data.updated && <p>Last updated {data.updated} UTC · Version {data.revision}</p>}
        <fieldset disabled={busy || !data.editable} className="grid gap-3 md:grid-cols-2">
          {Object.entries(fields).map(([name,label])=><label key={name}>{label}
            {name==='severity'?<select name={name} className={input} defaultValue={data.profile?.severity}>
              <option value="">None reported</option><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option></select>
              :<textarea className={input} name={name} maxLength={2000} defaultValue={data.profile?.[name]}/>}</label>)}
          <label><input type="checkbox" required name="consent"/> I am authorised and consent to storing this information for learner care. The learner, authorised guardians, administrators and designated nurses can see it. Assigned teachers and drivers see severe allergies and emergency instructions only.</label>
          <Button>Save health profile</Button>
        </fieldset>
      </form>}
    </>}
  </section>;
}
