import { useEffect, useState, type FormEvent } from 'react';
import api,{fetchPrivateFile,saveDownload} from '@/lib/api';
import { useRequestLease } from '@/hooks/useRequestLease';
import { Button } from '@/components/ui/button';

const fields={about:'About',outline:'Week-by-week outline',help:'Help hours',books:'Textbooks'};
const weights={assignments:'Assignments (%)',tests:'Tests (%)',exam:'Exam (%)',pass:'Overall pass mark (%)',examPass:'Exam minimum (%)'};
type Guide=Record<keyof typeof fields,string>&Record<keyof typeof weights,number>;
type GuideResponse={guide:Guide|null;editable:boolean};

export function CourseGuide({endpoint,code}:{endpoint:string;code:string}){
  const [data,setData]=useState<GuideResponse>();
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const guide=data?.guide;
  const begin=useRequestLease(endpoint+':'+code);
  const url=endpoint+'?subject_code='+encodeURIComponent(code);
  useEffect(()=>{
    const controller=new AbortController();
    void api.get<GuideResponse>(url,{signal:controller.signal})
      .then(({data})=>{if(!controller.signal.aborted)setData(data);})
      .catch(()=>{if(!controller.signal.aborted)setError('The guide could not load.');});
    return ()=>controller.abort();
  },[url]);
  async function perform(task:()=>Promise<void>){
    setBusy(true);setError('');
    try{await task();}catch(e){setError(e instanceof Error?e.message:'The guide could not be loaded.');}
    finally{setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const body=Object.fromEntries([...form].map(([key,value])=>[key,key in weights?Number(value):value]));
    void perform(async()=>{
      const reply=await api.put<GuideResponse>(endpoint,{...body,subject_code:code});
      setData(reply.data);setEditing(false);
    });
  }
  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <h2 className="text-xl font-semibold">Subject guide</h2>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {!data?(!error&&<p>Loading guide…</p>):editing&&data.editable?<form onSubmit={submit} className="space-y-4">
      {Object.entries(fields).map(([key,label])=><label className="block" key={key}>{label}
        <textarea className="mt-1 block w-full rounded-lg border bg-background p-3" rows={3} maxLength={5000} name={key} required defaultValue={guide?.[key as keyof Guide]}/></label>)}
      <p>Assignments, tests and exam weights must total 100%.</p>
      <div className="grid gap-3 sm:grid-cols-3">{Object.entries(weights).map(([key,label])=><label key={key}>{label}
        <input className="block w-full rounded-lg border bg-background p-2" name={key} type="number" min={0} max={100} required defaultValue={guide?.[key as keyof Guide]}/></label>)}</div>
      <Button type="submit" disabled={busy}>Publish guide</Button> <Button type="button" variant="outline" disabled={busy} onClick={()=>{setEditing(false);setError('');}}>Cancel</Button>
    </form>:<>
      {guide?<><div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <section className="min-w-0 space-y-4 rounded-2xl border p-4">
          <h3 className="text-lg font-semibold">What this module is about</h3>
          <p className="whitespace-pre-wrap break-words">{guide.about}</p>
          <h3 className="text-lg font-semibold">Week by week</h3>
          <ol className="divide-y">{guide.outline.split(/\r?\n|(?<=\.)\s+(?=Weeks?\s+\d)/i).filter(Boolean).map((line,i)=>
            <li className="break-words py-3" key={i}>{line}</li>)}</ol>
        </section>
        <div className="min-w-0 space-y-4">
          <section className="space-y-3 rounded-2xl border p-4"><h3 className="text-lg font-semibold">How marks count</h3>
            {(['assignments','tests','exam'] as const).map((key,i)=><div key={key}>
              <div className="flex justify-between"><span>{weights[key].split(' (')[0]}</span><strong>{guide[key]}%</strong></div>
              <div className="mt-1 h-2 rounded-full bg-muted"><div className="h-full rounded-full" style={{width:guide[key]+'%',background:['#ed8533','#418fe8','#17945d'][i]}}/></div>
            </div>)}
          </section>
          <section className="space-y-3 rounded-2xl border p-4"><h3 className="text-lg font-semibold">Good to know</h3>
            <p>Pass mark {guide.pass}% overall, with at least {guide.examPass}% in the exam.</p>
            <dl>{(['help','books'] as const).map(k=><div className="border-t py-2" key={k}>
              <dt className="font-semibold">{fields[k]}</dt><dd className="whitespace-pre-wrap break-words">{guide[k]}</dd></div>)}</dl>
          </section>
        </div>
      </div>
      <Button variant="outline" disabled={busy} onClick={()=>void perform(async()=>{
        const request=begin('pdf');
        const file=await fetchPrivateFile(url+'&format=pdf','application/pdf',request.signal);
        if(request.current())saveDownload(file,'course-guide.pdf');
      })}>Download guide PDF</Button></>:<p>No guide has been published yet.</p>}
      {data.editable&&<Button onClick={()=>setEditing(true)}>{guide?'Edit guide':'Create guide'}</Button>}
    </>}
  </section>;
}
