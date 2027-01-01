import {useEffect,useState,type FormEvent} from 'react';
import {Button} from '@/components/ui/button';
import {useRequestLease} from '@/hooks/useRequestLease';
import api from '@/lib/api';

type Row={id:number;student_code:string;first_name:string;last_name:string;status:string|null;remarks:string|null};
const statuses=['present','late','absent','excused','half_day'] as const;
const field='rounded-md border bg-background px-3 py-2 text-sm';

export function CourseAttendance({classCode,onSaved}: {classCode:string;onSaved:()=>void}) {
  const [date,setDate]=useState(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
  const [rows,setRows]=useState<Row[]>();
  const [changed,setChanged]=useState<Record<string,string>>({});
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const begin=useRequestLease(classCode);
  useEffect(()=>{
    if (!date) return;
    const request=begin('register');
    api.get<{students:Row[]}>('/attendance/class/'+classCode+'?'+new URLSearchParams({date}),{signal:request.signal})
      .then(({data})=>{if(request.current())setRows(data.students);})
      .catch(problem=>{if(request.current())setError(problem instanceof Error?problem.message:'The register could not be opened.');});
    return request.cancel;
  },[begin,classCode,date]);
  async function save(event:FormEvent) {
    event.preventDefault();
    if (busy||!rows||!date) return;
    const attendance=rows.filter(row=>statuses.some(status=>status===changed[row.student_code]))
      .map(row=>({student_id:row.id,status:changed[row.student_code],remarks:row.remarks}));
    if (!attendance.length)return;
    const request=begin('save');
    setBusy(true);setError('');setMessage('');
    try {
      await api.post('/attendance/bulk',{class_code:classCode,date,attendance},{signal:request.signal});
      if (!request.current())return;
      setRows(rows.map(row=>changed[row.student_code]?{...row,status:changed[row.student_code]}:row));
      setChanged({});setMessage('Class register saved.');onSaved();
    } catch(problem) {
      if (request.current())setError(problem instanceof Error?problem.message:'The register could not be saved.');
    } finally {
      if(request.current())setBusy(false);
      request.finish();
    }
  }
  return <form className="space-y-4 rounded-xl border bg-card p-4" onSubmit={save}>
    <h2 className="text-xl font-semibold">Class register</h2>
    <label className="flex items-center gap-2">Attendance date<input className={field} type="date" value={date} required disabled={busy}
      onChange={event=>{setChanged({});setRows(undefined);setError('');setMessage('');setDate(event.target.value);}}/></label>
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {rows?.length===0&&<p>No active learners are listed for this class.</p>}
    <div className="grid gap-2 md:grid-cols-2">
      {rows?.map(row=><label key={row.student_code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
        {row.first_name} {row.last_name}
        <select aria-label={`${row.first_name} ${row.last_name}`.trim()} className={field} value={changed[row.student_code]??row.status??''} onChange={event=>setChanged(list=>({...list,[row.student_code]:event.target.value}))} disabled={busy}>
          <option value="" disabled>Unmarked</option>
          {row.status==='half_day'&&<option value="half_day" disabled>Half day</option>}
          {statuses.map(status=><option key={status} value={status}>{status[0].toUpperCase()+status.slice(1)}</option>)}
        </select>
      </label>)}
    </div>
    {rows&&rows.length>0&&<Button disabled={busy||!Object.keys(changed).length}>Save class register</Button>}
  </form>;
}
