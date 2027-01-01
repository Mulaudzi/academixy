import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {Button} from '@/components/ui/button';
import {useAuth} from '@/contexts/AuthContext';
import {useRequestLease} from '@/hooks/useRequestLease';
import api from '@/lib/api';
import { MarkingAssistant } from './MarkingAssistant';
import { canAct } from '@/config/navigationAccess';
import {readTextPdf} from '@/lib/pdfText';

const base='/academics/quizzes';
const field='block w-full rounded-lg border bg-background px-3 py-2 text-sm';
const types=[
  ['choice','Multiple choice'],['boolean','True or false'],['blank','Fill in the blank'],
  ['matching','Matching'],['short','Short answer'],['long','Long answer'],
] as const;
type Kind=typeof types[number][0];
type Pair={left:string;right:string};
type Question={type:Kind;prompt:string;marks:number;options?:string[];key?:number|boolean;
  left?:string[];pairs?:Pair[];accepted?:string[];rubric?:string;case_sensitive?:boolean;spacing_sensitive?:boolean};
type Answer=number|boolean|string|null|(number|null)[];
type Settings={minutes:number;integrity:boolean;immediate?:boolean;shuffle?:boolean;ai?:boolean};
type QuizRow={code:string;title:string;max_marks:number;published_at?:string;can_manage:boolean};
type ManageView={title:string;questions:Question[];settings:Settings;published:boolean;can_manage:true;max_marks:number};
type Attempt={version:number;deadline:number;submitted:boolean};
type StudentView={title:string;settings:Settings;attempt:Attempt|null;can_manage:false;questions?:Question[];answers?:Answer[];
  feedback?:string;score?:number|null;result_status?:string;max_marks:number};
type Review={feedback?:string;review_revision:number;student_code:string;student:string;answers:Answer[];grading:(number|null)[];reviewed_at?:string;focus_changes:number;ai_suggestions?:Record<string,number>|null};

const initialQuestion=():Question=>({type:'short',prompt:'',marks:1,accepted:[]});
const newline=(value: string)=>value.replace(/\r/g,'').split('\n');
const errorText=(error:unknown)=>error instanceof Error?error.message:'The assessment request could not be completed.';

export function OnlineAssessments({classCode,subjectCode,canManage}: {classCode:string;subjectCode:string;canManage:boolean}) {
  const {user}=useAuth();
  const administrator=['owner','admin','master'].includes(user?.role??'')&&user?.school_access_level!=='view';
  const [rows,setRows]=useState<QuizRow[]>([]);
  const [selected,setSelected]=useState('');
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  const [view,setView]=useState<ManageView|StudentView>();
  const begin=useRequestLease(classCode+':'+subjectCode);
  const scope={class_code:classCode,subject_code:subjectCode};
  useEffect(()=>{
    const q=begin('list');
    api.get<QuizRow[]>(base+'?'+new URLSearchParams({class_code:classCode,subject_code:subjectCode}),{signal:q.signal})
      .then(({data})=>{if(q.current())setRows(data);})
      .catch(problem=>{if(q.current())setError(errorText(problem));});
    return q.cancel;
  },[begin,classCode,subjectCode,revision]);
  useEffect(()=>{
    if (!selected||selected==='new')return;
    const q=begin('view');
    api.get<ManageView|StudentView>(base+'/'+selected,{signal:q.signal})
      .then(({data})=>{if(q.current())setView(data);})
      .catch(problem=>{if(q.current())setError(errorText(problem));});
    return q.cancel;
  },[begin,selected,revision]);
  const change=(code:string)=>{setError('');setView(undefined);setSelected(code);};
  return <section aria-labelledby="online-assessments" className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold" id="online-assessments">Online assessments</h2>
      {canManage&&canAct(user,'quiz:create')&&<Button onClick={()=>change('new')}>Create assessment</Button>}
    </div>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {selected===''&&<ul className="divide-y">
      {rows.map(row=><li className="flex flex-wrap justify-between gap-2 py-3" key={row.code}>
        <div><p className="font-medium">{row.title}</p><p className="text-sm text-muted-foreground">{row.max_marks} marks · {row.published_at?'Published':'Draft'}</p></div>
        <Button variant="outline" onClick={()=>change(row.code)}>{row.can_manage?'Manage assessment':'Open assessment'}</Button>
      </li>)}
      {!rows.length&&<li className="text-sm text-muted-foreground">No online assessments here yet.</li>}
    </ul>}
    {selected&&<Button variant="ghost" onClick={()=>change('')}>Back to assessments</Button>}
    {(selected==='new'||view?.can_manage)&&<Editor key={selected+':'+revision} path={selected==='new'?base:base+'/'+selected}
      scope={scope} original={view?.can_manage?view:undefined} administrator={administrator} onSaved={code=>{change(code);setRevision(n=>n+1);}}/>}
    {view?.can_manage===false&&<StudentQuiz key={selected} path={base+'/'+selected} initial={view}/>}
  </section>;
}

