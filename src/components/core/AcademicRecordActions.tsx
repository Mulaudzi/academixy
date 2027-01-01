import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestLease } from '@/hooks/useRequestLease';
import { canAct } from '@/config/navigationAccess';
import api, { downloadLearningPdf } from '@/lib/api';
import { rowsFrom } from './resourceRows';

export function AcademicRecordActions({ student,family }: { student: string;family?:{tertiary:boolean;year?:number;term?:number} }) {
  const { user } = useAuth();
  const isTranscript = family?.tertiary??(user?.school_type === 'university' || user?.school_type === 'college');
  const [term,setTerm]=useState(family?.term||1);
  const [year,setYear]=useState(family?.year||new Date().getFullYear());
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const begin=useRequestLease(JSON.stringify([user?.id,user?.school_id,student]));
  async function download(){
    const lease=begin('pdf');
    setBusy(true);setError('');
    const key=encodeURIComponent(student);
    const url=family?'/operations/family-report?child='+key+'&year='+year+'&term='+term:isTranscript ? '/pdf/transcript/'+key : '/pdf/report-card/'+key+'/'+term+'?year='+year;
    try { await downloadLearningPdf(url,isTranscript?'academic-transcript.pdf':'academic-report.pdf',lease.signal); }
    catch(problem){if(lease.current())setError(problem instanceof Error?problem.message:'The PDF could not be downloaded.');}
    finally{if(lease.current())setBusy(false);lease.finish();}
  }
  if(!family&&!canAct(user,'academic:download'))return null;
  return <div className="space-y-2">
    <div className="flex flex-wrap items-end gap-3">
      {!isTranscript && <>
        <label className="text-sm">Term<select value={term} className="ml-2 rounded border bg-background p-2" onChange={event=>setTerm(Number(event.target.value))}>
          {[1,2,3,4].map(value=><option key={value} value={value}>Term {value}</option>)}
        </select></label>
        <label className="text-sm">Year<Input type="number" value={year || ''} min={1900} max={new Date().getFullYear()+1}
          onChange={event=>setYear(Number(event.target.value))}/></label>
      </>}
      <Button type="button" variant="outline" disabled={busy||(!isTranscript&&(year<1900||year>new Date().getFullYear()+1))} onClick={()=>void download()}>
        {busy?'Preparing PDF…':isTranscript?'Download Academic Transcript':'Download Academic Report'}
      </Button>
    </div>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
  </div>;
}

export function AcademicRecordsDirectory(){
  const {user}=useAuth();
  const enabled=canAct(user,'academic:download') && canAct(user,'read:/students') && canAct(user,'read:/grades');
  const term=user?.school_type==='university'||user?.school_type==='college';
  const [rows,setRows]=useState<{id:string;name:string}[]>([]);
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [chosen,setChosen]=useState('');
  const [error,setError]=useState('');
  const begin=useRequestLease(JSON.stringify([user?.id,user?.school_id,user?.role]));
  useEffect(()=>{
    if(!enabled)return;
    const lease=begin('directory');
    const query=new URLSearchParams({search,page:String(page),limit:'30'});
    void api.get('/students?'+query,{signal:lease.signal})
      .then(result=>{if(lease.current()){
        setError('');setRows(rowsFrom(result).map(row=>({id:String(row.entity_code??row.student_code??row.id),name:[row.first_name,row.last_name].filter(Boolean).join(' ')})));
      }}).catch(problem=>{if(lease.current()){setRows([]);setError(problem instanceof Error?problem.message:'Unable to load learners.');}})
      .finally(lease.finish);
    return lease.cancel;
  },[begin,enabled,page,search]);
  if(!enabled) return null;
  return <section aria-labelledby="academic-records" className="space-y-4 rounded-lg border bg-card p-4">
    <h2 id="academic-records" className="text-lg font-semibold">{term?'Academic Transcripts':'Learner Academic Reports'}</h2>
    <Input aria-label={term?'Search students':'Search learners'} value={search} placeholder="Search by name"
      onChange={event=>{setPage(1);setSearch(event.target.value);setChosen('');}}/>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {rows.length>0 ? <ul className="divide-y">{rows.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <Link className="underline" to={'/dashboard/students/'+encodeURIComponent(row.id)}>{row.name}</Link>
      <Button type="button" size="sm" variant="outline" onClick={()=>setChosen(chosen===row.id?'':row.id)}>Open records</Button>
      {chosen===row.id&&<div className="w-full"><AcademicRecordActions key={row.id} student={row.id}/></div>}
    </li>)}</ul> : <p className="text-sm text-muted-foreground">No matching records.</p>}
    <div className="flex gap-2"><Button type="button" variant="outline" disabled={page===1} onClick={()=>{setChosen('');setPage(page-1);}}>Previous</Button>
      <Button type="button" variant="outline" disabled={rows.length<30} onClick={()=>{setChosen('');setPage(page+1);}}>Next</Button></div>
  </section>;
}

