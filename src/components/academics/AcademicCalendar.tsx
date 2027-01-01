import {useEffect,useState} from 'react';
import api from '@/lib/api';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';

type Period={starts:string;ends:string;opens:string};
type Calendar={periods:Period[];label:string;saved:boolean};
export function AcademicCalendar(){
  const [year,setYear]=useState(new Date().getFullYear()+Number(new Date().getMonth()===11));
  const [calendar,setCalendar]=useState<Calendar>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const ctrl=new AbortController();
    setError('');setCalendar(undefined);
    void api.get<Calendar>('/academics/calendar?year='+year,{signal:ctrl.signal}).then(r=>{
      if(!ctrl.signal.aborted)setCalendar(r.data);
    }).catch(()=>{if(!ctrl.signal.aborted)setError('School dates could not load.');});
    return ()=>ctrl.abort();
  },[year]);
  const origin=Date.UTC(year,0,1)
  const pct=(value:string)=>Math.max(0,Math.min(100,(Date.parse(value)-origin)*100/(Date.UTC(year+1,0,1)-origin)))
  const conflict=calendar?.periods.some((p,i)=>!p.starts||!p.ends||!p.opens||p.starts>p.ends||p.opens>p.ends||i>0&&calendar.periods[i-1].ends>=p.starts)
  async function save(){
    setBusy(true);setError('');
    try{setCalendar((await api.put<Calendar>('/academics/calendar',{year,periods:calendar?.periods})).data);}
    catch(e){setError(e instanceof Error?e.message:'Calendar could not be saved.');}
    finally{setBusy(false);}
  }
  return <section className="max-w-3xl space-y-4 rounded-xl border bg-card p-5">
    <h2 className="text-xl font-semibold">Academic calendar</h2>
    <div className="flex items-center gap-3"><Button variant="outline" disabled={busy||year<=2000} onClick={()=>setYear(year-1)}>Previous year</Button>
      <strong>{year}</strong><Button variant="outline" disabled={busy||year>=2100} onClick={()=>setYear(year+1)}>Next year</Button></div>
    {calendar&&<><p className="text-sm">Choose when students and families can see each timetable. Dates follow South African time.</p>
    <div className="rounded-xl bg-muted p-2">
      <div className="grid grid-cols-12 text-center text-xs">{Array.from('JFMAMJJASOND',(m,i)=><span key={i}>{m}</span>)}</div>
      <div className="relative mt-2 h-9">{calendar.periods.map((p,i)=>p.starts&&p.ends&&<div key={i}
        className="absolute overflow-hidden rounded-lg bg-violet-200 py-2 text-center text-sm font-bold text-violet-950 even:bg-sky-200"
        style={{left:pct(p.starts)+'%',width:Math.max(0,pct(p.ends)-pct(p.starts))+'%'}}>{calendar.label} {i+1}</div>)}</div>
    </div>
    {conflict&&<p role="alert" className="text-destructive">Choose complete dates in order. Periods cannot overlap and timetables must open by the last day.</p>}
    {calendar.periods.map((p,i)=><fieldset disabled={busy} key={i} className="grid gap-3 sm:grid-cols-3">
      <legend className="font-medium">{calendar.label} {i+1}</legend>
      {(['starts','ends','opens'] as const).map(k=><label key={k} className="text-sm">{{starts:'Starts',ends:'Ends',opens:'Timetable opens'}[k]}
        <Input type="date" value={p[k]} onChange={e=>setCalendar({...calendar,saved:false,periods:calendar.periods.map((r,j)=>i===j?{...r,[k]:e.target.value}:r)})}/></label>)}
    </fieldset>)}
    <Button disabled={busy||conflict} onClick={()=>void save()}>Save calendar</Button>
    <p role="status" className="text-sm">{calendar.saved?'Calendar saved.':'Review and save these dates to apply them.'}</p></>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
  </section>;
}