function Editor({path,scope,original,administrator,onSaved}: {
  path:string;scope:{class_code:string;subject_code:string};original?:ManageView;administrator:boolean;onSaved:(code:string)=>void;
}) {
  const {user}=useAuth();
  const canEdit=canAct(user,original?'quiz:update':'quiz:create');
  const [title,setTitle]=useState(original?.title??'');
  const [settings,setSettings]=useState<Settings>(original?.settings??{minutes:30,integrity:false,immediate:false,shuffle:false,ai:false});
  const [questions,setQuestions]=useState(original?.questions??[initialQuestion()]);
  const [topic,setTopic]=useState('');
  const [outcome,setOutcome]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const begin=useRequestLease(path);
  const published=original?.published??false;

  async function run(action:(signal:AbortSignal)=>Promise<void>) {
    const request=begin('edit');
    setBusy(true);setError('');setOutcome('');
    try{await action(request.signal);}catch(problem){if(request.current())setError(errorText(problem));}
    finally{if(request.current())setBusy(false);request.finish();}
  }

  const patch=(index:number,fields:Partial<Question>)=>setQuestions(current=>current.map((q,i)=>i===index?{...q,...fields}:q));

  function create(event:FormEvent) {
    event.preventDefault();
    void run(async signal=>{
      const body={...scope,...settings,title,questions};
      const response=original?await api.put<{code:string}>(path,body,{signal}):await api.post<{code:string}>(path,body,{signal});
      if (!signal.aborted) onSaved(response.data.code);
    });
  }

  function importQuestions(file?: File) {
    if (!file&&topic.trim()==='') return;
    void run(async signal=>{
      let body:unknown;
      if (file?.name.toLowerCase().endsWith('.docx')) {
        const upload=new FormData();
        Object.entries(scope).forEach(([key,value])=>upload.set(key,value));
        upload.set('kind','word');upload.set('document',file);
        body=upload;
      } else if (file) {
        const {text}=await readTextPdf(file,{maxBytes:5*1024*1024,maxPages:25});
        body={...scope,kind:'text',text};
      } else {
        body={...scope,kind:'ai',text:topic.trim()};
      }
      if (signal.aborted) return;
      const {data}=await api.post<{questions:Question[]}>(base+'/import',body,{signal});
      if (!signal.aborted) {
        const kept=questions.filter(question=>question.prompt.trim()!=='');
        if(kept.length+data.questions.length>40)throw new Error('This would exceed 40 questions. Split the file before importing. Your current questions are unchanged.');
        setQuestions([...kept,...data.questions]);
        setOutcome('Draft questions added. Check question types, answers and marks before saving.');
      }
    });
  }

  if (published && original) {
    return <section className="space-y-4"><h3 className="text-lg font-semibold">{original.title}</h3>
      {canAct(user,'quiz:queue')?<ReviewQueue path={path} questions={original.questions} ai={!!original.settings.ai}/>:<p>You can view this assessment without access to learner work.</p>}
    </section>;
  }
  return <section className="space-y-4">
    {canEdit&&<div className="grid items-end gap-3 rounded-lg border bg-muted/30 p-3 md:grid-cols-2">
      <label>Import a text PDF or Word document<input className={field} type="file" accept=".pdf,.docx,application/pdf"
        disabled={busy||questions.length>=40} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)importQuestions(file);}}/></label>
      {canAct(user,'assessment:draft')&&<form className="flex items-end gap-2" onSubmit={event=>{event.preventDefault();importQuestions();}}>
        <label className="grow">Topic for Lufuno<input className={field} value={topic} maxLength={2000} placeholder="e.g. Grade 10 quadratic equations"
          onChange={e=>setTopic(e.target.value)}/></label><Button variant="outline" disabled={busy||!topic.trim()}>Generate draft</Button>
      </form>}
      <p className="text-sm text-muted-foreground">Text PDF up to 25 pages or DOCX, up to 5 MB. Use a topic without personal details for AI drafts.</p>
    </div>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {outcome&&<p role="status">{outcome}</p>}
    <form onSubmit={create}><fieldset disabled={!canEdit||busy} className="min-w-0 space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <label>Assessment title<input className={field} value={title} required maxLength={120} onChange={e=>setTitle(e.target.value)}/></label>
        <label>Time limit (minutes)<input className={field} type="number" required min={1} max={240} value={settings.minutes}
          onChange={e=>setSettings(s=>({...s,minutes:Number(e.target.value)}))}/></label>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label><input type="checkbox" checked={settings.shuffle} onChange={e=>setSettings(s=>({...s,shuffle:e.target.checked}))}/> Shuffle question order</label>
        <p>Results stay private until a teacher releases them.</p>
        {canAct(user,'assessment:enable-marking')&&<label><input type="checkbox" checked={!!settings.ai} onChange={e=>setSettings(s=>({...s,ai:e.target.checked}))}/> Allow teacher-reviewed AI suggestions for written answers</label>}
        {administrator&&<label><input type="checkbox" checked={settings.integrity} onChange={e=>setSettings(s=>({...s,integrity:e.target.checked}))}/> Flag tab switches for staff review</label>}
      </div>
      {questions.map((q,index)=><fieldset className="space-y-3 rounded-lg border p-4" key={index}>
        <legend className="px-1 font-medium">Question {index+1}</legend>
        <div className="grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
          <label>Question type<select className={field} value={q.type} onChange={e=>{
            const type=e.target.value as Kind;
            patch(index,{type,options:type==='choice'?['','']:undefined,key:undefined,
              accepted:type==='short'||type==='blank'?[]:undefined,pairs:type==='matching'?[{left:'',right:''},{left:'',right:''}]:undefined});
          }}>{types.map(([type,label])=><option value={type} key={type}>{label}</option>)}</select></label>
          <label>Marks<input type="number" className={field} min={0.5} max={100} step={0.01} required value={q.marks}
            onChange={e=>patch(index,{marks:Number(e.target.value)})}/></label>
          <Button type="button" className="self-end" variant="outline" disabled={questions.length===1} onClick={()=>setQuestions(list=>list.filter((_,i)=>i!==index))}>Remove question {index+1}</Button>
        </div>
        <label>Prompt<textarea aria-label={`Question ${index+1} prompt`} className={field} required value={q.prompt} maxLength={1500} rows={2} onChange={e=>patch(index,{prompt:e.target.value})}/></label>
        {q.type==='choice'&&<div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
          <label>Choices, one per line<textarea className={field} required rows={3} value={(q.options??[]).join('\n')}
            onChange={e=>patch(index,{options:newline(e.target.value).slice(0,8)})}/></label>
          <label>Correct choice<select className={field} required value={typeof q.key==='number'?String(q.key):''}
            onChange={e=>patch(index,{key:e.target.value===''?undefined:Number(e.target.value)})}><option value="">Select</option>
            {q.options?.map((option,i)=><option key={i} disabled={!option.trim()} value={i}>{i+1}. {option}</option>)}</select></label>
        </div>}
        {q.type==='boolean'&&<label>Correct answer<select className={field} required value={typeof q.key==='boolean'?String(q.key):''}
          onChange={e=>patch(index,{key:e.target.value===''?undefined:e.target.value==='true'})}>
          <option value="">Select</option><option value="true">True</option><option value="false">False</option></select></label>}
        {q.type==='matching'&&<label>Matching pairs, one per line as prompt | answer<textarea required className={field} rows={3}
          value={(q.pairs??[]).map(pair=>pair.left+'|'+pair.right).join('\n')}
          onChange={e=>patch(index,{pairs:newline(e.target.value).slice(0,8).map(line=>{
            const [left,...right]=line.split('|');return {left,right:right.join('|')};
          })})}/></label>}
        {(q.type==='short'||q.type==='blank')&&<label>Accepted answers, one per line<textarea aria-label={`Accepted answers for question ${index+1}`} className={field} rows={2} value={(q.accepted??[]).join('\n')}
          required={q.type==='blank'} onChange={e=>patch(index,{accepted:newline(e.target.value).slice(0,12)})}/></label>}
        {(q.type==='short'||q.type==='blank')&&<div className="flex flex-wrap gap-3 text-sm">
          <label><input type="checkbox" checked={!!q.case_sensitive} onChange={e=>patch(index,{case_sensitive:e.target.checked})}/> Require matching capitals</label>
          <label><input type="checkbox" checked={!!q.spacing_sensitive} onChange={e=>patch(index,{spacing_sensitive:e.target.checked})}/> Require exact internal spacing</label>
          {q.type==='short'&&<span>Other responses go to the teacher for review.</span>}
        </div>}
        {(q.type==='short'||q.type==='long')&&<label>Marking guidance<textarea className={field} rows={2} value={q.rubric??''}
          maxLength={1500} onChange={e=>patch(index,{rubric:e.target.value})}/></label>}
      </fieldset>)}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={questions.length>=40} onClick={()=>setQuestions(list=>[...list,initialQuestion()])}>Add question</Button>
        {canEdit&&<Button disabled={busy}>Save draft</Button>}
        <span className="text-sm text-muted-foreground">{questions.reduce((sum,q)=>sum+q.marks,0)} marks total</span>
      </div>
    </fieldset></form>
    {canEdit&&original&&<div className="border-t pt-3"><p className="mb-2 text-sm text-muted-foreground">Publishing releases the saved draft and locks its questions. Save your edits before publishing.</p>
      <Button disabled={busy} onClick={():void=>void run(async signal=>{
        await api.post(path+'/publish',{}, {signal});
        if (!signal.aborted)onSaved(path.slice(path.lastIndexOf('/')+1));
      })}>Publish saved draft</Button>
    </div>}
  </section>;
}

