import { Link } from 'react-router-dom';
import {collection} from './CampusCollections'
import {WeeklyPlanner} from './WeeklyPlanner'
import {AssessmentRoad,EventsMonth} from './PlanningCards'
import {defaultCover,subjects} from '@/components/academics/courseArt'
import { TaskBoard } from './TaskBoard'
import { PeopleWall } from './PeopleWall';
import { Face } from '@/components/dashboard/CampusPictures';
import { ClassRegister } from './ClassRegister';
import { EmptyState } from '@/components/ui/EmptyState';
import { LufunoAutofill } from '@/components/help/LufunoAutofill';
import { useConfirmAction } from "@/components/ui/confirm-action";
import { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import { canAct, canOpen } from '@/config/navigationAccess';
import { useRequestLease } from '@/hooks/useRequestLease';
import { collectReferenceChoices, referenceId } from '@/lib/referenceChoices';
import { BulkImportDialog } from '@/components/core/BulkImportDialog';
import { rowsFrom, type Row } from '@/components/core/resourceRows';
import { useSuggestionShortcut } from '@/hooks/useSuggestionShortcut';
import { focusedFieldHint } from '@/lib/pageHelp';

export type Field = { key: string; label: string; type?: 'text' | 'number' | 'date' | 'time' | 'email' | 'password' | 'textarea'; required?: boolean; help?: string; step?: string; createOnly?: boolean; importOnly?: boolean; importable?: boolean; importKey?: string; options?: string[]; optionsFor?: (row: Row|null) => string[]; multiple?: boolean; reference?: string; default?: string };
const referenceCreatePaths: Record<string,string> = {
  '/classes': '/dashboard/classes',
  '/teachers': '/dashboard/teachers',
  '/parents': '/dashboard/parents',
  '/students': '/dashboard/students',
  '/subjects': '/dashboard/subjects',
  '/transport/routes': '/dashboard/transport',
};
const addReferenceValue = '__academixy_add_reference__';
type MutationKind = 'save'|'delete';
type ResourcePageProps = { gallery?:{label:string;render:(rows:Row[],actions:(row:Row)=>React.ReactNode)=>React.ReactNode}; title: string; endpoint: string; fields: Field[]; columns: {key:string;label:string}[]; actions?: (row: Row, reload: () => Promise<void>) => React.ReactNode; query?: string; headerExtra?: React.ReactNode; importable?: boolean; deactivateLabel?: string };
export function ResourcePage(props: ResourcePageProps) {
  const {user,currentSchoolId,isLoading} = useAuth();
  const [mutation,setMutation] = useState<MutationKind|null>(null);
  const pendingMutation = useRef<{owner:symbol;kind:MutationKind}|null>(null);
  const mounted = useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  // The HTTP write outlives a modal lease and keyed resource/authority remounts.
  // Only its owner can release this component's gate after the request settles.
  const claimMutation = useCallback((kind:MutationKind)=>{
    if(!mounted.current||pendingMutation.current)return null;
    const owner=Symbol('resource-mutation');pendingMutation.current={owner,kind};setMutation(kind);
    return()=>{if(pendingMutation.current?.owner!==owner)return;pendingMutation.current=null;if(mounted.current)setMutation(null);};
  },[]);
  const currentMutation = useCallback(()=>pendingMutation.current?.kind??null,[]);
  const token = api.getToken();
  const school = currentSchoolId ?? user?.school_id;
  // A new authority/resource must not render the previous rows, choices or draft even once.
  const scope = JSON.stringify([user?.id ?? null,currentSchoolId ?? user?.school_id ?? null,user?.role ?? '',token,props.endpoint,props.query ?? '',props.fields]);
  return user && token && !isLoading ? <ScopedResourcePage key={scope} {...props} scope={scope} token={token} school={school} mutation={mutation} claimMutation={claimMutation} currentMutation={currentMutation}/> : null;
}
function ScopedResourcePage({ gallery:customGallery, title, endpoint, fields, columns, actions, query = '', headerExtra, importable = false, deactivateLabel, scope, token, school, mutation, claimMutation, currentMutation }: ResourcePageProps & {scope:string;token:string;school:number|undefined;mutation:MutationKind|null;claimMutation:(kind:MutationKind)=>null|(()=>void);currentMutation:()=>MutationKind|null}) {
  const confirmAction = useConfirmAction();
  const { user } = useAuth();
  const canCreate = canAct(user, 'create:' + endpoint);
  const canEdit = canAct(user, 'update:' + endpoint);
  const canDelete = canAct(user, 'delete:' + endpoint);
  const readOnly = !canCreate && !canEdit;
  const isEditableRecord = (row: Row) => endpoint !== '/schools' || Number(row.id) === Number(school);
  const directory = ['/students','/teachers','/parents','/staff','/drivers'].includes(endpoint);
  const stateField = endpoint==='/drivers'?'employment_status':'status';
  const canRemove = (row: Row) => canDelete && isEditableRecord(row) && (!(deactivateLabel||directory) || row[stateField] !== 'inactive');
  const canRestore = (row: Row) => directory && canEdit && canAct(user,'directory:restore') && row[stateField]==='inactive';
  const [recordUpdate,showUpdate] = useState('');
  const singularTitle=endpoint==='/opportunities'?'Opportunity':endpoint==='/alumni'?'alumni member':endpoint==='/discipline'?'note':endpoint==='/library/books'?'Book':title==='Classes'?'Class':title.replace(/s$/,'');
  const [rows,setRows] = useState<Row[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [search,setSearch] = useState('');
  const [open,setOpen] = useState(false);
  const [selected,setSelected] = useState<Row | null>(null);
  const [values,setValues] = useState<Record<string,string>>({});
  const [references,setReferences] = useState<Record<string,Row[]>>({});
  const [page,setPage] = useState(1);
  const people=['/students','/teachers','/parents','/drivers','/staff'].includes(endpoint)
  const [list,setList]=useState(false)
  const [hasNext,setHasNext] = useState(false);
  const [formError,setFormError] = useState('');
  const [choicesLoading,setChoicesLoading] = useState(false);
  const [choicesError,setChoicesError] = useState(false);
  const beginRead = useRequestLease(`${scope}:page:${page}`);
  const beginForm = useRequestLease(scope);
  const formLease = useRef<ReturnType<typeof beginForm> | null>(null);
  const choicesReady = useRef(false);
  const saveLease = useRef<ReturnType<typeof beginForm>|null>(null);
  const saving = mutation==='save';
  const mutating = mutation!==null;
  const ownSaving = saving&&saveLease.current===formLease.current;
  const ownSavePending = ()=>currentMutation()==='save'&&saveLease.current===formLease.current;
  const suggestionResource=endpoint.replace(/^\//,'').replace(/[^a-z_-]/g,''),suggestionsEnabled=['tasks','events','opportunities','assignments','subjects','transportroutes'].includes(suggestionResource);
  const applySuggestion = useCallback((field:string,value:string)=>{
    if(currentMutation())return;
    setValues(previous=>({...previous,[field]:value}));
  },[currentMutation]);
  const suggestion = useSuggestionShortcut(suggestionResource,values,applySuggestion,open&&!readOnly&&!mutating&&suggestionsEnabled);
  function changeValue(key:string,value:string){
    if(ownSavePending())return;
    setValues(previous=>({...previous,[key]:value}));
  }
  function toggleOption(field:Field,option:string,checked:boolean){
    if(ownSavePending())return;
    const current=(values[field.key]??'').split(',').map(value=>value.trim()).filter(Boolean);
    const next=checked?[...new Set([...current,option])]:current.filter(value=>value!==option);
    changeValue(field.key,next.join(','));
  }
  const reload = useCallback(async () => {
    const lease = beginRead();
    if (!lease.current() || api.getToken() !== token) return false;
    setRows([]);setHasNext(false);setLoading(true);setError('');
    try { const response=await api.get(`${endpoint}?limit=50&page=${page}${endpoint==='/students'?'&register_days=1':''}${query ? '&'+query : ''}`,{signal:lease.signal});if (!lease.current() || api.getToken() !== token) return false;const items=rowsFrom(response);setRows(items);setHasNext(!['/timetable','/events'].includes(endpoint)&&items.length===50);return true; }
    catch(e) { if (lease.current() && api.getToken() === token) {setRows([]);setHasNext(false);setError(e instanceof Error ? e.message : 'Unable to load records');}return false; }
    finally { if (lease.current() && api.getToken() === token) setLoading(false);lease.finish(); }
  },[endpoint,page,query,beginRead,token]);
  useEffect(()=>{ void reload(); },[reload]);
  function closeForm() {
    formLease.current?.cancel();formLease.current=null;
    choicesReady.current=false;
    setOpen(false);setChoicesLoading(false);setReferences({});setFormError('');setChoicesError(false);
  }
  async function loadChoices(lease: ReturnType<typeof beginForm>, row: Row | null) {
    const current = () => lease.current() && api.getToken() === token;
    if (!current()) return;
    choicesReady.current=false;setReferences({});setChoicesLoading(true);setChoicesError(false);setFormError('');
    const loaded: Record<string,Row[]> = {}, collections = new Map<string,Row[]>();
    try {
      for (const field of fields.filter(f=>!f.importOnly&&(!row||!f.createOnly))) if (field.reference) {
        if (!current()) return;
        let choices=collections.get(field.reference);
        if (!choices) {
          choices=await collectReferenceChoices(field.reference,(path,signal)=>api.get(path,{signal}),{signal:lease.signal,current,schoolId:school});
          if (!current()) return;
          collections.set(field.reference,choices);
        }
        loaded[field.key]=choices;
      }
      if (!current()) return;
      setReferences(loaded);choicesReady.current=true;
    } catch(e) {
      if (current()) {setReferences({});setChoicesError(true);setFormError(e instanceof Error?e.message:'Unable to load complete choices');}
    } finally {if(current())setChoicesLoading(false);}
  }
  async function showForm(row:Row|null,defaults:Row={}) {
    if(row ? (!canEdit || !isEditableRecord(row) || currentMutation()==='delete') : !canCreate)return;
    const lease=beginForm();if(!lease.current()||api.getToken()!==token)return;
    formLease.current=lease;choicesReady.current=false;
    setReferences({});setChoicesError(false);
    findEducator('');setStep(0);setSelected(row);setFormError('');setValues(Object.fromEntries(fields.map(f=>[f.key,f.key==='pickup_points' && Array.isArray(row?.pickup_points) ? row.pickup_points.join('\n') : String(row?.[f.key]??defaults[f.key]??f.default??'')])));setOpen(true);
    await loadChoices(lease,row);
  }
  async function retryChoices() {
    if(ownSavePending())return;
    const lease=beginForm();if(!lease.current()||api.getToken()!==token)return;
    formLease.current=lease;await loadChoices(lease,selected);
  }
  function changeSelect(field:Field,value:string) {
    if(value!==addReferenceValue){changeValue(field.key,value);return;}
    const path=field.reference&&referenceCreatePaths[field.reference];
    if(!path)return;
    window.open(path,'_blank','noopener,noreferrer');
  }
  const course=endpoint==='/classes'&&!selected
  const learner=endpoint==='/students'&&!selected
  const [educatorFilter,findEducator]=useState('')
  const [step,setStep]=useState(0)
  const steps=['Name and contact','Class','Family','Care and review']
  const stepFor=(key:string)=>['grade','class_id'].includes(key)?1:['parent_id','relationship','address'].includes(key)?2:['medical_info','emergency_contact'].includes(key)?3:0
  const structuredStops=endpoint==='/transport/routes' && selected?.pickup_points!=null &&
    (!Array.isArray(selected.pickup_points)||selected.pickup_points.some(s=>typeof s!=='string'||/[\r\n]/.test(s)))
  const activeFields=fields.filter(f=>!(f.key==='pickup_points'&&structuredStops)&&!f.importOnly&&(!selected||!f.createOnly));
  const unavailable=activeFields.filter(field=>field.reference && values[field.key] && !references[field.key]?.some(row=>referenceId(row.id)===referenceId(values[field.key])));
  const optionLabel=(row:Row)=>String(row.name??row.title??row.route_name??row.vehicle_number??`${row.first_name??''} ${row.last_name??''}`).trim()||`Record #${row.id}`;
  const labelCounts=new Map<string,Map<string,number>>();
  function choiceLabel(field:Field,row:Row) {
    let counts=labelCounts.get(field.key);
    if(!counts){counts=new Map();for(const choice of references[field.key]??[]){const label=optionLabel(choice);counts.set(label,(counts.get(label)??0)+1);}labelCounts.set(field.key,counts);}
    const label=optionLabel(row);
    return counts.get(label)===1?label:`${label} (#${row.id})`;
  }
  async function save(event:React.FormEvent) {
    event.preventDefault();
    if(learner&&step<steps.length-1){setStep(n=>n+1);return}
    if(selected ? !canEdit : !canCreate)return;
    const lease=formLease.current;
    if (!lease?.current() || api.getToken()!==token || !choicesReady.current || currentMutation()) return;
    if(unavailable.length){setFormError('Choose an available '+unavailable[0].label+' before saving.');return;}
    const payload:Row={};
    if(course&&values.campus_art)payload.campus_art=values.campus_art;
    if(endpoint==='/health-records' && canAct(user,'inbox:care')) payload.consent=new FormData(event.target as HTMLFormElement).has('healthConsent');
    for(const field of activeFields){const value=values[field.key]??'';if(field.key==='pickup_points'){
      if(!selected || value!==(Array.isArray(selected.pickup_points)?selected.pickup_points.join('\n'):''))
        payload.pickup_points=value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
      continue
    }
    if(value!=='')payload[field.key]=field.type==='number'||field.reference?Number(value):value;else if(field.required){setFormError(field.label+' is required');return;} }
    const release=claimMutation('save');if(!release)return;
    saveLease.current=lease;setFormError('');
    // Closing a dialog discards its UI result; it cannot roll back an accepted server write.
    let saved=false;
    try { if(selected)await api.put(`${endpoint}/${selected.id}`,payload);else await api.post(endpoint,payload);saved=true; }
    catch(e) { if (lease.current() && api.getToken()===token) setFormError(e instanceof Error ? e.message : 'Unable to save'); }
    finally { release(); }
    if(saved&&lease.current()&&api.getToken()===token){closeForm();await reload();}
  }
  async function changeRecord(row:Row,restore=false){
    if(restore ? !canRestore(row) : !canRemove(row))return;
    if(currentMutation()||formLease.current?.current()||api.getToken()!==token)return;
    const name=directory?[row.first_name,row.last_name].filter(Boolean).join(' '):'';
    const confirmation = restore
      ? {title:'Restore '+(name||'record')+'?',description:'This makes the directory record active again. A paused sign-in stays paused until the owner reviews it in Create user.',action:'Restore record'}
      : deactivateLabel||directory
        ? {title:'Deactivate '+(deactivateLabel?.toLowerCase()||'record')+'?',description:(name?name+' · ':'')+'The record and its history are kept. Access linked only to this record will be paused for this school.',action:'Deactivate'}
        : {title:'Delete record?',description:'Linked records may prevent deletion.',action:'Delete record'};
    if(!await confirmAction({...confirmation,destructive:!restore}))return;
    if(currentMutation()||formLease.current?.current()||api.getToken()!==token)return;
    const lease=beginRead('delete');
    if(!lease.current()||api.getToken()!==token){lease.finish();return;}
    const release=claimMutation('delete');
    if(!release){lease.finish();return;}
    let refresh=false;
    try{
      setError('');
      showUpdate('');
      if(restore) await api.put(endpoint+'/'+row.id,{[stateField]:'active',expected_status:'inactive'});
      else await api.delete(`${endpoint}/${row.id}`);
      refresh=lease.current()&&api.getToken()===token;
      if(refresh&&restore)showUpdate((name||'Record')+' restored. Any paused school sign-in still needs owner review.');
    }catch(e){
      if(lease.current()&&api.getToken()===token)setError(e instanceof Error?e.message:(restore?'Unable to restore':deactivateLabel||directory?'Unable to deactivate':'Unable to delete'));
    }finally{release();lease.finish();}
    if(refresh)await reload();
  }
  async function moveTask(row:Row,status:string){
    if(endpoint!=='/tasks'||!canEdit||api.getToken()!==token||open||currentMutation()||!rows.includes(row))return
    const release=claimMutation('save')
    if(!release)return
    try{
      await api.put('/tasks/'+row.id,{status})
      if(api.getToken()===token)await reload()
    }catch(e){
      if(api.getToken()===token)setError(e instanceof Error?e.message:'Unable to move the task.')
    }finally{release()}
  }
  const [breaks,setBreaks]=useState<Row[]>([])
  useEffect(()=>{
    setBreaks([])
    if(endpoint!=='/events')return
    const ctrl=new AbortController()
    api.get('/events?breaks=1',{signal:ctrl.signal}).then(result=>{
      if(!ctrl.signal.aborted)setBreaks(rowsFrom(result))
    }).catch(()=>{if(!ctrl.signal.aborted)setError('School breaks are unavailable.')})
    return ()=>ctrl.abort()
  },[endpoint,scope])
  async function plan(row:Row,patch:Row){
    const reply=endpoint==='/events'
    if((!reply&&(endpoint!=='/timetable'||!canEdit))||api.getToken()!==token||open||currentMutation()||!rows.includes(row))return
    const release=claimMutation('save')
    if(!release)return
    try{
      await api.put(endpoint+'/'+row.id+(reply?'/answer':''),patch)
      if(api.getToken()===token)await reload()
    }finally{release()}
  }
  const management=(row:Row)=><>{canEdit&&isEditableRecord(row)&&<Button size="sm" variant="outline" disabled={mutation==='delete'} onClick={()=>void showForm(row)}>Edit</Button>}{canRemove(row)&&<Button size="sm" variant="outline" disabled={mutating||open} onClick={()=>void changeRecord(row)}>{deactivateLabel||directory?'Deactivate':'Delete'}</Button>}
    {canRestore(row)&&<Button size="sm" variant="outline" disabled={mutating||open} onClick={()=>void changeRecord(row,true)}>Restore</Button>}</>
  const rowButtons=(row:Row)=><>{(Boolean(gallery)||endpoint==='/exams'||endpoint==='/assignments')&&!list?
    ((canEdit&&isEditableRecord(row))||canRemove(row))&&<details className="self-center"><summary className="flex min-h-11 cursor-pointer items-center rounded-xl border px-3 text-sm">More</summary>
      <div className="flex gap-2">{management(row)}</div></details>:management(row)}
    {actions?.(row,async()=>{await reload();})}</>
  const gallery=customGallery??collection(endpoint,title,()=>void reload())
  const visual=gallery?.label??({'/tasks':'Board','/events':'Calendar','/exams':'Test road','/assignments':'Assignment road','/timetable':'Week'} as Record<string,string>)[endpoint]
  const visible=rows.filter(row=>Object.values(row).some(value=>String(value??'').toLowerCase().includes(search.toLowerCase())));
  return <DashboardLayout><div className="space-y-6">
    {(endpoint==='/staff'||endpoint==='/drivers')&&<nav aria-label="Staff directory" className="flex flex-wrap items-center gap-2 border-b pb-3">
      <span className="mr-2 font-semibold">Staff directory</span>
      {['/staff','/drivers'].map(path=>canOpen(user,'/dashboard'+path)&&<Button key={path} variant={path===endpoint?'default':'outline'} asChild>
        <Link to={'/dashboard'+path} aria-current={path===endpoint?'page':undefined}>{path==='/staff'?'General staff':'Drivers'}</Link>
      </Button>)}
    </nav>}
    <div data-tour="resource-tools"  className="flex flex-wrap justify-between gap-4"><h1 className="text-3xl font-bold">{title}</h1><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void reload()}>Refresh</Button>{importable&&canCreate&&canAct(user,'import:preview:'+endpoint)&&<BulkImportDialog allowCommit={canAct(user,'import:commit')} title={title} endpoint={endpoint} fields={fields} onComplete={reload}/>} {canCreate&&<Button onClick={()=>void showForm(null)}>Add {singularTitle}</Button>}</div></div>
    {endpoint==='/attendance' && canCreate && <ClassRegister onSaved={reload}/>}
    <Input aria-label="Search records"  placeholder="Search this page…" value={search} onChange={e=>setSearch(e.target.value)}/>
    {headerExtra}
    {recordUpdate&&<p role="status" className="text-sm font-medium">{recordUpdate}</p>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {(!error||rows.length>0)&&people&&<div className="flex gap-2"><Button variant={list?'outline':'default'} onClick={()=>setList(false)}>Faces ({visible.length})</Button><Button variant={list?'default':'outline'} onClick={()=>setList(true)}>List</Button></div>}
    {(!error||rows.length>0)&&visual&&<div className="flex gap-2"><Button variant={list?'outline':'default'} onClick={()=>setList(false)}>{visual}</Button><Button variant={list?'default':'outline'} onClick={()=>setList(true)}>List</Button></div>}
    {error&&!rows.length?null:gallery&&!list&&!loading?gallery.render(visible,rowButtons):
    endpoint==='/timetable'&&!list&&!loading&&!error?<WeeklyPlanner rows={visible} actions={rowButtons} tray={canCreate&&!query&&!search&&['owner','admin'].includes(user?.role??'')} create={canCreate?defaults=>void showForm(null,defaults):undefined} move={canEdit?(row,day)=>plan(row,{day_of_week:day}):undefined}/>:
    endpoint==='/events'&&!list&&!loading&&!error?<EventsMonth rows={visible} actions={rowButtons} breaks={breaks} add={canCreate?date=>void showForm(null,{start_date:date}):undefined} answer={(row,attending)=>plan(row,{attending})}/>:
    (endpoint==='/exams'||endpoint==='/assignments')&&!list&&!loading&&!error?<AssessmentRoad rows={visible} actions={rowButtons}/>:
    endpoint==='/tasks'&&!list&&!loading&&!error?<TaskBoard rows={visible} locked={mutating||open} move={canEdit?moveTask:undefined} edit={row=>void showForm(row)}/>:
    people&&!list&&!loading&&!visible.length?<div className="text-center"><img src="/online-campus/no-search-results.svg" alt="" className="mx-auto h-32"/><p>No matching people on this page.</p><Button onClick={()=>void reload()}>Check again</Button></div>:
    people&&!list&&visible.length>0?<PeopleWall rows={visible} students={endpoint==='/students'} actions={rowButtons}/>:
    loading?<p role="status">Loading…</p>:error&&!rows.length?null:<div data-tour="resource-list" className="overflow-auto border rounded-lg"><table className="w-full text-sm"><thead><tr>{columns.map(c=><th key={c.key} className="p-3 text-left">{c.label}</th>)}<th className="p-3 text-left">Actions</th></tr></thead><tbody>{visible.map(row=><tr key={String(row.id)} className="border-t">{columns.map(c=><td key={c.key} className="p-3">{people&&c===columns[0]&&<Face id={Number(row.id)}/>}{String(row[c.key]??'—')}</td>)}<td className="p-3"><div className="flex flex-wrap gap-2">{rowButtons(row)}</div></td></tr>)}</tbody></table>{!visible.length&&<EmptyState kind={search?'search':endpoint.split('/').filter(Boolean)[0]} title={title} detail="No records found."
      action={search?'Clear search':'Refresh'} onAction={()=>search?setSearch(''):void reload()}/>}</div>}
    {(!error||rows.length>0)&&<div className="flex gap-3 items-center"><Button variant="outline" disabled={page===1||loading} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={!hasNext||loading} onClick={()=>setPage(p=>p+1)}>Next</Button></div>}
    <Dialog open={open} onOpenChange={next=>{if(!next)closeForm();}}><DialogContent className={course||learner?"h-[100dvh] w-screen max-w-none overflow-y-auto content-start rounded-none sm:p-10":"max-h-[85vh] overflow-auto"}><DialogHeader><DialogTitle>{readOnly?'Preview':selected?'Edit':'Add'} {singularTitle}</DialogTitle><DialogDescription>{readOnly
      ? 'You can try the form here. Exit the school test role to save a record.'
      : ['/students','/teachers','/staff','/parents','/drivers'].includes(endpoint)
        ? 'These contact details belong to this school. To grant sign-in access, use Create user and confirm the matching record.'
        : 'Complete the fields below, then save the record.'}</DialogDescription></DialogHeader><form onSubmit={save} onKeyDown={suggestion.onKeyDown} className="space-y-4"> {!readOnly&&suggestionsEnabled&&<p className="text-xs text-muted-foreground">Press Ctrl+Space in a descriptive field for a writing suggestion. Review the suggestion before saving.</p>}<div className={course?'grid gap-6 lg:grid-cols-2':''}>
{learner&&<div className="mb-5 flex flex-wrap items-center gap-2"><Face id={0}/>{steps.map((s,i)=><Button key={s} type="button" variant={step===i?'default':'outline'} disabled={i>step} onClick={()=>setStep(i)}>{i+1}. {s}</Button>)}</div>}
<fieldset disabled={ownSaving} className="space-y-4">{activeFields.filter(f=>!learner||stepFor(f.key)===step).map(field=>{const options=field.optionsFor?.(selected)??field.options;const hint=field.help ?? focusedFieldHint(field),hintId=hint?'core-'+field.key+'-hint':undefined;const canAddReference=!readOnly&&!!field.reference&&!!referenceCreatePaths[field.reference]&&canOpen(user,referenceCreatePaths[field.reference])&&canAct(user,'create:'+field.reference);return <div key={field.key}><Label hint={false} id={'core-'+field.key+'-label'} htmlFor={field.multiple?undefined:'core-'+field.key}>{field.label}</Label>{hint&&<p id={hintId} className="mb-1 text-sm text-muted-foreground">{hint}</p>}{options&&field.multiple?<div id={'core-'+field.key} aria-describedby={hintId} role="group" aria-labelledby={'core-'+field.key+'-label'} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">{options.map(option=>{const selectedOptions=(values[field.key]??'').split(',').map(value=>value.trim());return <label key={option} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedOptions.includes(option)} onChange={event=>toggleOption(field,option,event.target.checked)}/><span>{option.replace(/_/g,' ')}</span></label>;})}</div>:field.reference||options?<><select disabled={!!field.reference&&(choicesLoading||choicesError)} id={'core-'+field.key} aria-describedby={hintId} required={field.required} className="w-full border rounded-md p-2 bg-background" value={values[field.key]??''} onChange={e=>changeSelect(field,e.target.value)}><option value="">Select…</option>{field.reference&&!choicesLoading&&!choicesError&&values[field.key]&&unavailable.some(f=>f.key===field.key)&&<option value={values[field.key]} disabled>Unavailable selection — choose another</option>}{options?.map(v=><option key={v} value={v}>{v.replace(/_/g,' ')}</option>)}{references[field.key]?.map(row=><option key={String(row.id)} value={String(row.id)}>{choiceLabel(field,row)}</option>)}{canAddReference&&<option value={addReferenceValue}>＋ Add new {field.label.toLowerCase()}…</option>}</select>{canAddReference&&<Button type="button" variant="ghost" size="sm" className="mt-1" disabled={choicesLoading||ownSaving} onClick={()=>void retryChoices()}>Refresh {field.label.toLowerCase()} list</Button>}</>:field.type==='textarea'?<textarea id={'core-'+field.key} aria-describedby={hintId} data-suggestion-field={field.key} required={field.required} className="w-full border rounded-md p-2 bg-background" value={values[field.key]??''} onChange={e=>changeValue(field.key,e.target.value)}/>:<Input id={'core-'+field.key} aria-describedby={hintId} data-suggestion-field={field.key} type={field.type??'text'} step={field.step} required={field.required} value={values[field.key]??''} onChange={e=>changeValue(field.key,e.target.value)}/>}
{!readOnly && suggestionsEnabled && !options && !field.reference &&
  <LufunoAutofill key={[user?.id, user?.school_id, field.key].join(':')} scope={[user?.id, user?.school_id, field.key].join(':')} resource={suggestionResource} field={field.key}
    title={values.title ?? ''} onApply={value => changeValue(field.key, value)} />}
</div>;})}</fieldset>
{course&&<aside className="space-y-4">
  <div className="overflow-hidden rounded-2xl border"><img alt="Class preview" className="h-44 w-full bg-[#dbccf9] object-contain" src={defaultCover({name:values.name||'',campus_art:values.campus_art})}/>
    <div className="space-y-2 p-4"><h3 className="text-xl font-bold">{values.name||'Your new '+singularTitle.toLowerCase()}</h3>
    <p>{[values.grade,values.section,values.academic_year].filter(Boolean).join(' / ')}</p>
    {references.class_teacher_id?.filter(t=>String(t.id)===values.class_teacher_id).map(t=><div key={String(t.id)} className="flex items-center gap-3"><Face id={Number(t.id)}/>{optionLabel(t)}</div>)}
    <p>0 of {values.capacity||40} seats filled</p></div>
  </div>
  <div className="flex flex-wrap gap-2"><Button variant="outline" type="button" onClick={()=>changeValue('campus_art','')}>Automatic picture</Button>
    {subjects.map(art=><button type="button" className="rounded-lg border p-1 aria-pressed:ring-2" aria-pressed={values.campus_art===art} key={art} onClick={()=>changeValue('campus_art',art)}><img className="h-14 w-14" src={'/academixy-art/subject-'+art+'.svg'} alt={art}/></button>)}
  </div>
  {!!references.class_teacher_id?.length&&<fieldset className="space-y-2" disabled={ownSaving||choicesLoading||choicesError}>
    <legend className="font-semibold">Who runs it?</legend>
    <Input aria-label="Find an educator" placeholder="Find by name" value={educatorFilter} onChange={e=>findEducator(e.target.value)}/>
    <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3">
      {references.class_teacher_id.filter(t=>optionLabel(t).toLowerCase().includes(educatorFilter.trim().toLowerCase())).map(t=>
        <button type="button" key={String(t.id)} className="flex flex-col items-center rounded-xl border p-2 text-sm aria-pressed:ring-2"
          aria-pressed={String(t.id)===values.class_teacher_id} onClick={()=>changeValue('class_teacher_id',String(t.id))}>
          <Face id={Number(t.id)}/>{choiceLabel(fields.find(f=>f.key==='class_teacher_id')!,t)}
        </button>)}
    </div>
  </fieldset>}
  <div className="grid grid-cols-3 gap-2 text-sm text-center">{['Add '+(user?.school_type==='university'||user?.school_type==='college'?'modules':'subjects'),'Set times','Invite students'].map((label,i)=>
    <div key={label}><img className="mx-auto h-16" alt="" src={'/online-campus/'+['no-guide','no-class-today','no-messages'][i]+'.svg'}/>{label}</div>)}</div>
  <p className="sr-only">Next, add {user?.school_type==='university'||user?.school_type==='college'?'modules':'subjects'}, set times and invite students.</p>
</aside>}
</div>{choicesLoading&&<p role="status">Loading complete choices…</p>}{!choicesLoading&&!choicesError&&unavailable.length>0&&<p role="alert">Choose an available {unavailable[0].label} before saving.</p>}{suggestion.message&&<p role="status" className="text-sm text-muted-foreground">{suggestion.message}</p>}{formError&&<p role="alert" className="text-destructive">{formError}</p>}{choicesError&&<Button type="button" variant="outline" onClick={()=>void retryChoices()}>Retry choices</Button>}{mutating&&!ownSaving&&<p role="status">{saving?'A previous save':'A deletion'} is still pending. This draft can be saved when it finishes.</p>} {readOnly
      ? <Button type="button" variant="outline" onClick={closeForm}>Close preview</Button>
      : <>{endpoint==='/health-records' && canAct(user,'inbox:care') && <label><input type="checkbox" name="healthConsent" required/> I confirm I have consent to store this information for learner care and share it with authorised school and family users.</label>}<Button type="submit" disabled={mutating || suggestion.busy || choicesLoading || choicesError || unavailable.length>0}>{learner&&step<steps.length-1?'Next step':ownSaving?'Saving…':suggestion.busy?'Preparing suggestion…':'Save'}</Button></>}</form></DialogContent></Dialog>
  </div></DashboardLayout>;
}
