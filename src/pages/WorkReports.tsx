import { useAuth } from '@/contexts/AuthContext';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileText, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSchoolData } from '@/hooks/useSchoolData';
import { SchoolPanel, card, field } from '@/components/operations/SchoolPanel';
import { useRequestLease } from '@/hooks/useRequestLease';
import api, { fetchPrivateFile, saveDownload } from '@/lib/api';

type Cell=number|string|null;
type Options=Record<string,string>;
type Report={
  title:string;scope:string;generated_at:string;note:string;export:boolean;
  cards:[string,Cell][];tables:{title:string;columns:string[];rows:Cell[][]}[];
  from:string|null;to:string|null;
  classes?:{class_code:string;name:string}[];modules?:{subject_code:string;name:string}[];
  learners?:{student_code:string;name:string}[];papers?:{code:string;name:string}[];
  can_keys?:boolean;evidence?:boolean;
};
type Selection=Record<string,string>;
const formats={pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',csv:'text/csv'} as const;

function Downloads({path,kind,refresh}:{path:string;kind:string;refresh:()=>Promise<void>}){
  const lease=useRequestLease(path+api.getToken());
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState('');
  async function prepare(format:keyof typeof formats){
    const slot=lease('file');
    setBusy(true);setFailure('');
    try {
      const blob=await fetchPrivateFile('/operations/'+path+'&format='+format,formats[format],slot.signal);
      if(slot.current())saveDownload(blob,'academixy-'+kind+'.'+format);
    } catch(e){
      if(slot.current()){
        setFailure(e instanceof Error?e.message:'Could not download this report.');
        await refresh();
      }
    } finally { if(slot.current())setBusy(false);slot.finish(); }
  }
  return <div className="flex flex-wrap gap-2">
    {(Object.keys(formats) as (keyof typeof formats)[]).map(format=><Button type="button" disabled={busy} key={format}
      variant="outline" size="sm" onClick={()=>void prepare(format)}><Download className="size-4 mr-2"/>
      {format==='xlsx'?'Excel':format.toUpperCase()}</Button>)}
    {failure&&<p role="alert" className="w-full text-sm text-destructive">{failure}</p>}
  </div>;
}

function ReportTable({table}:{table:Report['tables'][number]}){
  const [page,setPage]=useState(0);
  const total=table.rows.length;
  const size=40;
  const last=Math.max(0,Math.ceil(total/size)-1);
  const current=Math.min(page,last);
  return <section className={card}>
    <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-semibold break-words">{table.title}</h3>
      <span className="rounded-full bg-muted px-3 py-1 text-sm">{total}</span></div>
    {total>0?<div className="overflow-x-auto" tabIndex={0} role="region" aria-label={table.title}><table className="w-full text-left text-sm">
      <thead><tr>{table.columns.map(title=><th scope="col" className="p-2 align-bottom text-muted-foreground" key={title}>{title}</th>)}</tr></thead>
      <tbody>{table.rows.slice(current*size,(current+1)*size).map((row,i)=><tr key={i} className="border-t align-top">
        {row.map((value,j)=><td className="p-2 min-w-20 max-w-sm whitespace-pre-line [overflow-wrap:anywhere]" key={j}>{value??'—'}</td>)}
      </tr>)}</tbody></table></div>:<p className="text-sm text-muted-foreground">No entries match this selection.</p>}
    {last>0&&<div className="flex flex-wrap items-center gap-3 text-sm">
      <Button size="sm" variant="outline" onClick={()=>setPage(current-1)} disabled={!current}>Previous</Button>
      Page {current+1} of {last+1}
      <Button size="sm" variant="outline" onClick={()=>setPage(current+1)} disabled={current===last}>Next</Button>
    </div>}
  </section>;
}

function SelectionReport({initial}:{initial:Selection}){
  const [filters,setFilters]=useState(initial);
  const [draft,setDraft]=useState(initial);
  const school=filters.kind==='class';
  const path='reports?'+new URLSearchParams(filters).toString();
  const {data,feedback,load}=useSchoolData<Report>(path);
  const {kind}=filters;
  const dirty=JSON.stringify(draft)!==JSON.stringify(filters);
  function apply(values:Selection){setFilters(values);setDraft(values);}
  function change(key:string,value:string){
    const next={...draft,[key]:value};
    if(key==='class_code')return apply({kind,class_code:value});
    if(['student_code','subject_code','year','term','from','to'].includes(key)){delete next.paper;delete next.keys;}
    if(key==='paper')delete next.keys;
    if(key==='year'&&!value)delete next.term;
    if(['subject_code','student_code','paper','keys'].includes(key)&&!dirty)apply(next);
    else setDraft(next);
  }
  function pick(label:string,key:string,placeholder:string,values:string[][]){
    return <label className="space-y-1 min-w-0"><span>{label}</span><select value={draft[key]||''} className={field}
      onChange={e=>change(key,e.target.value)}>
      <option value="">{placeholder}</option>
      {values.map(([code,name])=><option key={code} value={code}>{name}</option>)}
    </select></label>;
  }
  const personal=kind==='results'||kind==='attendance';
  const ready=data&&(!school||filters.class_code)&&(!personal||filters.student_code);
  return <>
    <form className={card} onSubmit={e=>{e.preventDefault();if(dirty)apply(draft);else void load();}}>
      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {personal&&data&&pick('Learner','student_code','Choose a learner',(data.learners??[]).map(s=>[s.student_code,s.name+' · '+s.student_code]))}
        {data?.classes&&pick('Class','class_code','Choose a class',data.classes.map(c=>[c.class_code,c.name]))}
        {school&&ready&&<>
          {pick('Subject','subject_code','All assigned subjects',(data.modules??[]).map(m=>[m.subject_code,m.name]))}
          {pick('Learner','student_code','Whole class',(data.learners??[]).map(s=>[s.student_code,s.name+' · '+s.student_code]))}
          <label>Academic year<input value={draft.year??''} type="number" min="1900" max={new Date().getFullYear()+1}
            placeholder="All years" className={field} onChange={e=>change('year',e.target.value)}/></label>
          {draft.year&&pick('Term','term','All terms',[1,2,3,4].map(n=>[String(n),'Term '+n]))}
        </>}
        {(!school||ready)&&(['from','to'] as const).map(key=><label key={key}>{key==='from'?'From':'To'}
          <input className={field} type="date" value={draft[key]??data?.[key]??''} onChange={e=>change(key,e.target.value)}/></label>)}
        {!dirty&&!!data?.papers?.length&&pick('Assessment evidence','paper','Learner report',data.papers.map(p=>[p.code,p.name]))}
      </div>
      {data?.can_keys&&draft.paper?.startsWith('quiz-')&&<label className="flex gap-2 items-center text-sm">
        <input type="checkbox" checked={draft.keys==='1'} onChange={e=>change('keys',e.target.checked?'1':'0')}/>
        Include the restricted marking guide in this private staff copy</label>}
      {personal&&data&&<p className="text-sm text-muted-foreground">{data.learners?.length
        ? 'Select one learner. Leave both dates empty for the full history. Results use the date the mark was recorded.'
        : 'No learner records are shared with this account. Ask the school to check your link and access.'}</p>}
      {school&&ready&&<p className="text-sm text-muted-foreground">Choose one learner to find released work. Use both dates to narrow activity within the selected period.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{dirty?'Apply filters':'Refresh'}</Button>
        <Button type="button" variant="outline" onClick={()=>apply({kind})}>Reset filters</Button>
      </div>
      {feedback}
    </form>
    {data&&ready&&!dirty&&<>
      <header className="space-y-3">
        <div className="flex flex-wrap gap-3 items-start justify-between">
          <div><h2 className="text-xl font-semibold">{data.title}</h2>
            <p className="text-sm text-muted-foreground">{data.scope} · {data.generated_at} UTC</p></div>
          {data.export&&<Downloads key={path} path={path} kind={kind} refresh={load}/>}
        </div>
        <p className="text-sm">{data.note}</p>
      </header>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{data.cards.map(([label,number])=>
        <div key={label} className="rounded-xl border bg-card p-4"><dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-semibold break-words">{number??'—'}</dd></div>)}</dl>
      {data.tables.map((table,i)=><ReportTable key={path+i} table={table}/>)}
    </>}
    {data?.classes?.length===0&&<p>No classes assigned yet. Ask the school administrator to check your teaching allocation.</p>}
  </>;
}

function Reports(){
  const [params,setParams]=useSearchParams();
  const {data,feedback}=useSchoolData<Options>('report-options');
  if(!data)return feedback;
  const kinds=Object.keys(data);
  if(!kinds.length)return <p>No reports available for this profile.</p>;
  const kind=kinds.find(k=>k===params.get('kind'))??kinds[0];
  const initial:Selection={kind};
  if(kind==='class')for(const name of ['class_code','subject_code']){
    const code=params.get(name);
    if(code&&/^[a-zA-Z0-9]{13}$/.test(code))initial[name]=code;
  }
  return <>
    <nav aria-label="Report type" className="flex flex-wrap gap-2">
      {Object.entries(data).map(([name,title])=><Button key={name} variant={kind===name?'default':'outline'} aria-pressed={name===kind}
        onClick={()=>setParams({kind:name})}><FileText className="size-4 mr-2"/>{title}</Button>)}
    </nav>
    <SelectionReport key={JSON.stringify(initial)} initial={initial}/>
  </>;
}

export function RestrictedHistory(){
  return <SchoolPanel title="Access and activity history" subtitle="Restricted to the school owner and appointed audit viewers. Exporting needs separate approval.">
    <Button asChild variant="outline"><Link to="/dashboard/activity/full"><ShieldCheck className="size-4 mr-2"/>Activity log</Link></Button>
    <SelectionReport initial={{kind:'audit'}}/>
  </SchoolPanel>;
}

export default function WorkReports(){
  const {user}=useAuth();
  const family=user?.role==='parent'||user?.role==='student';
  return <SchoolPanel title={family?'Learner reports':'Work reports'} subtitle="Choose a report to see current school records within your responsibilities. Downloads include all matching rows.">
    <details className={card}><summary className="cursor-pointer font-medium">How to download a report</summary>
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Choose a report above the filters. Only reports available to your account appear.</li>
        <li>Choose the records and dates you need. Apply any changes and check the preview.</li>
        <li>Choose PDF for printing or Excel for analysis. If downloads are hidden, ask the school owner to check your export permission.</li>
      </ol><Link className="text-primary underline" to="/help-center">Browse tutorials</Link></details>
    <Reports/>
  </SchoolPanel>;
}