function StudentQuiz({path,initial}: {path:string;initial:StudentView}) {
  const [data,setData]=useState(initial);
  const [answers,setAnswers]=useState<Answer[]>(initial.answers??[]);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [clock,setClock]=useState(()=>Math.floor(Date.now()/1000));
  const busy=useRef(false);
  const dirty=useRef(false);
  const begin=useRequestLease(path);
  const attempt=data.attempt;
  const open=!!attempt&&!attempt.submitted;
  const send=useCallback(async (action:'start'|'save'|'submit')=>{
    if(busy.current)return;
    busy.current=true;
    setError('');setNotice('');
    const request=begin('attempt');
    const snapshot=answers;
    try{
      const response=await api.post<StudentView>(path+'/attempt',{action,answers:snapshot,version:attempt?.version},{signal:request.signal});
      if(!request.current())return;
      setData(response.data);
      if(action==='start'||response.data.attempt?.submitted) {
        setAnswers(response.data.answers??[]);
        dirty.current=false;
      }
      if(action==='save')setNotice('Answers saved.');

    }catch(problem){if(request.current()){setError(errorText(problem));if(action==='save')dirty.current=true;}}
    finally{busy.current=false;request.finish();}
  },[answers,attempt?.version,begin,path]);

  useEffect(()=>{
    if(!open)return;
    const timer=window.setInterval(()=>{
      setClock(Math.floor(Date.now()/1000));
    },1000);
    return ()=>clearInterval(timer);
  },[open]);
  useEffect(()=>{
    if(!open)return;
    const timer=window.setTimeout(()=>{
      if(dirty.current&&!busy.current){dirty.current=false;void send('save');}
    },1800);
    return ()=>clearTimeout(timer);
  },[open,send]);
  useEffect(()=>{
    if(!open||!data.settings.integrity)return;
    let request:AbortController|undefined;
    const changed=()=>{
      if(document.visibilityState==='hidden'){
        request?.abort();
        request=new AbortController();
        void api.post(path+'/attempt',{action:'focus'},{signal:request.signal}).catch(():void=>{});
      }
    };
    document.addEventListener('visibilitychange',changed);
    return ()=>{document.removeEventListener('visibilitychange',changed);request?.abort();};
  },[data.settings.integrity,open,path]);
  const expired=!!attempt&&!attempt.submitted&&clock>=attempt.deadline;
  useEffect(()=>{
    if(!expired)return;
    const request=begin('expired');
    api.get<StudentView>(path,{signal:request.signal})
      .then(result=>{if(request.current())setData(result.data);})
      .catch(problem=>{if(request.current())setError(errorText(problem));});
    return request.cancel;
  },[begin,expired,path]);

  return <div className="space-y-4">
    <h3 className="text-lg font-semibold">{data.title}</h3>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {!attempt&&<>
      <p>{data.settings.minutes} minutes · {data.max_marks} marks</p>
      {data.settings.ai&&<p className="rounded-lg border bg-muted/30 p-3 text-sm">Your teacher may share an anonymous excerpt with Lufuno for a marking suggestion. A teacher reviews your marks. Leave personal information out of your answers.</p>}
      {data.settings.integrity&&<p className="rounded-lg border bg-muted/30 p-3 text-sm">This assessment logs when the page is hidden. Staff review these signals alongside the work.</p>}
      <Button onClick={():void=>void send('start')}>Start attempt</Button>
    </>}
    {attempt?.submitted&&data.feedback&&<p className="whitespace-pre-wrap">Teacher feedback · {data.feedback}</p>}
    {attempt?.submitted&&<p role="status">{data.score==null?'Submitted. Your result is awaiting staff review.':`Result: ${data.score} / ${data.max_marks}`}</p>}
    {open&&<form className="space-y-4" onSubmit={event=>{event.preventDefault();if(!busy.current)void send('submit');}}>
      <p className="sticky top-0 rounded-lg border bg-card px-3 py-2 text-sm shadow-sm">Time remaining {Math.max(0,Math.ceil((attempt.deadline-clock)/60))} min</p>
      {data.questions?.map((question,index)=><fieldset className="space-y-2 rounded-lg border p-4" key={index} disabled={clock>=attempt.deadline}>
        <legend className="px-1 font-semibold">Question {index+1} · {question.marks} marks</legend>
        <p className="whitespace-pre-wrap">{question.prompt}</p>
        {question.case_sensitive&&<p>Capital letters matter for this answer.</p>}
        {question.spacing_sensitive&&<p>Use exact spacing between words.</p>}
        <AnswerInput question={question} value={answers[index]} change={value=>{
          dirty.current=true;setAnswers(list=>list.map((answer,i)=>i===index?value:answer));
        }} group={'question-'+index}/>
      </fieldset>)}
      <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={clock>=attempt.deadline} onClick={()=>{if(!busy.current){dirty.current=false;void send('save');}}}>Save answers</Button>
        <Button disabled={clock>=attempt.deadline}>Submit assessment</Button>
      </div>
    </form>}
  </div>;
}

