import { MarkingAssistant } from '@/components/academics/MarkingAssistant';
import {Face} from '../dashboard/CampusPictures'
import { canAct } from '@/config/navigationAccess';
import {useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import api from '@/lib/api';
import {rowsFrom,type Row} from './resourceRows';

export function ExamMarks({exam,reload}:{exam:Row;reload?:()=>Promise<void>}) {
  const {user,currentSchoolId}=useAuth();const school=currentSchoolId??user?.school_id;
  if(!user||!canAct(user, 'exams:mark')||!['admin','master','developer','owner','teacher'].includes(user.role)||(exam.school_id!=null&&Number(exam.school_id)!==school))return null;
  if (user.role === 'teacher' && exam.can_enter_marks != null && Number(exam.can_enter_marks) !== 1) return null;
  const scope=JSON.stringify([user.id,school,user.role,exam.id,exam.class_id,exam.total_marks,exam.name,exam.updated_at]);
  return <ScopedMarks key={scope} exam={exam} scope={scope} school={school} reload={reload}/>;
}
function ScopedMarks({exam,scope,school,reload}:{exam:Row;scope:string;school:number|undefined;reload?:()=>Promise<void>}) {
  const begin=useRequestLease(scope),session=useRef<ReturnType<typeof begin>|null>(null),ready=useRef(false),writing=useRef(false);
  const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[failed,setFailed]=useState(false),[saving,setSaving]=useState(false),[pending,setPending]=useState(false);
  const [students,setStudents]=useState<Row[]>([]),[marks,setMarks]=useState<Record<string,string>>({}),[saved,setSaved]=useState<Record<string,string>>({});
  const revisions=useRef<Record<string,string|number>>({});
  const [details,setDetails]=useState<Row|null>(null),[error,setError]=useState(''),[rowError,setRowError]=useState('');
  function close(){session.current?.cancel();session.current=null;ready.current=false;setOpen(false);setStudents([]);setMarks({});setSaved({});setDetails(null);setError('');setFailed(false);setLoading(false);setSaving(false);}
  async function show(){
    const lease=begin('modal');if(!lease.current())return;session.current=lease;ready.current=false;
    setOpen(true);setLoading(true);setFailed(false);setError('');setStudents([]);setMarks({});setSaved({});setDetails(null);setSaving(false);
    try{
      const response=await api.get<Row>(`/exams/${exam.id}`,{signal:lease.signal});if(!lease.current())return;
      const current=response.data,classId=Number(current?.class_id),total=Number(current?.total_marks);
      if(!current||(String(current.id)!==String(exam.id)&&current.exam_code!==exam.id)||!Number.isInteger(classId)||classId<=0||!Number.isFinite(total)||total<=0)throw Error('Exam details could not be confirmed');
      if(typeof current.marks_context!=='string'||!(/^[a-f0-9]{64}$/).test(current.marks_context))throw Error('Exam context could not be confirmed. Reload after the local API upgrade.');
      const roster:Row[]=[],seen=new Set<number>();let expected:number|undefined;
      for(let page=1;page<=1000;page++){
        if(!lease.current())return;
        const result=await api.get(`/students?limit=100&class_id=${classId}&page=${page}`,{signal:lease.signal});if(!lease.current())return;
        const rows=rowsFrom(result),meta=(result as {meta?:{total?:number;pages?:number;page?:number}}).meta;
        if(meta){
          const count=Number(meta.total),pages=Number(meta.pages);
          if(!Number.isInteger(count)||count<0||!Number.isInteger(pages)||pages<0||pages>1000||Number(meta.page)!==page||(expected!==undefined&&expected!==count))throw Error('Class roster changed while loading. Retry.');
          expected=count;
        }
        for(const student of rows){const id=Number(student.id);if(!Number.isInteger(id)||id<=0||seen.has(id)||Number(student.class_id)!==classId||(school!==undefined&&Number(student.school_id)!==school))throw Error('Class roster could not be confirmed. Retry.');seen.add(id);roster.push(student);}
        if(meta?page>=Number(meta.pages):rows.length<100)break;
        if(page===1000)throw Error('Class roster exceeds the supported loading size');
      }
      if(expected!==undefined&&roster.length!==expected)throw Error('Class roster changed while loading. Retry.');
      const values:Record<string,string>={},versions:Record<string,string|number>={};
      if(!Array.isArray(current.results))throw Error('Saved exam marks could not be loaded');
      const resultIds=new Set<number>();
      for(const result of current.results as Row[]){const id=Number(result.student_id);if(resultIds.has(id))throw Error('Duplicate saved marks require administrator reconciliation before editing');resultIds.add(id);if(result.revision===undefined||result.revision===null)throw Error('Result revisions could not be confirmed. Reload after the local schema upgrade.');versions[String(id)]=result.revision as string|number;if(seen.has(id)&&result.marks_obtained!==null&&result.marks_obtained!==undefined)values[String(id)]=String(result.marks_obtained);}
      if(!lease.current())return;revisions.current=versions;setDetails(current);setStudents(roster);setMarks(values);setSaved(values);ready.current=true;
    }catch(e){if(lease.current()){setFailed(true);setError(e instanceof Error?e.message:'Unable to load marks');}}
    finally{if(lease.current())setLoading(false);}
  }
  async function save(e:React.FormEvent){
    e.preventDefault();const modal=session.current;if(!modal?.current()||!ready.current||writing.current||!details)return;
    const records:{student_id:number;marks_obtained:number;expected_revision:string|number|null}[]=[];
    for(const student of students){
      const id=String(student.id),value=(marks[id]??'').trim(),original=saved[id]??'';
      if(value===original||(value!==''&&original!==''&&Number(value)===Number(original)))continue;
      if(value===''&&original!==''){setError('Clearing a saved mark is not supported. Enter a number, or cancel to restore it.');return;}
      if(value==='')continue;
      if(!/^\d+(?:\.\d{1,2})?$/.test(value)||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>Number(details.total_marks)||Number(value)>9999.99){setError('Marks must be between zero and the exam total, with at most two decimal places');return;}
      records.push({student_id:Number(student.id),marks_obtained:Number(value),expected_revision:revisions.current[id]??null});
    }
    if(!records.length){setError('Enter at least one changed mark');return;}
    const write=begin('write');if(!write.current())return;writing.current=true;setPending(true);setSaving(true);setError('');
    try{
      await api.post(`/exams/${exam.id}/marks`,{marks:records,expected_exam_context:details.marks_context});if(!modal.current())return;close();
      const refresh=begin('refresh');if(refresh.current())try{await reload?.();}catch{if(refresh.current())setRowError('Marks were saved, but the exam list could not be refreshed. Refresh the page.');}finally{refresh.finish();}
    }catch(e){if(modal.current())setError(e instanceof Error?e.message:'Unable to confirm marks; reopen to check before retrying');}
    finally{writing.current=false;if(write.current())setPending(false);if(modal.current())setSaving(false);write.finish();}
  }
  return <><Button size="sm" onClick={()=>void show()}>Enter marks</Button>{rowError&&<p role="alert">{rowError}</p>}
    <Dialog open={open} onOpenChange={next=>{if(!next)close();}}><DialogContent className="max-h-[85vh] overflow-auto"><DialogHeader><DialogTitle>Marks: {String(details?.name??exam.name)}</DialogTitle></DialogHeader>
      <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">Check the totals and the learner names before saving.</p>
      <p className="text-sm">Marks stay private until a teacher releases them in Results. Reopening loads saved marks. Cancel discards unsaved edits. A changed result must be reloaded before retrying a conflict. Only changed marks are saved; clearing does not delete a saved mark.</p>
      {loading&&<p role="status">Loading exam and class…</p>}
      {!loading&&!failed&&details&&<MarkingAssistant key={String(exam.id)} kind="exam" record={Number(exam.id)} maximum={Number(details.total_marks)}/>}
      <form className="space-y-4" onSubmit={save}><fieldset disabled={loading||failed||saving} className="space-y-4">
        <p>{Object.values(marks).filter(m=>String(m).trim()).length} of {students.length} marked. Maximum {String(details?.total_marks??'')}. Press Enter for the next learner.</p>
        {students.map((s,i)=><div key={String(s.id)} className="flex items-center gap-3 [&_img]:w-10"><Face id={Number(s.id)}/><label htmlFor={'marks-'+s.id}>{String(s.first_name)} {String(s.last_name)}</label><input className="ml-auto w-24 border rounded p-2 bg-background" id={'marks-'+s.id} onKeyDown={e=>{
          if(e.key==='Enter'){e.preventDefault();const next=students[i+1]
            if(next)document.getElementById('marks-'+next.id)?.focus()
            else e.currentTarget.form?.querySelector<HTMLButtonElement>('button[type=submit]')?.focus()
          }
        }} type="number" min={0} max={Math.min(Number(details?.total_marks),9999.99)} step="0.01" value={marks[String(s.id)]??''} onChange={e=>setMarks(m=>({...m,[String(s.id)]:e.target.value}))}/></div>)}
      </fieldset>
      {!loading&&!failed&&!students.length&&<p>No students are currently enrolled in this class.</p>}
      {error&&<p role="alert">{error}</p>}{failed&&<Button type="button" variant="outline" onClick={()=>void show()}>Retry</Button>}
      <Button type="submit" disabled={pending||loading||failed||!students.length}>Save marks</Button></form>
    </DialogContent></Dialog></>;
}
