import {useEffect,useState,type FormEvent} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import api from '@/lib/api';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import {schoolTerminology} from '@/lib/schoolProfile';
import {rowsFrom} from './resourceRows';

type Rule={failing_below:number;attention_below:number;minimum_results:number};
type Progress={rule:Rule;learners:{id:number;name:string;marked:number;average:number|null;status:keyof typeof states}[]};
const names:Record<keyof Rule,string>={failing_below:'Failing below (%)',attention_below:'Needs attention below (%)',minimum_results:'Minimum recorded results'};
const states={failing:'Failing',falling_behind:'Falling behind',insufficient_evidence:'Too few results',on_track:'On track'};

export function AcademicProgress(){
  const {user}=useAuth();
  const enabled=['owner','admin','master','developer','teacher'].includes(user?.role??'');
  const subjectLabel=schoolTerminology(user?.school_type).subjectSingular;
  const scope=JSON.stringify([user?.id,user?.school_id,user?.role]);
  return enabled ? <ProgressSection key={scope} scope={scope} subjectLabel={subjectLabel}
    canEdit={!user?.school_test_role_active&&user?.school_access_level!=='view'}/> : null;
}
function ProgressSection({scope,subjectLabel,canEdit}:{scope:string;subjectLabel:string;canEdit:boolean}){
  const begin=useRequestLease(scope);
  const [subjects,setSubjects]=useState<{id:string;name:string}[]>([]);
  const [id,setId]=useState('');
  const [year,setYear]=useState(new Date().getFullYear());
  const [term,setTerm]=useState(1);
  const [rule,setRule]=useState<Rule>();
  const [rows,setRows]=useState<Progress['learners']>([]);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    const lease=begin('options');
    void api.get('/subjects?limit=200',{signal:lease.signal})
      .then(result=>{if(lease.current())setSubjects(rowsFrom(result).map(item=>({id:String(item.id),name:String(item.name)})));})
      .catch(()=>{if(lease.current())setError('Could not load subjects or modules.');}).finally(lease.finish);
    return lease.cancel;
  },[begin]);

  async function load(){
    if(!id)return;
    const lease=begin('progress');setBusy(true);setError('');setMessage('');setRows([]);setRule(undefined);
    try{
      const {data}=await api.get<Progress>(`/learning/progress/${id}?year=${year}&term=${term}`,{signal:lease.signal});
      if(lease.current()){setRule(data.rule);setRows(data.learners);}
    }catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Could not load progress.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }

  async function save(event:FormEvent){
    event.preventDefault();
    if(!rule||!id||!canEdit)return;
    const lease=begin('progress');setBusy(true);setError('');
    try{
      await api.put('/learning/progress/'+id,rule,{signal:lease.signal});
      if(lease.current()){
        lease.finish();
        await load();setMessage('Rules saved. The table reflects the latest grading thresholds.');
      }
    }catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'Could not save progress rules.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }
  const counts = Object.fromEntries(Object.keys(states).map(key=>[key,rows.filter(row=>row.status===key).length]));

  return <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="academic-progress">
    <h2 className="text-lg font-semibold" id="academic-progress">Learners needing attention</h2>
    <p className="text-sm text-muted-foreground">Uses the average of recorded assessments. Missing marks are excluded; too few results are marked separately.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">{subjectLabel}<select className="block rounded border bg-background p-2" value={id} disabled={busy}
        onChange={event=>{setId(event.target.value);setRule(undefined);setRows([]);setMessage('');setError('');}}>
        <option value="">Choose a {subjectLabel.toLowerCase()}</option>{subjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label className="text-sm">Year<Input type="number" value={year||''} min={1900} max={new Date().getFullYear()+1} disabled={busy}
        onChange={event=>{setYear(Number(event.target.value));setRule(undefined);setRows([]);}}/></label>
      <label className="text-sm">Term<select className="block rounded border bg-background p-2" value={term} disabled={busy}
        onChange={event=>{setTerm(Number(event.target.value));setRule(undefined);setRows([]);}}>
        {[1,2,3,4].map(value=><option key={value} value={value}>Term {value}</option>)}</select></label>
      <Button type="button" onClick={()=>void load()} disabled={busy||!id}>View progress</Button>
    </div>
    {rule&&<form onSubmit={save} className="flex flex-wrap items-end gap-3">
      {(Object.keys(names) as (keyof Rule)[]).map(key=><label className="text-sm" key={key}>{names[key]}
        <Input type="number" required min={1} max={key==='minimum_results'?50:100} value={rule[key]||''} disabled={busy||!canEdit}
          onChange={event=>setRule(current=>current&&({...current,[key]:Number(event.target.value)}))}/></label>)}
      {canEdit&&<Button type="submit" variant="outline" disabled={busy}>Save rules</Button>}
    </form>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
    {rule&&<><div className="flex flex-wrap gap-3 text-sm">{Object.entries(states).map(([key,label])=><span key={key}>{label} <strong>{counts[key]??0}</strong></span>)}</div>
      <div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Learner</th><th>Recorded results</th><th>Average</th><th>Attention</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id} className={row.status==='failing'?'border-t bg-destructive/10':row.status==='falling_behind'?'border-t bg-warning/10':'border-t'}>
          <td className="py-2">{row.name}</td><td>{row.marked}</td><td>{row.average===null?'—':row.average+'%'}</td><td>{states[row.status]}</td>
        </tr>)}</tbody></table></div></>}
  </section>;
}