function AnswerInput({question,value,change,group}: {question:Question;value:Answer|undefined;change:(answer:Answer)=>void;group:string}) {
  if (question.type==='choice'||question.type==='boolean') {
    const options=question.type==='choice'?question.options??[]:['True','False'];
    return <div className="space-y-1">{options.map((option,index)=>{
      const current=question.type==='boolean'?index===0:index;
      return <label className="flex items-center gap-2" key={index}><input type="radio" name={group} checked={value===current}
        onChange={()=>change(current)}/>{option}</label>;
    })}</div>;
  }
  if (question.type==='matching') {
    const selected=Array.isArray(value)?value:question.left?.map(():null=>null)??[];
    return <div>{question.left?.map((prompt,index)=><label className="block py-1" key={index}>{prompt}
      <select className={field} value={selected[index]??''} onChange={e=>change(selected.map((item,i)=>i===index?(e.target.value===''?null:Number(e.target.value)):item))}>
        <option value="">Select a match</option>{question.options?.map((option,i)=><option value={i} key={i}>{option}</option>)}
      </select></label>)}</div>;
  }
  return <label className="block">Your answer<textarea className={field} rows={question.type==='long'?6:2} value={typeof value==='string'?value:''}
    maxLength={question.type==='long'?5000:1000} onChange={e=>change(e.target.value)}/></label>;
}

function ReviewQueue({path,questions,ai}: {path:string;questions:Question[];ai:boolean}) {
  const [page,setPage]=useState(1);
  const [busy,setBusy]=useState(false);
  const [receipt,setReceipt]=useState('');
  const {user}=useAuth();
  const canReview=canAct(user,'quiz:review');
  const [rows,setRows]=useState<Review[]>([]);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  const begin=useRequestLease(path);
  useEffect(()=>{
    const request=begin('queue');
    api.get<Review[]>(path+'/review?page='+page,{signal:request.signal})
      .then(({data})=>{if(request.current())setRows(data);})
      .catch(problem=>{if(request.current())setError(errorText(problem));});
    return request.cancel;
  },[path,begin,revision,page]);
  return <div className="space-y-3">
    <h4 className="font-medium">Attempts and review</h4>
    {receipt&&<p role="status">{receipt}</p>}
    <p className="text-sm">Exact answers are scored against the saved key. A focus change is a signal for review and does not establish misconduct.</p>
    {(page>1||rows.length===100)&&<div className="flex gap-2 items-center">
      <Button disabled={page===1||busy} variant="outline" onClick={()=>{setRows([]);setPage(page-1);}}>Previous</Button>
      Page {page}
      <Button disabled={rows.length<100||busy} variant="outline" onClick={()=>{setRows([]);setPage(page+1);}}>Next</Button>
    </div>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {!rows.length&&<p className="text-sm text-muted-foreground">Submitted work will appear here.</p>}
    {rows.map(row=><details className="rounded-lg border p-3" key={row.student_code+':'+revision}>
      <summary className="cursor-pointer">{row.student} · {row.reviewed_at?'Released':Number(row.review_revision)>0?'Private review':row.grading.includes(null)||row.focus_changes?'Needs review':'Scored · awaiting release'}
      {row.focus_changes>0?` · ${row.focus_changes} focus changes`:''}</summary>
      <form className="mt-3 space-y-3" onSubmit={event=>{
        event.preventDefault();
        if(!canReview||busy)return;
        const draft=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='draft';
        const request=begin('review-'+row.student_code);
        const form=new FormData(event.currentTarget);
        const marks=questions.map((_,index)=>form.get('marks-'+index)===''?null:Number(form.get('marks-'+index)));
        setError('');setReceipt('');setBusy(true);
        void api.post(path+'/review',{student_code:row.student_code,marks,feedback:form.get('feedback'),action:draft?'draft':'release',review_revision:Number(row.review_revision)},{signal:request.signal})
          .then(()=>{if(request.current()){setRevision(n=>n+1);setReceipt(draft?'Private review saved.':'Result and feedback released.');}})
          .catch(problem=>{if(request.current())setError(errorText(problem));})
          .finally(()=>{if(request.current())setBusy(false);request.finish();});
      }}>
        {questions.map((question,index)=><div key={index} className="grid gap-2 border-t pt-2 sm:grid-cols-[1fr_9rem]">
          <div><p className="font-medium">{question.prompt}</p><p className="whitespace-pre-wrap text-sm">{displayAnswer(question,row.answers[index])}</p>
            {ai&&canReview&&!row.reviewed_at&&(question.type==='short'||question.type==='long')&&<MarkingAssistant kind="quiz"
              record={path.slice(path.lastIndexOf('/')+1)} studentCode={row.student_code} item={index} prompt={question.prompt} rubric={question.rubric} answer={String(row.answers[index]??'')} maximum={question.marks}/>}
            {row.grading[index]===null&&<p className="text-sm font-medium">Teacher judgement needed · up to {question.marks} marks</p>}
            {question.rubric&&<p className="text-sm text-muted-foreground">Marking guidance: {question.rubric}</p>}
            {row.ai_suggestions?.[index]!==undefined&&<p className="text-sm text-muted-foreground">Lufuno suggested {row.ai_suggestions[index]} / {question.marks}. Confirm the mark after review.</p>}</div>
          <label>Marks for question {index+1}<input name={'marks-'+index} className={field} type="number" min={0} max={question.marks}
            step={0.01} required readOnly={!canReview} defaultValue={row.grading[index]??''}/></label>
        </div>)}
        <label className="block">Feedback for the learner<textarea className={field} name="feedback" maxLength={2000} readOnly={!canReview} defaultValue={row.feedback??''}/></label>
        {canReview&&<div className="flex flex-wrap gap-2">
          {!row.reviewed_at&&<Button disabled={busy} variant="outline" formNoValidate type="submit" value="draft">Save private review</Button>}
          <Button disabled={busy} type="submit" value="release">{row.reviewed_at?'Release correction':'Release reviewed result'}</Button>
        </div>}
      </form>
    </details>)}
  </div>;
}

function displayAnswer(question:Question,answer:Answer|undefined) {
  if (typeof answer==='number') return question.options?.[answer]??'';
  if (typeof answer==='boolean') return answer?'True':'False';
  if (Array.isArray(answer)) return answer.map((index,i)=>question.left?.[i]+' → '+(index===null?'Unanswered':question.options?.[index])).join('\n');
  return answer||'Unanswered';
}
